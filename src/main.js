// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Tuxlens – Hauptprozess: verbindet Konten-Fenster, Tray, Benachrichtigungen,
// Einstellungen, globales Tastenkürzel, Update-Hinweis und Datenschutz.

const {
  app, BrowserWindow, ipcMain, shell, session, nativeTheme, globalShortcut, dialog, Menu, clipboard,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');

// VOR allem anderen: Name, Datenordner und Schlüsselbund festlegen, ggf. InstaDesk übernehmen.
// (userData-Pfad, Single-Instance-Lock und Cookie-Verschlüsselung hängen davon ab.)
const migrate = require('./migrate');
const migration = migrate.prepare(app);

const { APP_ID, COPYRIGHT, ICON_PATH, INBOX_URL, isInstagramUrl, isWebUrl, writeJson, readJson } = require('./util');
const { Settings } = require('./settings');
const { Notifier } = require('./notifications');
const { AccountWindow } = require('./account-window');
const { AppTray } = require('./tray');
const { checkForUpdate, DAY } = require('./updates');
const i18n = require('./i18n');
const { t } = i18n;
const protocol = require('./protocol');
const privacy = require('./privacy');
const log = require('./logger');

app.setAppUserModelId(APP_ID);
protocol.registerScheme(); // muss vor app.ready passieren

const START_HIDDEN = process.argv.includes('--hidden');
const SLEEP_AFTER = 15 * 60 * 1000;
const PEEK_EVERY = 10 * 60 * 1000;

let settings;
let notifier;
let tray;
let settingsWindow = null;
let welcomeWindow = null;
let isQuitting = false;
let hotkeyStatus = { ok: false, code: 'off' };
let registeredHotkey = null;
const windows = new Map(); // account.id → AccountWindow
const lastPeek = new Map();

// Fernsteuerungs-Parameter vor dem Start der Chromium-Dienste entfernen (Schutz der Anmeldedaten).
const debugRefused = privacy.refuseDebugSwitches();
if (debugRefused) {
  for (const s of ['remote-debugging-port', 'remote-debugging-pipe', 'remote-debugging-address', 'inspect', 'inspect-brk']) {
    app.commandLine.removeSwitch(s);
  }
}

// ---------------------------------------------------------------------------
// Autostart (Linux: XDG-Autostart-Datei; setLoginItemSettings gibt es unter Linux nicht)
// ---------------------------------------------------------------------------

const autostartFile = () => path.join(app.getPath('appData'), 'autostart', `${APP_ID}.desktop`);
const autostartEnabled = () => fs.existsSync(autostartFile());

function setAutostart(enabled) {
  const file = autostartFile();
  if (!enabled) return fs.rmSync(file, { force: true });
  const quote = (s) => `"${s.replace(/(["\\`$])/g, '\\$1')}"`;
  let exec;
  let tryExec = '';
  if (process.env.APPIMAGE) exec = quote(process.env.APPIMAGE);
  else if (!app.isPackaged) exec = `${quote(process.execPath)} ${quote(app.getAppPath())}`;
  else { exec = quote(process.execPath); tryExec = process.execPath; }
  const entry = [
    '[Desktop Entry]', 'Type=Application', 'Name=Tuxlens', 'Comment=Inoffizieller Desktop-Client für Instagram',
    `Exec=${exec} --hidden`,
    // Nach einer Deinstallation fehlt das Programm → der Eintrag wird vom System ignoriert.
    ...(tryExec ? [`TryExec=${tryExec}`] : []),
    `Icon=${app.isPackaged && !process.env.APPIMAGE ? 'tuxlens' : ICON_PATH}`,
    'X-GNOME-Autostart-enabled=true', 'Terminal=false', '',
  ].join('\n');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, entry);
}

// ---------------------------------------------------------------------------
// Konten
// ---------------------------------------------------------------------------

const multiAccount = () => settings.get().accounts.length > 1;
const windowFor = (id) => windows.get(id);
const activeWindow = () => windows.get(settings.get().activeAccount) || windows.values().next().value;
const totalUnread = () => [...windows.values()].reduce((sum, w) => sum + (w.unread || 0), 0);

