import dgram from 'node:dgram';
import os from 'node:os';
import { BEACON_PORT, decodeBeacon, encodeBeacon } from '@slidehub/protocol';
import type { DiscoveredHub, LanDiscovery } from '../ports';
import { listBroadcastAddresses } from './network';

export interface UdpDiscoveryOptions {
  /** Porta UDP do beacon (padrão 47800). */
  port?: number;
  /** Portas de destino do anúncio (padrão: `port`). Usado em testes com vários Receptores no mesmo PC. */
  sendPorts?: number[];
  broadcastAddresses?: () => string[];
  intervalMs?: number;
}

function bind(socket: dgram.Socket, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.once('error', reject);
    socket.bind(port, () => {
      socket.off('error', reject);
      resolve();
    });
  });
}

function closeSocket(socket: dgram.Socket): Promise<void> {
  return new Promise((resolve) => {
    try {
      socket.close(() => resolve());
    } catch {
      resolve();
    }
  });
}

/** Descoberta zero-config por UDP broadcast (sem mDNS: AP/switch de evento costumam bloquear multicast). */
export class UdpDiscovery implements LanDiscovery {
  private readonly port: number;
  private readonly sendPorts: number[];
  private readonly addresses: () => string[];
  private readonly intervalMs: number;
  private advertiser: { socket: dgram.Socket; timer: NodeJS.Timeout } | null = null;
  private listener: dgram.Socket | null = null;

  constructor(opts: UdpDiscoveryOptions = {}) {
    this.port = opts.port ?? BEACON_PORT;
    this.sendPorts = opts.sendPorts ?? [this.port];
    this.addresses = opts.broadcastAddresses ?? (() => listBroadcastAddresses(os.networkInterfaces()));
    this.intervalMs = opts.intervalMs ?? 1000;
  }

  async advertise(port: number, serverId: string): Promise<void> {
    await this.stopAdvertising();
    const socket = dgram.createSocket({ type: 'udp4' });
    socket.on('error', () => undefined);
    await bind(socket, 0);
    socket.setBroadcast(true);
    const payload = Buffer.from(encodeBeacon({ serverId, port }));
    const sendAll = () => {
      for (const address of this.addresses()) {
        for (const port of this.sendPorts) socket.send(payload, port, address, () => undefined);
      }
    };
    sendAll();
    const timer = setInterval(sendAll, this.intervalMs);
    this.advertiser = { socket, timer };
  }

  async stopAdvertising(): Promise<void> {
    const adv = this.advertiser;
    this.advertiser = null;
    if (!adv) return;
    clearInterval(adv.timer);
    await closeSocket(adv.socket);
  }

  async discover(onFound: (hub: DiscoveredHub) => void): Promise<void> {
    await this.stopDiscovering();
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    socket.on('error', () => undefined);
    socket.on('message', (msg, rinfo) => {
      const beacon = decodeBeacon(msg);
      if (beacon) onFound({ host: rinfo.address, port: beacon.port, serverId: beacon.serverId });
    });
    await bind(socket, this.port);
    this.listener = socket;
  }

  async stopDiscovering(): Promise<void> {
    const socket = this.listener;
    this.listener = null;
    if (socket) await closeSocket(socket);
  }
}
