// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Einstellungsspeicher: eine JSON-Datei im userData-Ordner, mit Standardwerten und Änderungs-Events.

const { EventEmitter } = require('node:events');
const path = require('node:path');
const { readJson, writeJson, parseClock } = require('./util');

const DEFAULTS = Object.freeze({
  accounts: [{ id: 'main', name: 'Konto 1', partition: 'persist:instagram' }],
  activeAccount: 'main',
  notify: {
    dm: true,        // Direktnachrichten
    like: true,      // „gefällt dir“
    comment: true,   // Kommentare und Erwähnungen
    follow: true,    // neue Follower, Anfragen
    other: true,     // alles, was sich nicht zuordnen lässt
    fallback: true,  // Sammelmeldung „n neue Aktivitäten“, wenn Instagram selbst nichts schickt
    sound: true,
    preview: true,   // Nachrichtentext anzeigen (aus = nur „Neue Nachricht“)
  },
  dnd: { enabled: false, from: '22:00', to: '07:00' },
  pauseUntil: 0,
  theme: 'system', // system | light | dark
  hotkey: { enabled: true, accelerator: 'Super+I' },
  focusMode: false,
  messenger: { alwaysOnTop: false, lastOn: false },
  language: 'auto', // auto | de | en
  privacy: { devtools: false, spellcheck: true },
  sleepInactive: false,
  firstRunDone: false,
  cookiesEncrypted: false, // einmalige Neuverschlüsselung alter Cookies erledigt
  updates: { enabled: true, repo: 'Pr3mutoS88/tuxlens', lastCheck: 0, ignoredVersion: '' },
});

const clone = (o) => JSON.parse(JSON.stringify(o));

// Gespeicherte Werte mit den Standardwerten zusammenführen und auf gültige Typen prüfen.
function sanitize(raw) {
  const s = clone(DEFAULTS);
  if (!raw || typeof raw !== 'object') return s;

  if (Array.isArray(raw.accounts) && raw.accounts.length) {
    const seen = new Set();
    s.accounts = raw.accounts
      .filter((a) => a && /^[a-z0-9-]{1,40}$/.test(a.id) && !seen.has(a.id) && seen.add(a.id))
      .map((a) => ({
        id: a.id,
        name: String(a.name || 'Konto').slice(0, 40),
        partition: /^persist:instagram(-[a-z0-9-]+)?$/.test(a.partition) ? a.partition : `persist:instagram-${a.id}`,
      }));
    if (!s.accounts.length) s.accounts = clone(DEFAULTS.accounts);
  }
  s.activeAccount = s.accounts.some((a) => a.id === raw.activeAccount) ? raw.activeAccount : s.accounts[0].id;

  for (const k of Object.keys(s.notify)) {
    if (typeof raw.notify?.[k] === 'boolean') s.notify[k] = raw.notify[k];
  }
  if (raw.dnd) {
    s.dnd.enabled = Boolean(raw.dnd.enabled);
    if (parseClock(raw.dnd.from) !== null) s.dnd.from = raw.dnd.from;
    if (parseClock(raw.dnd.to) !== null) s.dnd.to = raw.dnd.to;
  }
  s.pauseUntil = Number(raw.pauseUntil) > Date.now() ? Number(raw.pauseUntil) : 0;
  if (['system', 'light', 'dark'].includes(raw.theme)) s.theme = raw.theme;
  if (raw.hotkey) {
    s.hotkey.enabled = Boolean(raw.hotkey.enabled);
    if (typeof raw.hotkey.accelerator === 'string' && raw.hotkey.accelerator.length < 60) {
      s.hotkey.accelerator = raw.hotkey.accelerator.trim();
    }
  }
  s.focusMode = Boolean(raw.focusMode);
  s.messenger.alwaysOnTop = Boolean(raw.messenger?.alwaysOnTop);
  s.messenger.lastOn = Boolean(raw.messenger?.lastOn);
  if (['auto', 'de', 'en'].includes(raw.language)) s.language = raw.language;
  if (raw.privacy) {
    s.privacy.devtools = Boolean(raw.privacy.devtools);
    s.privacy.spellcheck = raw.privacy.spellcheck !== false;
  }
  s.sleepInactive = Boolean(raw.sleepInactive);
  s.firstRunDone = Boolean(raw.firstRunDone);
  s.cookiesEncrypted = Boolean(raw.cookiesEncrypted);
  if (raw.updates) {
    s.updates.enabled = raw.updates.enabled !== false;
    if (/^[\w.-]+\/[\w.-]+$/.test(raw.updates.repo || '')) s.updates.repo = raw.updates.repo;
    s.updates.lastCheck = Number(raw.updates.lastCheck) || 0;
    s.updates.ignoredVersion = String(raw.updates.ignoredVersion || '').slice(0, 30);
  }
  return s;
}

class Settings extends EventEmitter {
  constructor(dir) {
    super();
    this.file = path.join(dir, 'settings.json');
    this.data = sanitize(readJson(this.file, null));
  }

  get() {
    return clone(this.data);
  }

  // Für „Zurücksetzen“: Standardwerte, aber Konten und interne Merker behalten.
  reset() {
    const keep = { accounts: this.data.accounts, activeAccount: this.data.activeAccount, firstRunDone: true, cookiesEncrypted: this.data.cookiesEncrypted };
    return this.set({ ...clone(DEFAULTS), ...keep });
  }

  // Export ohne Konten-Sitzungen (Kontonamen ja, Anmeldedaten gibt es hier ohnehin nicht).
  exportable() {
    const { pauseUntil, firstRunDone, cookiesEncrypted, ...rest } = this.get();
    rest.updates = { ...rest.updates, lastCheck: 0 };
    return { app: 'Tuxlens', format: 1, settings: rest };
  }

  // Import: nur Einstellungen übernehmen, Konten bleiben, wie sie sind (Sitzungen sind nicht übertragbar).
  importFrom(obj) {
    if (!obj || !['Tuxlens', 'InstaDesk'].includes(obj.app) || typeof obj.settings !== 'object') throw new Error('invalid');
    const { accounts, activeAccount, cookiesEncrypted, firstRunDone, ...rest } = obj.settings;
    return this.set(rest);
  }

  // Teiländerung übernehmen, z. B. set({ notify: { like: false } }); Objekte werden zusammengeführt.
  set(patch) {
    const merged = clone(this.data);
    for (const [k, v] of Object.entries(patch || {})) {
      if (v && typeof v === 'object' && !Array.isArray(v) && merged[k] && typeof merged[k] === 'object' && !Array.isArray(merged[k])) {
        merged[k] = { ...merged[k], ...v };
      } else {
        merged[k] = v;
      }
    }
    const before = this.data;
    this.data = sanitize(merged);
    writeJson(this.file, this.data, 0o600);
    this.emit('change', this.get(), before);
    return this.get();
  }
}

module.exports = { Settings, DEFAULTS, sanitize };
