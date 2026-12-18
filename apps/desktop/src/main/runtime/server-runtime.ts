import { randomBytes } from 'node:crypto';
import os from 'node:os';
import type { SlideCommand } from '@slidehub/protocol';
import type { PermissionInfo, ServerState, ServerView, UsbDevice } from '../../shared/types';
import { pickLanAddress, type InterfaceMap } from '../adapters/network';
import { renderQrSvg } from '../adapters/qr';
import { SlideHubServer } from '../adapters/ws-server';
import { Hub } from '../core/hub';
import type { ModeRuntime } from '../core/mode-controller';
import { PresenterService } from '../core/presenter-service';
import type { Settings } from '../core/settings';
import type { Clock, LanDiscovery, PermissionChecker, PresenterCapture, UsbDeviceMonitor } from '../ports';

export interface ServerRuntimeDeps {
  settings: Settings;
  distDir: string;
  discovery: LanDiscovery;
  capture: PresenterCapture;
  permission: PermissionChecker;
  platform: NodeJS.Platform;
  usbMonitor?: UsbDeviceMonitor;
  preferredPort?: number;
  interfaces?: () => InterfaceMap;
  clock?: Clock;
  onView: (view: ServerView) => void;
}

export interface ServerRuntime extends ModeRuntime {
  getView(): ServerView;
  setArmed(armed: boolean): void;
  setTesting(testing: boolean): void;
  setDebounce(ms: number): void;
  setInvertPresenter(invert: boolean): void;
  setPreviewEnabled(enabled: boolean): void;
  sendCommand(command: SlideCommand): void;
  refreshUsbDevices(): Promise<void>;
  setPreferredUsb(deviceId: string): void;
  recheckPermission(): Promise<void>;
}

/** Modo Servidor: Hub + HTTP/WS + beacon UDP + QR + captura do passador + monitor USB. */
export async function startServerRuntime(deps: ServerRuntimeDeps): Promise<ServerRuntime> {
  const clock = deps.clock ?? { now: () => Date.now() };
  const token = randomBytes(16).toString('hex');
  const serverId = randomBytes(6).toString('hex');
  const hub = new Hub({ serverId, token, clock });
  const server = new SlideHubServer({
    hub,
    distDir: deps.distDir,
    preferredPort: deps.preferredPort,
    portAttempts: deps.preferredPort === undefined ? 11 : 1
  });
  const presenter = new PresenterService({
    capture: deps.capture,
    sink: hub,
    clock,
    debounceMs: deps.settings.debounceMs,
    invert: deps.settings.invertPresenter
  });

  let debounceMs = deps.settings.debounceMs;
  let invertPresenter = deps.settings.invertPresenter;
  let preferredUsbId = deps.settings.preferredUsbId;
  let usbDevices: UsbDevice[] = [];
  let captureError: string | null = null;
  let captureStarted = false;
  let permission: PermissionInfo = { granted: true, guidance: null };
  let udpDiscoveryActive = false;
  let serverError: string | null = null;
  let stopped = false;

  const { port } = await server.start();
  const startedAt = clock.now();
  try {
    const ip = pickLanAddress((deps.interfaces ?? os.networkInterfaces)());
    const serverState: ServerState = ip ? 'running' : 'no-network';
    const url = `http://${ip ?? '127.0.0.1'}:${port}/mobile.html?t=${token}`;
    const qrSvg = await renderQrSvg(url);

    const getView = (): ServerView => {
      const state = presenter.getState();
      return {
        serverState: serverError ? 'error' : serverState,
        serverError,
        startedAt,
        udpDiscoveryActive,
        mobileClients: hub.getMobileCount(),
        lastDispatch: hub.getLastDispatch(),
        port,
        ip,
        url,
        qrSvg,
        serverId,
        receivers: hub.getReceivers(),
        armed: state.armed,
        presenterMode: state.mode,
        lastKey: state.lastKey,
        lastSignal: state.lastSignal,
        debounceMs,
        invertPresenter,
        previewEnabled: hub.isDesktopPreviewEnabled(),
        previews: hub.getPreviews(),
        usbDevices,
        preferredUsbId,
        permission,
        captureError
      };
    };
    const emit = () => {
      if (!stopped) deps.onView(getView());
    };
    hub.onChange(emit);

    const startCapture = async () => {
      if (captureStarted) return;
      try {
        await presenter.start();
        captureStarted = true;
        captureError = null;
      } catch (e) {
        captureError = e instanceof Error ? e.message : String(e);
      }
    };

    permission = deps.permission.check(true);
    if (permission.granted) await startCapture();
    try {
      await deps.discovery.advertise(port, serverId);
      udpDiscoveryActive = true;
    } catch (e) {
      udpDiscoveryActive = false;
      serverError = null;
      void e;
    }
    if (deps.usbMonitor) {
      await deps.usbMonitor.start((devices) => {
        usbDevices = devices;
        emit();
      }, 3000);
    }
    emit();

    return {
      getView,
      setArmed: (armed) => {
        presenter.setArmed(armed);
        emit();
      },
      setTesting: (testing) => {
        presenter.setTesting(testing);
        emit();
      },
      setDebounce: (ms) => {
        debounceMs = ms;
        presenter.setDebounce(ms);
        emit();
      },
      setInvertPresenter: (invert) => {
        invertPresenter = invert;
        presenter.setInvert(invert);
        emit();
      },
      setPreviewEnabled: (enabled) => {
        hub.setDesktopPreviewEnabled(enabled);
      },
      sendCommand: (command) => {
        hub.broadcastCommand(command, 'desktop');
      },
      async refreshUsbDevices() {
        if (!deps.usbMonitor) return;
        usbDevices = await deps.usbMonitor.refresh();
        emit();
      },
      setPreferredUsb(deviceId) {
        preferredUsbId = deviceId;
        emit();
      },
      async recheckPermission() {
        permission = deps.permission.check(false);
        if (permission.granted) await startCapture();
        emit();
      },
      async stop() {
        stopped = true;
        await deps.usbMonitor?.stop().catch(() => undefined);
        await presenter.stop().catch(() => undefined);
        await deps.discovery.stopAdvertising().catch(() => undefined);
        await server.stop();
      }
    };
  } catch (e) {
    await deps.usbMonitor?.stop().catch(() => undefined);
    await presenter.stop().catch(() => undefined);
    await deps.discovery.stopAdvertising().catch(() => undefined);
    await server.stop().catch(() => undefined);
    throw e;
  }
}
