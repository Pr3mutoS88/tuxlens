const test = require('node:test');
const assert = require('node:assert/strict');
const u = require('../src/util');

test('Ruhezeiten über Mitternacht', () => {
  const at = (h, m) => new Date(2026, 10, 12, h, m);
  assert.equal(u.inTimeWindow('22:00', '07:00', at(23, 30)), true);
  assert.equal(u.inTimeWindow('22:00', '07:00', at(6, 59)), true);
  assert.equal(u.inTimeWindow('22:00', '07:00', at(7, 0)), false);
  assert.equal(u.inTimeWindow('22:00', '07:00', at(12, 0)), false);
  assert.equal(u.inTimeWindow('09:00', '17:00', at(12, 0)), true);
  assert.equal(u.inTimeWindow('09:00', '09:00', at(9, 0)), false);
  assert.equal(u.inTimeWindow('25:00', '07:00', at(1, 0)), false);
});

test('Versionsvergleich', () => {
  assert.ok(u.compareVersions('1.0.1', '1.0.0') > 0);
  assert.ok(u.compareVersions('v1.10.0', '1.9.9') > 0);
  assert.equal(u.compareVersions('1.0.0', 'v1.0.0'), 0);
  assert.ok(u.compareVersions('0.9.0', '1.0.0') < 0);
});

test('Nur echte Instagram-Adressen über HTTPS', () => {
  assert.equal(u.isInstagramUrl('https://www.instagram.com/direct/'), true);
  assert.equal(u.isInstagramUrl('http://www.instagram.com/'), false);
  assert.equal(u.isInstagramUrl('https://instagram.com.evil.org/'), false);
  assert.equal(u.isInstagramUrl('https://evilinstagram.com/'), false);
  assert.equal(u.isDistractionUrl('https://www.instagram.com/reels/x/'), true);
  assert.equal(u.isDistractionUrl('https://www.instagram.com/direct/inbox/'), false);
});

test('Tracking-Weiterleitungen werden entfernt, aber nur zu Web-Adressen', () => {
  assert.equal(u.unwrapTrackingLink('https://l.instagram.com/?u=https%3A%2F%2Fexample.org%2Fa&e=AT0'), 'https://example.org/a');
  assert.equal(u.unwrapTrackingLink('https://l.instagram.com/?u=javascript%3Aalert(1)'), 'https://l.instagram.com/?u=javascript%3Aalert(1)');
  assert.equal(u.unwrapTrackingLink('https://example.org/'), 'https://example.org/');
});

test('Protokolle enthalten keine Tokens, Parameter oder E-Mail-Adressen', () => {
  const out = u.redact('GET https://www.instagram.com/api?token=abc#f sessionid=XYZ123; csrftoken=Q; max@example.de');
  assert.doesNotMatch(out, /abc|XYZ123|=Q|max@example/);
  assert.match(out, /instagram\.com\/api\?…/);
});

test('User-Agent ohne Electron-Kennung', () => {
  assert.equal(u.chromeUserAgent('Mozilla/5.0 Chrome/156 Tuxlens/1.0.0 Electron/45.3.0 Safari/537.36'), 'Mozilla/5.0 Chrome/156 Safari/537.36');
});
