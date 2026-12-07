// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Internes Protokoll tuxlens://app/… für eigene Seiten (Einstellungen, Willkommen, Offline).
// Ersetzt file://, damit Electrons erweiterte Dateirechte abgeschaltet bleiben können.
// Ausgeliefert werden nur Dateien aus src/ui und assets – keine anderen Pfade.

const { protocol, net } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ASSET_DIR } = require('./util');

const SCHEME = 'tuxlens';
const UI_DIR = path.join(__dirname, 'ui');

// Muss vor app.ready aufgerufen werden.
function registerScheme() {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);
}

function resolve(urlString) {
  const url = new URL(urlString);
  if (url.host !== 'app') return null;
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const [base, sub] = rel.startsWith('assets/') ? [ASSET_DIR, rel.slice(7)] : [UI_DIR, rel];
  const full = path.resolve(base, sub);
  // Kein Ausbruch aus dem erlaubten Ordner (../ usw.)
  if (full !== base && !full.startsWith(base + path.sep)) return null;
  return full;
}

const handled = new WeakSet();
function handle(ses) {
  if (handled.has(ses)) return;
  handled.add(ses);
  ses.protocol.handle(SCHEME, (req) => {
    const file = resolve(req.url);
    if (!file) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

const pageUrl = (name, params) => {
  const u = new URL(`${SCHEME}://app/${name}`);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, String(v));
  return u.toString();
};

const isAppUrl = (url) => String(url || '').startsWith(`${SCHEME}://app/`);

module.exports = { registerScheme, handle, pageUrl, isAppUrl, resolve, SCHEME };
