const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { STRINGS, t, setLanguage } = require('../src/i18n');

test('Deutsch und Englisch haben dieselben Texte', () => {
  assert.deepEqual(Object.keys(STRINGS.en).sort(), Object.keys(STRINGS.de).sort());
});

test('Alle im Code und in den Seiten benutzten Texte existieren', () => {
  const src = path.join(__dirname, '..', 'src');
  const files = [...fs.readdirSync(src).map((f) => path.join(src, f)), ...fs.readdirSync(path.join(src, 'ui')).map((f) => path.join(src, 'ui', f))]
    .filter((f) => /\.(js|html)$/.test(f));
  const used = new Set();
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(/\bt\('([\w.]+)'/g)) used.add(m[1]);
    for (const m of text.matchAll(/data-i18n="([\w.]+)"/g)) used.add(m[1]);
    for (const m of text.matchAll(/\btr\('([\w.]+)'/g)) used.add(m[1]);
  }
  const missing = [...used].filter((k) => !(k in STRINGS.de));
  assert.deepEqual(missing, []);
});

test('Sprachwahl', () => {
  assert.equal(setLanguage('auto', 'de-DE'), 'de');
  assert.equal(setLanguage('auto', 'fr-FR'), 'en');
  assert.equal(setLanguage('en', 'de-DE'), 'en');
  assert.equal(t('notify.activityMany', { n: 3 }), '3 new activities');
  setLanguage('de', '');
  assert.equal(t('notify.activityMany', { n: 3 }), '3 neue Aktivitäten');
});
