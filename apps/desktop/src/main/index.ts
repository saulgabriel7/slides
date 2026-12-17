import path from 'node:path';
import { PROTOCOL_VERSION } from '@slidehub/protocol';
import { app, BrowserWindow, ipcMain } from 'electron';

export const WINDOW_SECURITY_PREFERENCES = {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true
} as const;

function createMainWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 960,
    height: 640,
    minWidth: 760,
    minHeight: 520,
    show: false,
    backgroundColor: '#09090b',
    webPreferences: {
      ...WINDOW_SECURITY_PREFERENCES,
      preload: path.join(__dirname, '../preload/index.js')
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  return mainWindow;
}

function registerBaseIpc(): void {
  ipcMain.handle('slidehub:get-app-info', () => ({
    appId: 'com.saulgabriel.slidehub',
    version: app.getVersion(),
    protocolVersion: PROTOCOL_VERSION,
    platform: process.platform
  }));
}

if (typeof app?.whenReady === 'function') {
  void app.whenReady().then(() => {
    registerBaseIpc();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
