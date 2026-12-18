import { timingSafeEqual } from 'node:crypto';
import {
  PROTOCOL_VERSION,
  parseClientMessage,
  type ClientMessage,
  type ClientRole,
  type CommandSource,
  type Platform,
  type ReceiverInfo,
  type ServerMessage,
  type SlideCommand
} from '@slidehub/protocol';
import type { DispatchSource, LastDispatch } from '../../shared/types';
import type { Clock, Transport } from '../ports';

const MAX_LATENCY_SAMPLES = 5;
const DEFAULT_MAX_MISSED = 3;
const HELLO_TIMEOUT_MS = 5000;

function safeTokenEquals(a: string | undefined, b: string): boolean {
  if (typeof a !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.byteLength !== bufB.byteLength) return false;
  return timingSafeEqual(bufA, bufB);
}

interface ClientState {
  transport: Transport;
  connectedAt: number;
  role: ClientRole | null;
  clientId: string | null;
  name: string;
  platform: Platform | undefined;
  samples: number[];
  awaitingPong: boolean;
  missed: number;
}

export interface HubOptions {
  serverId: string;
  token: string;
  clock: Clock;
  maxMissedPongs?: number;
}

export interface BroadcastResult {
  seq: number;
  delivered: number;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
}

/**
 * Núcleo do Servidor: registro de clientes, autenticação do mobile por token,
 * broadcast de comandos, latência por ping/pong e status. Sem I/O próprio —
 * tudo passa por `Transport`, o que o torna 100% testável.
 */
export class Hub {
  private readonly clients = new Map<string, ClientState>();
  private readonly offline = new Map<string, { name: string; platform: Platform | undefined }>();
  private readonly listeners: Array<() => void> = [];
  private seq = 0;
  private presenter = { armed: false, lastKey: null as string | null };
  private lastDispatch: LastDispatch | null = null;
  private readonly maxMissed: number;

  constructor(private readonly opts: HubOptions) {
    this.maxMissed = opts.maxMissedPongs ?? DEFAULT_MAX_MISSED;
  }

  onChange(cb: () => void): void {
    this.listeners.push(cb);
  }

  connect(transport: Transport): void {
    this.clients.set(transport.id, {
      transport,
      connectedAt: this.opts.clock.now(),
      role: null,
      clientId: null,
      name: '',
      platform: undefined,
      samples: [],
      awaitingPong: false,
      missed: 0
    });
  }

