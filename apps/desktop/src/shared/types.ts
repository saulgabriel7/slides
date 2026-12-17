import type { AppMode, ReceiverInfo, SlideCommand, SlideKey } from '@slidehub/protocol';

export interface Settings {
  mode: AppMode | null;
  remember: boolean;
  debounceMs: number;
  manualHost: string;
  startMinimized: boolean;
  deviceName: string;
}

export interface PermissionInfo {
  granted: boolean;
  /** Texto orientativo para o usuário quando `granted` é falso. */
  guidance: string | null;
}

export interface ServerView {
  port: number;
  /** IPv4 da LAN usado no QR Code; null se nenhuma rede foi detectada. */
  ip: string | null;
  /** URL do Controle Mobile (com token da sessão). */
  url: string;
  qrSvg: string;
  serverId: string;
  receivers: ReceiverInfo[];
  armed: boolean;
  lastKey: string | null;
  debounceMs: number;
  permission: PermissionInfo;
  captureError: string | null;
}

export interface ReceiverView {
  state: 'searching' | 'connecting' | 'online' | 'incompatible';
  server: string | null;
  detail: string | null;
  lastCommand: { command: SlideCommand; at: number } | null;
  name: string;
  manualHost: string;
  permission: PermissionInfo;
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
  setDebounce(ms: number): Promise<void>;
  sendCommand(command: SlideCommand): Promise<void>;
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
  setDebounce: 'slidehub:set-debounce',
  sendCommand: 'slidehub:send-command',
  setManualHost: 'slidehub:set-manual-host',
  setStartMinimized: 'slidehub:set-start-minimized',
  testKey: 'slidehub:test-key',
  hideToTray: 'slidehub:hide-to-tray',
  openPermissionSettings: 'slidehub:open-permission-settings',
  recheckPermission: 'slidehub:recheck-permission',
  state: 'slidehub:state'
} as const;
