// Copyright © 2026 Maximilian Baumbach. Alle Rechte vorbehalten.
// Tuxlens – Preload-Skript
// Läuft isoliert vor der Seite. Es ersetzt die Web-Notification-API von instagram.com
// durch eine Hülle, die jede Meldung an den Hauptprozess weiterreicht.

const { contextBridge, ipcRenderer, webFrame } = require('electron');

// Schmale, geprüfte Schnittstelle in die Seite – kein Node-Zugriff.
contextBridge.exposeInMainWorld('__tuxlens', {
  notify: (payload) => {
    if (!payload || typeof payload !== 'object') return;
    ipcRenderer.send('tuxlens:notify', {
      id: String(payload.id),
      title: String(payload.title || ''),
      body: String(payload.body || ''),
      icon: String(payload.icon || ''),
      tag: String(payload.tag || ''),
      silent: Boolean(payload.silent),
    });
  },
  close: (id) => ipcRenderer.send('tuxlens:notification-close', String(id)),
  onClick: (handler) => {
    if (typeof handler !== 'function') return;
    ipcRenderer.on('tuxlens:notification-click', (_event, id) => handler(String(id)));
  },
});

// Wird serialisiert und in der Welt der Seite ausgeführt – darf nichts von außen verwenden.
function installNotificationShim() {
  const bridge = window.__tuxlens;
  if (!bridge || window.__tuxlensShimInstalled) return false;
  window.__tuxlensShimInstalled = true;

  const registry = new Map();
  let counter = 0;

  class TuxlensNotification extends EventTarget {
    constructor(title, options = {}) {
      super();
      this.id = 'n' + Date.now() + '-' + (++counter);
      this.title = String(title);
      this.body = options.body || '';
      this.icon = options.icon || '';
      this.tag = options.tag || '';
      this.data = options.data;
      this.silent = Boolean(options.silent);
      this.onclick = null;
      this.onclose = null;
      this.onshow = null;
      this.onerror = null;
      registry.set(this.id, this);
      // Registry begrenzen, damit lange Sitzungen keinen Speicher ansammeln.
      if (registry.size > 50) registry.delete(registry.keys().next().value);
      bridge.notify({
        id: this.id, title: this.title, body: this.body,
        icon: this.icon, tag: this.tag, silent: this.silent,
      });
      setTimeout(() => this._fire('show', this.onshow), 0);
    }
    _fire(type, handler) {
      const ev = new Event(type, { cancelable: type === 'click' });
      this.dispatchEvent(ev);
      if (typeof handler === 'function') handler.call(this, ev);
    }
    close() {
      if (!registry.has(this.id)) return;
      bridge.close(this.id);
      registry.delete(this.id);
      this._fire('close', this.onclose);
    }
    static get permission() { return 'granted'; }
    static get maxActions() { return 0; }
    static requestPermission(callback) {
      if (typeof callback === 'function') callback('granted');
      return Promise.resolve('granted');
    }
  }

  bridge.onClick((id) => {
    const n = registry.get(id);
    if (!n) return;
    n._fire('click', n.onclick);
    registry.delete(id);
  });

  Object.defineProperty(window, 'Notification', {
    value: TuxlensNotification,
    writable: false,
    configurable: false,
  });

  // Meldungen, die die Seite über ihren Service Worker anzeigen lässt, ebenfalls abfangen.
  if (window.ServiceWorkerRegistration && ServiceWorkerRegistration.prototype.showNotification) {
    ServiceWorkerRegistration.prototype.showNotification = function (title, options = {}) {
      new TuxlensNotification(title, options);
      return Promise.resolve();
    };
  }

  // Permissions-API konsistent halten (manche Seiten fragen hierüber statt über Notification).
  if (navigator.permissions && navigator.permissions.query) {
    const originalQuery = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (desc) =>
      desc && desc.name === 'notifications'
        ? Promise.resolve({ state: 'granted', onchange: null })
        : originalQuery(desc);
  }
  // Passkeys (WebAuthn): Electron hat unter Linux keinen Dialog dafür – eine Anfrage bliebe
  // für immer hängen. Deshalb melden, dass Passkeys nicht verfügbar sind, und Anfragen sofort
  // ablehnen. Instagram bietet dann andere Anmeldewege an (Passwort, SMS, Authenticator-App).
  if (window.PublicKeyCredential) {
    const no = () => Promise.resolve(false);
    try {
      Object.defineProperty(PublicKeyCredential, 'isUserVerifyingPlatformAuthenticatorAvailable', { value: no });
      Object.defineProperty(PublicKeyCredential, 'isConditionalMediationAvailable', { value: no });
    } catch { /* schreibgeschützt */ }
  }
  if (navigator.credentials) {
    const refuse = () => Promise.reject(new DOMException('Passkeys are not available in this app.', 'NotAllowedError'));
    const origGet = navigator.credentials.get.bind(navigator.credentials);
    const origCreate = navigator.credentials.create.bind(navigator.credentials);
    navigator.credentials.get = (opts) => (opts && opts.publicKey ? refuse() : origGet(opts));
    navigator.credentials.create = (opts) => (opts && opts.publicKey ? refuse() : origCreate(opts));
  }
  return true;
}

// Synchron vor den Seitenskripten installieren; Fallback für ältere Electron-Versionen.
try {
  contextBridge.executeInMainWorld({ func: installNotificationShim });
} catch (err) {
  webFrame
    .executeJavaScript(`(${installNotificationShim.toString()})()`)
    .catch((e) => console.error('[Tuxlens] Benachrichtigungs-Hülle fehlgeschlagen:', e));
}
