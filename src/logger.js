// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Protokolldatei für die Fehlersuche. Datenschutz: Es werden nur technische Ereignisse
// geschrieben – niemals Nachrichteninhalte, Cookies oder vollständige URLs (siehe redact()).
// Die Datei ist nur für dich lesbar (0600) und wird bei 1 MB rotiert.

const fs = require('node:fs');
const path = require('node:path');
const { redact } = require('./util');

const MAX_BYTES = 1024 * 1024;
let file = null;

function init(userData) {
  const dir = path.join(userData, 'logs');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(dir, 0o700); } catch { /* egal */ }
  file = path.join(dir, 'tuxlens.log');
}

function rotate() {
  try {
    if (fs.statSync(file).size > MAX_BYTES) fs.renameSync(file, file + '.1');
  } catch { /* Datei existiert noch nicht */ }
}

function write(level, ...parts) {
  const msg = redact(parts.map((p) => (p instanceof Error ? `${p.name}: ${p.message}` : String(p))).join(' '));
  const line = `${new Date().toISOString()} ${level.padEnd(5)} ${msg}\n`;
  if (level === 'ERROR' || level === 'WARN') process.stderr.write('[Tuxlens] ' + line);
  if (!file) return;
  try {
    rotate();
    fs.appendFileSync(file, line, { mode: 0o600 });
  } catch { /* Protokollieren darf die App nie stören */ }
}

function tail(lines = 60) {
  try {
    return fs.readFileSync(file, 'utf8').trimEnd().split('\n').slice(-lines).join('\n');
  } catch {
    return '';
  }
}

module.exports = {
  init,
  tail,
  get dir() { return file ? path.dirname(file) : null; },
  info: (...a) => write('INFO', ...a),
  warn: (...a) => write('WARN', ...a),
  error: (...a) => write('ERROR', ...a),
};
