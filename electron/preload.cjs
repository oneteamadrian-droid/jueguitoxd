const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopLan', {
  getLanStatus: () => ipcRenderer.invoke('lan:status'),
  setLanEnabled: (enabled) => ipcRenderer.invoke('lan:set-enabled', Boolean(enabled)),
});
