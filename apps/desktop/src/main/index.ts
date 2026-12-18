import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AppModeSchema, SlideCommandSchema, SlideKeySchema } from '@slidehub/protocol';
import { app, BrowserWindow, ipcMain, nativeImage, type NativeImage } from 'electron';
import { z } from 'zod';
import { IPC, type AppView, type ReceiverView, type ServerView } from '../shared/types';
import { createKeyInjector } from './adapters/key-injector';
import { createPermissionChecker } from './adapters/permissions';
import { createElectronScreenCapture } from './adapters/screen-capture';
import { FileSettingsStore } from './adapters/settings-file';
import { TrayController } from './adapters/tray';
import { UdpDiscovery } from './adapters/udp-discovery';
import { UiohookCapture } from './adapters/uiohook-capture';
import { createUsbDeviceMonitor } from './adapters/usb-monitor';
import { createWsConnection } from './adapters/ws-client';
import { ModeController } from './core/mode-controller';
import { startReceiverRuntime, type ReceiverRuntime } from './runtime/receiver-runtime';
import { startServerRuntime, type ServerRuntime } from './runtime/server-runtime';

export const WINDOW_SECURITY_PREFERENCES = {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true
} as const;

const ChooseModePayload = z.object({ mode: AppModeSchema, remember: z.boolean() });
const ArmedPayload = z.object({ armed: z.boolean() });
const TestingPayload = z.object({ testing: z.boolean() });
const DebouncePayload = z.object({ ms: z.number().int().min(0).max(2000) });
const InvertPresenterPayload = z.object({ invert: z.boolean() });
const PreviewEnabledPayload = z.object({ enabled: z.boolean() });
const PreviewDisplayPayload = z.object({ displayId: z.string().max(64) });
const SendCommandPayload = z.object({ command: SlideCommandSchema });
const PreferredUsbPayload = z.object({ deviceId: z.string().max(32) });
const ManualHostPayload = z.object({ host: z.string().max(128) });
const StartMinimizedPayload = z.object({ value: z.boolean() });
const TestKeyPayload = z.object({ key: SlideKeySchema });

const realTimers = {
  setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
  clearTimeout: (h: unknown) => clearTimeout(h as NodeJS.Timeout)
};

function stableClientId(): string {
  return createHash('sha256').update(`${os.hostname()}|${process.platform}|${os.userInfo().username}`).digest('hex').slice(0, 12);
}

let mainWindow: BrowserWindow | null = null;
let serverRuntime: ServerRuntime | null = null;
let receiverRuntime: ReceiverRuntime | null = null;
let serverView: ServerView | null = null;
let receiverView: ReceiverView | null = null;
let modeController: ModeController | null = null;
let trayController: TrayController | null = null;
let quitting = false;

const permissionChecker = createPermissionChecker();

function buildAppView(): AppView {
  const modeView = modeController!.getView();
  return {
    mode: modeView.mode,
    settings: modeView.settings,
    error: modeView.error,
    server: modeView.mode === 'server' ? serverView : null,
    receiver: modeView.mode === 'receiver' ? receiverView : null,
    platform: process.platform,
    version: app.getVersion()
  };
}

function broadcastView(): void {
  if (!modeController) return;
  const view = buildAppView();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC.state, view);
  }
  updateTrayStatus(view);
}

function updateTrayStatus(view: AppView): void {
  if (!trayController) return;
  if (view.mode === 'server' && view.server) {
    const online = view.server.receivers.filter((r) => r.state === 'online').length;
    trayController.setStatus(`Servidor · ${online} tela(s) · ${view.server.armed ? 'Armado' : 'Pausado'}`);
  } else if (view.mode === 'receiver' && view.receiver) {
    const label =
      view.receiver.state === 'online'
        ? `Receptor online (${view.receiver.server ?? ''})`
        : view.receiver.state === 'connecting'
          ? 'Receptor conectando...'
          : view.receiver.state === 'incompatible'
            ? 'Protocolo incompatível'
            : 'Receptor procurando Servidor...';
    trayController.setStatus(label);
  } else {
    trayController.setStatus('Escolha o modo');
  }
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow();
  }
  mainWindow.show();
  mainWindow.focus();
}

