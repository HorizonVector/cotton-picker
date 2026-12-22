/**
 * Processo principale di Electron: apre Cotton Picker come programma per PC.
 *
 * - In produzione carica il gioco già compilato da dist/index.html (nessun browser).
 * - In sviluppo (npm run app:dev) carica il server Vite, con ricarica automatica
 *   quando modifichi i file in src/.
 * - F11 alterna lo schermo intero; Alt+F4 / la X chiudono la finestra
 *   (se ci sono modifiche non salvate viene chiesta conferma).
 * - Salvataggi e impostazioni restano nella cartella dati dell'utente
 *   (su Windows: %APPDATA%/Cotton Picker).
 */
const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
const path = require('node:path');

const DEV_URL = process.env.COTTON_DEV_URL;

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    title: 'Cotton Picker',
    backgroundColor: '#1d140a',
    show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => {
    // Il gioco parte già a schermo intero (F11 per tornare in finestra).
    win.maximize();
    win.setFullScreen(true);
    win.show();
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  // Tasti di sistema: F11 schermo intero, F12 strumenti di sviluppo (solo in sviluppo), Ctrl+R ricarica (solo in sviluppo).
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    } else if (DEV_URL && input.key === 'F12') {
      win.webContents.toggleDevTools();
    }
  });

  // Il gioco usa "beforeunload" quando ci sono modifiche non salvate: chiediamo conferma.
  win.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Esci senza salvare', 'Annulla'],
      defaultId: 1,
      cancelId: 1,
      title: 'Cotton Picker',
      message: 'Hai modifiche non salvate.',
      detail: 'Se esci adesso perderai i progressi dall\'ultimo salvataggio.',
    });
    if (choice === 0) event.preventDefault(); // preventDefault qui = ignora il blocco e chiudi
  });

  // Link esterni: mai dentro la finestra del gioco.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  return win;
}

ipcMain.handle('desktop:quit', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
ipcMain.handle('desktop:toggle-fullscreen', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return false;
  win.setFullScreen(!win.isFullScreen());
  return win.isFullScreen();
});
ipcMain.handle('desktop:is-fullscreen', (e) => BrowserWindow.fromWebContents(e.sender)?.isFullScreen() ?? false);

// Una sola istanza del gioco alla volta (evita due finestre sugli stessi salvataggi).
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