const windowCtx = {
  userData: null,
  get settings() { return settings; },
  isQuitting: () => isQuitting,
  multiAccount,
  language: () => i18n.language(),
  quit: () => quit(),
  about: () => app.showAboutPanel(),
  openSettings: () => openSettings(),
  onUnread: () => refreshUi(),
  onModeChange: (w) => {
    if (w.account.id === settings.get().activeAccount) settings.set({ messenger: { lastOn: w.messenger } });
    refreshUi();
  },
  onFocus: (account) => {
    if (settings.get().activeAccount !== account.id) settings.set({ activeAccount: account.id });
  },
  onDownload: (file) => {
    notifier.info(t('notify.downloadTitle'), t('notify.downloadBody', { name: path.basename(file) }),
      () => shell.showItemInFolder(file), { always: true });
  },
  shouldSleep: (w) => shouldSleep(w),
  fallbackNotification: (win, count) => {
    notifier.fallback(win.account, count, multiAccount(), () => {
      showAccount(win.account.id);
      win.navigate(INBOX_URL);
    });
  },
};

function createAccountWindow(account, show) {
  const w = new AccountWindow({ ...account }, windowCtx, { show });
  windows.set(account.id, w);
  return w;
}

function showAccount(id) {
  const w = windows.get(id);
  if (!w) return;
  if (settings.get().activeAccount !== id) settings.set({ activeAccount: id });
  w.show();
}

function switchAccount(id) {
  for (const [otherId, w] of windows) if (otherId !== id && w.isVisible()) w.hide();
  showAccount(id);
}

function addAccount() {
  const s = settings.get();
  const id = 'acc-' + crypto.randomBytes(3).toString('hex');
  let n = s.accounts.length + 1;
  const base = i18n.language() === 'de' ? 'Konto' : 'Account';
  while (s.accounts.some((a) => a.name === `${base} ${n}`)) n++;
  const account = { id, name: `${base} ${n}`, partition: `persist:instagram-${id}` };
  settings.set({ accounts: [...s.accounts, account], activeAccount: id });
  for (const w of windows.values()) w.rename(w.account.name);
  createAccountWindow(account, true);
  log.info(`Konto hinzugefügt (${id})`);
  refreshUi();
  return { id: account.id, name: account.name };
}

function renameAccount(id, name) {
  const clean = String(name).trim().slice(0, 40);
  if (!clean) return;
  const s = settings.get();
  settings.set({ accounts: s.accounts.map((a) => (a.id === id ? { ...a, name: clean } : a)) });
  windows.get(id)?.rename(clean);
  refreshUi();
}

async function removeAccount(id) {
  const s = settings.get();
  const account = s.accounts.find((a) => a.id === id);
  if (!account || s.accounts.length < 2) return false;
  const { response } = await dialog.showMessageBox(settingsWindow || undefined, {
    type: 'warning',
    buttons: [t('dlg.cancel'), t('dlg.remove')],
    defaultId: 0, cancelId: 0,
    title: t('dlg.removeTitle'),
    message: t('dlg.removeMsg', { name: account.name }),
    detail: t('dlg.removeDetail'),
  });
  if (response !== 1) return false;

  const w = windows.get(id);
  w?.destroy();
  windows.delete(id);
  // Anmeldedaten sofort leeren, den Sitzungsordner beim nächsten Start ganz entfernen.
  await privacy.clearSession(account.partition);
  if (w) fs.rmSync(w.stateFile, { force: true });
  notifier.clearCache(); // Profilbilder aus Benachrichtigungen

  const remaining = s.accounts.filter((a) => a.id !== id);
  settings.set({ accounts: remaining, activeAccount: s.activeAccount === id ? remaining[0].id : s.activeAccount });
  for (const other of windows.values()) other.rename(other.account.name);
  log.info(`Konto entfernt (${id})`);
  refreshUi();
  return true;
}

// ---------------------------------------------------------------------------
// Schlafmodus und Speicher-Wächter
// ---------------------------------------------------------------------------

function shouldSleep(w) {
  const s = settings.get();
  return s.sleepInactive && w.account.id !== s.activeAccount && !w.isVisible() &&
    w.hiddenSince && Date.now() - w.hiddenSince > SLEEP_AFTER;
}

