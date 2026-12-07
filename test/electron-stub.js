// Ersetzt das electron-Modul in Tests (läuft unter normalem Node).
const Module = require('node:module');
const orig = Module._load;
const stub = {
  app: { getPath: () => '/tmp', getVersion: () => '1.0.0', isPackaged: false },
  Notification: class { static isSupported() { return false; } },
  session: {}, net: {}, protocol: { registerSchemesAsPrivileged() {} }, safeStorage: {}, dialog: {},
};
Module._load = function (request, ...rest) {
  if (request === 'electron') return stub;
  return orig.call(this, request, ...rest);
};
module.exports = stub;
