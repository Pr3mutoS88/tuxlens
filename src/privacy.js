// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Datenschutz und Schutz der Anmeldedaten.
//
// Grundsätze:
// - Anmeldedaten (Cookies) liegen nur lokal, verschlüsselt über den Schlüsselbund des Systems
//   (Electron-Fuse EnableCookieEncryption, gesetzt beim Paketbau).
// - Der Datenordner ist nur für den eigenen Benutzer lesbar (0700).
// - Keine Fernsteuerungs-/Debug-Zugänge im installierten Paket.
// - Gelöschte Konten und „Alle Daten löschen“ entfernen die Dateien wirklich von der Platte.

const { app, safeStorage, session, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const log = require('./logger');
const { t } = require('./i18n');

const WIPE_FLAG = () => path.join(app.getPath('userData'), '.wipe-pending');
const PENDING_FILE = () => path.join(app.getPath('userData'), '.pending-deletes.json');

// Datenordner nur für den eigenen Benutzer (vor app.ready aufrufen).
function lockDownDataDir() {
  const dir = app.getPath('userData');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(dir, 0o700); } catch (err) { log.warn('chmod userData fehlgeschlagen', err); }
}

// Fernsteuerungs-Parameter würden anderen Programmen Zugriff auf die Sitzung geben.
// Im installierten Paket deshalb hart ablehnen (in der Entwicklung erlaubt).
const DEBUG_SWITCHES = ['remote-debugging-port', 'remote-debugging-pipe', 'remote-debugging-address', 'inspect', 'inspect-brk', 'remote-allow-origins'];
function refuseDebugSwitches() {
  if (!app.isPackaged) return false;
  const found = DEBUG_SWITCHES.filter((s) => app.commandLine.hasSwitch(s));
  if (!found.length) return false;
  log.warn('Start mit Debug-Parametern abgelehnt:', found.join(', '));
  return true;
}

function showDebugRefusal() {
  dialog.showMessageBoxSync({
    type: 'error', title: t('dlg.debugTitle'), message: t('dlg.debugMsg'), detail: t('dlg.debugDetail'), buttons: ['OK'],
  });
}

// Welcher Schlüsselbund verschlüsselt? 'basic_text' = kein echter Schlüsselbund (schwacher Schutz).
// Einmal beim Start ermitteln (asynchron), danach aus dem Zwischenspeicher.
let encStatus = { available: false, backend: 'unknown', strong: false };
async function detectEncryption() {
  let available = false;
  try {
    // Ist der Schlüsselbund gesperrt, fragt das System nach dem Passwort – die App wartet höchstens 8 s.
    const check = typeof safeStorage.isAsyncEncryptionAvailable === 'function'
      ? safeStorage.isAsyncEncryptionAvailable()
      : Promise.resolve(safeStorage.isEncryptionAvailable());
    available = await Promise.race([check, new Promise((r) => setTimeout(() => r(false), 8000))]);
  } catch { /* nicht verfügbar */ }
  let backend = 'unknown';
  try {
    if (typeof safeStorage.getSelectedStorageBackend === 'function') backend = safeStorage.getSelectedStorageBackend();
  } catch { /* älteres Electron */ }
  encStatus = { available, backend, strong: available && backend !== 'basic_text' && backend !== 'unknown' };
  return encStatus;
}
const encryptionStatus = () => ({ ...encStatus });

// Cookies aus Versionen vor 1.0 liegen unverschlüsselt vor. Einmal neu schreiben → verschlüsselt.
async function migrateCookies(partition) {
  const ses = session.fromPartition(partition);
  const cookies = await ses.cookies.get({});
  let n = 0;
  for (const c of cookies) {
    const host = c.domain.replace(/^\./, '');
    const details = {
      url: `${c.secure ? 'https' : 'http'}://${host}${c.path || '/'}`,
      name: c.name,
      value: c.value,
      path: c.path,
      secure: c.secure,
      httpOnly: c.httpOnly,
      sameSite: c.sameSite,
    };
    if (!c.hostOnly) details.domain = c.domain;
    if (!c.session && c.expirationDate) details.expirationDate = c.expirationDate;
    try {
      await ses.cookies.set(details);
      n++;
    } catch (err) {
      log.warn('Cookie konnte nicht neu geschrieben werden:', c.name, err.message);
    }
  }
  await ses.cookies.flushStore();
  log.info(`Cookie-Verschlüsselung: ${n} von ${cookies.length} Cookies neu geschrieben (${partition}).`);
  return n;
}

// --- Löschen ---------------------------------------------------------------

function partitionDir(partition) {
  return path.join(app.getPath('userData'), 'Partitions', partition.replace(/^persist:/, ''));
}

// Ordner einer gelöschten Sitzung beim nächsten Start entfernen (solange sie läuft, ist er gesperrt).
function scheduleDelete(dir) {
  let list = [];
  try { list = JSON.parse(fs.readFileSync(PENDING_FILE(), 'utf8')); } catch { /* leer */ }
  if (!list.includes(dir)) list.push(dir);
  fs.writeFileSync(PENDING_FILE(), JSON.stringify(list), { mode: 0o600 });
}

// Vor app.ready: ausstehende Löschungen erledigen, ggf. kompletten Datenordner leeren.
function runPendingDeletes() {
  const userData = app.getPath('userData');
  if (fs.existsSync(WIPE_FLAG())) {
    for (const name of fs.readdirSync(userData)) {
      if (name.startsWith('Singleton')) continue; // Sperrdateien der laufenden Instanz
      fs.rmSync(path.join(userData, name), { recursive: true, force: true });
    }
    log.info('Alle lokalen Daten wurden gelöscht.');
    return;
  }
  let list = [];
  try { list = JSON.parse(fs.readFileSync(PENDING_FILE(), 'utf8')); } catch { return; }
  const base = path.join(userData, 'Partitions') + path.sep;
  for (const dir of list) {
    if (dir.startsWith(base)) fs.rmSync(dir, { recursive: true, force: true }); // nur Sitzungsordner
  }
  fs.rmSync(PENDING_FILE(), { force: true });
  log.info(`${list.length} Sitzungsordner entfernt.`);
}

async function clearSession(partition) {
  const ses = session.fromPartition(partition);
  await ses.clearStorageData().catch(() => {});
  await ses.clearCache().catch(() => {});
  await ses.clearAuthCache().catch(() => {});
  await ses.clearCodeCaches({}).catch(() => {});
  scheduleDelete(partitionDir(partition));
}

// Alles löschen: Sitzungen sofort leeren, Dateien beim Neustart entfernen.
async function wipeEverything(partitions) {
  for (const p of partitions) await clearSession(p);
  await session.defaultSession.clearStorageData().catch(() => {});
  fs.writeFileSync(WIPE_FLAG(), '1', { mode: 0o600 });
  log.info('Löschen aller Daten angefordert, Neustart.');
  app.relaunch();
  app.exit(0);
}

module.exports = {
  lockDownDataDir, refuseDebugSwitches, showDebugRefusal, detectEncryption, encryptionStatus, migrateCookies,
  clearSession, wipeEverything, runPendingDeletes, partitionDir,
};
