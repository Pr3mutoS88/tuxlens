// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
// Brücke für das Einstellungsfenster: nur diese Funktionen sind dort erreichbar.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tuxlens', {
  load: () => ipcRenderer.invoke('settings:load'),
  set: (patch) => ipcRenderer.invoke('settings:set', patch),
  setAutostart: (on) => ipcRenderer.invoke('settings:autostart', Boolean(on)),
  exportSettings: () => ipcRenderer.invoke('settings:export'),
  importSettings: () => ipcRenderer.invoke('settings:import'),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  diagnose: () => ipcRenderer.invoke('settings:diagnose'),
  openLogs: () => ipcRenderer.invoke('settings:openLogs'),
  wipe: () => ipcRenderer.invoke('privacy:wipe'),
  addAccount: () => ipcRenderer.invoke('accounts:add'),
  renameAccount: (id, name) => ipcRenderer.invoke('accounts:rename', String(id), String(name)),
  removeAccount: (id) => ipcRenderer.invoke('accounts:remove', String(id)),
  checkUpdates: () => ipcRenderer.invoke('updates:check'),
  openUpdate: () => ipcRenderer.invoke('updates:open'),
  onChanged: (handler) => ipcRenderer.on('settings:changed', () => handler()),
});
