// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Offline-Seite: zählt herunter und lädt dann Instagram erneut.
const TEXT = {
  de: { title: 'Keine Verbindung zu Instagram', text: 'Neuer Versuch in {s} Sekunden.', retry: 'Jetzt versuchen',
    detail: 'Prüfe deine Internetverbindung. Tuxlens versucht es automatisch weiter.' },
  en: { title: 'No connection to Instagram', text: 'Retrying in {s} seconds.', retry: 'Try now',
    detail: 'Check your internet connection. Tuxlens keeps retrying automatically.' },
};
const q = new URLSearchParams(location.search);
const L = TEXT[q.get('lang')] || TEXT.de;
document.documentElement.lang = q.get('lang') === 'en' ? 'en' : 'de';
// Nur zu Instagram zurückkehren, nie zu einer anderen Adresse.
let target = 'https://www.instagram.com/';
try {
  const u = new URL(q.get('target') || '');
  if (u.protocol === 'https:' && (u.hostname === 'instagram.com' || u.hostname.endsWith('.instagram.com'))) target = u.href;
} catch { /* Standardziel */ }
let left = Math.max(2, Math.min(120, parseInt(q.get('wait'), 10) || 5));
const $ = (id) => document.getElementById(id);
$('title').textContent = L.title;
$('retry').textContent = L.retry;
$('detail').textContent = L.detail;
const go = () => location.replace(target);
const tick = () => {
  $('countdown').textContent = L.text.replace('{s}', left);
  if (left-- <= 0) go(); else setTimeout(tick, 1000);
};
$('retry').addEventListener('click', go);
window.addEventListener('online', go);
tick();
