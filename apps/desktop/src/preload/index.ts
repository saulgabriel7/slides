import { contextBridge, ipcRenderer } from 'electron';
import type { AppView, SlideHubBridge } from '../shared/types';

// Em Electron com sandbox: true, o preload não pode fazer require() de módulos locais.
const slidehubApi: SlideHubBridge = {
  getState: () => ipcRenderer.invoke('slidehub:get-state'),
  chooseMode: (mode, remember) => ipcRenderer.invoke('slidehub:choose-mode', { mode, remember }),
  switchMode: () => ipcRenderer.invoke('slidehub:switch-mode'),
  setArmed: (armed) => ipcRenderer.invoke('slidehub:set-armed', { armed }),
  setTesting: (testing) => ipcRenderer.invoke('slidehub:set-testing', { testing }),
  setDebounce: (ms) => ipcRenderer.invoke('slidehub:set-debounce', { ms }),
  setInvertPresenter: (invert) => ipcRenderer.invoke('slidehub:set-invert-presenter', { invert }),
  setPreviewEnabled: (enabled) => ipcRenderer.invoke('slidehub:set-preview-enabled', { enabled }),
  setPreviewDisplay: (displayId) => ipcRenderer.invoke('slidehub:set-preview-display', { displayId }),
  sendCommand: (command) => ipcRenderer.invoke('slidehub:send-command', { command }),
  refreshUsbDevices: () => ipcRenderer.invoke('slidehub:refresh-usb'),
  setPreferredUsb: (deviceId) => ipcRenderer.invoke('slidehub:set-preferred-usb', { deviceId }),
  setManualHost: (host) => ipcRenderer.invoke('slidehub:set-manual-host', { host }),
  setStartMinimized: (value) => ipcRenderer.invoke('slidehub:set-start-minimized', { value }),
  testKey: (key) => ipcRenderer.invoke('slidehub:test-key', { key }),
  hideToTray: () => ipcRenderer.invoke('slidehub:hide-to-tray'),
  openPermissionSettings: () => ipcRenderer.invoke('slidehub:open-permission-settings'),
  recheckPermission: () => ipcRenderer.invoke('slidehub:recheck-permission'),
  onState: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, view: AppView) => callback(view);
    ipcRenderer.on('slidehub:state', handler);
    return () => {
      ipcRenderer.off('slidehub:state', handler);
    };
  }
};

contextBridge.exposeInMainWorld('slidehub', slidehubApi);
