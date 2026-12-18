import dgram from 'node:dgram';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SlideKey } from '@slidehub/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { DEFAULT_SETTINGS, type Settings } from '../core/settings';
import { createWsConnection } from '../adapters/ws-client';
import { UdpDiscovery } from '../adapters/udp-discovery';
import type { KeyInjector, PermissionChecker, PresenterCapture, ScreenCapture } from '../ports';
import { startReceiverRuntime, type ReceiverRuntime } from './receiver-runtime';
import { startServerRuntime, type ServerRuntime } from './server-runtime';
import type { ServerView } from '../../shared/types';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond: () => boolean, label: string, timeoutMs = 6000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error(`timeout: ${label}`);
    await wait(10);
  }
}

async function freeUdpPort(): Promise<number> {
  const s = dgram.createSocket('udp4');
  await new Promise<void>((r) => s.bind(0, '127.0.0.1', () => r()));
  const port = s.address().port;
  await new Promise<void>((r) => s.close(() => r()));
  return port;
}

async function freeUdpPorts(n: number): Promise<number[]> {
  const ports: number[] = [];
  while (ports.length < n) {
    const p = await freeUdpPort();
    if (!ports.includes(p)) ports.push(p);
  }
  return ports;
}

class FakeCapture implements PresenterCapture {
  private handler: ((k: string) => void) | null = null;
  async start(onKey: (k: string) => void) {
    this.handler = onKey;
  }
  async stop() {
    this.handler = null;
  }
  press(key: string) {
    this.handler?.(key);
  }
}

class RecordingInjector implements KeyInjector {
  pressed: Array<{ key: SlideKey; at: number }> = [];
  async press(key: SlideKey) {
    this.pressed.push({ key, at: performance.now() });
  }
  keys() {
    return this.pressed.map((p) => p.key);
  }
}

const granted: PermissionChecker = { check: () => ({ granted: true, guidance: null }), openSettings: () => undefined };
const realTimers = {
  setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
  clearTimeout: (h: unknown) => clearTimeout(h as NodeJS.Timeout)
};
const lanInterfaces = () => ({
  en0: [{ address: '192.168.1.50', netmask: '255.255.255.0', family: 'IPv4' as const, internal: false, mac: '', cidr: null }]
});

let dist: string;
let udpPorts: number[];
let server: ServerRuntime | null = null;
let receivers: ReceiverRuntime[] = [];
let sockets: WebSocket[] = [];

/** Servidor anuncia para todas as portas; cada Receptor escuta a sua (no mesmo PC, unicast em loopback vai a um só socket). */
const serverDiscovery = () =>
  new UdpDiscovery({ port: udpPorts[0]!, sendPorts: udpPorts, broadcastAddresses: () => ['127.0.0.1'], intervalMs: 50 });
const receiverDiscovery = (i: number) =>
  new UdpDiscovery({ port: udpPorts[i]!, broadcastAddresses: () => ['127.0.0.1'], intervalMs: 50 });
const settings = (name: string, extra: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, deviceName: name, ...extra });

beforeEach(async () => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'slidehub-e2e-'));
  fs.mkdirSync(path.join(dist, 'assets'));
  fs.writeFileSync(path.join(dist, 'mobile.html'), '<title>mobile</title>');
  udpPorts = await freeUdpPorts(3);
});

afterEach(async () => {
  sockets.forEach((s) => s.terminate());
  sockets = [];
  await Promise.all(receivers.map((r) => r.stop()));
  receivers = [];
  await server?.stop();
  server = null;
});

async function bootServer(capture: FakeCapture, preferredPort = 0) {
  let view: ServerView | null = null;
  server = await startServerRuntime({
    settings: settings('central'),
    distDir: dist,
    discovery: serverDiscovery(),
    capture,
    permission: granted,
    platform: 'linux',
    preferredPort,
    interfaces: lanInterfaces,
    onView: (v) => (view = v)
  });
  return { getView: () => view ?? server!.getView() };
}

async function bootReceivers(n: number) {
  const injectors: RecordingInjector[] = [];
  for (let i = 0; i < n; i++) {
    const injector = new RecordingInjector();
    injectors.push(injector);
    receivers.push(
      await startReceiverRuntime({
        settings: settings(`Tela ${i + 1}`),
        platform: 'darwin',
        discovery: receiverDiscovery(i),
        injector,
        permission: granted,
        connect: createWsConnection,
        timers: realTimers,
        clientId: `tela-${i + 1}`,
        onView: () => undefined
      })
    );
  }
  return injectors;
}