function loadAppIcon(): NativeImage | undefined {
  const candidates = [
    path.join(__dirname, '../../build-resources/icon.png'),
    path.join(__dirname, '../../dist/apple-touch-icon.png')
  ];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      const img = nativeImage.createFromPath(file);
      if (!img.isEmpty()) return img;
    }
  }
  return undefined;
}

function isAllowedNavigationUrl(url: string, devUrl?: string): boolean {
  if (url.startsWith('file://')) return true;
  if (devUrl) {
    try {
      return new URL(url).origin === new URL(devUrl).origin;
    } catch {
      return false;
    }
  }
  return false;
}

function createMainWindow(): BrowserWindow {
  const appIcon = loadAppIcon();
  const win = new BrowserWindow({
    width: 980,
    height: 680,
    minWidth: 760,
    minHeight: 540,
    show: false,
    backgroundColor: '#f5f5f5',
    ...(appIcon ? { icon: appIcon } : {}),
    webPreferences: {
      ...WINDOW_SECURITY_PREFERENCES,
      preload: path.join(__dirname, '../preload/index.js')
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigationUrl(url, devUrl)) {
      event.preventDefault();
    }
  });

  win.on('close', (event) => {
    if (!quitting && modeController?.getView().mode === 'receiver') {
      event.preventDefault();
      win.hide();
    }
  });

  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  return win;
}