let maintenanceTick = 0;
function maintenance() {
  maintenanceTick++;
  for (const w of windows.values()) {
    if (w.sleeping) {
      if (!settings.get().sleepInactive || w.account.id === settings.get().activeAccount) w.wake();
      else if (Date.now() - (lastPeek.get(w.account.id) || 0) > PEEK_EVERY) {
        lastPeek.set(w.account.id, Date.now());
        w.peek();
      }
    } else if (shouldSleep(w) && !(w.peekUntil > Date.now())) {
      w.sleep();
      lastPeek.set(w.account.id, Date.now());
    }
    if (maintenanceTick % 5 === 0) w.checkMemory().catch(() => {});
  }
  refreshUi();
}

// ---------------------------------------------------------------------------
// Steuerung (vom Tray, Tastenkürzel und Einstellungsfenster genutzt)
// ---------------------------------------------------------------------------

function showActive() {
  activeWindow()?.show();
}

function toggleActive() {
  const w = activeWindow();
  if (!w) return;
  if (w.isVisible() && w.win?.isFocused()) w.hide();
  else w.show();
}

function openInbox() {
  const w = activeWindow();
  w?.show();
  w?.navigate(INBOX_URL);
}

function setMessenger(on) {
  activeWindow()?.setMessenger(on);
}

let pauseTimer = null;
function pause(ms) {
  settings.set({ pauseUntil: ms > 0 ? Date.now() + ms : 0 });
}
function pauseUntilMorning() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  settings.set({ pauseUntil: d.getTime() });
}
// Jede Minute: Pause-Ende, Ruhezeiten, Schlafmodus, Speicher.
function scheduleMinuteTick() {
  clearTimeout(pauseTimer);
  const msToNextMinute = 60000 - (Date.now() % 60000) + 200;
  pauseTimer = setTimeout(() => {
    const s = settings.get();
    if (s.pauseUntil && s.pauseUntil <= Date.now()) settings.set({ pauseUntil: 0 });
    maintenance();
    scheduleMinuteTick();
  }, msToNextMinute);
}

function quit() {
  isQuitting = true;
  app.quit();
}

// ---------------------------------------------------------------------------
// Globales Tastenkürzel
// ---------------------------------------------------------------------------

// Prüft, ob sich ein Kürzel registrieren lässt: null = ok, sonst 'invalid' | 'taken'.
function testAccelerator(acc) {
  if (acc === registeredHotkey) return null;
  try {
    const ok = globalShortcut.register(acc, () => {});
    if (ok) globalShortcut.unregister(acc);
    return ok ? null : 'taken';
  } catch {
    return 'invalid';
  }
}

function applyHotkey() {
  const { hotkey } = settings.get();
  if (registeredHotkey) {
    globalShortcut.unregister(registeredHotkey);
    registeredHotkey = null;
  }
  if (!hotkey.enabled) {
    hotkeyStatus = { ok: false, code: 'off' };
    return;
  }
  try {
    const ok = globalShortcut.register(hotkey.accelerator, toggleActive);
    if (ok) registeredHotkey = hotkey.accelerator;
    hotkeyStatus = { ok, code: ok ? 'ok' : 'taken' };
  } catch {
    hotkeyStatus = { ok: false, code: 'invalid' };
  }
  if (!hotkeyStatus.ok) log.warn(`Tastenkürzel nicht registriert (${hotkeyStatus.code})`);
}

// ---------------------------------------------------------------------------
// Updates
// ---------------------------------------------------------------------------

const updater = { info: null };

async function runUpdateCheck({ manual = false } = {}) {
  const { updates } = settings.get();
  const result = await checkForUpdate(updates.repo);
  if (result.status !== 'error' && result.status !== 'disabled') {
    settings.set({ updates: { lastCheck: Date.now() } });
  }
  if (result.status === 'error') log.warn('Update-Prüfung:', result.message);
  if (result.status === 'available') {
    updater.info = result;
    if (!manual && updates.ignoredVersion !== result.version) {
      notifier.info(t('notify.updateTitle'), t('notify.updateBody', { version: result.version }), () => openUpdate());
    }
  } else if (result.status === 'none') {
    updater.info = null;
  }
  refreshUi();
  return result;
}

function openUpdate() {
  if (updater.info?.url) shell.openExternal(updater.info.url);
}

