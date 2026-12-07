const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const migrate = require('../src/migrate');

function fakeApp(appData) {
  const calls = { name: null, userData: null, switches: [] };
  return {
    calls,
    getPath: (k) => (k === 'appData' ? appData : calls.userData),
    setName: (n) => { calls.name = n; },
    setPath: (k, v) => { if (k === 'userData') calls.userData = v; },
    commandLine: { appendSwitch: (s, v) => calls.switches.push(`${s}=${v}`) },
  };
}

test('Neuinstallation: alles heißt Tuxlens', () => {
  const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  const app = fakeApp(appData);
  const r = migrate.prepare(app);
  assert.equal(r.migrated, false);
  assert.equal(app.calls.name, 'Tuxlens');
  assert.equal(app.calls.userData, path.join(appData, 'Tuxlens'));
  assert.ok(app.calls.switches.includes('class=Tuxlens'));
});

test('Übernahme von InstaDesk: Ordner wird verschoben, Schlüsselbund-Name bleibt', () => {
  const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  fs.mkdirSync(path.join(appData, 'InstaDesk', 'Partitions', 'instagram'), { recursive: true });
  fs.writeFileSync(path.join(appData, 'InstaDesk', 'Partitions', 'instagram', 'Cookies'), 'x');
  const app = fakeApp(appData);
  const r = migrate.prepare(app);
  assert.equal(r.migrated, true);
  assert.equal(fs.existsSync(path.join(appData, 'InstaDesk')), false);
  assert.ok(fs.existsSync(path.join(appData, 'Tuxlens', 'Partitions', 'instagram', 'Cookies')));
  assert.equal(app.calls.name, 'InstaDesk', 'alter Schlüsselbund-Eintrag wird weiter genutzt');
  assert.equal(fs.statSync(path.join(appData, 'Tuxlens', '.keyring-name')).mode & 0o777, 0o600);
  // zweiter Start: bleibt dabei, keine erneute Übernahme
  const app2 = fakeApp(appData);
  assert.equal(migrate.prepare(app2).migrated, false);
  assert.equal(app2.calls.name, 'InstaDesk');
});

test('InstaDesk läuft noch: nichts wird verschoben, kein Tuxlens-Ordner angelegt', () => {
  const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  const legacy = path.join(appData, 'InstaDesk');
  fs.mkdirSync(legacy);
  fs.symlinkSync(`${os.hostname()}-${process.pid}`, path.join(legacy, 'SingletonLock'));
  const app = fakeApp(appData);
  const r = migrate.prepare(app);
  assert.equal(r.legacyRunning, true);
  assert.ok(fs.existsSync(legacy));
  assert.equal(fs.existsSync(path.join(appData, 'Tuxlens')), false);
  assert.equal(app.calls.userData, r.tempDir);
});

test('Verwaiste Sperrdatei (InstaDesk abgestürzt) blockiert die Übernahme nicht', () => {
  const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  const legacy = path.join(appData, 'InstaDesk');
  fs.mkdirSync(legacy);
  fs.symlinkSync(`${os.hostname()}-999999`, path.join(legacy, 'SingletonLock'));
  assert.equal(migrate.prepare(fakeApp(appData)).migrated, true);
});

test('Manipulierter Schlüsselbund-Name wird ignoriert', () => {
  const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  fs.mkdirSync(path.join(appData, 'Tuxlens'));
  fs.writeFileSync(path.join(appData, 'Tuxlens', '.keyring-name'), '../../böse\nname');
  const app = fakeApp(appData);
  migrate.prepare(app);
  assert.equal(app.calls.name, 'Tuxlens');
});
