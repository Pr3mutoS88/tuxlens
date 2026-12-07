require('./electron-stub');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { resolve } = require('../src/protocol');

const UI = path.resolve(__dirname, '..', 'src', 'ui') + path.sep;
const ASSETS = path.resolve(__dirname, '..', 'assets') + path.sep;
const inside = (p) => p === null || p.startsWith(UI) || p.startsWith(ASSETS);

test('Internes Protokoll liefert nur Dateien aus ui/ und assets/', () => {
  assert.equal(resolve('tuxlens://app/settings.html'), UI + 'settings.html');
  assert.equal(resolve('tuxlens://app/assets/icon.png'), ASSETS + 'icon.png');
  assert.equal(resolve('tuxlens://evil/settings.html'), null);
  for (const attack of [
    'tuxlens://app/../main.js',
    'tuxlens://app/%2e%2e/%2e%2e/package.json',
    'tuxlens://app/assets/../../src/main.js',
    'tuxlens://app/assets/%2e%2e/%2e%2e/src/main.js',
    'tuxlens://app/..%2f..%2fpackage.json',
    'tuxlens://app/assets/..%2f..%2fpackage.json',
    'tuxlens://app/%2fetc%2fpasswd',
  ]) {
    assert.ok(inside(resolve(attack)), `${attack} → ${resolve(attack)}`);
  }
});