function scheduleUpdateChecks() {
  const tick = () => {
    const { updates } = settings.get();
    if (updates.enabled && updates.repo && Date.now() - updates.lastCheck > DAY) runUpdateCheck();
  };
  setTimeout(tick, 30000); // nicht direkt beim Start, um den Login nicht zu bremsen
  setInterval(tick, 6 * 60 * 60 * 1000);
}

// ---------------------------------------------------------------------------
// Eigene Fenster (Einstellungen, Willkommen)
// ---------------------------------------------------------------------------

function appWindow(page, { width, height, preload, title }) {
  const w = new BrowserWindow({
    width, height, minWidth: 420, minHeight: 400,
    title, icon: ICON_PATH, autoHideMenuBar: true, show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1b1b1f' : '#f6f6f8',
    webPreferences: {
      preload: path.join(__dirname, 'ui', preload),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
    },
  });
  w.loadURL(protocol.pageUrl(page));
  w.once('ready-to-show', () => w.show());
  w.webContents.on('will-navigate', (e) => e.preventDefault()); // keine Navigation heraus
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  return w;
}

function openSettings() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  settingsWindow = appWindow('settings.html', { width: 580, height: 780, preload: 'settings-preload.js', title: `Tuxlens – ${t('set.title')}` });
  settingsWindow.on('closed', () => { settingsWindow = null; });
}

function openWelcome() {
  welcomeWindow = appWindow('welcome.html', { width: 560, height: 790, preload: 'welcome-preload.js', title: t('welcome.title') });
  welcomeWindow.on('closed', () => {
    welcomeWindow = null;
    if (!settings.get().firstRunDone) settings.set({ firstRunDone: true });
  });
}

function fmtPause(ts) {
  return new Date(ts).toLocaleString(i18n.locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' });
}

function settingsPayload() {
  const s = settings.get();
  return {
    settings: s,
    strings: i18n.all(),
    lang: i18n.language(),
    version: app.getVersion(),
    copyright: COPYRIGHT,
    autostart: autostartEnabled(),
    hotkeyStatus,
    encryption: privacy.encryptionStatus(),
    pausedUntil: s.pauseUntil > Date.now() ? fmtPause(s.pauseUntil) : '',
    update: updater.info,
    accounts: s.accounts.map((a) => ({ id: a.id, name: a.name, unread: windows.get(a.id)?.unread || 0 })),
  };
}

// Technische Angaben für die Fehlersuche – ohne Kontonamen, Inhalte oder Anmeldedaten.
async function diagnostics() {
  const s = settings.get();
  let distro = '';
  try { distro = /PRETTY_NAME="?([^"\n]+)/.exec(fs.readFileSync('/etc/os-release', 'utf8'))?.[1] || ''; } catch { /* egal */ }
  const enc = privacy.encryptionStatus();
  const mem = [];
  let i = 1;
  for (const w of windows.values()) {
    mem.push(`  Konto ${i++}: ${w.sleeping ? 'schläft' : Math.round((await w.memoryKB()) / 1024) + ' MB'}`);
  }
  return [
    `Tuxlens ${app.getVersion()} (${app.isPackaged ? 'Paket' : 'Entwicklung'})`,
    `Electron ${process.versions.electron}, Chromium ${process.versions.chrome}, Node ${process.versions.node}`,
    `System: ${distro || os.type()} ${os.release()} ${os.arch()}`,
    `Desktop: ${process.env.XDG_CURRENT_DESKTOP || '?'} (${process.env.XDG_SESSION_TYPE || '?'}), Sprache ${app.getLocale()}`,
    `Verschlüsselung: ${enc.strong ? 'ja' : 'SCHWACH'} (${enc.backend})`,
    `Konten: ${s.accounts.length}, Schlafmodus: ${s.sleepInactive ? 'an' : 'aus'}`,
    'Speicher:', ...mem,
    `Benachrichtigungen: ${Object.entries(s.notify).map(([k, v]) => `${k}=${v ? 1 : 0}`).join(' ')}`,
    `Ruhezeit: ${s.dnd.enabled ? `${s.dnd.from}-${s.dnd.to}` : 'aus'}, Pause: ${s.pauseUntil > Date.now() ? 'ja' : 'nein'}`,
    `Theme: ${s.theme}, Fokus: ${s.focusMode ? 'an' : 'aus'}, Hotkey: ${hotkeyStatus.code}`,
    `Updates: ${s.updates.enabled ? 'an' : 'aus'}, Repository: ${s.updates.repo ? 'gesetzt' : 'leer'}`,
    `Laufzeit: ${Math.round(process.uptime() / 60)} min`,
    '', '--- Protokoll (letzte Einträge) ---', log.tail(40),
  ].join('\n');
}

