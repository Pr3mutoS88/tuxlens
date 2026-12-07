require('./electron-stub');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Settings, sanitize, DEFAULTS } = require('../src/settings');

test('Ungültige Werte werden verworfen', () => {
  const s = sanitize({
    accounts: [{ id: 'main', name: 'A', partition: 'persist:instagram' }, { id: 'BAD ID' }, { id: 'acc-1', name: 'B', partition: '../../etc' }],
    activeAccount: 'gibts-nicht', theme: 'neon', language: 'xx', dnd: { enabled: 1, from: '25:00', to: '06:30' },
    updates: { repo: 'evil; rm -rf' }, hotkey: { accelerator: 'x'.repeat(200) },
  });
  assert.deepEqual(s.accounts.map((a) => a.partition), ['persist:instagram', 'persist:instagram-acc-1']);
  assert.equal(s.activeAccount, 'main');
  assert.equal(s.theme, 'system');
  assert.equal(s.language, 'auto');
  assert.equal(s.dnd.from, DEFAULTS.dnd.from);
  assert.equal(s.dnd.to, '06:30');
  assert.equal(s.updates.repo, DEFAULTS.updates.repo, 'ungültig → offizielles Repository');
  assert.equal(s.hotkey.accelerator, DEFAULTS.hotkey.accelerator);
});

test('Einstellungsdatei nur für den Benutzer lesbar, Export ohne interne Merker', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'idk-'));
  const st = new Settings(dir);
  st.set({ notify: { like: false }, cookiesEncrypted: true, firstRunDone: true });
  assert.equal(fs.statSync(path.join(dir, 'settings.json')).mode & 0o777, 0o600);
  assert.equal(st.get().notify.like, false);
  assert.equal(st.get().notify.dm, true, 'Teiländerung lässt andere Werte stehen');
  const exp = st.exportable();
  assert.equal(exp.app, 'Tuxlens');
  assert.equal(exp.settings.cookiesEncrypted, undefined);
  assert.equal(exp.settings.firstRunDone, undefined);
});

test('Import übernimmt Einstellungen, aber keine Konten', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'idk-'));
  const st = new Settings(dir);
  st.importFrom({ app: 'Tuxlens', format: 1, settings: { theme: 'dark', accounts: [{ id: 'x', name: 'fremd', partition: 'persist:instagram-x' }] } });
  assert.equal(st.get().theme, 'dark');
  assert.deepEqual(st.get().accounts.map((a) => a.id), ['main']);
  assert.throws(() => st.importFrom({ foo: 1 }));
});

test('Zurücksetzen behält Konten', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'idk-'));
  const st = new Settings(dir);
  st.set({ accounts: [...st.get().accounts, { id: 'acc-2', name: 'Zwei', partition: 'persist:instagram-acc-2' }], theme: 'dark' });
  st.reset();
  assert.equal(st.get().theme, 'system');
  assert.equal(st.get().accounts.length, 2);
});
