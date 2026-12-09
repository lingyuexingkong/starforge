const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('starforgeAPI', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (config) => ipcRenderer.invoke('save-config', config),
  sendRequest: (payload) => ipcRenderer.invoke('send-api-request', payload),
  
  // 👈 暴露窗口控制
  windowControl: {
    minimize: () => ipcRenderer.send('window-min'),
    maximize: () => ipcRenderer.send('window-max'),
    close: () => ipcRenderer.send('window-close')
  }
});