// Nur das jeweilige eigene Fenster darf diese Kanäle benutzen.
const fromWindow = (w) => (event) => w && !w.isDestroyed() && event.sender === w.webContents;

function registerAppIpc() {
  const handle = (channel, check, fn) => ipcMain.handle(channel, (event, ...args) => {
    if (!check(event)) throw new Error('nicht erlaubt');
    return fn(...args);
  });
  const fromSettings = (e) => fromWindow(settingsWindow)(e);
  const fromWelcome = (e) => fromWindow(welcomeWindow)(e);

  handle('settings:load', fromSettings, () => settingsPayload());
  handle('settings:set', fromSettings, (patch) => {
    // Nur bekannte Bereiche annehmen; Konten laufen über eigene Kanäle.
    const allowed = ['notify', 'dnd', 'theme', 'hotkey', 'focusMode', 'messenger', 'updates', 'language', 'privacy', 'sleepInactive'];
    const clean = Object.fromEntries(Object.entries(patch || {}).filter(([k]) => allowed.includes(k)));
    // Ungültige oder belegte Tastenkürzel gar nicht erst speichern.
    if (clean.hotkey?.accelerator !== undefined) {
      const err = testAccelerator(String(clean.hotkey.accelerator).trim());
      if (err) return { ...settingsPayload(), error: { field: 'hotkey', code: err } };
    }
    settings.set(clean);
    return settingsPayload();
  });
  handle('settings:autostart', fromSettings, (on) => {
    try { setAutostart(Boolean(on)); } catch (err) { log.error('Autostart:', err); }
    refreshUi();
    return autostartEnabled();
  });
  handle('settings:export', fromSettings, async () => {
    const { canceled, filePath } = await dialog.showSaveDialog(settingsWindow, {
      title: t('dlg.export'), defaultPath: path.join(app.getPath('documents'), 'tuxlens-einstellungen.json'),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePath) return false;
    writeJson(filePath, settings.exportable(), 0o600);
    return true;
  });
  handle('settings:import', fromSettings, async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(settingsWindow, {
      title: t('dlg.import'), properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePaths[0]) return null;
    try {
      const stat = fs.statSync(filePaths[0]);
      if (stat.size > 100 * 1024) throw new Error('zu groß');
      settings.importFrom(readJson(filePaths[0], null));
      return true;
    } catch {
      return false;
    }
  });
  handle('settings:reset', fromSettings, async () => {
    const { response } = await dialog.showMessageBox(settingsWindow, {
      type: 'question', buttons: [t('dlg.cancel'), t('dlg.reset')], defaultId: 0, cancelId: 0,
      title: t('dlg.resetTitle'), message: t('dlg.resetMsg'), detail: t('dlg.resetDetail'),
    });
    if (response === 1) settings.reset();
    return response === 1;
  });
  handle('settings:diagnose', fromSettings, async () => {
    clipboard.writeText(await diagnostics());
    return true;
  });
  handle('settings:openLogs', fromSettings, () => log.dir && shell.openPath(log.dir));
  handle('privacy:wipe', fromSettings, async () => {
    const { response } = await dialog.showMessageBox(settingsWindow, {
      type: 'warning', buttons: [t('dlg.cancel'), t('dlg.wipe')], defaultId: 0, cancelId: 0,
      title: t('dlg.wipeTitle'), message: t('dlg.wipeMsg'), detail: t('dlg.wipeDetail'),
    });
    if (response !== 1) return false;
    isQuitting = true;
    try { setAutostart(false); } catch { /* egal */ }
    await privacy.wipeEverything(settings.get().accounts.map((a) => a.partition));
    return true;
  });
  handle('accounts:add', fromSettings, () => addAccount());
  handle('accounts:rename', fromSettings, (id, name) => renameAccount(id, name));
  handle('accounts:remove', fromSettings, (id) => removeAccount(id));
  handle('updates:check', fromSettings, () => runUpdateCheck({ manual: true }));
  handle('updates:open', fromSettings, () => openUpdate());

  handle('welcome:load', fromWelcome, () => ({
    strings: i18n.all(), lang: i18n.language(),
    hotkey: settings.get().hotkey.enabled ? settings.get().hotkey.accelerator : '',
    encryption: privacy.encryptionStatus(),
  }));
  handle('welcome:done', fromWelcome, (openSettingsAfter) => {
    settings.set({ firstRunDone: true });
    welcomeWindow?.close();
    if (openSettingsAfter) openSettings();
    else showActive();
  });
}

// ---------------------------------------------------------------------------
// Benachrichtigungen aus den Instagram-Fenstern
// ---------------------------------------------------------------------------

function windowForSender(sender) {
  for (const w of windows.values()) if (w.win && !w.win.isDestroyed() && w.win.webContents === sender) return w;
  return null;
}

function registerPageIpc() {
  ipcMain.on('tuxlens:notify', async (event, payload) => {
    const w = windowForSender(event.sender);
    // Nur echte Instagram-Seiten im Hauptrahmen dürfen Meldungen auslösen.
    if (!w || event.senderFrame !== event.sender.mainFrame || !isInstagramUrl(event.senderFrame?.url || '')) return;
    w.lastPageNotification = Date.now();
    await notifier.fromPage(payload || {}, w.account, multiAccount(), () => {
      showAccount(w.account.id);
      w.win?.webContents.send('tuxlens:notification-click', String(payload?.id));
    });
  });
  ipcMain.on('tuxlens:notification-close', (event, id) => {
    const w = windowForSender(event.sender);
    if (w) notifier.close(`${w.account.id}:${id}`);
  });
}

// ---------------------------------------------------------------------------
// Oberfläche aktuell halten
// ---------------------------------------------------------------------------

let refreshQueued = false;
function refreshUi() {
  if (refreshQueued) return;
  refreshQueued = true;
  setImmediate(() => {
    refreshQueued = false;
    tray?.refresh();
    app.setBadgeCount(totalUnread()); // wirkt unter Unity/KDE-Docks, sonst ignoriert
    if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.webContents.send('settings:changed');
  });
}

function onSettingsChanged(now, before) {
  if (now.theme !== before.theme) nativeTheme.themeSource = now.theme;
  if (now.language !== before.language) {
    i18n.setLanguage(now.language, app.getLocale());
    settingsWindow?.setTitle(`Tuxlens – ${t('set.title')}`);
  }
  if (JSON.stringify(now.hotkey) !== JSON.stringify(before.hotkey)) applyHotkey();
  if (now.focusMode !== before.focusMode) for (const w of windows.values()) w.applyFocusMode(now.focusMode);
  if (now.messenger.alwaysOnTop !== before.messenger.alwaysOnTop) for (const w of windows.values()) w.applyAlwaysOnTop();
  if (now.privacy.spellcheck !== before.privacy.spellcheck) for (const w of windows.values()) w.setSpellcheck(now.privacy.spellcheck);
  if (now.privacy.devtools !== before.privacy.devtools && !now.privacy.devtools) {
    for (const w of windows.values()) w.win?.webContents.closeDevTools();
  }
  refreshUi();
}

// ---------------------------------------------------------------------------
// App-Lebenszyklus
// ---------------------------------------------------------------------------

if (!app.requestSingleInstanceLock()) {
  app.exit(0); // zweite Instanz: die erste holt ihr Fenster nach vorn
} else {
  // Vor allem anderen: Datenordner absichern, ausstehende Löschungen erledigen, Protokoll starten.
  privacy.lockDownDataDir();
  privacy.runPendingDeletes();
  privacy.lockDownDataDir();
  log.init(app.getPath('userData'));
  if (debugRefused) log.warn('Start mit Debug-Parametern abgelehnt.');
  process.on('uncaughtException', (err) => log.error('Unerwarteter Fehler:', err));
  process.on('unhandledRejection', (err) => log.error('Unbehandelte Ablehnung:', err));

  app.on('second-instance', (_e, argv) => {
    if (argv.includes('--settings')) openSettings();
    else if (argv.includes('--inbox')) openInbox();
    else showActive();
  });

  app.whenReady().then(async () => {
    migrate.finish(app);
    if (debugRefused) {
      privacy.showDebugRefusal();
      app.exit(1);
      return;
    }
    if (migration.legacyRunning) {
      // InstaDesk läuft noch und hält seinen Datenordner – erst beenden, dann übernehmen.
      i18n.setLanguage('auto', app.getLocale());
      dialog.showMessageBoxSync({
        type: 'info', title: 'Tuxlens', buttons: ['OK'],
        message: t('dlg.legacyMsg'), detail: t('dlg.legacyDetail'),
      });
      if (migration.tempDir) fs.rmSync(migration.tempDir, { recursive: true, force: true });
      app.exit(0);
      return;
    }
    Menu.setApplicationMenu(null);
    windowCtx.userData = app.getPath('userData');
    settings = new Settings(app.getPath('userData'));
    i18n.setLanguage(settings.get().language, app.getLocale());
    notifier = new Notifier(settings);
    nativeTheme.themeSource = settings.get().theme;
    protocol.handle(session.defaultSession);
    log.info(`Start ${app.getVersion()} (${app.isPackaged ? 'Paket' : 'Entwicklung'})`);
    if (migration.migrated) log.info('Daten von InstaDesk übernommen.');
    if (migrate.takeOverAutostart(app)) {
      try { setAutostart(true); } catch (err) { log.error('Autostart-Übernahme:', err); }
      log.info('Autostart von InstaDesk übernommen.');
    }

    // Anmeldedaten aus älteren Versionen einmalig verschlüsselt neu schreiben.
    const enc = await privacy.detectEncryption();
    if (!enc.strong) log.warn(`Kein sicherer Schlüsselbund (${enc.backend}) – Cookies nur schwach geschützt.`);
    if (app.isPackaged && !settings.get().cookiesEncrypted && enc.available) {
      for (const a of settings.get().accounts) {
        await privacy.migrateCookies(a.partition).catch((err) => log.error('Cookie-Migration:', err));
      }
      settings.set({ cookiesEncrypted: true });
    }

    // Nur „angemeldet ja/nein“ – keine Namen, keine Werte.
    await Promise.all(settings.get().accounts.map(async (a, i) => {
      const n = (await session.fromPartition(a.partition).cookies.get({ name: 'sessionid' }).catch(() => [])).length;
      log.info(`Konto ${i + 1}: ${n ? 'angemeldet' : 'nicht angemeldet'}`);
    }));

    app.setAboutPanelOptions({
      applicationName: 'Tuxlens',
      applicationVersion: app.getVersion(),
      copyright: COPYRIGHT,
      authors: ['Maximilian Baumbach'],
      iconPath: ICON_PATH,
    });

    registerPageIpc();
    registerAppIpc();

    const s = settings.get();
    const firstRun = !s.firstRunDone;
    for (const account of s.accounts) {
      const w = createAccountWindow(account, !START_HIDDEN && account.id === s.activeAccount);
      if (s.messenger.lastOn && !START_HIDDEN && account.id === s.activeAccount) {
        w.win.once('ready-to-show', () => w.setMessenger(true));
      }
    }

    tray = new AppTray({
      get settings() { return settings; },
      get notifier() { return notifier; },
      get updateInfo() { return updater.info; },
      totalUnread, activeWindow, windowFor, showActive, toggleActive, openInbox, setMessenger,
      switchAccount, addAccount, pause, pauseUntilMorning, openSettings, openUpdate,
      about: () => app.showAboutPanel(), quit,
    });

    settings.on('change', onSettingsChanged);
    applyHotkey();
    scheduleMinuteTick();
    scheduleUpdateChecks();
    notifier.pruneCache();
    if (firstRun) openWelcome();
    if (process.argv.includes('--settings')) openSettings();
    if (process.argv.includes('--inbox')) openInbox();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    for (const w of windows.values()) w.flushState();
    log.info('Beendet');
  });

  app.on('will-quit', () => globalShortcut.unregisterAll());

  // Unter Linux nicht beenden, wenn alle Fenster versteckt sind – die App lebt im Tray.
  app.on('window-all-closed', () => {});

  // Sicherheitsnetz für alle Fenster: keine eingebetteten Webviews, keine fremden Popups.
  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', (e) => e.preventDefault());
    contents.setWindowOpenHandler?.(({ url }) => {
      if (isWebUrl(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
  });
}