function registerIpc(): void {
  ipcMain.handle(IPC.getState, () => buildAppView());

  ipcMain.handle(IPC.chooseMode, async (_e, raw: unknown) => {
    const { mode, remember } = ChooseModePayload.parse(raw);
    await modeController!.chooseMode(mode, remember);
    broadcastView();
    return buildAppView();
  });

  ipcMain.handle(IPC.switchMode, async () => {
    await modeController!.switchMode();
    broadcastView();
    return buildAppView();
  });

  ipcMain.handle(IPC.setArmed, (_e, raw: unknown) => {
    const { armed } = ArmedPayload.parse(raw);
    serverRuntime?.setArmed(armed);
  });

  ipcMain.handle(IPC.setTesting, (_e, raw: unknown) => {
    const { testing } = TestingPayload.parse(raw);
    serverRuntime?.setTesting(testing);
  });

  ipcMain.handle(IPC.setDebounce, async (_e, raw: unknown) => {
    const { ms } = DebouncePayload.parse(raw);
    await modeController!.updateSettings({ debounceMs: ms });
    serverRuntime?.setDebounce(ms);
    broadcastView();
  });

  ipcMain.handle(IPC.setInvertPresenter, async (_e, raw: unknown) => {
    const { invert } = InvertPresenterPayload.parse(raw);
    await modeController!.updateSettings({ invertPresenter: invert });
    serverRuntime?.setInvertPresenter(invert);
    broadcastView();
  });

  ipcMain.handle(IPC.setPreviewEnabled, (_e, raw: unknown) => {
    const { enabled } = PreviewEnabledPayload.parse(raw);
    serverRuntime?.setPreviewEnabled(enabled);
  });

  ipcMain.handle(IPC.setPreviewDisplay, (_e, raw: unknown) => {
    const { displayId } = PreviewDisplayPayload.parse(raw);
    receiverRuntime?.setPreviewDisplay(displayId);
  });

  ipcMain.handle(IPC.sendCommand, (_e, raw: unknown) => {
    const { command } = SendCommandPayload.parse(raw);
    serverRuntime?.sendCommand(command);
  });

  ipcMain.handle(IPC.refreshUsbDevices, async () => {
    await serverRuntime?.refreshUsbDevices();
  });

  ipcMain.handle(IPC.setPreferredUsb, async (_e, raw: unknown) => {
    const { deviceId } = PreferredUsbPayload.parse(raw);
    await modeController!.updateSettings({ preferredUsbId: deviceId });
    serverRuntime?.setPreferredUsb(deviceId);
    broadcastView();
  });

  ipcMain.handle(IPC.setManualHost, async (_e, raw: unknown) => {
    const { host } = ManualHostPayload.parse(raw);
    await modeController!.updateSettings({ manualHost: host });
    receiverRuntime?.setManualHost(host);
    broadcastView();
  });

  ipcMain.handle(IPC.setStartMinimized, async (_e, raw: unknown) => {
    const { value } = StartMinimizedPayload.parse(raw);
    await modeController!.updateSettings({ startMinimized: value });
    broadcastView();
  });

  ipcMain.handle(IPC.testKey, async (_e, raw: unknown) => {
    const { key } = TestKeyPayload.parse(raw);
    if (!receiverRuntime) return { ok: false, error: 'Receptor não está ativo.' };
    try {
      await receiverRuntime.testKey(key);
      return { ok: true, error: null };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(IPC.hideToTray, () => {
    trayController?.ensure();
    mainWindow?.hide();
  });

  ipcMain.handle(IPC.openPermissionSettings, () => {
    permissionChecker.openSettings();
  });

  ipcMain.handle(IPC.recheckPermission, async () => {
    await serverRuntime?.recheckPermission();
    receiverRuntime?.recheckPermission();
    broadcastView();
  });
}

async function bootstrap(): Promise<void> {
  app.setName('SlideHub');
  if (process.platform === 'darwin' && app.dock) {
    const dockIcon = loadAppIcon();
    if (dockIcon) app.dock.setIcon(dockIcon);
  }

  const settingsPath = path.join(app.getPath('userData'), 'settings.json');
  const distDir = path.join(__dirname, '../../dist');
  const store = new FileSettingsStore(settingsPath, os.hostname());

  trayController = new TrayController({
    iconPath: path.join(distDir, 'tray-icon.png'),
    showWindow: () => showMainWindow(),
    switchMode: () => {
      void modeController?.switchMode().then(() => {
        broadcastView();
        showMainWindow();
      });
    },
    quit: () => {
      quitting = true;
      app.quit();
    }
  });
  trayController.ensure();

  modeController = new ModeController({
    store,
    startServer: async (settings) => {
      const runtime = await startServerRuntime({
        settings,
        distDir,
        discovery: new UdpDiscovery(),
        capture: new UiohookCapture(),
        usbMonitor: createUsbDeviceMonitor(),
        permission: permissionChecker,
        platform: process.platform,
        onView: (v) => {
          serverView = v;
          broadcastView();
        }
      });
      serverRuntime = runtime;
      serverView = runtime.getView();
      return {
        async stop() {
          serverRuntime = null;
          serverView = null;
          await runtime.stop();
        }
      };
    },
    startReceiver: async (settings) => {
      const injector = createKeyInjector({
        platform: process.platform,
        isTrusted: () => permissionChecker.check(false).granted
      });
      const runtime = await startReceiverRuntime({
        settings,
        platform: process.platform,
        discovery: new UdpDiscovery(),
        injector,
        permission: permissionChecker,
        connect: createWsConnection,
        timers: realTimers,
        screenCapture: createElectronScreenCapture({ platform: process.platform }),
        clientId: stableClientId(),
        onView: (v) => {
          receiverView = v;
          broadcastView();
        }
      });
      receiverRuntime = runtime;
      receiverView = runtime.getView();
      return {
        async stop() {
          receiverRuntime = null;
          receiverView = null;
          await runtime.stop();
        }
      };
    }
  });

  registerIpc();
  const initial = await modeController.init();
  mainWindow = createMainWindow();

  const startHidden = initial.mode === 'receiver' && initial.settings.startMinimized;
  mainWindow.once('ready-to-show', () => {
    if (!startHidden) mainWindow?.show();
    broadcastView();
  });
}

if (typeof app?.whenReady === 'function') {
  void app.whenReady().then(async () => {
    await bootstrap();

    app.on('activate', () => {
      showMainWindow();
    });
  });

  app.on('before-quit', () => {
    quitting = true;
    trayController?.destroy();
    void modeController?.shutdown();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && quitting) {
      app.quit();
    }
  });
}
