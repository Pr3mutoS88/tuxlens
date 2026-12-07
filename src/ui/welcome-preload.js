// Copyright © 2026 Maximilian Baumbach – MIT-Lizenz, siehe LICENSE.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tuxlens', {
  load: () => ipcRenderer.invoke('welcome:load'),
  done: (openSettings) => ipcRenderer.invoke('welcome:done', Boolean(openSettings)),
});
