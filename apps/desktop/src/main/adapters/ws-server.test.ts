import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { ServerMessage } from '@slidehub/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { Hub } from '../core/hub';
import { SlideHubServer } from './ws-server';

const TOKEN = 'token-de-teste';
let dist: string;
let outside: string;
let server: SlideHubServer | null = null;

beforeEach(() => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'slidehub-'));
  dist = path.join(root, 'dist');
  outside = path.join(root, 'secret.txt');
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'mobile.html'), '<!doctype html><title>mobile</title>');
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>DESKTOP-UI</title>');
  fs.writeFileSync(path.join(dist, 'favicon.svg'), '<svg/>');
  fs.writeFileSync(path.join(dist, 'favicon.ico'), 'ico');
  fs.writeFileSync(path.join(dist, 'apple-touch-icon.png'), 'png');
  fs.writeFileSync(path.join(dist, 'tray-icon.png'), 'tray');
  fs.writeFileSync(path.join(dist, 'assets', 'app.js'), 'console.log(1)');
  fs.writeFileSync(path.join(dist, 'assets', 'app.css'), 'body{}');
  fs.writeFileSync(outside, 'SEGREDO');
});

afterEach(async () => {
  await server?.stop();
  server = null;
});

async function start(preferredPort = 0, attempts = 1) {
  const hub = new Hub({ serverId: 'hub-1', token: TOKEN, clock: { now: () => Date.now() } });
  server = new SlideHubServer({ hub, distDir: dist, preferredPort, portAttempts: attempts, tickMs: 50 });
  const { port } = await server.start();
  return { hub, port };
}

