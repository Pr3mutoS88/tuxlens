// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Einstellungsfenster: liest die Einstellungen, schreibt jede Änderung sofort zurück.

const api = window.tuxlens;
const $ = (sel) => document.querySelector(sel);
let S = {}; // Übersetzungen

const tr = (key, vars = {}) => (S[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const getPath = (obj, p) => p.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
function patchFor(p, value) {
  const keys = p.split('.');
  const patch = {};
  let cur = patch;
  keys.slice(0, -1).forEach((k) => { cur = cur[k] = {}; });
  cur[keys.at(-1)] = value;
  return patch;
}

function setStatus(el, text, kind) {
  el.textContent = text || '';
  el.className = kind || 'muted';
}

function flash(el, text, kind) {
  setStatus(el, text, kind);
  setTimeout(() => setStatus(el, ''), 4000);
}

const HOTKEY_TEXT = { ok: 'set.hotkeyActive', taken: 'set.hotkeyTaken', invalid: 'set.hotkeyInvalid' };

async function render(data) {
  data = data || await api.load();
  const s = data.settings;
  S = data.strings;
  document.documentElement.lang = data.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = tr(el.dataset.i18n);

  $('#version').textContent = tr('set.version', { v: data.version });
  $('#copyright').textContent = data.copyright;

  for (const el of document.querySelectorAll('[data-path]')) {
    if (el === document.activeElement && el.type === 'text') continue; // Eingabe nicht überschreiben
    const v = getPath(s, el.dataset.path);
    if (el.type === 'checkbox') el.checked = Boolean(v);
    else el.value = v ?? '';
  }
  $('#autostart').checked = data.autostart;

  const hk = data.hotkeyStatus;
  if (!s.hotkey.enabled) setStatus($('#hotkey-status'), '');
  else setStatus($('#hotkey-status'), tr(HOTKEY_TEXT[hk.code] || 'set.hotkeyInvalid'), hk.ok ? 'ok' : 'err');

  const enc = data.encryption;
  setStatus($('#encryption'), enc.strong ? tr('set.encOk', { backend: enc.backend }) : tr('set.encWeak'), enc.strong ? 'row ok' : 'row err');

  setStatus($('#pause-status'), data.pausedUntil ? tr('set.pausedUntil', { time: data.pausedUntil }) : '');

  if (data.update) {
    setStatus($('#update-status'), tr('set.updateAvail', { v: data.update.version }), 'ok');
    const link = document.createElement('button');
    link.type = 'button';
    link.textContent = tr('set.openDownload');
    link.addEventListener('click', () => api.openUpdate());
    $('#update-status').append(link);
  }

  // Kontenliste
  const list = $('#accounts');
  list.replaceChildren();
  for (const acc of data.accounts) {
    const li = document.createElement('li');
    const name = document.createElement('input');
    name.type = 'text';
    name.value = acc.name;
    name.maxLength = 40;
    name.setAttribute('aria-label', tr('set.accountName'));
    name.addEventListener('change', () => api.renameAccount(acc.id, name.value.trim() || acc.name));
    li.append(name);
    if (acc.unread) {
      const badge = document.createElement('span');
      badge.className = 'muted';
      badge.textContent = tr('set.unread', { n: acc.unread });
      li.append(badge);
    }
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'danger';
    del.textContent = tr('set.remove');
    del.disabled = data.accounts.length < 2;
    if (del.disabled) del.title = tr('set.removeLast');
    del.addEventListener('click', async () => { await api.removeAccount(acc.id); render(); });
    li.append(del);
    list.append(li);
  }
}

// Alle Felder mit data-path speichern sich selbst.
for (const el of document.querySelectorAll('[data-path]')) {
  const evt = el.type === 'text' ? 'change' : 'input';
  el.addEventListener(evt, async () => {
    const value = el.type === 'checkbox' ? el.checked : el.value.trim();
    const res = await api.set(patchFor(el.dataset.path, value));
    if (res.error?.field === 'hotkey') {
      // Ungültiges Kürzel wurde nicht gespeichert: Fehler zeigen, alten Wert zurück.
      setStatus($('#hotkey-status'), tr(HOTKEY_TEXT[res.error.code]), 'err');
      el.value = res.settings.hotkey.accelerator;
      return;
    }
    render(res);
  });
}

$('#autostart').addEventListener('change', async (e) => { await api.setAutostart(e.target.checked); render(); });
$('#add-account').addEventListener('click', async () => { await api.addAccount(); render(); });
$('#wipe').addEventListener('click', () => api.wipe());

$('#export').addEventListener('click', async () => {
  if (await api.exportSettings()) flash($('#backup-status'), '✓', 'ok');
});
$('#import').addEventListener('click', async () => {
  const r = await api.importSettings();
  if (r === true) flash($('#backup-status'), tr('set.imported'), 'ok');
  else if (r === false) flash($('#backup-status'), tr('set.importFailed'), 'err');
  render();
});
$('#reset').addEventListener('click', async () => { await api.resetSettings(); render(); });
$('#diagnose').addEventListener('click', async () => {
  await api.diagnose();
  flash($('#diagnose-status'), tr('set.copied'), 'ok');
});
$('#logs').addEventListener('click', () => api.openLogs());

$('#check-updates').addEventListener('click', async () => {
  setStatus($('#update-status'), tr('set.checking'));
  const r = await api.checkUpdates();
  if (r.status === 'available') render();
  else if (r.status === 'none') setStatus($('#update-status'), tr('set.upToDate', { v: r.version }), 'ok');
  else if (r.status === 'disabled') setStatus($('#update-status'), tr('set.noRepo'));
  else setStatus($('#update-status'), r.message || tr('set.checkFailed'), 'err');
});

api.onChanged(() => render());
render();
