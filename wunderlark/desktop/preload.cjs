const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('wunderlark', { setLan: on => ipcRenderer.invoke('lan', !!on), notify: n => ipcRenderer.send('notify', { kind: String(n.kind), text: String(n.text), link: String(n.link || '/') }) });
