// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Update-Hinweis: fragt die neueste Version eines GitHub-Repositorys ab (kein automatisches Installieren).

const { net, app } = require('electron');
const { compareVersions } = require('./util');

const DAY = 24 * 60 * 60 * 1000;

// Ergebnis: { status: 'none'|'available'|'disabled'|'error', version?, url?, message? }
async function checkForUpdate(repo, current = app.getVersion()) {
  if (!repo) return { status: 'disabled', message: 'Kein Repository eingetragen.' };
  try {
    const res = await net.fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Tuxlens/${current}` },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404) return { status: 'error', message: 'Repository oder Release nicht gefunden.' };
    if (!res.ok) return { status: 'error', message: `GitHub antwortet mit ${res.status}.` };
    const data = await res.json();
    const version = String(data.tag_name || '').replace(/^v/i, '');
    const url = /^https:\/\/github\.com\//.test(data.html_url) ? data.html_url : `https://github.com/${repo}/releases`;
    if (version && compareVersions(version, current) > 0) {
      return { status: 'available', version, url };
    }
    return { status: 'none', version: current };
  } catch (err) {
    return { status: 'error', message: err.name === 'TimeoutError' ? 'Zeitüberschreitung.' : err.message };
  }
}

module.exports = { checkForUpdate, DAY };