describe('E2E em processo: Servidor + 3 Receptores + mobile (H4)', () => {
  it('passador USB → 3 Receptores injetam Right/Left/B quase simultaneamente', { timeout: 20_000 }, async () => {
    const capture = new FakeCapture();
    const { getView } = await bootServer(capture);
    const injectors = await bootReceivers(3);

    await waitFor(() => getView().receivers.filter((r) => r.state === 'online').length === 3, '3 receptores online');

    // Pausado (padrão): nada acontece, mas a "última tecla" aparece.
    capture.press('PageDown');
    await wait(150);
    expect(injectors.every((i) => i.pressed.length === 0)).toBe(true);
    expect(getView().lastKey).toBe('PageDown → Próximo');

    server!.setArmed(true);
    capture.press('PageDown');
    await waitFor(() => injectors.every((i) => i.pressed.length === 1), 'next em 3 telas');
    expect(injectors.map((i) => i.keys())).toEqual([['Right'], ['Right'], ['Right']]);

    // dispersão entre as 3 telas (evidência de sincronismo)
    const times = injectors.map((i) => i.pressed[0]!.at);
    const spread = Math.max(...times) - Math.min(...times);
    console.log(`[evidência] dispersão entre as 3 telas: ${spread.toFixed(2)} ms`);
    expect(spread).toBeLessThan(50);

    await wait(300);
    capture.press('PageUp');
    capture.press('Period');
    await waitFor(() => injectors.every((i) => i.pressed.length === 3), 'prev + blackout');
    expect(injectors[0]!.keys()).toEqual(['Right', 'Left', 'B']);

    // latência real medida pelo ping/pong
    await waitFor(() => getView().receivers.every((r) => r.latencyMs !== null), 'latência medida', 5000);
    console.log(`[evidência] latências (ms): ${getView().receivers.map((r) => `${r.name}=${r.latencyMs}`).join(', ')}`);

    // controle rápido pelo desktop (sendCommand) dispara nas 3 telas
    server!.sendCommand('next');
    await waitFor(() => injectors.every((i) => i.pressed.length === 4), 'sendCommand desktop em 3 telas');
    expect(injectors[0]!.keys()).toEqual(['Right', 'Left', 'B', 'Right']);
    expect(getView().serverState).toBe('running');
    expect(getView().udpDiscoveryActive).toBe(true);
    expect(getView().startedAt).toBeGreaterThan(0);
    expect(getView().lastDispatch).toMatchObject({
      command: 'next',
      source: 'desktop',
      deliveredCount: 3
    });
  });

  it('Pausado: ponto (.) e PageDown não disparam nada', { timeout: 15_000 }, async () => {
    const capture = new FakeCapture();
    const { getView } = await bootServer(capture);
    const injectors = await bootReceivers(1);
    await waitFor(() => getView().receivers.some((r) => r.state === 'online'), 'receptor online');
    capture.press('Period');
    capture.press('PageDown');
    await wait(200);
    expect(injectors[0]!.pressed).toHaveLength(0);
  });

  it('controle mobile com token (do QR) comanda os 3 Receptores; token errado é barrado', { timeout: 20_000 }, async () => {
    const capture = new FakeCapture();
    const { getView } = await bootServer(capture);
    const injectors = await bootReceivers(3);
    await waitFor(() => getView().receivers.filter((r) => r.state === 'online').length === 3, '3 receptores online');

    const url = new URL(getView().url);
    expect(url.pathname).toBe('/mobile.html');
    expect(getView().qrSvg).toContain('<svg');
    const token = url.searchParams.get('t')!;
    expect(token.length).toBeGreaterThanOrEqual(16);

    const open = async (tok: string) => {
      const ws = new WebSocket(`ws://127.0.0.1:${getView().port}/ws`);
      sockets.push(ws);
      await new Promise<void>((res, rej) => (ws.once('open', () => res()), ws.once('error', rej)));
      ws.send(JSON.stringify({ type: 'hello', clientId: 'cel', name: 'Cel', platform: 'web', role: 'mobile', token: tok }));
      return ws;
    };

    const bad = await open('token-errado');
    const closed = new Promise<void>((r) => bad.once('close', () => r()));
    await closed;

    const good = await open(token);
    await waitFor(() => getView().mobileClients === 1, 'mobile conectado refletido em mobileClients');
    good.send(JSON.stringify({ type: 'command', command: 'blackout', source: 'mobile', seq: 1, sentAt: Date.now() }));
    await waitFor(() => injectors.every((i) => i.pressed.length === 1), 'blackout em 3 telas via mobile');
    expect(injectors.map((i) => i.keys()[0])).toEqual(['B', 'B', 'B']);
    expect(getView().lastDispatch).toMatchObject({ command: 'blackout', source: 'mobile', deliveredCount: 3 });
  });

  it('Servidor reinicia na mesma porta → Receptores reconectam sozinhos', { timeout: 30_000 }, async () => {
    const capture = new FakeCapture();
    let { getView } = await bootServer(capture);
    const port = getView().port;
    const injectors = await bootReceivers(3);
    await waitFor(() => getView().receivers.filter((r) => r.state === 'online').length === 3, '3 online');

    await server!.stop();
    server = null;
    await wait(200);

    const capture2 = new FakeCapture();
    ({ getView } = await bootServer(capture2, port));
    expect(getView().port).toBe(port);
    await waitFor(() => getView().receivers.filter((r) => r.state === 'online').length === 3, '3 reconectados', 15_000);

    server!.setArmed(true);
    capture2.press('PageDown');
    await waitFor(() => injectors.every((i) => i.pressed.length === 1), 'next após reconexão');
  });

  it('falha de permissão no Receptor aparece no estado e não derruba nada', { timeout: 15_000 }, async () => {
    const capture = new FakeCapture();
    const { getView } = await bootServer(capture);
    const failing: KeyInjector = {
      async press() {
        throw new Error('Sem permissão de Acessibilidade');
      }
    };
    let last = '';
    const r = await startReceiverRuntime({
      settings: settings('Tela X'),
      platform: 'darwin',
      discovery: receiverDiscovery(0),
      injector: failing,
      permission: { check: () => ({ granted: false, guidance: 'conceda a permissão' }), openSettings: () => undefined },
      connect: createWsConnection,
      timers: realTimers,
      clientId: 'tela-x',
      onView: (v) => (last = `${v.state}|${v.detail ?? ''}|${v.permission.granted}`)
    });
    receivers.push(r);
    await waitFor(() => getView().receivers.some((x) => x.state === 'online'), 'online');
    server!.setArmed(true);
    capture.press('PageDown');
    await waitFor(() => last.includes('Sem permissão'), 'detalhe de erro exibido');
    expect(last.startsWith('online|')).toBe(true);
    expect(last.endsWith('|false')).toBe(true);
  });

  it('preview ao vivo sob demanda: 0 capturas desligado, envia frames ao desktop e mobile inscrito, dispara pós-comando e zera ao desligar', { timeout: 15_000 }, async () => {
    const capture = new FakeCapture();
    const { getView } = await bootServer(capture);
    let captureCount = 0;
    const screenCapture: ScreenCapture = {
      listDisplays: () => [
        { id: '1', label: 'Tela 1', isPrimary: true, width: 1440, height: 900 },
        { id: '2', label: 'Tela 2 (Externa)', isPrimary: false, width: 1920, height: 1080 }
      ],
      async captureJpeg(displayId) {
        captureCount++;
        return {
          jpegBase64: `frame-${captureCount}-d${displayId ?? 'none'}`,
          width: 480,
          height: 270,
          capturedAt: Date.now(),
          displayLabel: 'Tela 2 (Externa)'
        };
      }
    };

    const injector = new RecordingInjector();
    let receiverPreviewActive = false;
    const r = await startReceiverRuntime({
      settings: settings('Tela Palco'),
      platform: 'darwin',
      discovery: receiverDiscovery(0),
      injector,
      permission: granted,
      connect: createWsConnection,
      timers: realTimers,
      screenCapture,
      clientId: 'tela-palco',
      onView: (v) => {
        receiverPreviewActive = v.previewActive;
      }
    });
    receivers.push(r);

    await waitFor(() => getView().receivers.some((x) => x.state === 'online'), 'receptor online');
    await wait(100);
    expect(captureCount).toBe(0);
    expect(receiverPreviewActive).toBe(false);

    // Liga preview no desktop -> captura imediata do monitor externo (id '2')
    server!.setPreviewEnabled(true);
    await waitFor(() => Boolean(getView().previews['tela-palco']), '1º frame recebido no Servidor');
    expect(getView().previews['tela-palco']?.jpegBase64).toBe('frame-1-d2');
    expect(receiverPreviewActive).toBe(true);

    // Mobile conecta com token válido e assina preview
    const token = new URL(getView().url).searchParams.get('t')!;
    const mob = new WebSocket(`ws://127.0.0.1:${getView().port}/ws`);
    sockets.push(mob);
    const mobUpdates: string[] = [];
    mob.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; jpegBase64?: string };
      if (msg.type === 'preview-update' && msg.jpegBase64) mobUpdates.push(msg.jpegBase64);
    });
    await new Promise<void>((res) => mob.once('open', () => res()));
    mob.send(JSON.stringify({ type: 'hello', clientId: 'mob-1', name: 'iPhone', platform: 'web', role: 'mobile', token }));
    await waitFor(() => getView().mobileClients === 1, 'mobile online');
    mob.send(JSON.stringify({ type: 'preview-subscribe', enabled: true }));
    await waitFor(() => mobUpdates.length >= 1, 'mobile recebeu frame em cache');
    expect(mobUpdates[0]).toBe('frame-1-d2');

    // Disparo de comando -> captura pós-comando (~250ms) atualiza desktop e mobile
    server!.sendCommand('next');
    await waitFor(() => mobUpdates.some((u) => u === 'frame-2-d2'), 'frame pós-comando entregue');
    expect(injector.keys()).toEqual(['Right']);

    // Desliga desktop + mobile -> Receptor desliga previewActive e limpa cache
    server!.setPreviewEnabled(false);
    mob.send(JSON.stringify({ type: 'preview-subscribe', enabled: false }));
    await waitFor(() => receiverPreviewActive === false, 'receptor parou preview');
    expect(getView().previews).toEqual({});
  });
});
