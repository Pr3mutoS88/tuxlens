// Copyright © 2026 Maximilian Baumbach. Alle Rechte vorbehalten.
// Ein Fenster pro Instagram-Konto, jeweils mit eigener, dauerhafter und getrennter Sitzung.

const { BrowserWindow, session, screen, shell, nativeTheme, app } = require('electron');
const path = require('node:path');
const {
  START_URL, INBOX_URL, EXPLORE_URL, PROFILE_URL, ICON_PATH,
  isInstagramUrl, isLoginUrl, isWebUrl, isDistractionUrl, chromeUserAgent, readJson, writeJson,
  unwrapTrackingLink,
} = require('./util');
const { attachContextMenu } = require('./contextmenu');
const protocol = require('./protocol');
const log = require('./logger');

// Fokus-Modus: Reels und Entdecken aus der Navigation ausblenden.
const FOCUS_CSS = `
  a[href="/reels/"], a[href^="/reels/"], a[href="/explore/"], a[href^="/explore/"] { display: none !important; }
`;

// Schmale Bildlaufleisten ohne Pfeiltasten: In schmalen Fenstern nehmen die breiten
// GTK-Leisten Instagram so viel Platz, dass Kommentare und Eingabefelder überlaufen.
const LAYOUT_CSS = `
  * { scrollbar-width: thin; }
`;

const NORMAL_MIN = { width: 500, height: 600 };
const MESSENGER_MIN = { width: 360, height: 480 };
const MEMORY_LIMIT_KB = 1.5 * 1024 * 1024; // Renderer über 1,5 GB → im Hintergrund neu laden
const configuredSessions = new Set();

// Sitzung eines Kontos einrichten. hooks: { onDownload(item, savePath) }
function configureSession(partition, { spellcheck, onDownload }) {
  const ses = session.fromPartition(partition);
  ses.setSpellCheckerEnabled(spellcheck);
  if (configuredSessions.has(partition)) return ses;
  configuredSessions.add(partition);

  ses.setUserAgent(chromeUserAgent(ses.getUserAgent()));
  ses.setSpellCheckerLanguages(['de', 'en-US']);
  protocol.handle(ses); // für die Offline-Seite

  // Berechtigungen: nur, was Instagram braucht, und nur für Instagram selbst.
  const allowed = new Set(['notifications', 'media', 'clipboard-sanitized-write', 'fullscreen']);
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const ok = allowed.has(permission) && isInstagramUrl(details.requestingUrl || wc.getURL());
    if (!ok) log.info(`Berechtigung abgelehnt: ${permission}`);
    callback(ok);
  });
  ses.setPermissionCheckHandler((_wc, permission, origin) => allowed.has(permission) && isInstagramUrl(origin));
  // Kein Zugriff auf USB-/HID-/Seriell-Geräte, keine Bildschirmfreigabe.
  ses.setDevicePermissionHandler(() => false);
  ses.setDisplayMediaRequestHandler((_req, callback) => callback({}));
  // Keine Zertifikatsausnahmen: ein ungültiges Zertifikat wird nie „trotzdem“ akzeptiert.
  // (Electron lehnt standardmäßig ab; kein certificate-error-Handler, der das ändert.)

  ses.on('will-download', (_e, item) => {
    item.once('done', (_ev, state) => {
      if (state === 'completed') onDownload?.(item.getSavePath());
    });
  });
  return ses;
}

class AccountWindow {
  constructor(account, ctx, { show }) {
    this.account = account;
    this.ctx = ctx;
    this.unread = 0;
    this.lastPageNotification = 0;
    this.messenger = false;
    this.normalBounds = null;
    this.focusCssKey = null;
    this.saveTimer = null;
    this.retryDelay = 5000;
    this.lastTarget = START_URL;
    this.sleeping = false;
    this.hiddenSince = show ? 0 : Date.now();
    this.stateFile = path.join(
      ctx.userData,
      account.id === 'main' ? 'window-state.json' : `window-state-${account.id}.json`
    );
    this.create(show);
  }

  // --- Fensterzustand -----------------------------------------------------

  defaultBounds() {
    // Ab ca. 1264 px zeigt Instagram die Seitenleiste mit Text. 1280 × 900, höchstens 90 % des Bildschirms.
    const { workArea } = screen.getPrimaryDisplay();
    const width = Math.min(1280, Math.round(workArea.width * 0.9));
    const height = Math.min(900, Math.round(workArea.height * 0.9));
    return {
      width, height,
      x: workArea.x + Math.round((workArea.width - width) / 2),
      y: workArea.y + Math.round((workArea.height - height) / 2),
    };
  }