  receive(transportId: string, raw: string): void {
    const client = this.clients.get(transportId);
    if (!client) return;

    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      this.sendError(client, 'invalid_message', 'JSON inválido');
      return;
    }
    const parsed = parseClientMessage(json);
    if (!parsed.success) {
      this.sendError(client, 'invalid_message', 'Mensagem fora do protocolo');
      return;
    }
    this.handle(client, parsed.data);
  }

  disconnect(transportId: string): void {
    const client = this.clients.get(transportId);
    if (!client) return;
    this.clients.delete(transportId);
    if (client.role === 'receiver' && client.clientId) {
      this.offline.set(client.clientId, { name: client.name, platform: client.platform });
    }
    this.afterChange();
  }

  broadcastCommand(command: SlideCommand, source: CommandSource): BroadcastResult {
    const seq = ++this.seq;
    const issuedAt = this.opts.clock.now();
    const payload = this.encode({ type: 'command', command, seq, issuedAt });
    let delivered = 0;
    for (const client of this.clients.values()) {
      if (client.role !== 'receiver') continue;
      try {
        client.transport.send(payload);
        delivered++;
      } catch {
        // socket quebrado: o evento 'close' do transporte fará a limpeza.
      }
    }
    const dispatchSource: DispatchSource = source === 'usb' ? 'presenter' : source;
    this.lastDispatch = { command, source: dispatchSource, at: issuedAt, deliveredCount: delivered, seq };
    this.notify();
    return { seq, delivered };
  }

  getMobileCount(): number {
    let count = 0;
    for (const client of this.clients.values()) {
      if (client.role === 'mobile') count++;
    }
    return count;
  }

  getLastDispatch(): LastDispatch | null {
    return this.lastDispatch;
  }

  /** Chamado periodicamente (2 s) pelo adaptador: ping, detecção de queda e status. */
  tick(): void {
    const now = this.opts.clock.now();
    const ping = this.encode({ type: 'ping', ts: now });
    for (const client of [...this.clients.values()]) {
      if (client.role === null) {
        if (now - client.connectedAt >= HELLO_TIMEOUT_MS) this.drop(client);
        continue;
      }
      if (client.awaitingPong) client.missed++;
      if (client.missed >= this.maxMissed) {
        this.drop(client);
        continue;
      }
      client.awaitingPong = true;
      try {
        client.transport.send(ping);
      } catch {
        // tratado como falta de pong
      }
    }
    this.afterChange();
  }

  setPresenterState(state: { armed: boolean; lastKey: string | null }): void {
    const safeLastKey = state.lastKey?.startsWith('code:') ? null : state.lastKey;
    this.presenter = { armed: state.armed, lastKey: safeLastKey };
    this.afterChange();
  }

  getReceivers(): ReceiverInfo[] {
    const online: ReceiverInfo[] = [];
    for (const client of this.clients.values()) {
      if (client.role !== 'receiver' || !client.clientId) continue;
      online.push({
        id: client.clientId,
        name: client.name,
        platform: client.platform,
        latencyMs: median(client.samples),
        state: 'online'
      });
    }
    const off: ReceiverInfo[] = [...this.offline].map(([id, info]) => ({
      id,
      name: info.name,
      platform: info.platform,
      latencyMs: null,
      state: 'offline' as const
    }));
    return [...online, ...off];
  }

  private handle(client: ClientState, msg: ClientMessage): void {
    if (msg.type === 'hello') {
      this.handleHello(client, msg);
      return;
    }
    if (client.role === null) {
      this.sendError(client, 'hello_required', 'Envie hello primeiro');
      return;
    }
    if (msg.type === 'pong') {
      const rtt = this.opts.clock.now() - msg.ts;
      client.awaitingPong = false;
      client.missed = 0;
      if (rtt >= 0) {
        client.samples.push(rtt);
        if (client.samples.length > MAX_LATENCY_SAMPLES) client.samples.shift();
      }
      this.notify();
      return;
    }
    if (msg.type === 'command') {
      if (client.role !== 'mobile') {
        this.sendError(client, 'forbidden', 'Somente o controle mobile pode enviar comandos');
        return;
      }
      this.broadcastCommand(msg.command, 'mobile');
    }
  }

  private handleHello(client: ClientState, msg: Extract<ClientMessage, { type: 'hello' }>): void {
    if (msg.role === 'mobile' && !safeTokenEquals(msg.token, this.opts.token)) {
      this.sendError(client, 'unauthorized', 'Token inválido. Escaneie o QR Code novamente.');
      this.clients.delete(client.transport.id);
      client.transport.close();
      return;
    }
    if (msg.role === 'receiver') {
      for (const other of [...this.clients.values()]) {
        if (other !== client && other.role === 'receiver' && other.clientId === msg.clientId) {
          this.clients.delete(other.transport.id);
          other.transport.close();
        }
      }
      this.offline.delete(msg.clientId);
    }
    client.role = msg.role;
    client.clientId = msg.clientId;
    client.name = msg.name;
    client.platform = msg.platform;
    this.send(client, { type: 'welcome', protocolVersion: PROTOCOL_VERSION, serverId: this.opts.serverId });
    this.afterChange();
  }

  private drop(client: ClientState): void {
    this.clients.delete(client.transport.id);
    if (client.role === 'receiver' && client.clientId) {
      this.offline.set(client.clientId, { name: client.name, platform: client.platform });
    }
    try {
      client.transport.close();
    } catch {
      // já fechado
    }
  }

  private afterChange(): void {
    const status = this.encode({
      type: 'status',
      receivers: this.getReceivers(),
      armed: this.presenter.armed,
      lastKey: this.presenter.lastKey
    });
    for (const client of this.clients.values()) {
      if (client.role !== 'mobile' && client.role !== 'receiver') continue;
      try {
        client.transport.send(status);
      } catch {
        // ignorado
      }
    }
    this.notify();
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }

  private sendError(client: ClientState, code: string, message: string): void {
    this.send(client, { type: 'error', code, message });
  }

  private send(client: ClientState, msg: ServerMessage): void {
    try {
      client.transport.send(this.encode(msg));
    } catch {
      // ignorado
    }
  }

  private encode(msg: ServerMessage): string {
    return JSON.stringify(msg);
  }
}
