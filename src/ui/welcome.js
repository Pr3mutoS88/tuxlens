// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
const api = window.tuxlens;
(async () => {
  const d = await api.load();
  const S = d.strings;
  const tr = (k) => S[k] ?? k;
  document.documentElement.lang = d.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = tr(el.dataset.i18n);
  if (d.hotkey) {
    const [before, after] = tr('welcome.hotkeyText').split('{hotkey}');
    const kbd = document.createElement('kbd');
    kbd.textContent = d.hotkey;
    document.querySelector('#hotkey-text').replaceChildren(before, kbd, after || '');
  } else {
    document.querySelector('#hotkey-tip').hidden = true;
  }
  document.querySelector('#keyring-warn').hidden = d.encryption.strong;
})();
document.querySelector('#start').addEventListener('click', () => api.done(false));
document.querySelector('#settings').addEventListener('click', () => api.done(true));
