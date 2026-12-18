import type { AppMode, ReceiverInfo, SlideCommand, SlideKey } from '@slidehub/protocol';

export interface UsbDevice {
  /** Identificador estável `vendorId:productId` (ex.: `046d:c52b`). */
  id: string;
  name: string;
  manufacturer: string | null;
  vendorId: string;
  productId: string;
}

export interface DisplayInfo {
  id: string;
  label: string;
  isPrimary: boolean;
  width: number;
  height: number;
}

export interface PreviewFrameInfo {
  receiverId: string;
  name: string;
  jpegBase64: string;
  width: number;
  height: number;
  capturedAt: number;
  displayLabel?: string;
  permissionMissing?: boolean;
}

export type PresenterMode = 'armed' | 'paused' | 'testing';

export interface PresenterSignal {
  key: string;
  command: SlideCommand | null;
  at: number;
  count: number;
}

export interface Settings {
  mode: AppMode | null;
  remember: boolean;
  debounceMs: number;
  manualHost: string;
  startMinimized: boolean;
  deviceName: string;
  preferredUsbId: string;
  invertPresenter: boolean;
}

export interface PermissionInfo {
  granted: boolean;
  /** Texto orientativo para o usuário quando `granted` é falso. */
  guidance: string | null;
}

export type ServerState = 'running' | 'no-network' | 'error';

export type DispatchSource = 'presenter' | 'mobile' | 'desktop';

export interface LastDispatch {
  command: SlideCommand;
  source: DispatchSource;
  at: number;
  deliveredCount: number;
  seq: number;
}

export interface ServerView {
  serverState: ServerState;
  serverError: string | null;
  startedAt: number | null;
  udpDiscoveryActive: boolean;
  mobileClients: number;
  lastDispatch: LastDispatch | null;
  port: number;
  /** IPv4 da LAN usado no QR Code; null se nenhuma rede foi detectada. */
  ip: string | null;
  /** URL do Controle Mobile (com token da sessão). */
  url: string;
  qrSvg: string;
  serverId: string;
  receivers: ReceiverInfo[];
  armed: boolean;
  presenterMode: PresenterMode;
  lastKey: string | null;
  lastSignal: PresenterSignal | null;
  debounceMs: number;
  invertPresenter: boolean;
  previewEnabled: boolean;
  previews: Record<string, PreviewFrameInfo>;
  usbDevices: UsbDevice[];
  preferredUsbId: string;
  permission: PermissionInfo;
  captureError: string | null;
}

export interface ReceiverView {
  state: 'searching' | 'connecting' | 'online' | 'incompatible';
  server: string | null;
  latencyMs: number | null;
  detail: string | null;
  lastCommand: { command: SlideCommand; at: number } | null;
  name: string;
  manualHost: string;
  permission: PermissionInfo;
  displays: DisplayInfo[];
  selectedDisplayId: string;
  previewActive: boolean;
  screenPermissionMissing: boolean;
}

export interface AppView {
  mode: AppMode | null;
  settings: Settings;
  error: string | null;
  server: ServerView | null;
  receiver: ReceiverView | null;
  platform: string;
  version: string;
}

/** API mínima exposta pelo preload (contextBridge). */
export interface SlideHubBridge {
  getState(): Promise<AppView>;
  chooseMode(mode: AppMode, remember: boolean): Promise<AppView>;
  switchMode(): Promise<AppView>;
  setArmed(armed: boolean): Promise<void>;
  setTesting(testing: boolean): Promise<void>;
  setDebounce(ms: number): Promise<void>;
  setInvertPresenter(invert: boolean): Promise<void>;
  setPreviewEnabled(enabled: boolean): Promise<void>;
  setPreviewDisplay(displayId: string): Promise<void>;
  sendCommand(command: SlideCommand): Promise<void>;
  refreshUsbDevices(): Promise<void>;
  setPreferredUsb(deviceId: string): Promise<void>;
  setManualHost(host: string): Promise<void>;
  setStartMinimized(value: boolean): Promise<void>;
  testKey(key: SlideKey): Promise<{ ok: boolean; error: string | null }>;
  hideToTray(): Promise<void>;
  openPermissionSettings(): Promise<void>;
  recheckPermission(): Promise<void>;
  onState(callback: (view: AppView) => void): () => void;
}

export const IPC = {
  getState: 'slidehub:get-state',
  chooseMode: 'slidehub:choose-mode',
  switchMode: 'slidehub:switch-mode',
  setArmed: 'slidehub:set-armed',
  setTesting: 'slidehub:set-testing',
  setDebounce: 'slidehub:set-debounce',
  setInvertPresenter: 'slidehub:set-invert-presenter',
  setPreviewEnabled: 'slidehub:set-preview-enabled',
  setPreviewDisplay: 'slidehub:set-preview-display',
  sendCommand: 'slidehub:send-command',
  refreshUsbDevices: 'slidehub:refresh-usb',
  setPreferredUsb: 'slidehub:set-preferred-usb',
  setManualHost: 'slidehub:set-manual-host',
  setStartMinimized: 'slidehub:set-start-minimized',
  testKey: 'slidehub:test-key',
  hideToTray: 'slidehub:hide-to-tray',
  openPermissionSettings: 'slidehub:open-permission-settings',
  recheckPermission: 'slidehub:recheck-permission',
  state: 'slidehub:state'
} as const;
