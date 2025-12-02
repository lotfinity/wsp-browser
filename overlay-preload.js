const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlayBridge', {
  send(action, payload) {
    ipcRenderer.send('overlay-action', { action, payload });
  },
});
