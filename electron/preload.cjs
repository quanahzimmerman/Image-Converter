const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  convertImages: (files, format, quality) =>
    ipcRenderer.invoke('convert-images', { files, format, quality }),
  selectImages: () => ipcRenderer.invoke('select-images'),
  convertDroppedImages: (files, format, quality) =>
    ipcRenderer.invoke('convert-dropped-images', { files, format, quality }),
});
