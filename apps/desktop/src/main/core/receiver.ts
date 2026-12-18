import {
  PREVIEW_DEFAULT_INTERVAL_MS,
  PROTOCOL_VERSION,
  commandToNativeKey,
  parseServerMessage,
  type Platform,
  type SlideCommand
} from '@slidehub/protocol';
import type { DisplayInfo } from '../../shared/types';
import type {
  ClientConnection,
  ConnectionFactory,
  DiscoveredHub,
  KeyInjector,
  LanDiscovery,
  ScreenCapture,
  Timers
} from '../ports';
import { nextBackoff, parseHostPort, toWsUrl, type HostPort } from './reconnect';

export type ReceiverState = 'searching' | 'connecting' | 'online' | 'incompatible';

export interface ReceiverSnapshot {
  state: ReceiverState;
  /** `host:porta` do Servidor atual/último, se houver. */
  server: string | null;
  latencyMs: number | null;
  detail: string | null;
  lastCommand: { command: SlideCommand; at: number } | null;
  displays: DisplayInfo[];
  selectedDisplayId: string;
  previewActive: boolean;
  screenPermissionMissing: boolean;
}

export interface ReceiverOptions {
  name: string;
  clientId: string;
  platform: Platform;
  manualHost: string;
  discovery: LanDiscovery;
  injector: KeyInjector;
  connect: ConnectionFactory;
  timers: Timers;
  screenCapture?: ScreenCapture;
  preferredDisplayId?: string;
  /** Tempo sem beacon antes de usar o IP manual. */
  fallbackAfterMs?: number;
}

const DEFAULT_FALLBACK_MS = 5000;
/** Sem nenhuma mensagem do Servidor (ping a cada 2 s) por este tempo → rede caiu. */
const WATCHDOG_MS = 6000;
const MANUAL_AFTER_ATTEMPTS = 3;
const POST_COMMAND_CAPTURE_DELAY_MS = 250;

function chooseDisplayId(displays: DisplayInfo[], preferredId: string): string {
  if (preferredId && displays.some((d) => d.id === preferredId)) return preferredId;
  return displays.find((d) => !d.isPrimary)?.id ?? displays[0]?.id ?? '';
}

/**
 * Controlador do Receptor: descoberta → conexão → comandos → injeção de tecla,
 * com reconexão automática (backoff) e fallback por IP manual. Sem I/O próprio.
 */
export class ReceiverController {
  private state: ReceiverState = 'searching';
  private server: string | null = null;
  private latencyMs: number | null = null;
  private incompatibleDetail: string | null = null;
  private injectError: string | null = null;
  private lastCommand: ReceiverSnapshot['lastCommand'] = null;

  private conn: ClientConnection | null = null;
  private lastTarget: HostPort | null = null;
  private attempt = 0;
  private lastSeq = 0;
  private retryHandle: unknown = null;
  private watchdogHandle: unknown = null;
  private previewTimerHandle: unknown = null;
  private postCommandTimerHandle: unknown = null;
  private previewActive = false;
  private previewIntervalMs: number = PREVIEW_DEFAULT_INTERVAL_MS;
  private screenPermissionMissing = false;
  private capturing = false;
  private displays: DisplayInfo[] = [];
  private selectedDisplayId = '';
  private stopped = true;
  private manualHost: string;
  private queue: Promise<void> = Promise.resolve();
  private readonly listeners: Array<(s: ReceiverSnapshot) => void> = [];

  constructor(private readonly opts: ReceiverOptions) {
    this.manualHost = opts.manualHost;
    this.refreshDisplays(opts.preferredDisplayId ?? '');
  }

  onState(cb: (s: ReceiverSnapshot) => void): void {
    this.listeners.push(cb);
  }

  getSnapshot(): ReceiverSnapshot {
    return {
      state: this.state,
      server: this.server,
      latencyMs: this.latencyMs,
      detail: this.incompatibleDetail ?? this.injectError,
      lastCommand: this.lastCommand,
      displays: this.displays,
      selectedDisplayId: this.selectedDisplayId,
      previewActive: this.previewActive,
      screenPermissionMissing: this.screenPermissionMissing
    };
  }

  async start(): Promise<void> {
    this.stopped = false;
    this.refreshDisplays(this.selectedDisplayId);
    this.state = 'searching';
    this.emit();
    await this.opts.discovery.discover((hub) => this.onBeacon(hub));
    this.scheduleRetry();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.stopPreview();
    this.clearRetry();
    this.clearWatchdog();
    await this.opts.discovery.stopDiscovering();
    const conn = this.conn;
    this.conn = null;
    conn?.close();
  }