function get(port: number, urlPath: string, method = 'GET') {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method }, (res) => {
      let body = '';
      res.on('data', (c: Buffer) => (body += c.toString()));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

class Client {
  messages: ServerMessage[] = [];
  closed = false;
  private constructor(readonly ws: WebSocket) {
    ws.on('message', (d) => this.messages.push(JSON.parse(d.toString()) as ServerMessage));
    ws.on('close', () => (this.closed = true));
  }
  static async connect(port: number, wsPath = '/ws') {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
    await new Promise<void>((res, rej) => {
      ws.once('open', () => res());
      ws.once('error', rej);
    });
    return new Client(ws);
  }
  send(obj: unknown) {
    this.ws.send(JSON.stringify(obj));
  }
  async waitFor<T extends ServerMessage['type']>(type: T, timeoutMs = 2000) {
    const start = Date.now();
    for (;;) {
      const m = this.messages.find((x) => x.type === type);
      if (m) return m as Extract<ServerMessage, { type: T }>;
      if (Date.now() - start > timeoutMs) throw new Error(`timeout esperando ${type}`);
      await new Promise((r) => setTimeout(r, 5));
    }
  }
  close() {
    this.ws.close();
  }
}

const helloReceiver = (id: string) => ({ type: 'hello', clientId: id, name: id, platform: 'darwin', role: 'receiver' });
const helloMobile = (token: string) => ({ type: 'hello', clientId: 'cel', name: 'Cel', platform: 'web', role: 'mobile', token });

describe('SlideHubServer — HTTP (E1)', () => {
  it('serve mobile.html em /mobile.html e em /', async () => {
    const { port } = await start();
    for (const p of ['/mobile.html', '/', '/?t=abc']) {
      const r = await get(port, p);
      expect(r.status).toBe(200);
      expect(r.headers['content-type']).toContain('text/html');
      expect(r.body).toContain('<title>mobile</title>');
    }
  });

  it('serve assets com content-type correto e sem cache', async () => {
    const { port } = await start();
    const js = await get(port, '/assets/app.js');
    expect(js.headers['content-type']).toContain('javascript');
    expect(js.headers['cache-control']).toBe('no-store');
    expect(js.headers['x-content-type-options']).toBe('nosniff');
    const css = await get(port, '/assets/app.css');
    expect(css.headers['content-type']).toContain('text/css');
  });

  it('serve favicons do Controle Mobile (svg, ico, apple-touch-icon) e bloqueia tray-icon', async () => {
    const { port } = await start();
    const svg = await get(port, '/favicon.svg');
    expect(svg.status).toBe(200);
    expect(svg.headers['content-type']).toContain('image/svg+xml');
    const ico = await get(port, '/favicon.ico');
    expect(ico.status).toBe(200);
    expect(ico.headers['content-type']).toContain('image/x-icon');
    const apple = await get(port, '/apple-touch-icon.png');
    expect(apple.status).toBe(200);
    expect(apple.headers['content-type']).toContain('image/png');
    expect((await get(port, '/tray-icon.png')).status).toBe(404);
  });

  it('NÃO expõe a interface do desktop (index.html) nem arquivos fora da whitelist', async () => {
    const { port } = await start();
    expect((await get(port, '/index.html')).status).toBe(404);
    expect((await get(port, '/package.json')).status).toBe(404);
  });

  it('bloqueia path traversal (../ e %2e%2e)', async () => {
    const { port } = await start();
    for (const p of ['/../secret.txt', '/assets/../../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/%2e%2e%2f%2e%2e%2fsecret.txt', '/%00']) {
      const r = await get(port, p);
      expect([400, 404]).toContain(r.status);
      expect(r.body).not.toContain('SEGREDO');
    }
  });

  it('métodos diferentes de GET/HEAD → 405', async () => {
    const { port } = await start();
    expect((await get(port, '/mobile.html', 'POST')).status).toBe(405);
    expect((await get(port, '/mobile.html', 'HEAD')).status).toBe(200);
  });
});

describe('SlideHubServer — WebSocket na mesma porta (E1, E4)', () => {
  it('receptor faz hello e recebe welcome', async () => {
    const { port } = await start();
    const c = await Client.connect(port);
    c.send(helloReceiver('tela-1'));
    expect(await c.waitFor('welcome')).toMatchObject({ serverId: 'hub-1' });
    c.close();
  });

  it('upgrade em caminho diferente de /ws é recusado', async () => {
    const { port } = await start();
    await expect(Client.connect(port, '/outro')).rejects.toBeDefined();
  });

  it('mobile com token errado é desconectado; com token certo comanda 2 receptores', async () => {
    const { port, hub } = await start();
    const r1 = await Client.connect(port);
    const r2 = await Client.connect(port);
    r1.send(helloReceiver('tela-1'));
    r2.send(helloReceiver('tela-2'));
    await r1.waitFor('welcome');
    await r2.waitFor('welcome');

    const bad = await Client.connect(port);
    bad.send(helloMobile('errado'));
    expect((await bad.waitFor('error')).code).toBe('unauthorized');
    await new Promise((r) => setTimeout(r, 50));
    expect(bad.closed).toBe(true);

    const mobile = await Client.connect(port);
    mobile.send(helloMobile(TOKEN));
    await mobile.waitFor('welcome');

    const t0 = performance.now();
    mobile.send({ type: 'command', command: 'next', source: 'mobile', seq: 1, sentAt: Date.now() });
    const [c1, c2] = await Promise.all([r1.waitFor('command'), r2.waitFor('command')]);
    const elapsed = performance.now() - t0;
    expect(c1.command).toBe('next');
    expect(c2.command).toBe('next');
    expect(c1.seq).toBe(c2.seq);
    expect(elapsed).toBeLessThan(100); // loopback; evidência no relatório
    expect(hub.getReceivers()).toHaveLength(2);
    [r1, r2, mobile].forEach((c) => c.close());
  });

  it('ping periódico chega ao receptor e o pong resulta em latência medida', async () => {
    const { port, hub } = await start();
    const r = await Client.connect(port);
    r.send(helloReceiver('tela-1'));
    const ping = await r.waitFor('ping');
    r.send({ type: 'pong', ts: ping.ts });
    const start0 = Date.now();
    while (hub.getReceivers()[0]?.latencyMs == null && Date.now() - start0 < 1000) {
      await new Promise((x) => setTimeout(x, 10));
    }
    expect(hub.getReceivers()[0]?.latencyMs).toBeGreaterThanOrEqual(0);
    r.close();
  });

  it('mensagem gigante (> 256 KB) derruba a conexão (maxPayload)', async () => {
    const { port } = await start();
    const c = await Client.connect(port);
    c.ws.send('x'.repeat(300_000));
    await new Promise((r) => setTimeout(r, 100));
    expect(c.closed).toBe(true);
  });

  it('fechar a conexão marca o receptor como offline', async () => {
    const { port, hub } = await start();
    const r = await Client.connect(port);
    r.send(helloReceiver('tela-1'));
    await r.waitFor('welcome');
    r.close();
    const t = Date.now();
    while (hub.getReceivers()[0]?.state !== 'offline' && Date.now() - t < 1000) {
      await new Promise((x) => setTimeout(x, 10));
    }
    expect(hub.getReceivers()[0]?.state).toBe('offline');
  });
});

describe('SlideHubServer — porta (E2)', () => {
  it('porta ocupada → usa a próxima livre e reporta a porta efetiva', async () => {
    const blocker = net.createServer();
    await new Promise<void>((r) => blocker.listen(0, '0.0.0.0', () => r()));
    const busy = (blocker.address() as net.AddressInfo).port;
    try {
      const { port } = await start(busy, 10);
      expect(port).toBeGreaterThan(busy);
      expect(port).toBeLessThanOrEqual(busy + 10);
    } finally {
      blocker.close();
    }
  });

  it('todas as portas ocupadas → erro claro', async () => {
    const blocker = net.createServer();
    await new Promise<void>((r) => blocker.listen(0, '0.0.0.0', () => r()));
    const busy = (blocker.address() as net.AddressInfo).port;
    try {
      const hub = new Hub({ serverId: 'h', token: TOKEN, clock: { now: () => 0 } });
      const s = new SlideHubServer({ hub, distDir: dist, preferredPort: busy, portAttempts: 1 });
      await expect(s.start()).rejects.toThrow(/porta/i);
    } finally {
      blocker.close();
    }
  });
});
