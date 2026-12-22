const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('luminaWidget', {
    togglePin: () => ipcRenderer.invoke('widget:toggle-pin'),
    getPin: () => ipcRenderer.invoke('widget:get-pin'),
    minimize: () => ipcRenderer.send('widget:minimize'),
    hideToTray: () => ipcRenderer.send('widget:hide')
});
