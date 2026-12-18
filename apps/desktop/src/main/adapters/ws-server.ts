import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { DEFAULT_PORT, WS_MAX_PAYLOAD_BYTES } from '@slidehub/protocol';
import { WebSocketServer, WebSocket } from 'ws';
import type { Hub } from '../core/hub';
import type { Transport } from '../ports';

const MAX_CLIENTS = 32;
const MAX_PAYLOAD_BYTES = WS_MAX_PAYLOAD_BYTES;
const ALLOWED_ROOT_ICONS = new Set(['favicon.svg', 'favicon.ico', 'apple-touch-icon.png']);

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
} as const;

const HTML_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'";

export interface SlideHubServerOptions {
  hub: Hub;
  /** Pasta do build do Vite (contém mobile.html e assets/). */
  distDir: string;
  preferredPort?: number;
  portAttempts?: number;
  tickMs?: number;
}

/** HTTP + WebSocket na MESMA porta: serve o Controle Mobile e conecta Receptores/Mobile ao Hub. */
export class SlideHubServer {
  private readonly server: http.Server;
  private readonly wss: WebSocketServer;
  private tickTimer: NodeJS.Timeout | null = null;
  private listeningPort = 0;

  constructor(private readonly opts: SlideHubServerOptions) {
    this.server = http.createServer((req, res) => {
      void this.handleHttp(req, res);
    });
    this.wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: MAX_PAYLOAD_BYTES });
    this.server.on('upgrade', (req, socket, head) => this.handleUpgrade(req, socket, head));
    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req));
  }

  get port(): number {
    return this.listeningPort;
  }

  async start(): Promise<{ port: number }> {
    const preferred = this.opts.preferredPort ?? DEFAULT_PORT;
    const attempts = preferred === 0 ? 1 : Math.max(1, this.opts.portAttempts ?? 11);
    let lastError: unknown = null;
    for (let i = 0; i < attempts; i++) {
      try {
        this.listeningPort = await this.listen(preferred === 0 ? 0 : preferred + i);
        this.tickTimer = setInterval(() => this.opts.hub.tick(), this.opts.tickMs ?? 2000);
        return { port: this.listeningPort };
      } catch (e) {
        lastError = e;
        if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
      }
    }
    throw new Error(
      `Nenhuma porta livre entre ${preferred} e ${preferred + attempts - 1} (${lastError instanceof Error ? lastError.message : 'ocupadas'}).`
    );
  }

  async stop(): Promise<void> {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    for (const client of this.wss.clients) client.terminate();
    this.wss.close();
    if (!this.server.listening) return;
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private listen(port: number): Promise<number> {
    return new Promise((resolve, reject) => {
      const onError = (err: Error) => reject(err);
      this.server.once('error', onError);
      this.server.listen(port, '0.0.0.0', () => {
        this.server.off('error', onError);
        resolve((this.server.address() as { port: number }).port);
      });
    });
  }

  // ---------- WebSocket ----------

  private handleUpgrade(req: http.IncomingMessage, socket: Duplex, head: Buffer): void {
    const pathname = (req.url ?? '').split('?')[0];
    if (pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    if (this.wss.clients.size >= MAX_CLIENTS) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    this.wss.handleUpgrade(req, socket, head, (ws) => this.wss.emit('connection', ws, req));
  }

  private handleConnection(ws: WebSocket, req: http.IncomingMessage): void {
    req.socket.setNoDelay(true);
    const id = randomUUID();
    const transport: Transport = {
      id,
      send: (data) => {
        if (ws.readyState !== WebSocket.OPEN) throw new Error('socket fechado');
        ws.send(data);
      },
      close: () => ws.close()
    };
    const { hub } = this.opts;
    hub.connect(transport);
    ws.on('message', (data) => hub.receive(id, data.toString()));
    ws.on('close', () => hub.disconnect(id));
    ws.on('error', () => ws.terminate());
  }

  // ---------- HTTP estático (whitelist: mobile.html + assets/) ----------

  private async handleHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...BASE_HEADERS, Allow: 'GET, HEAD' }).end();
      return;
    }
    const resolved = this.resolveStatic(req.url ?? '/');
    if (resolved === 'bad') {
      res.writeHead(400, BASE_HEADERS).end();
      return;
    }
    if (resolved === null) {
      res.writeHead(404, BASE_HEADERS).end();
      return;
    }
    try {
      const body = await fs.promises.readFile(resolved);
      const ext = path.extname(resolved).toLowerCase();
      const headers: Record<string, string> = {
        ...BASE_HEADERS,
        'Content-Type': CONTENT_TYPES[ext] ?? 'application/octet-stream',
        'Content-Length': String(body.length)
      };
      if (ext === '.html') headers['Content-Security-Policy'] = HTML_CSP;
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(404, BASE_HEADERS).end();
    }
  }

  /** Retorna caminho absoluto permitido, `null` (404) ou `'bad'` (400). */
  private resolveStatic(rawUrl: string): string | null | 'bad' {
    const rawPath = rawUrl.split('?')[0] ?? '/';
    let decoded: string;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      return 'bad';
    }
    if (decoded.includes('\0') || decoded.includes('\\')) return 'bad';
    const segments = decoded.split('/').filter((s) => s.length > 0);
    if (segments.some((s) => s === '..' || s === '.')) return null;

    if (segments.length === 0 || (segments.length === 1 && segments[0] === 'mobile.html')) {
      return path.join(this.opts.distDir, 'mobile.html');
    }
    if (segments.length === 1 && segments[0] && ALLOWED_ROOT_ICONS.has(segments[0])) {
      return path.join(this.opts.distDir, segments[0]);
    }
    if (segments.length >= 2 && segments[0] === 'assets') {
      const assetsDir = path.join(this.opts.distDir, 'assets');
      const file = path.join(assetsDir, ...segments.slice(1));
      if (!file.startsWith(assetsDir + path.sep)) return null;
      if (!(path.extname(file).toLowerCase() in CONTENT_TYPES)) return null;
      return file;
    }
    return null;
  }
}
