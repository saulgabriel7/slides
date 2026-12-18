import { nextBackoff, parseServerMessage, type ReceiverInfo, type SlideCommand } from '@slidehub/protocol';

export interface MobileSocket {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((data: string) => void) | null;
  onclose: (() => void) | null;
}

export interface MobileTimers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export type MobileState = 'connecting' | 'online' | 'reconnecting' | 'unauthorized';

export interface MobilePreviewItem {
  receiverId: string;
  name: string;
  jpegBase64: string;
  capturedAt: number;
  permissionMissing?: boolean;
}

export interface MobileSnapshot {
  state: MobileState;
  receiversOnline: number;
  receiversTotal: number;
  receivers: ReceiverInfo[];
  armed: boolean;
  previewEnabled: boolean;
  previews: Record<string, MobilePreviewItem>;
}

export interface MobileClientOptions {
  url: string;
  token: string;
  clientId: string;
  name: string;
  timers: MobileTimers;
  now: () => number;
  createSocket: (url: string) => MobileSocket;
}

const WATCHDOG_MS = 6000;

/** Cliente WebSocket do Controle Mobile: hello com token, comandos, reconexão e watchdog. */
export class MobileClient {
  private state: MobileState = 'connecting';
  private receiversOnline = 0;
  private receiversTotal = 0;
  private receivers: ReceiverInfo[] = [];
  private armed = false;
  private previewEnabled = false;
  private previews: Record<string, MobilePreviewItem> = {};
  private socket: MobileSocket | null = null;
  private attempt = 0;
  private seq = 0;
  private stopped = true;
  private retryHandle: unknown = null;
  private watchdogHandle: unknown = null;
  private readonly listeners: Array<(s: MobileSnapshot) => void> = [];

  constructor(private readonly opts: MobileClientOptions) {}

  onChange(cb: (s: MobileSnapshot) => void): void {
    this.listeners.push(cb);
  }

  getSnapshot(): MobileSnapshot {
    return {
      state: this.state,
      receiversOnline: this.receiversOnline,
      receiversTotal: this.receiversTotal,
      receivers: this.receivers,
      armed: this.armed,
      previewEnabled: this.previewEnabled,
      previews: this.previews
    };
  }

  setPreviewEnabled(enabled: boolean): void {
    if (this.previewEnabled === enabled) return;
    this.previewEnabled = enabled;
    if (!enabled) {
      this.previews = {};
    }
    if (this.state === 'online' && this.socket) {
      this.socket.send(JSON.stringify({ type: 'preview-subscribe', enabled }));
    }
    this.emit();
  }

  connect(): void {
    this.stopped = false;
    this.open();
  }

  disconnect(): void {
    this.stopped = true;
    this.clearRetry();
    this.clearWatchdog();
    const socket = this.socket;
    this.socket = null;
    socket?.close();
  }

  send(command: SlideCommand): boolean {
    if (this.state !== 'online' || !this.socket) return false;
    this.socket.send(
      JSON.stringify({ type: 'command', command, source: 'mobile', seq: ++this.seq, sentAt: this.opts.now() })
    );
    return true;
  }

  private open(): void {
    this.clearRetry();
    this.state = this.attempt > 0 ? 'reconnecting' : 'connecting';
    this.emit();
    const socket = this.opts.createSocket(this.opts.url);
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.armWatchdog();
      socket.send(
        JSON.stringify({
          type: 'hello',
          clientId: this.opts.clientId,
          name: this.opts.name,
          platform: 'web',
          role: 'mobile',
          token: this.opts.token
        })
      );
    };
    socket.onmessage = (data) => {
      if (this.socket === socket) this.onMessage(socket, data);
    };
    socket.onclose = () => {
      if (this.socket === socket) this.onClose();
    };
  }

  private onMessage(socket: MobileSocket, data: string): void {
    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      return;
    }
    const parsed = parseServerMessage(json);
    if (!parsed.success) return;
    const msg = parsed.data;
    this.armWatchdog();

    switch (msg.type) {
      case 'welcome':
        this.state = 'online';
        this.attempt = 0;
        if (this.previewEnabled) {
          socket.send(JSON.stringify({ type: 'preview-subscribe', enabled: true }));
        }
        this.emit();
        break;
      case 'ping':
        socket.send(JSON.stringify({ type: 'pong', ts: msg.ts }));
        break;
      case 'status':
        this.receivers = msg.receivers;
        this.receiversOnline = msg.receivers.filter((r) => r.state === 'online').length;
        this.receiversTotal = msg.receivers.length;
        this.armed = msg.armed;
        this.emit();
        break;
      case 'preview-update':
        if (this.previewEnabled) {
          this.previews = {
            ...this.previews,
            [msg.receiverId]: {
              receiverId: msg.receiverId,
              name: msg.name,
              jpegBase64: msg.jpegBase64,
              capturedAt: msg.capturedAt,
              permissionMissing: msg.permissionMissing
            }
          };
          this.emit();
        }
        break;
      case 'error':
        if (msg.code === 'unauthorized') {
          this.state = 'unauthorized';
          this.clearWatchdog();
          this.emit();
          socket.close();
        }
        break;
      default:
        break;
    }
  }

  private onClose(): void {
    this.clearWatchdog();
    this.socket = null;
    if (this.stopped || this.state === 'unauthorized') return;
    this.state = 'reconnecting';
    this.receiversOnline = 0;
    this.emit();
    this.retryHandle = this.opts.timers.setTimeout(() => {
      this.retryHandle = null;
      if (!this.stopped) {
        this.attempt++;
        this.open();
      }
    }, nextBackoff(this.attempt));
  }

  private armWatchdog(): void {
    this.clearWatchdog();
    this.watchdogHandle = this.opts.timers.setTimeout(() => {
      this.watchdogHandle = null;
      const socket = this.socket;
      if (!socket) return;
      socket.close();
      this.onClose();
    }, WATCHDOG_MS);
  }

  private clearWatchdog(): void {
    if (this.watchdogHandle !== null) {
      this.opts.timers.clearTimeout(this.watchdogHandle);
      this.watchdogHandle = null;
    }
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

/** Adapta o WebSocket do navegador à interface testável. */
export function createBrowserSocket(url: string): MobileSocket {
  const ws = new WebSocket(url);
  const adapter: MobileSocket = {
    send: (d) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(d);
    },
    close: () => ws.close(),
    onopen: null,
    onmessage: null,
    onclose: null
  };
  ws.onopen = () => adapter.onopen?.();
  ws.onmessage = (e: MessageEvent) => {
    if (typeof e.data === 'string') adapter.onmessage?.(e.data);
  };
  ws.onclose = () => adapter.onclose?.();
  ws.onerror = () => ws.close();
  return adapter;
}
