const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getLib: () => ipcRenderer.invoke('lib:get'),
  addFolder: () => ipcRenderer.invoke('lib:addFolder'),
  removeFolder: (root) => ipcRenderer.invoke('lib:removeFolder', root),
  rescan: () => ipcRenderer.invoke('lib:rescan'),
  setMark: (p, mark) => ipcRenderer.invoke('mark:set', p, mark),
  setDur: (p, dur) => ipcRenderer.invoke('dur:set', p, dur),
  read: (p) => ipcRenderer.invoke('file:read', p),
  reveal: (p) => ipcRenderer.invoke('file:reveal', p),
  saveLayer: (name, bytes, firstPath) => ipcRenderer.invoke('layer:save', name, bytes, firstPath),
  drag: (p) => ipcRenderer.send('drag', p),
  onProgress: (fn) => ipcRenderer.on('scan:progress', (e, p) => fn(p)),
  onChanged: (fn) => ipcRenderer.on('lib:changed', () => fn()),
});
