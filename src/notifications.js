// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Zeigt Instagram-Meldungen als Systembenachrichtigung – gefiltert nach Typ, Pause und Ruhezeiten.

const { Notification, session, app } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { ICON_PATH, isIconHost, inTimeWindow } = require('./util');
const { t } = require('./i18n');

// Schutz vor Meldungsfluten: höchstens 8 Meldungen pro Konto in 10 Sekunden.
const BURST = { max: 8, windowMs: 10000 };

// Typ anhand des Textes erraten. Instagram liefert keinen Typ mit, daher Stichwörter (DE + EN).
const PATTERNS = [
  ['like', /gefällt|gefallen|liked|likes your|reacted|reagiert/i],
  ['comment', /kommentar|kommentiert|commented|comment|erwähnt|mentioned|markiert|tagged|replied|geantwortet/i],
  ['follow', /folgt dir|folgen|followed you|started following|follow request|anfrage/i],
  ['dm', /nachricht|message|sent you|hat dir|hat ein|sent a|direct|chat|schreibt/i],
];

function classify({ title = '', body = '', tag = '' }) {
  const text = `${title} ${body} ${tag}`;
  for (const [type, re] of PATTERNS) if (re.test(text)) return type;
  // Direktnachrichten kommen als „Absendername: Nachrichtentext“ ohne Stichwort.
  // Nur Meldungen mit allgemeinem Titel („Instagram“) bleiben „sonstige“.
  return /^\s*(instagram)?\s*$/i.test(title) ? 'other' : 'dm';
}

class Notifier {
  constructor(settings) {
    this.settings = settings;
    this.active = new Map(); // id → { notification, tag } – verhindert Garbage Collection
    this.recent = new Map(); // account.id → Zeitstempel der letzten Meldungen
  }

  throttled(accountId) {
    const now = Date.now();
    const list = (this.recent.get(accountId) || []).filter((ts) => now - ts < BURST.windowMs);
    if (list.length >= BURST.max) return true;
    list.push(now);
    this.recent.set(accountId, list);
    return false;
  }

  isPaused() {
    return this.settings.get().pauseUntil > Date.now();
  }

  isQuiet() {
    const { dnd } = this.settings.get();
    return dnd.enabled && inTimeWindow(dnd.from, dnd.to);
  }

  // Darf eine Meldung dieses Typs gerade erscheinen?
  allowed(type) {
    const { notify } = this.settings.get();
    if (this.isPaused() || this.isQuiet()) return false;
    if (type === 'fallback') return notify.fallback;
    return notify[type] !== false;
  }

  // Profilbilder lokal zwischenspeichern: der Benachrichtigungsdienst kann keine URLs laden.
  get cacheDir() {
    return path.join(app.getPath('userData'), 'notification-icons');
  }

  async iconFor(url, partition) {
    if (!url || !isIconHost(url)) return ICON_PATH;
    const file = path.join(this.cacheDir, crypto.createHash('sha1').update(url).digest('hex') + '.img');
    if (fs.existsSync(file)) return file;
    try {
      const res = await session.fromPartition(partition).fetch(url, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return ICON_PATH;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 2 * 1024 * 1024) return ICON_PATH;
      fs.mkdirSync(this.cacheDir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(file, buf, { mode: 0o600 });
      return file;
    } catch {
      return ICON_PATH;
    }
  }

  clearCache() {
    fs.rmSync(this.cacheDir, { recursive: true, force: true });
  }

  pruneCache() {
    try {
      const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
      for (const name of fs.readdirSync(this.cacheDir)) {
        const f = path.join(this.cacheDir, name);
        if (fs.statSync(f).mtimeMs < weekAgo) fs.rmSync(f, { force: true });
      }
    } catch { /* Ordner existiert noch nicht */ }
  }

  // payload: { id, title, body, icon, tag, silent }, account: { name, partition }, onClick: () => void
  async fromPage(payload, account, multiAccount, onClick) {
    const type = classify(payload);
    if (!this.allowed(type) || this.throttled(account.id)) return false;
    const { notify } = this.settings.get();
    const iconFile = await this.iconFor(payload.icon, account.partition);
    // Ohne Vorschau auch den Absender verbergen (z. B. auf dem Sperrbildschirm).
    let title = notify.preview ? String(payload.title || 'Instagram') : 'Instagram';
    if (multiAccount) title = `${title} · ${account.name}`;
    this.show({
      id: `${account.id}:${payload.id}`,
      title,
      body: notify.preview ? payload.body : t(type === 'dm' ? 'notify.newMessage' : 'notify.newActivity'),
      tag: payload.tag ? `${account.id}:${payload.tag}` : '',
      silent: payload.silent || !notify.sound,
      icon: iconFile,
      onClick,
    });
    return true;
  }

  fallback(account, count, multiAccount, onClick) {
    if (!this.allowed('fallback')) return;
    const { notify } = this.settings.get();
    this.show({
      id: `${account.id}:fallback`,
      title: multiAccount ? `Instagram · ${account.name}` : 'Instagram',
      body: count === 1 ? t('notify.activityOne') : t('notify.activityMany', { n: count }),
      tag: `${account.id}:unread`,
      silent: !notify.sound,
      icon: ICON_PATH,
      onClick,
    });
  }

  // Einfache Info-Meldung der App selbst (Updates, Downloads) – ignoriert Filter, nicht Pause/Ruhezeit.
  info(title, body, onClick, { always = false } = {}) {
    if (!always && (this.isPaused() || this.isQuiet())) return;
    this.show({ id: `info:${Date.now()}`, title, body, tag: 'tuxlens-info', silent: true, icon: ICON_PATH, onClick });
  }

  show({ id, title, body, tag, silent, icon, onClick }) {
    if (!Notification.isSupported()) return;
    // Gleiche tag-Werte ersetzen ältere Meldungen (wie im Browser).
    for (const [key, entry] of this.active) {
      if ((tag && entry.tag === tag) || key === id) {
        entry.notification.close();
        this.active.delete(key);
      }
    }
    const notification = new Notification({
      title: String(title).slice(0, 200),
      body: String(body || '').slice(0, 500),
      icon: icon || ICON_PATH,
      silent: Boolean(silent),
    });
    if (onClick) notification.on('click', onClick);
    notification.on('close', () => this.active.delete(id));
    this.active.set(id, { notification, tag });
    if (this.active.size > 30) this.active.delete(this.active.keys().next().value);
    notification.show();
  }

  close(id) {
    this.active.get(id)?.notification.close();
    this.active.delete(id);
  }
}

module.exports = { Notifier, classify };
