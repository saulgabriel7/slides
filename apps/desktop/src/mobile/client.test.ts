import type { ServerMessage } from '@slidehub/protocol';
import { describe, expect, it } from 'vitest';
import { MobileClient, type MobileSnapshot, type MobileSocket } from './client';

class FakeSocket implements MobileSocket {
  sent: Array<Record<string, unknown>> = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((data: string) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close() {
    this.closed = true;
  }
  open() {
    this.onopen?.();
  }
  receive(msg: ServerMessage | string) {
    this.onmessage?.(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  drop() {
    this.onclose?.();
  }
}

function makeTimers() {
  let now = 0;
  let seq = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  return {
    setTimeout(fn: () => void, ms: number) {
      const id = ++seq;
      pending.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout(h: unknown) {
      pending.delete(h as number);
    },
    advance(ms: number) {
      const target = now + ms;
      for (;;) {
        const next = [...pending.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        pending.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = target;
    }
  };
}

function setup(token = 'tok') {
  const sockets: FakeSocket[] = [];
  const snaps: MobileSnapshot[] = [];
  const timers = makeTimers();
  const client = new MobileClient({
    url: 'ws://192.168.0.2:47800/ws',
    token,
    clientId: 'cel-1',
    name: 'Celular',
    timers,
    now: () => 1234,
    createSocket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    }
  });
  client.onChange((s) => snaps.push(s));
  const last = () => sockets[sockets.length - 1];
  return { client, sockets, snaps, timers, last };
}

describe('MobileClient (E5)', () => {
  it('conecta, envia hello com token e role mobile, e fica online no welcome', () => {
    const { client, last } = setup('segredo');
    client.connect();
    last()?.open();
    expect(last()?.sent[0]).toMatchObject({ type: 'hello', role: 'mobile', token: 'segredo', platform: 'web' });
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub' });
    expect(client.getSnapshot().state).toBe('online');
  });

  it('send(command) só funciona online e envia source=mobile', () => {
    const { client, last } = setup();
    client.connect();
    expect(client.send('next')).toBe(false);
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub' });
    expect(client.send('blackout')).toBe(true);
    expect(last()?.sent.at(-1)).toMatchObject({ type: 'command', command: 'blackout', source: 'mobile', sentAt: 1234 });
  });

  it('responde ping com pong', () => {
    const { client, last } = setup();
    client.connect();
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub' });
    last()?.receive({ type: 'ping', ts: 99 });
    expect(last()?.sent.at(-1)).toEqual({ type: 'pong', ts: 99 });
  });

  it('status do Servidor atualiza receptores online/total e armado', () => {
    const { client, last } = setup();
    client.connect();
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub' });
    last()?.receive({
      type: 'status',
      armed: true,
      lastKey: 'PageDown',
      receivers: [
        { id: 'a', name: 'A', latencyMs: 2, state: 'online' },
        { id: 'b', name: 'B', latencyMs: null, state: 'offline' }
      ]
    });
    expect(client.getSnapshot()).toMatchObject({ receiversOnline: 1, receiversTotal: 2, armed: true });
  });

  it('queda → offline e reconecta sozinho com backoff', () => {
    const { client, sockets, last, timers } = setup();
    client.connect();
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub' });
    last()?.drop();
    expect(client.getSnapshot().state).toBe('reconnecting');
    timers.advance(500);
    expect(sockets).toHaveLength(2);
  });

  it('token inválido → unauthorized e NÃO tenta reconectar', () => {
    const { client, sockets, last, timers } = setup();
    client.connect();
    last()?.open();
    last()?.receive({ type: 'error', code: 'unauthorized', message: 'Token inválido' });
    last()?.drop();
    timers.advance(60_000);
    expect(client.getSnapshot().state).toBe('unauthorized');
    expect(sockets).toHaveLength(1);
  });

  it('watchdog: 6 s sem mensagens do Servidor força reconexão', () => {
    const { client, sockets, last, timers } = setup();
    client.connect();
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub' });
    timers.advance(6000);
    expect(sockets[0]?.closed).toBe(true);
    expect(client.getSnapshot().state).toBe('reconnecting');
  });

  it('mensagens inválidas são ignoradas', () => {
    const { client, last } = setup();
    client.connect();
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub' });
    last()?.receive('lixo{');
    last()?.receive('{"type":"xyz"}');
    expect(client.getSnapshot().state).toBe('online');
  });

  it('disconnect para tudo e não reconecta', () => {
    const { client, sockets, last, timers } = setup();
    client.connect();
    last()?.open();
    client.disconnect();
    last()?.drop();
    timers.advance(60_000);
    expect(sockets).toHaveLength(1);
  });

  it('preview: começa desligado, envia preview-subscribe ao ativar/desativar, armazena preview-update e reassina ao reconectar', () => {
    const { client, last, timers } = setup();
    client.connect();
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub' });
    expect(client.getSnapshot().previewEnabled).toBe(false);

    client.setPreviewEnabled(true);
    expect(last()?.sent.at(-1)).toEqual({ type: 'preview-subscribe', enabled: true });

    last()?.receive({
      type: 'preview-update',
      receiverId: 'tela-1',
      name: 'Tela 1',
      jpegBase64: 'b64',
      capturedAt: 9000
    });
    expect(client.getSnapshot().previews['tela-1']?.jpegBase64).toBe('b64');

    // Reconexão mantém a assinatura ativa
    last()?.drop();
    timers.advance(500);
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub' });
    expect(last()?.sent.at(-1)).toEqual({ type: 'preview-subscribe', enabled: true });

    client.setPreviewEnabled(false);
    expect(last()?.sent.at(-1)).toEqual({ type: 'preview-subscribe', enabled: false });
    expect(client.getSnapshot().previews).toEqual({});
  });
});
