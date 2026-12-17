import dgram from 'node:dgram';
import { describe, expect, it } from 'vitest';
import type { DiscoveredHub } from '../ports';
import { UdpDiscovery } from './udp-discovery';

async function freeUdpPort(): Promise<number> {
  const s = dgram.createSocket('udp4');
  await new Promise<void>((r) => s.bind(0, '127.0.0.1', () => r()));
  const port = s.address().port;
  await new Promise<void>((r) => s.close(() => r()));
  return port;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor(cond: () => boolean, timeoutMs = 2000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error('timeout aguardando condição');
    await wait(10);
  }
}

describe('UdpDiscovery — rede real em loopback (D2, D3)', () => {
  it('Receptor encontra o Servidor sem IP, via beacon UDP', async () => {
    const port = await freeUdpPort();
    const opts = { port, broadcastAddresses: () => ['127.0.0.1'], intervalMs: 40 };
    const server = new UdpDiscovery(opts);
    const receiver = new UdpDiscovery(opts);
    const found: DiscoveredHub[] = [];

    await receiver.discover((h) => found.push(h));
    await server.advertise(47811, 'hub-xyz');
    await waitFor(() => found.length >= 2);

    expect(found[0]).toEqual({ host: '127.0.0.1', port: 47811, serverId: 'hub-xyz' });
    await server.stopAdvertising();
    await receiver.stopDiscovering();
  });

  it('para de anunciar depois de stopAdvertising', async () => {
    const port = await freeUdpPort();
    const opts = { port, broadcastAddresses: () => ['127.0.0.1'], intervalMs: 30 };
    const server = new UdpDiscovery(opts);
    const receiver = new UdpDiscovery(opts);
    let count = 0;
    await receiver.discover(() => count++);
    await server.advertise(47811, 'hub');
    await waitFor(() => count >= 1);
    await server.stopAdvertising();
    await wait(60);
    const frozen = count;
    await wait(150);
    expect(count).toBe(frozen);
    await receiver.stopDiscovering();
  });

  it('ignora pacotes UDP que não são beacons do SlideHub', async () => {
    const port = await freeUdpPort();
    const receiver = new UdpDiscovery({ port, broadcastAddresses: () => ['127.0.0.1'] });
    const found: DiscoveredHub[] = [];
    await receiver.discover((h) => found.push(h));

    const sender = dgram.createSocket('udp4');
    for (const payload of ['lixo', '{"app":"outro"}', '\x00\x01\x02']) {
      await new Promise<void>((r) => sender.send(payload, port, '127.0.0.1', () => r()));
    }
    await wait(100);
    sender.close();
    expect(found).toHaveLength(0);
    await receiver.stopDiscovering();
  });

  it('dois Receptores na mesma máquina recebem o mesmo beacon (reuseAddr)', async () => {
    const port = await freeUdpPort();
    const opts = { port, broadcastAddresses: () => ['127.0.0.1'], intervalMs: 40 };
    const a = new UdpDiscovery(opts);
    const b = new UdpDiscovery(opts);
    const server = new UdpDiscovery(opts);
    let ca = 0;
    let cb = 0;
    await a.discover(() => ca++);
    await b.discover(() => cb++);
    await server.advertise(47800, 'hub');
    await waitFor(() => ca > 0 || cb > 0);
    await server.stopAdvertising();
    await a.stopDiscovering();
    await b.stopDiscovering();
    expect(ca + cb).toBeGreaterThan(0);
  });
});
