const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('starforgeAPI', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (config) => ipcRenderer.invoke('save-config', config),
  sendRequest: (payload) => ipcRenderer.invoke('send-api-request', payload)
});