/**
 * Preload: espone al gioco poche funzioni sicure del programma desktop
 * (window.desktop). Nel browser window.desktop non esiste e il gioco
 * funziona come prima.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  quit: () => ipcRenderer.invoke('desktop:quit'),
  toggleFullscreen: () => ipcRenderer.invoke('desktop:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('desktop:is-fullscreen'),
});
