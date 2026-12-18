import type { SlideKey } from '@slidehub/protocol';
import { describe, expect, it } from 'vitest';
import type { DisplayInfo } from '../../shared/types';
import type {
  CapturedFrame,
  ClientConnection,
  DiscoveredHub,
  KeyInjector,
  LanDiscovery,
  ScreenCapture,
  Timers
} from '../ports';
import { ReceiverController, type ReceiverSnapshot } from './receiver';

class FakeConnection implements ClientConnection {
  sent: Array<Record<string, unknown>> = [];
  closed = false;
  private openCb: () => void = () => undefined;
  private messageCb: (d: string) => void = () => undefined;
  private closeCb: () => void = () => undefined;
  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close() {
    this.closed = true;
  }
  onOpen(cb: () => void) {
    this.openCb = cb;
  }
  onMessage(cb: (d: string) => void) {
    this.messageCb = cb;
  }
  onClose(cb: () => void) {
    this.closeCb = cb;
  }
  // helpers de teste
  open() {
    this.openCb();
  }
  receive(msg: unknown) {
    this.messageCb(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  drop() {
    this.closeCb();
  }
}

class FakeDiscovery implements LanDiscovery {
  discovering = false;
  private cb: (h: DiscoveredHub) => void = () => undefined;
  async advertise() {}
  async stopAdvertising() {}
  async discover(onFound: (h: DiscoveredHub) => void) {
    this.discovering = true;
    this.cb = onFound;
  }
  async stopDiscovering() {
    this.discovering = false;
  }
  beacon(host = '192.168.0.2', port = 47800, serverId = 'hub-1') {
    if (this.discovering) this.cb({ host, port, serverId });
  }
}

class FakeTimers implements Timers {
  now = 0;
  private seq = 0;
  private pending = new Map<number, { at: number; fn: () => void }>();
  setTimeout(fn: () => void, ms: number) {
    const id = ++this.seq;
    this.pending.set(id, { at: this.now + ms, fn });
    return id;
  }
  clearTimeout(h: unknown) {
    this.pending.delete(h as number);
  }
  advance(ms: number) {
    const target = this.now + ms;
    for (;;) {
      const next = [...this.pending.entries()]
        .filter(([, t]) => t.at <= target)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      this.pending.delete(next[0]);
      this.now = next[1].at;
      next[1].fn();
    }
    this.now = target;
  }
  get size() {
    return this.pending.size;
  }
}

function setup(opts: { manualHost?: string; screenCapture?: ScreenCapture } = {}) {
  const connections: FakeConnection[] = [];
  const pressed: SlideKey[] = [];
  const snapshots: ReceiverSnapshot[] = [];
  const discovery = new FakeDiscovery();
  const timers = new FakeTimers();
  const injector: KeyInjector & { fail: boolean } = {
    fail: false,
    async press(key) {
      if (this.fail) throw new Error('sem permissão');
      pressed.push(key);
    }
  };
  const controller = new ReceiverController({
    name: 'Tela Esquerda',
    clientId: 'tela-1',
    platform: 'darwin',
    manualHost: opts.manualHost ?? '',
    discovery,
    injector,
    timers,
    screenCapture: opts.screenCapture,
    connect: (url) => {
      const c = new FakeConnection(url);
      connections.push(c);
      return c;
    }
  });
  controller.onState((s) => snapshots.push(s));
  const last = () => connections[connections.length - 1];
  const goOnline = async () => {
    await controller.start();
    discovery.beacon();
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub-1' });
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { controller, connections, pressed, snapshots, discovery, timers, injector, last, goOnline, flush };
}

describe('ReceiverController — descoberta e conexão (C1)', () => {
  it('start entra em searching e liga a descoberta', async () => {
    const { controller, discovery } = setup();
    await controller.start();
    expect(controller.getSnapshot().state).toBe('searching');
    expect(discovery.discovering).toBe(true);
  });

  it('beacon → connecting → hello → welcome → online', async () => {
    const { controller, discovery, last } = setup();
    await controller.start();
    discovery.beacon('192.168.0.2', 47801);
    expect(last()?.url).toBe('ws://192.168.0.2:47801/ws');
    expect(controller.getSnapshot().state).toBe('connecting');
    last()?.open();
    expect(last()?.sent[0]).toMatchObject({
      type: 'hello',
      role: 'receiver',
      clientId: 'tela-1',
      name: 'Tela Esquerda',
      platform: 'darwin'
    });
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub-1' });
    expect(controller.getSnapshot()).toMatchObject({ state: 'online', server: '192.168.0.2:47801' });
  });

  it('beacons seguintes não abrem conexões extras', async () => {
    const { discovery, connections, goOnline } = setup();
    await goOnline();
    discovery.beacon();
    discovery.beacon();
    expect(connections).toHaveLength(1);
  });

  it('queda de conexão volta a searching e o próximo beacon reconecta na hora', async () => {
    const { controller, discovery, connections, last, goOnline } = setup();
    await goOnline();
    last()?.drop();
    expect(controller.getSnapshot().state).toBe('searching');
    discovery.beacon();
    expect(connections).toHaveLength(2);
    expect(controller.getSnapshot().state).toBe('connecting');
  });

  it('sem beacon, tenta o último servidor com backoff 0.5 → 1 → 2 s', async () => {
    const { connections, last, timers, goOnline } = setup();
    await goOnline();
    last()?.drop();
    timers.advance(499);
    expect(connections).toHaveLength(1);
    timers.advance(1);
    expect(connections).toHaveLength(2);
    last()?.drop();
    timers.advance(999);
    expect(connections).toHaveLength(2);
    timers.advance(1);
    expect(connections).toHaveLength(3);
    last()?.drop();
    timers.advance(2000);
    expect(connections).toHaveLength(4);
  });

  it('welcome zera o backoff', async () => {
    const { connections, last, timers, goOnline } = setup();
    await goOnline();
    last()?.drop();
    timers.advance(500);
    last()?.drop();
    timers.advance(1000);
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub-1' });
    last()?.drop();
    const before = connections.length;
    timers.advance(500);
    expect(connections).toHaveLength(before + 1);
  });

  it('stop fecha a conexão, desliga a descoberta e cancela retentativas', async () => {
    const { controller, discovery, connections, last, timers, goOnline } = setup();
    await goOnline();
    const c = last();
    await controller.stop();
    expect(c?.closed).toBe(true);
    expect(discovery.discovering).toBe(false);
    c?.drop();
    timers.advance(10_000);
    expect(connections).toHaveLength(1);
  });
});

describe('ReceiverController — IP manual (C2)', () => {
  it('sem beacon por 5 s conecta ao IP manual', async () => {
    const { controller, connections, timers } = setup({ manualHost: '10.0.0.9:5000' });
    await controller.start();
    timers.advance(4999);
    expect(connections).toHaveLength(0);
    timers.advance(1);
    expect(connections[0]?.url).toBe('ws://10.0.0.9:5000/ws');
  });

  it('sem IP manual não tenta nada além da descoberta', async () => {
    const { controller, connections, timers } = setup();
    await controller.start();
    timers.advance(60_000);
    expect(connections).toHaveLength(0);
  });

  it('beacon antes de 5 s tem prioridade sobre o IP manual', async () => {
    const { controller, discovery, connections, timers } = setup({ manualHost: '10.0.0.9' });
    await controller.start();
    timers.advance(2000);
    discovery.beacon('192.168.0.2');
    timers.advance(10_000);
    expect(connections).toHaveLength(1);
    expect(connections[0]?.url).toContain('192.168.0.2');
  });

  it('IP manual inválido é ignorado', async () => {
    const { controller, connections, timers } = setup({ manualHost: 'a b/c' });
    await controller.start();
    timers.advance(60_000);
    expect(connections).toHaveLength(0);
  });

  it('setManualHost em runtime passa a valer na busca atual', async () => {
    const { controller, connections, timers } = setup();
    await controller.start();
    controller.setManualHost('10.0.0.7');
    timers.advance(5000);
    expect(connections[0]?.url).toBe('ws://10.0.0.7:47800/ws');
  });
});

describe('ReceiverController — comandos (C3, C4)', () => {
  it('injeta Right, Left e B na ordem recebida', async () => {
    const { last, pressed, flush, goOnline } = setup();
    await goOnline();
    last()?.receive({ type: 'command', command: 'next', seq: 1, issuedAt: 1 });
    last()?.receive({ type: 'command', command: 'prev', seq: 2, issuedAt: 2 });
    last()?.receive({ type: 'command', command: 'blackout', seq: 3, issuedAt: 3 });
    await flush();
    expect(pressed).toEqual(['Right', 'Left', 'B']);
  });

  it('seq repetido ou antigo é ignorado (idempotência)', async () => {
    const { last, pressed, flush, goOnline } = setup();
    await goOnline();
    last()?.receive({ type: 'command', command: 'next', seq: 5, issuedAt: 1 });
    last()?.receive({ type: 'command', command: 'next', seq: 5, issuedAt: 1 });
    last()?.receive({ type: 'command', command: 'next', seq: 4, issuedAt: 1 });
    await flush();
    expect(pressed).toEqual(['Right']);
  });

  it('nova conexão (welcome) reinicia a contagem de seq', async () => {
    const { last, pressed, discovery, flush, goOnline } = setup();
    await goOnline();
    last()?.receive({ type: 'command', command: 'next', seq: 9, issuedAt: 1 });
    last()?.drop();
    discovery.beacon();
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 1, serverId: 'hub-1' });
    last()?.receive({ type: 'command', command: 'next', seq: 1, issuedAt: 1 });
    await flush();
    expect(pressed).toEqual(['Right', 'Right']);
  });

  it('comando antes do welcome não injeta tecla', async () => {
    const { controller, discovery, last, pressed, flush } = setup();
    await controller.start();
    discovery.beacon();
    last()?.open();
    last()?.receive({ type: 'command', command: 'next', seq: 1, issuedAt: 1 });
    await flush();
    expect(pressed).toEqual([]);
  });

  it('ping é respondido com pong do mesmo ts', async () => {
    const { last, goOnline } = setup();
    await goOnline();
    last()?.receive({ type: 'ping', ts: 12345 });
    expect(last()?.sent.at(-1)).toEqual({ type: 'pong', ts: 12345 });
  });

  it('mensagens inválidas são descartadas sem derrubar a conexão', async () => {
    const { controller, last, goOnline } = setup();
    await goOnline();
    last()?.receive('não-json{');
    last()?.receive({ type: 'command', command: 'escape', seq: 1, issuedAt: 1 });
    last()?.receive({ type: 'desconhecida' });
    expect(controller.getSnapshot().state).toBe('online');
    expect(last()?.closed).toBe(false);
  });

  it('falha do injetor (ex.: sem permissão) vira detalhe e não derruba nada', async () => {
    const { controller, injector, last, flush, goOnline } = setup();
    await goOnline();
    injector.fail = true;
    last()?.receive({ type: 'command', command: 'next', seq: 1, issuedAt: 1 });
    await flush();
    expect(controller.getSnapshot().state).toBe('online');
    expect(controller.getSnapshot().detail).toMatch(/sem permissão/);
  });

  it('registra o último comando recebido', async () => {
    const { controller, last, flush, goOnline } = setup();
    await goOnline();
    last()?.receive({ type: 'command', command: 'blackout', seq: 1, issuedAt: 1 });
    await flush();
    expect(controller.getSnapshot().lastCommand?.command).toBe('blackout');
  });

  it('atualiza latencyMs real a partir da mensagem status do Servidor', async () => {
    const { controller, last, goOnline } = setup();
    await goOnline();
    expect(controller.getSnapshot().latencyMs).toBeNull();
    last()?.receive({
      type: 'status',
      armed: false,
      lastKey: null,
      receivers: [{ id: 'tela-1', name: 'Tela Esquerda', latencyMs: 4, state: 'online' }]
    });
    expect(controller.getSnapshot().latencyMs).toBe(4);
  });
});

describe('ReceiverController — versão incompatível (C5)', () => {
  it('welcome com protocolVersion diferente → incompatible, fecha e não reconecta', async () => {
    const { controller, discovery, connections, last, timers } = setup();
    await controller.start();
    discovery.beacon();
    last()?.open();
    last()?.receive({ type: 'welcome', protocolVersion: 2, serverId: 'hub-1' });
    expect(controller.getSnapshot().state).toBe('incompatible');
    expect(controller.getSnapshot().detail).toMatch(/vers/i);
    expect(last()?.closed).toBe(true);
    last()?.drop();
    timers.advance(60_000);
    discovery.beacon();
    expect(connections).toHaveLength(1);
  });
});

describe('ReceiverController — watchdog de rede oscilando (C1)', () => {
  it('sem nenhuma mensagem do Servidor por 6 s → fecha e volta a procurar', async () => {
    const { controller, last, timers, goOnline } = setup();
    await goOnline();
    timers.advance(5999);
    expect(controller.getSnapshot().state).toBe('online');
    timers.advance(1);
    expect(controller.getSnapshot().state).toBe('searching');
    expect(last()?.closed).toBe(true);
  });

  it('cada mensagem (ex.: ping) renova o watchdog', async () => {
    const { controller, last, timers, goOnline } = setup();
    await goOnline();
    timers.advance(4000);
    last()?.receive({ type: 'ping', ts: 1 });
    timers.advance(4000);
    expect(controller.getSnapshot().state).toBe('online');
  });

  it('após o watchdog, reconecta sozinho ao mesmo Servidor', async () => {
    const { connections, timers, goOnline } = setup();
    await goOnline();
    timers.advance(6000);
    timers.advance(500);
    expect(connections).toHaveLength(2);
  });
});

describe('ReceiverController — preview sob demanda', () => {
  it('prefere monitor externo por padrão, captura ao ativar, a cada intervalMs e 250ms pós-comando, e zera ao desligar', async () => {
    const displays: DisplayInfo[] = [
      { id: '1', label: 'Tela 1', isPrimary: true, width: 1440, height: 900 },
      { id: '2', label: 'Tela 2 (Externa)', isPrimary: false, width: 1920, height: 1080 }
    ];
    const requestedDisplays: Array<string | undefined> = [];
    let count = 0;
    const screenCapture: ScreenCapture = {
      listDisplays: () => displays,
      async captureJpeg(displayId): Promise<CapturedFrame> {
        requestedDisplays.push(displayId);
        count++;
        return {
          jpegBase64: `img-${count}`,
          width: 480,
          height: 270,
          capturedAt: 1000 + count,
          displayLabel: 'Tela 2 (Externa)'
        };
      }
    };

    const { controller, pressed, last, timers, goOnline, flush } = setup({ screenCapture });
    await goOnline();
    expect(controller.getSnapshot().selectedDisplayId).toBe('2');
    expect(controller.getSnapshot().previewActive).toBe(false);

    // Ativa preview -> captura imediata
    last()?.receive({ type: 'preview-config', enabled: true, intervalMs: 2000 });
    await flush();
    expect(controller.getSnapshot().previewActive).toBe(true);
    expect(requestedDisplays).toEqual(['2']);
    expect(last()?.sent.filter((m) => m.type === 'preview-frame')).toHaveLength(1);

    // Comando de slide -> injeta tecla na hora e agenda captura pós-comando em 250ms
    last()?.receive({ type: 'command', command: 'next', seq: 1, issuedAt: 1200 });
    await flush();
    expect(pressed).toEqual(['Right']);
    timers.advance(250);
    await flush();
    expect(last()?.sent.filter((m) => m.type === 'preview-frame')).toHaveLength(2);

    // Ciclo periódico de 2000ms (mantendo watchdog vivo com ping)
    last()?.receive({ type: 'ping', ts: 2000 });
    timers.advance(1750);
    await flush();
    expect(last()?.sent.filter((m) => m.type === 'preview-frame')).toHaveLength(3);

    // Desliga preview -> para imediatamente (0 tráfego adicional)
    last()?.receive({ type: 'preview-config', enabled: false, intervalMs: 2000 });
    expect(controller.getSnapshot().previewActive).toBe(false);
    const framesBefore = last()?.sent.filter((m) => m.type === 'preview-frame').length ?? 0;
    last()?.receive({ type: 'ping', ts: 4000 });
    timers.advance(4000);
    await flush();
    expect(last()?.sent.filter((m) => m.type === 'preview-frame')).toHaveLength(framesBefore);
  });

  it('evita capturas sobrepostas (lock capturing) e sinaliza permissionMissing sem afetar slides', async () => {
    let resolvePending: ((f: CapturedFrame) => void) | null = null;
    let calls = 0;
    const screenCapture: ScreenCapture = {
      listDisplays: () => [{ id: '1', label: 'Tela 1', isPrimary: true, width: 1920, height: 1080 }],
      captureJpeg: () => {
        calls++;
        return new Promise<CapturedFrame>((resolve) => {
          resolvePending = resolve;
        });
      }
    };

    const { controller, pressed, last, timers, goOnline, flush } = setup({ screenCapture });
    await goOnline();
    last()?.receive({ type: 'preview-config', enabled: true, intervalMs: 2000 });
    expect(calls).toBe(1);

    // Enquanto a 1ª captura está em voo, comando de slide injeta normal e disparo de 250ms não empilha 2ª captura
    last()?.receive({ type: 'command', command: 'next', seq: 1, issuedAt: 100 });
    await flush();
    expect(pressed).toEqual(['Right']);
    timers.advance(250);
    expect(calls).toBe(1);

    resolvePending!({
      jpegBase64: '',
      width: 0,
      height: 0,
      capturedAt: 500,
      permissionMissing: true
    });
    await flush();
    expect(controller.getSnapshot().screenPermissionMissing).toBe(true);
  });
});