  setManualHost(host: string): void {
    this.manualHost = host;
    if (!this.stopped && this.state === 'searching') this.scheduleRetry();
  }

  setSelectedDisplay(displayId: string): void {
    this.refreshDisplays(displayId);
    this.emit();
    if (this.previewActive) {
      void this.captureAndSend();
    }
  }

  private onBeacon(hub: DiscoveredHub): void {
    if (this.stopped || this.state !== 'searching') return;
    this.connectTo({ host: hub.host, port: hub.port });
  }

  private connectTo(target: HostPort): void {
    this.clearRetry();
    this.lastTarget = target;
    this.server = `${target.host}:${target.port}`;
    this.state = 'connecting';
    this.emit();

    const conn = this.opts.connect(toWsUrl(target));
    this.conn = conn;
    conn.onOpen(() => {
      if (this.conn !== conn) return;
      conn.send(
        JSON.stringify({
          type: 'hello',
          clientId: this.opts.clientId,
          name: this.opts.name,
          platform: this.opts.platform,
          role: 'receiver'
        })
      );
    });
    conn.onMessage((data) => {
      if (this.conn === conn) this.onMessage(conn, data);
    });
    conn.onClose(() => {
      if (this.conn === conn) this.onClose();
    });
  }

  private onMessage(conn: ClientConnection, data: string): void {
    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      return;
    }
    if (this.isIncompatibleWelcome(json)) {
      this.state = 'incompatible';
      this.incompatibleDetail = 'Versão do protocolo incompatível: atualize o SlideHub em todos os computadores.';
      this.emit();
      conn.close();
      return;
    }
    const parsed = parseServerMessage(json);
    if (!parsed.success) return;
    const msg = parsed.data;
    if (this.state === 'online' || msg.type === 'welcome') this.armWatchdog();

