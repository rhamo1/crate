const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getLib: () => ipcRenderer.invoke('lib:get'),
  addFolder: () => ipcRenderer.invoke('lib:addFolder'),
  addPaths: (paths) => ipcRenderer.invoke('lib:addPaths', paths),
  pathFor: (file) => webUtils.getPathForFile(file),
  removeFolder: (root) => ipcRenderer.invoke('lib:removeFolder', root),
  rescan: () => ipcRenderer.invoke('lib:rescan'),
  setMark: (p, mark) => ipcRenderer.invoke('mark:set', p, mark),
  setDur: (p, dur) => ipcRenderer.invoke('dur:set', p, dur),
  read: (p) => ipcRenderer.invoke('file:read', p),
  reveal: (p) => ipcRenderer.invoke('file:reveal', p),
  saveLayer: (name, bytes, firstPath) => ipcRenderer.invoke('layer:save', name, bytes, firstPath),
  addCol: (name) => ipcRenderer.invoke('cols:add', name),
  removeCol: (name) => ipcRenderer.invoke('cols:remove', name),
  dragMany: (paths) => ipcRenderer.send('drag:many', paths),
  drag: (p) => ipcRenderer.send('drag', p),
  getUpdate: () => ipcRenderer.invoke('update:get'),
  updateAct: () => ipcRenderer.invoke('update:act'),
  onUpdate: (fn) => ipcRenderer.on('update:state', (e, s) => fn(s)),
  onProgress: (fn) => ipcRenderer.on('scan:progress', (e, p) => fn(p)),
  onChanged: (fn) => ipcRenderer.on('lib:changed', () => fn()),
});
