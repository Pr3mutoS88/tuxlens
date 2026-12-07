require('./electron-stub');
const test = require('node:test');
const assert = require('node:assert/strict');
const { classify, Notifier } = require('../src/notifications');

test('Meldungsarten werden erkannt', () => {
  assert.equal(classify({ title: 'anna', body: 'gefällt dein Beitrag.' }), 'like');
  assert.equal(classify({ title: 'x', body: 'liked your photo' }), 'like');
  assert.equal(classify({ title: 'Instagram', body: 'max hat deinen Beitrag kommentiert' }), 'comment');
  assert.equal(classify({ title: 'Instagram', body: 'lisa folgt dir jetzt.' }), 'follow');
  assert.equal(classify({ title: 'tom', body: 'Hey, kommst du heute?' }), 'dm');
  assert.equal(classify({ title: 'Instagram', body: 'Neue Anmeldung erkannt' }), 'other');
});

test('Filter, Pause und Ruhezeit', () => {
  let data = { notify: { dm: true, like: false, fallback: true }, pauseUntil: 0, dnd: { enabled: false, from: '22:00', to: '07:00' } };
  const n = new Notifier({ get: () => data });
  assert.equal(n.allowed('dm'), true);
  assert.equal(n.allowed('like'), false);
  data = { ...data, pauseUntil: Date.now() + 60000 };
  assert.equal(n.allowed('dm'), false, 'Pause unterdrückt alles');
  const now = new Date();
  const hh = (h) => String((now.getHours() + h + 24) % 24).padStart(2, '0') + ':00';
  data = { ...data, pauseUntil: 0, dnd: { enabled: true, from: hh(-1), to: hh(1) } };
  assert.equal(n.allowed('dm'), false, 'Ruhezeit unterdrückt alles');
});

test('Schutz vor Meldungsfluten: höchstens 8 in 10 Sekunden', () => {
  const n = new Notifier({ get: () => ({}) });
  const results = Array.from({ length: 12 }, () => n.throttled('main'));
  assert.equal(results.filter((x) => !x).length, 8);
  assert.equal(n.throttled('anderes-konto'), false);
});