    switch (msg.type) {
      case 'welcome':
        this.state = 'online';
        this.attempt = 0;
        this.lastSeq = 0;
        this.incompatibleDetail = null;
        this.emit();
        break;
      case 'ping':
        conn.send(JSON.stringify({ type: 'pong', ts: msg.ts }));
        break;
      case 'command':
        if (this.state !== 'online' || msg.seq <= this.lastSeq) return;
        this.lastSeq = msg.seq;
        this.lastCommand = { command: msg.command, at: Date.now() };
        this.inject(msg.command);
        if (this.previewActive) this.schedulePostCommandCapture();
        this.emit();
        break;
      case 'preview-config':
        if (msg.enabled) {
          this.startPreview(msg.intervalMs);
        } else {
          this.stopPreview();
          this.emit();
        }
        break;
      case 'status': {
        const self = msg.receivers.find((r) => r.id === this.opts.clientId);
        if (self && self.latencyMs !== this.latencyMs) {
          this.latencyMs = self.latencyMs;
          this.emit();
        }
        break;
      }
      default:
        break;
    }
  }

  private isIncompatibleWelcome(json: unknown): boolean {
    if (typeof json !== 'object' || json === null) return false;
    const m = json as { type?: unknown; protocolVersion?: unknown };
    return m.type === 'welcome' && m.protocolVersion !== PROTOCOL_VERSION;
  }

  private inject(command: SlideCommand): void {
    const key = commandToNativeKey(command);
    this.queue = this.queue
      .then(() => this.opts.injector.press(key))
      .then(
        () => {
          if (this.injectError !== null) {
            this.injectError = null;
            this.emit();
          }
        },
        (error: unknown) => {
          this.injectError = error instanceof Error ? error.message : String(error);
          this.emit();
        }
      );
  }

  private armWatchdog(): void {
    this.clearWatchdog();
    this.watchdogHandle = this.opts.timers.setTimeout(() => {
      this.watchdogHandle = null;
      const conn = this.conn;
      if (!conn) return;
      conn.close();
      this.onClose();
    }, WATCHDOG_MS);
  }

  private clearWatchdog(): void {
    if (this.watchdogHandle !== null) {
      this.opts.timers.clearTimeout(this.watchdogHandle);
      this.watchdogHandle = null;
    }
  }

  private onClose(): void {
    this.clearWatchdog();
    this.stopPreview();
    this.conn = null;
    this.latencyMs = null;
    if (this.stopped || this.state === 'incompatible') return;
    this.state = 'searching';
    this.emit();
    this.scheduleRetry();
  }

  private refreshDisplays(preferredId: string): void {
    if (!this.opts.screenCapture) return;
    this.displays = this.opts.screenCapture.listDisplays();
    this.selectedDisplayId = chooseDisplayId(this.displays, preferredId);
  }

  private startPreview(intervalMs: number): void {
    this.previewIntervalMs = intervalMs;
    const wasActive = this.previewActive;
    this.previewActive = true;
    this.refreshDisplays(this.selectedDisplayId);
    this.emit();
    this.clearPreviewTimer();
    this.scheduleNextPreviewTick();
    if (!wasActive) {
      void this.captureAndSend();
    }
  }

  private stopPreview(): void {
    this.previewActive = false;
    this.screenPermissionMissing = false;
    this.clearPreviewTimer();
    this.clearPostCommandTimer();
  }

  private scheduleNextPreviewTick(): void {
    this.clearPreviewTimer();
    if (!this.previewActive || this.stopped || this.state !== 'online') return;
    this.previewTimerHandle = this.opts.timers.setTimeout(() => {
      this.previewTimerHandle = null;
      if (!this.previewActive || this.stopped || this.state !== 'online') return;
      void this.captureAndSend();
      this.scheduleNextPreviewTick();
    }, this.previewIntervalMs);
  }

  private schedulePostCommandCapture(): void {
    this.clearPostCommandTimer();
    if (!this.previewActive || this.stopped || this.state !== 'online') return;
    this.postCommandTimerHandle = this.opts.timers.setTimeout(() => {
      this.postCommandTimerHandle = null;
      void this.captureAndSend();
    }, POST_COMMAND_CAPTURE_DELAY_MS);
  }

  private clearPreviewTimer(): void {
    if (this.previewTimerHandle !== null) {
      this.opts.timers.clearTimeout(this.previewTimerHandle);
      this.previewTimerHandle = null;
    }
  }

  private clearPostCommandTimer(): void {
    if (this.postCommandTimerHandle !== null) {
      this.opts.timers.clearTimeout(this.postCommandTimerHandle);
      this.postCommandTimerHandle = null;
    }
  }

  private async captureAndSend(): Promise<void> {
    if (!this.previewActive || this.stopped || this.state !== 'online' || !this.conn || !this.opts.screenCapture) {
      return;
    }
    if (this.capturing) return;
    const conn = this.conn;
    this.capturing = true;
    try {
      const frame = await this.opts.screenCapture.captureJpeg(this.selectedDisplayId || undefined);
      if (!this.previewActive || this.stopped || this.state !== 'online' || this.conn !== conn || !frame) {
        return;
      }
      const missing = frame.permissionMissing === true;
      if (missing !== this.screenPermissionMissing) {
        this.screenPermissionMissing = missing;
        this.emit();
      }
      conn.send(
        JSON.stringify({
          type: 'preview-frame',
          jpegBase64: frame.jpegBase64,
          width: frame.width,
          height: frame.height,
          capturedAt: frame.capturedAt,
          displayLabel: frame.displayLabel,
          permissionMissing: frame.permissionMissing
        })
      );
    } finally {
      this.capturing = false;
    }
  }

  private pickTarget(): HostPort | null {
    const manual = parseHostPort(this.manualHost);
    if (this.lastTarget && (this.attempt < MANUAL_AFTER_ATTEMPTS || !manual)) return this.lastTarget;
    return manual ?? this.lastTarget;
  }

  private scheduleRetry(): void {
    this.clearRetry();
    if (this.stopped || this.state !== 'searching') return;
    const target = this.pickTarget();
    if (!target) return;
    const delay = this.lastTarget ? nextBackoff(this.attempt) : (this.opts.fallbackAfterMs ?? DEFAULT_FALLBACK_MS);
    this.retryHandle = this.opts.timers.setTimeout(() => {
      this.retryHandle = null;
      if (this.stopped || this.state !== 'searching') return;
      const chosen = this.pickTarget();
      if (!chosen) return;
      this.attempt++;
      this.connectTo(chosen);
    }, delay);
  }

  private clearRetry(): void {
    if (this.retryHandle !== null) {
      this.opts.timers.clearTimeout(this.retryHandle);
      this.retryHandle = null;
    }
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    for (const cb of this.listeners) cb(snapshot);
  }
}
