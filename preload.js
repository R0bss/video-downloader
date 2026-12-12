const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  clipboard: () => ipcRenderer.invoke('clipboard'),
  version: () => ipcRenderer.invoke('version'),
  update: () => ipcRenderer.invoke('update'),
  start: (job) => ipcRenderer.send('start', job),
  cancel: (id) => ipcRenderer.send('cancel', id),
  reveal: (file) => ipcRenderer.send('reveal', file),
  onJob: (fn) => ipcRenderer.on('job', (_e, data) => fn(data)),
})
