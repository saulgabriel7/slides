import type { SlideKey } from '@slidehub/protocol';
import type { DisplayInfo, PermissionInfo, UsbDevice } from '../shared/types';
import type { Settings } from './core/settings';

/** Relógio injetável (testes usam relógio falso). */
export interface Clock {
  now(): number;
}

/** Timers injetáveis (testes avançam o tempo manualmente). */
export interface Timers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Canal de envio para um cliente conectado ao Servidor (WebSocket real ou fake). */
export interface Transport {
  readonly id: string;
  send(data: string): void;
  close(): void;
}

export interface KeyInjector {
  press(key: SlideKey): Promise<void>;
}

/**
 * Captura global do passador USB. Entrega o NOME da tecla ("PageDown", "Period", ...)
 * ou `code:<n>` para teclas desconhecidas. Armado/Pausado vive no PresenterService.
 */
export interface PresenterCapture {
  start(onKey: (keyName: string) => void): Promise<void>;
  stop(): Promise<void>;
}

export interface DiscoveredHub {
  host: string;
  port: number;
  serverId: string;
}

export interface LanDiscovery {
  advertise(port: number, serverId: string): Promise<void>;
  stopAdvertising(): Promise<void>;
  /** Emite a CADA beacon recebido; quem chama decide se conecta. */
  discover(onFound: (hub: DiscoveredHub) => void): Promise<void>;
  stopDiscovering(): Promise<void>;
}

export interface SettingsStore {
  load(): Promise<Settings>;
  save(settings: Settings): Promise<void>;
}

export type PermissionStatus = PermissionInfo;

export interface PermissionChecker {
  /** `prompt=true` pede ao macOS para exibir o diálogo de permissão (uma vez). */
  check(prompt?: boolean): PermissionStatus;
  openSettings(): void;
}

/** Conexão WebSocket cliente (Receptor -> Servidor). */
export interface ClientConnection {
  send(data: string): void;
  close(): void;
  onOpen(cb: () => void): void;
  onMessage(cb: (data: string) => void): void;
  onClose(cb: () => void): void;
}

export type ConnectionFactory = (url: string) => ClientConnection;

/** Monitor de receptores/dispositivos USB externos (sem shell: true). */
export interface UsbDeviceMonitor {
  list(): Promise<UsbDevice[]>;
  start(onChange: (devices: UsbDevice[]) => void, intervalMs?: number): Promise<void>;
  refresh(): Promise<UsbDevice[]>;
  stop(): Promise<void>;
}

export interface CapturedFrame {
  jpegBase64: string;
  width: number;
  height: number;
  capturedAt: number;
  displayLabel?: string;
  permissionMissing?: boolean;
}

/** Captura leve de miniatura JPEG da tela no Receptor (sob demanda). */
export interface ScreenCapture {
  listDisplays(): DisplayInfo[];
  captureJpeg(displayId?: string): Promise<CapturedFrame | null>;
}
