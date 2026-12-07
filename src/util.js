// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Gemeinsame Konstanten und Hilfsfunktionen.

const path = require('node:path');
const fs = require('node:fs');

const APP_ID = 'io.github.tuxlens.Tuxlens';
const COPYRIGHT = 'Copyright © 2026 Maximilian Baumbach';
const START_URL = 'https://www.instagram.com/';
const INBOX_URL = 'https://www.instagram.com/direct/inbox/';
const EXPLORE_URL = 'https://www.instagram.com/explore/';
const PROFILE_URL = 'https://www.instagram.com/accounts/edit/';

// Assets liegen im Paket entpackt neben app.asar, damit fremde Prozesse
// (Benachrichtigungsdienst, Tray) die Bilder lesen können.
const ASSET_DIR = path.join(__dirname, '..', 'assets').replace('app.asar', 'app.asar.unpacked');
const ICON_PATH = path.join(ASSET_DIR, 'icon.png');
const asset = (name) => path.join(ASSET_DIR, name);

function hostMatches(url, domains) {
  try {
    const { hostname, protocol } = new URL(url);
    if (protocol !== 'https:') return false;
    return domains.some((d) => hostname === d || hostname.endsWith('.' + d));
  } catch {
    return false;
  }
}
const isInstagramUrl = (url) => hostMatches(url, ['instagram.com']);
// Anmeldung über Facebook / Meta-Konten-Center muss im App-Fenster bleiben.
const isLoginUrl = (url) => hostMatches(url, ['facebook.com', 'accountscenter.meta.com', 'meta.com']);
const isIconHost = (url) => hostMatches(url, ['cdninstagram.com', 'fbcdn.net', 'instagram.com']);
const isWebUrl = (url) => /^https?:\/\//i.test(String(url || ''));

// Bereiche, die der Fokus-Modus sperrt.
const isDistractionUrl = (url) => {
  if (!isInstagramUrl(url)) return false;
  const p = new URL(url).pathname;
  return p.startsWith('/reels') || p.startsWith('/explore');
};

// Electron- und App-Kennung aus dem User-Agent entfernen.
const chromeUserAgent = (ua) => ua.replace(/\s(Electron|Tuxlens|tuxlens|InstaDesk|instadesk)\/\S+/g, '');

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, data, mode = 0o600) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode });
    fs.renameSync(tmp, file); // atomar: keine halb geschriebene Datei bei Absturz
  } catch (err) {
    console.error('[Tuxlens] Speichern fehlgeschlagen:', file, err.message);
  }
}

// "HH:MM" → Minuten seit Mitternacht, ungültig → null
function parseClock(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

// Liegt `date` im Zeitfenster from–to? Fenster über Mitternacht (22:00–07:00) werden unterstützt.
function inTimeWindow(from, to, date = new Date()) {
  const a = parseClock(from), b = parseClock(to);
  if (a === null || b === null || a === b) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  return a < b ? now >= a && now < b : now >= a || now < b;
}

// Versionen wie "0.3.0" oder "v1.2.10" vergleichen: >0 wenn a neuer ist.
function compareVersions(a, b) {
  const pa = String(a).replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

// Instagram leitet externe Links über l.instagram.com/?u=<Ziel>&e=<Tracking> um.
// Das Ziel direkt öffnen, damit Instagram nicht mitprotokolliert, welche Links du öffnest.
function unwrapTrackingLink(url) {
  try {
    const u = new URL(url);
    if ((u.hostname === 'l.instagram.com' || u.hostname === 'l.facebook.com') && u.searchParams.get('u')) {
      const target = u.searchParams.get('u');
      if (isWebUrl(target)) return target;
    }
  } catch { /* keine gültige URL */ }
  return url;
}

// Text für Protokolle entschärfen: keine Abfrageparameter (können Tokens enthalten), keine Cookie-Werte.
function redact(text) {
  return String(text)
    .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, '$1?…')
    .replace(/\b(sessionid|csrftoken|ds_user_id|rur|mid|ig_did|token|access_token|password|passwort)=[^;\s&"']+/gi, '$1=***')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '***@***');
}

module.exports = {
  unwrapTrackingLink, redact,
  APP_ID, COPYRIGHT, START_URL, INBOX_URL, EXPLORE_URL, PROFILE_URL,
  ASSET_DIR, ICON_PATH, asset,
  hostMatches, isInstagramUrl, isLoginUrl, isIconHost, isWebUrl, isDistractionUrl,
  chromeUserAgent, readJson, writeJson, parseClock, inTimeWindow, compareVersions,
};