  loadState() {
    const state = { ...this.defaultBounds(), maximized: false, zoom: 1, ...readJson(this.stateFile, {}) };
    const visible = screen.getAllDisplays().some(({ workArea: a }) =>
      state.x >= a.x - 50 && state.y >= a.y - 50 &&
      state.x + 100 <= a.x + a.width && state.y + 100 <= a.y + a.height);
    if (!visible) Object.assign(state, this.defaultBounds());
    state.zoom = Math.min(2, Math.max(0.5, Number(state.zoom) || 1));
    return state;
  }

  writeState() {
    const w = this.win;
    if (!w || w.isDestroyed() || this.messenger) return; // Messenger-Größe nicht als Normalgröße merken
    const maximized = w.isMaximized();
    const bounds = maximized ? w.getNormalBounds() : w.getBounds();
    writeJson(this.stateFile, { ...bounds, maximized, zoom: w.webContents.getZoomFactor() });
  }

  saveState() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.writeState(), 400);
  }

  flushState() {
    clearTimeout(this.saveTimer);
    this.writeState();
  }

  // --- Fenster ------------------------------------------------------------

  create(show, url = START_URL) {
    const s = this.ctx.settings.get();
    configureSession(this.account.partition, {
      spellcheck: s.privacy.spellcheck,
      onDownload: (file) => this.ctx.onDownload(file),
    });
    const state = this.loadState();

    this.win = new BrowserWindow({
      x: state.x, y: state.y, width: state.width, height: state.height,
      minWidth: NORMAL_MIN.width, minHeight: NORMAL_MIN.height,
      show: false,
      title: this.title(),
      icon: ICON_PATH,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#000000' : '#ffffff',
      autoHideMenuBar: true,
      webPreferences: {
        partition: this.account.partition,
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInSubFrames: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        navigateOnDragDrop: false,
        safeDialogs: true,
        backgroundThrottling: false, // sonst kommen Meldungen im Hintergrund verzögert
        spellcheck: true,
      },
    });
    const win = this.win;
    const wc = win.webContents;
    if (state.maximized) win.maximize();
    win.once('ready-to-show', () => { if (show) this.show(); });

    wc.on('did-finish-load', () => wc.setZoomFactor(state.zoom));
    wc.on('zoom-changed', (_e, dir) => this.setZoom(wc.getZoomFactor() + (dir === 'in' ? 0.1 : -0.1)));
    // Nach jedem vollständigen Laden ist eingefügtes CSS weg – neu anwenden.
    wc.on('dom-ready', () => {
      this.focusCssKey = null;
      if (isInstagramUrl(wc.getURL())) wc.insertCSS(LAYOUT_CSS).catch(() => {});
      this.applyFocusMode(this.ctx.settings.get().focusMode);
    });

    wc.setWindowOpenHandler(({ url }) => {
      url = unwrapTrackingLink(url);
      if (isLoginUrl(url)) {
        // Anmelde-Popups (Facebook) als Kindfenster in derselben Sitzung öffnen.
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            parent: win, width: 600, height: 720, autoHideMenuBar: true,
            webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
          },
        };
      }
      if (isInstagramUrl(url)) this.navigate(url);
      else if (isWebUrl(url)) shell.openExternal(url);
      return { action: 'deny' };
    });

    wc.on('will-navigate', (event, url) => {
      if (protocol.isAppUrl(url)) return; // eigene Offline-Seite
      if (isInstagramUrl(url) || isLoginUrl(url)) {
        if (this.blocked(url)) { event.preventDefault(); this.navigate(START_URL); }
        return;
      }
      event.preventDefault();
      url = unwrapTrackingLink(url);
      if (isInstagramUrl(url)) this.navigate(url);
      else if (isWebUrl(url)) shell.openExternal(url);
    });
    // Instagram wechselt Seiten meist ohne Neuladen (pushState) – auch das im Fokus-Modus abfangen.
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (isMainFrame && this.blocked(url)) this.navigate(START_URL);
    });

    // Keine Verbindung: eigene Offline-Seite mit Countdown, wachsender Abstand bis 2 Minuten.
    wc.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
      if (!isMainFrame || code === -3 || protocol.isAppUrl(url)) return;
      log.warn(`${this.account.id}: Laden fehlgeschlagen (${desc}), neuer Versuch in ${this.retryDelay / 1000} s`);
      const target = isInstagramUrl(url) ? url : START_URL;
      wc.loadURL(protocol.pageUrl('offline.html', {
        target, wait: this.retryDelay / 1000, lang: this.ctx.language(),
      }));
      this.retryDelay = Math.min(this.retryDelay * 2, 120000);
    });
    wc.on('did-navigate', (_e, url, code) => {
      if (isInstagramUrl(url) && code >= 200 && code < 400) this.retryDelay = 5000;
    });

    wc.on('render-process-gone', (_e, d) => {
      log.error(`${this.account.id}: Renderer beendet (${d.reason})`);
      if (d.reason !== 'clean-exit' && !this.sleeping) setTimeout(() => this.win?.loadURL(START_URL), 2000);
    });
    wc.on('unresponsive', () => log.warn(`${this.account.id}: Seite reagiert nicht`));

    win.on('page-title-updated', (e, title) => {
      e.preventDefault(); // eigener Fenstertitel mit Kontoname
      if (this.sleeping || !isInstagramUrl(wc.getURL())) return;
      this.updateUnread(title);
      win.setTitle(this.title());
    });
    for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) win.on(ev, () => this.saveState());
    win.on('focus', () => this.ctx.onFocus(this.account));
    win.on('show', () => { this.hiddenSince = 0; });
    win.on('hide', () => { this.hiddenSince = Date.now(); });

    // Schließen = verstecken; die App lebt im Tray weiter.
    win.on('close', (event) => {
      if (!this.ctx.isQuitting() && !this.removing) {
        event.preventDefault();
        if (this.messenger) this.setMessenger(false);
        win.hide();
      }
    });

    attachContextMenu(wc, { openInternal: (u) => this.navigate(u) });
    this.registerShortcuts();
    win.loadURL(url);
  }

  title() {
    const base = this.ctx.multiAccount() ? `Tuxlens – ${this.account.name}` : 'Tuxlens';
    return this.unread > 0 ? `(${this.unread}) ${base}` : base;
  }

  rename(name) {
    this.account.name = name;
    this.win?.setTitle(this.title());
  }

  isVisible() {
    return this.win && !this.win.isDestroyed() && this.win.isVisible() && !this.win.isMinimized();
  }

  show() {
    if (this.sleeping) { this.wake(true); return; }
    const w = this.win;
    if (!w || w.isDestroyed()) return;
    if (w.isMinimized()) w.restore();
    w.show();
    w.focus();
  }

  hide() {
    this.win?.hide();
  }

  navigate(url) {
    if (this.blocked(url)) url = START_URL;
    if (this.sleeping) {
      this.lastTarget = url;
      this.wake(false);
      return;
    }
    this.win?.loadURL(url);
  }

  blocked(url) {
    return this.ctx.settings.get().focusMode && isDistractionUrl(url);
  }

  setZoom(factor) {
    const z = Math.round(Math.min(2, Math.max(0.5, factor)) * 10) / 10;
    this.win.webContents.setZoomFactor(z);
    this.saveState();
  }

  setSpellcheck(on) {
    session.fromPartition(this.account.partition).setSpellCheckerEnabled(on);
  }

  // --- Schlafmodus und Speicher ------------------------------------------

  // Fenster samt Seitenprozess schließen, Speicher freigeben. Die Sitzung (Login) bleibt erhalten.
  sleep() {
    const w = this.win;
    if (this.sleeping || !w || w.isDestroyed() || w.isVisible()) return;
    this.flushState();
    this.lastTarget = isInstagramUrl(w.webContents.getURL()) ? w.webContents.getURL() : START_URL;
    this.sleeping = true;
    this.removing = true;
    w.destroy();
    this.win = null;
    this.removing = false;
    this.focusCssKey = null;
    log.info(`${this.account.id}: schläft`);
  }

  // Fenster neu erzeugen und die zuletzt offene Seite laden.
  wake(show = false) {
    if (!this.sleeping) return;
    this.sleeping = false;
    this.create(show, this.lastTarget || START_URL);
    log.info(`${this.account.id}: aufgeweckt`);
  }

  // Kurz aufwachen, Zähler lesen lassen, danach wieder schlafen.
  peek(ms = 45000) {
    if (!this.sleeping) return;
    this.wake();
    this.peekUntil = Date.now() + ms;
    clearTimeout(this.peekTimer);
    this.peekTimer = setTimeout(() => {
      if (!this.isVisible() && this.ctx.shouldSleep(this)) this.sleep();
    }, ms);
  }

  async memoryKB() {
    if (!this.win || this.win.isDestroyed()) return 0;
    const pid = this.win.webContents.getOSProcessId();
    if (!pid) return 0;
    const m = app.getAppMetrics().find((p) => p.pid === pid);
    return m?.memory?.workingSetSize || 0;
  }

  // Instagram wächst über Tage im Speicher. Nur im Hintergrund neu laden, nie während du es nutzt.
  async checkMemory() {
    if (this.sleeping || !this.win || this.isVisible()) return;
    const kb = await this.memoryKB();
    if (kb > MEMORY_LIMIT_KB) {
      log.info(`${this.account.id}: ${Math.round(kb / 1024)} MB Speicher, lade im Hintergrund neu`);
      this.win.webContents.reload();
    }
  }

  // --- Modi ---------------------------------------------------------------

  async applyFocusMode(on) {
    const wc = this.win?.webContents;
    if (!wc || wc.isDestroyed() || !isInstagramUrl(wc.getURL())) return;
    if (on && !this.focusCssKey) {
      this.focusCssKey = await wc.insertCSS(FOCUS_CSS).catch(() => null);
      if (this.blocked(wc.getURL())) this.navigate(START_URL);
    } else if (!on && this.focusCssKey) {
      await wc.removeInsertedCSS(this.focusCssKey).catch(() => {});
      this.focusCssKey = null;
    }
  }

  setMessenger(on) {
    const w = this.win;
    if (!w || w.isDestroyed() || on === this.messenger) return;
    if (on) {
      this.flushState();
      this.wasMaximized = w.isMaximized();
      this.normalBounds = this.wasMaximized ? w.getNormalBounds() : w.getBounds();
      this.messenger = true;
      if (this.wasMaximized) w.unmaximize();
      w.setMinimumSize(MESSENGER_MIN.width, MESSENGER_MIN.height);
      // Schmal am rechten Bildschirmrand, wie ein Chat-Fenster.
      const { workArea: a } = screen.getDisplayMatching(this.normalBounds);
      const width = 420, height = Math.min(760, a.height - 40);
      w.setBounds({ x: a.x + a.width - width - 20, y: a.y + a.height - height - 20, width, height });
      w.setAlwaysOnTop(this.ctx.settings.get().messenger.alwaysOnTop);
      this.navigate(INBOX_URL);
      this.show();
    } else {
      this.messenger = false;
      w.setAlwaysOnTop(false);
      w.setMinimumSize(NORMAL_MIN.width, NORMAL_MIN.height);
      if (this.normalBounds) w.setBounds(this.normalBounds);
      if (this.wasMaximized) w.maximize();
      this.saveState();
    }
    this.ctx.onModeChange?.(this);
  }

  applyAlwaysOnTop() {
    if (this.messenger) this.win?.setAlwaysOnTop(this.ctx.settings.get().messenger.alwaysOnTop);
  }

  // --- Tastenkürzel im Fenster -------------------------------------------

  registerShortcuts() {
    const routes = { '1': START_URL, '2': INBOX_URL, '3': EXPLORE_URL, '4': PROFILE_URL };
    this.win.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || !input.control || input.alt || input.meta) return;
      const key = input.key.toLowerCase();
      const wc = this.win.webContents;
      let handled = true;
      if (routes[key]) this.navigate(routes[key]);
      else if (key === 'r') wc.reload();
      else if (key === 'q') this.ctx.quit();
      else if (key === '+' || key === '=') this.setZoom(wc.getZoomFactor() + 0.1);
      else if (key === '-') this.setZoom(wc.getZoomFactor() - 0.1);
      else if (key === '0') this.setZoom(1);
      else if (key === 'm') this.setMessenger(!this.messenger);
      else if (key === ',') this.ctx.openSettings();
      else if (key === 'i' && input.shift) {
        // Entwicklerwerkzeuge zeigen die Sitzung – nur auf ausdrücklichen Wunsch.
        if (this.ctx.settings.get().privacy.devtools || !app.isPackaged) wc.toggleDevTools();
      } else if (key === 'h') this.ctx.about();
      else handled = false;
      if (handled) event.preventDefault();
    });
    // Entwicklerwerkzeuge auch auf anderem Weg nur, wenn erlaubt.
    this.win.webContents.on('devtools-opened', () => {
      if (app.isPackaged && !this.ctx.settings.get().privacy.devtools) this.win.webContents.closeDevTools();
    });
  }

  // --- Ungelesen-Zähler ---------------------------------------------------

  updateUnread(pageTitle) {
    // Instagram schreibt ungelesene Meldungen als "(3) Instagram" in den Titel.
    const m = /^\((\d+)\)/.exec(pageTitle || '');
    const count = m ? Number(m[1]) : 0;
    const increased = count > this.unread;
    this.unread = count;
    this.ctx.onUnread(this.account, count);

    // Rückfall: Zähler gestiegen, aber Instagram hat selbst keine Meldung geschickt
    // (Electron unterstützt kein Web-Push) → allgemeine Meldung.
    if (increased && !this.win.isFocused()) {
      setTimeout(() => {
        if (Date.now() - this.lastPageNotification > 5000 && this.unread >= count) {
          this.ctx.fallbackNotification(this, count);
        }
      }, 3000);
    }
  }

  destroy() {
    this.removing = true;
    clearTimeout(this.saveTimer);
    clearTimeout(this.peekTimer);
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }
}

module.exports = { AccountWindow };
