// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Übernahme von InstaDesk (früherer Name) nach Tuxlens – ohne erneute Anmeldung.
//
// Hintergrund: Die Anmelde-Cookies sind mit einem Schlüssel aus dem Schlüsselbund verschlüsselt.
// Electron legt diesen Eintrag unter dem App-Namen ab, der beim Start gilt („InstaDesk Safe Storage“).
// Damit bestehende Anmeldungen lesbar bleiben, startet eine übernommene Installation intern weiter
// mit dem alten Schlüsselbund-Namen. Neuinstallationen verwenden „Tuxlens“.
//
// Muss vor app.ready und vor requestSingleInstanceLock aufgerufen werden.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const NAME = 'Tuxlens';
const LEGACY_NAME = 'InstaDesk';
const KEYRING_FILE = '.keyring-name';

// Läuft InstaDesk noch? Chromium hinterlegt „Rechnername-PID“ in der Sperrdatei.
function legacyRunning(dir) {
  try {
    const target = fs.readlinkSync(path.join(dir, 'SingletonLock'));
    const m = /^(.*)-(\d+)$/.exec(target);
    if (!m || m[1] !== os.hostname()) return false;
    process.kill(Number(m[2]), 0); // wirft, wenn der Prozess nicht existiert
    return true;
  } catch {
    return false;
  }
}

function prepare(app) {
  const appData = app.getPath('appData');
  const dir = path.join(appData, NAME);
  const legacyDir = path.join(appData, LEGACY_NAME);
  const result = { migrated: false, legacyRunning: false, dir };

  if (!fs.existsSync(dir) && fs.existsSync(legacyDir)) {
    if (legacyRunning(legacyDir)) {
      // Hinweis nach app.ready, dann beenden. Bis dahin einen Wegwerf-Ordner nutzen,
      // damit ~/.config/Tuxlens nicht angelegt wird und die Übernahme beim nächsten Start klappt.
      result.legacyRunning = true;
      result.tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tuxlens-wait-'));
      app.setName(NAME);
      app.setPath('userData', result.tempDir);
      return result;
    } else {
      fs.renameSync(legacyDir, dir); // gleicher Datenträger: atomar, keine Kopie der Anmeldedaten
      fs.writeFileSync(path.join(dir, KEYRING_FILE), LEGACY_NAME, { mode: 0o600 });
      result.migrated = true;
    }
  }

  let keyringName = NAME;
  try {
    const stored = fs.readFileSync(path.join(dir, KEYRING_FILE), 'utf8').trim();
    if (/^[A-Za-z0-9 ._-]{1,40}$/.test(stored)) keyringName = stored;
  } catch { /* Neuinstallation */ }

  app.setName(keyringName);          // bestimmt den Schlüsselbund-Eintrag
  app.setPath('userData', dir);      // Datenordner immer ~/.config/Tuxlens
  app.commandLine.appendSwitch('class', NAME); // Fensterklasse für Panel und Starter
  result.keyringName = keyringName;
  return result;
}

// Nach app.ready: sichtbarer Name überall „Tuxlens“ (Benachrichtigungen, Dialoge).
function finish(app) {
  app.setName(NAME);
}

// Alten Autostart-Eintrag von InstaDesk entfernen; true, wenn es einen gab.
function takeOverAutostart(app) {
  const old = path.join(app.getPath('appData'), 'autostart', 'io.github.instadesk.InstaDesk.desktop');
  if (!fs.existsSync(old)) return false;
  fs.rmSync(old, { force: true });
  return true;
}

module.exports = { prepare, finish, takeOverAutostart, NAME, LEGACY_NAME };
