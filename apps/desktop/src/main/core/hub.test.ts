import type { ServerMessage } from '@slidehub/protocol';
import { describe, expect, it } from 'vitest';
import type { Transport } from '../ports';
import { Hub } from './hub';

class FakeTransport implements Transport {
  sent: string[] = [];
  closed = false;
  throwOnSend = false;
  constructor(readonly id: string) {}
  send(data: string): void {
    if (this.throwOnSend) throw new Error('socket quebrado');
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
  }
  messages(): ServerMessage[] {
    return this.sent.map((s) => JSON.parse(s) as ServerMessage);
  }
  ofType<T extends ServerMessage['type']>(type: T) {
    return this.messages().filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  }
}

const TOKEN = 'tok-secreto';

function setup() {
  const clock = { t: 10_000, now() { return this.t; } };
  const hub = new Hub({ serverId: 'hub-1', token: TOKEN, clock });
  return { hub, clock };
}

function helloReceiver(hub: Hub, t: FakeTransport, clientId: string, name = clientId): void {
  hub.connect(t);
  hub.receive(
    t.id,
    JSON.stringify({ type: 'hello', clientId, name, platform: 'win32', role: 'receiver' })
  );
}

function helloMobile(hub: Hub, t: FakeTransport, token: string): void {
  hub.connect(t);
  hub.receive(
    t.id,
    JSON.stringify({ type: 'hello', clientId: 'cel-' + t.id, name: 'Celular', platform: 'web', role: 'mobile', token })
  );
}

describe('Hub — handshake', () => {
  it('responde welcome ao receptor', () => {
    const { hub } = setup();
    const r = new FakeTransport('s1');
    helloReceiver(hub, r, 'tela-1');
    expect(r.ofType('welcome')[0]).toMatchObject({ serverId: 'hub-1', protocolVersion: 1 });
  });

  it('mobile com token inválido (mesmo tamanho ou tamanho diferente) é rejeitado e desconectado (B3, S4)', () => {
    const { hub } = setup();
    const m1 = new FakeTransport('m1');
    helloMobile(hub, m1, 'errado');
    expect(m1.ofType('error')[0]?.code).toBe('unauthorized');
    expect(m1.closed).toBe(true);
    expect(m1.ofType('welcome')).toHaveLength(0);

    const m2 = new FakeTransport('m2');
    helloMobile(hub, m2, 'tok-secretX');
    expect(m2.ofType('error')[0]?.code).toBe('unauthorized');
    expect(m2.closed).toBe(true);
  });

  it('conexão sem hello por mais de 5 s é derrubada no tick (S2)', () => {
    const { hub, clock } = setup();
    const idle = new FakeTransport('idle-1');
    hub.connect(idle);
    clock.t += 4000;
    hub.tick();
    expect(idle.closed).toBe(false);

    clock.t += 1500;
    hub.tick();
    expect(idle.closed).toBe(true);
  });

  it('mensagem inválida gera erro sem derrubar a conexão', () => {
    const { hub } = setup();
    const r = new FakeTransport('s1');
    helloReceiver(hub, r, 'tela-1');
    hub.receive('s1', 'lixo{');
    hub.receive('s1', JSON.stringify({ type: 'command', command: 'escape' }));
    expect(r.ofType('error').map((e) => e.code)).toEqual(['invalid_message', 'invalid_message']);
    expect(r.closed).toBe(false);
  });

  it('mensagem antes do hello é recusada', () => {
    const { hub } = setup();
    const r = new FakeTransport('s1');
    hub.connect(r);
    hub.receive('s1', JSON.stringify({ type: 'pong', ts: 1 }));
    expect(r.ofType('error')[0]?.code).toBe('hello_required');
  });

  it('mesmo clientId reconectando substitui a conexão antiga', () => {
    const { hub } = setup();
    const a = new FakeTransport('s1');
    const b = new FakeTransport('s2');
    helloReceiver(hub, a, 'tela-1');
    helloReceiver(hub, b, 'tela-1');
    expect(a.closed).toBe(true);
    expect(hub.getReceivers()).toHaveLength(1);
  });
});

describe('Hub — broadcast (B2, B3)', () => {
  it('entrega o mesmo comando e seq para todos os receptores', () => {
    const { hub } = setup();
    const rs = [new FakeTransport('s1'), new FakeTransport('s2'), new FakeTransport('s3')];
    rs.forEach((r, i) => helloReceiver(hub, r, `tela-${i}`));
    const result = hub.broadcastCommand('next', 'usb');
    expect(result.delivered).toBe(3);
    const cmds = rs.map((r) => r.ofType('command')[0]);
    expect(cmds.every((c) => c?.command === 'next' && c.seq === result.seq)).toBe(true);
  });

  it('seq é monotônico crescente', () => {
    const { hub } = setup();
    const r = new FakeTransport('s1');
    helloReceiver(hub, r, 'tela-1');
    hub.broadcastCommand('next', 'usb');
    hub.broadcastCommand('prev', 'usb');
    hub.broadcastCommand('blackout', 'usb');
    expect(r.ofType('command').map((c) => c.seq)).toEqual([1, 2, 3]);
  });

  it('receptor com socket quebrado não bloqueia os outros', () => {
    const { hub } = setup();
    const bad = new FakeTransport('s1');
    const good = new FakeTransport('s2');
    helloReceiver(hub, bad, 'tela-1');
    helloReceiver(hub, good, 'tela-2');
    bad.throwOnSend = true;
    const result = hub.broadcastCommand('next', 'usb');
    expect(result.delivered).toBe(1);
    expect(good.ofType('command')).toHaveLength(1);
  });

  it('não envia comandos para mobile', () => {
    const { hub } = setup();
    const r = new FakeTransport('s1');
    const m = new FakeTransport('m1');
    helloReceiver(hub, r, 'tela-1');
    helloMobile(hub, m, TOKEN);
    hub.broadcastCommand('next', 'usb');
    expect(m.ofType('command')).toHaveLength(0);
  });

  it('comando vindo de mobile autenticado é retransmitido aos receptores', () => {
    const { hub } = setup();
    const r = new FakeTransport('s1');
    const m = new FakeTransport('m1');
    helloReceiver(hub, r, 'tela-1');
    helloMobile(hub, m, TOKEN);
    hub.receive('m1', JSON.stringify({ type: 'command', command: 'blackout', source: 'mobile', seq: 0, sentAt: 1 }));
    expect(r.ofType('command')[0]?.command).toBe('blackout');
  });

  it('comando vindo de receptor é recusado (forbidden)', () => {
    const { hub } = setup();
    const r1 = new FakeTransport('s1');
    const r2 = new FakeTransport('s2');
    helloReceiver(hub, r1, 'tela-1');
    helloReceiver(hub, r2, 'tela-2');
    hub.receive('s1', JSON.stringify({ type: 'command', command: 'next', source: 'mobile', seq: 0, sentAt: 1 }));
    expect(r1.ofType('error')[0]?.code).toBe('forbidden');
    expect(r2.ofType('command')).toHaveLength(0);
  });

  it('broadcast para 3 receptores leva < 10 ms (B7)', () => {
    const { hub } = setup();
    for (let i = 0; i < 3; i++) helloReceiver(hub, new FakeTransport(`s${i}`), `tela-${i}`);
    const start = performance.now();
    hub.broadcastCommand('next', 'usb');
    expect(performance.now() - start).toBeLessThan(10);
  });
});

describe('Hub — latência e saúde (B4, B5)', () => {
  it('calcula latência a partir de ping/pong (mediana das últimas 5)', () => {
    const { hub, clock } = setup();
    const r = new FakeTransport('s1');
    helloReceiver(hub, r, 'tela-1');
    const rtts = [10, 2, 30, 4, 6];
    for (const rtt of rtts) {
      hub.tick();
      const ping = r.ofType('ping').at(-1);
      clock.t += rtt;
      hub.receive('s1', JSON.stringify({ type: 'pong', ts: ping?.ts }));
      clock.t += 2000;
    }
    expect(hub.getReceivers()[0]?.latencyMs).toBe(6);
  });

  it('latência é null antes do primeiro pong', () => {
    const { hub } = setup();
    helloReceiver(hub, new FakeTransport('s1'), 'tela-1');
    expect(hub.getReceivers()[0]?.latencyMs).toBeNull();
  });

  it('receptor sem pong por 3 ciclos é derrubado e listado como offline preservando platform', () => {
    const { hub } = setup();
    const r = new FakeTransport('s1');
    helloReceiver(hub, r, 'tela-1', 'Tela Esquerda');
    expect(hub.getReceivers()[0]?.platform).toBe('win32');
    for (let i = 0; i < 4; i++) hub.tick();
    expect(r.closed).toBe(true);
    expect(hub.getReceivers()).toEqual([
      { id: 'tela-1', name: 'Tela Esquerda', platform: 'win32', latencyMs: null, state: 'offline' }
    ]);
  });

  it('pong zera a contagem de falhas', () => {
    const { hub } = setup();
    const r = new FakeTransport('s1');
    helloReceiver(hub, r, 'tela-1');
    for (let i = 0; i < 10; i++) {
      hub.tick();
      hub.receive('s1', JSON.stringify({ type: 'pong', ts: r.ofType('ping').at(-1)?.ts }));
    }
    expect(r.closed).toBe(false);
  });

  it('receptor que volta sai da lista offline', () => {
    const { hub } = setup();
    const r = new FakeTransport('s1');
    helloReceiver(hub, r, 'tela-1');
    hub.disconnect('s1');
    expect(hub.getReceivers()[0]?.state).toBe('offline');
    helloReceiver(hub, new FakeTransport('s2'), 'tela-1');
    expect(hub.getReceivers()).toHaveLength(1);
    expect(hub.getReceivers()[0]?.state).toBe('online');
  });
});

describe('Hub — status', () => {
  it('envia status ao mobile com receptores, armado e última tecla (sanitizando code: bruto — S1)', () => {
    const { hub } = setup();
    const m = new FakeTransport('m1');
    helloMobile(hub, m, TOKEN);
    helloReceiver(hub, new FakeTransport('s1'), 'tela-1');
    hub.setPresenterState({ armed: true, lastKey: 'PageDown → Próximo' });
    const last = m.ofType('status').at(-1);
    expect(last).toMatchObject({ armed: true, lastKey: 'PageDown → Próximo' });
    expect(last?.receivers).toHaveLength(1);

    hub.setPresenterState({ armed: false, lastKey: 'code:5' });
    expect(m.ofType('status').at(-1)?.lastKey).toBeNull();
  });

  it('notifica onChange em mudanças', () => {
    const { hub } = setup();
    let calls = 0;
    hub.onChange(() => calls++);
    helloReceiver(hub, new FakeTransport('s1'), 'tela-1');
    hub.setPresenterState({ armed: true, lastKey: null });
    expect(calls).toBeGreaterThanOrEqual(2);
  });

  it('rastreia mobileClients autenticados e lastDispatch em cada broadcast real', () => {
    const { hub, clock } = setup();
    expect(hub.getMobileCount()).toBe(0);
    expect(hub.getLastDispatch()).toBeNull();

    const r1 = new FakeTransport('s1');
    const r2 = new FakeTransport('s2');
    const m1 = new FakeTransport('m1');
    helloReceiver(hub, r1, 'tela-1');
    helloReceiver(hub, r2, 'tela-2');
    helloMobile(hub, m1, TOKEN);
    expect(hub.getMobileCount()).toBe(1);

    clock.t = 12_345;
    hub.broadcastCommand('next', 'usb');
    expect(hub.getLastDispatch()).toEqual({
      command: 'next',
      source: 'presenter',
      at: 12_345,
      deliveredCount: 2,
      seq: 1
    });

    clock.t = 12_999;
    hub.receive('m1', JSON.stringify({ type: 'command', command: 'blackout', source: 'mobile', seq: 1, sentAt: 1 }));
    expect(hub.getLastDispatch()).toEqual({
      command: 'blackout',
      source: 'mobile',
      at: 12_999,
      deliveredCount: 2,
      seq: 2
    });

    hub.disconnect('m1');
    expect(hub.getMobileCount()).toBe(0);
  });
});

describe('Hub — preview sob demanda', () => {
  it('começa desligado; liga preview-config nos receptores quando desktop OU mobile ativa, e desliga + limpa cache só quando ambos zeram', () => {
    const { hub } = setup();
    const r1 = new FakeTransport('r1');
    const m1 = new FakeTransport('m1');
    const m2 = new FakeTransport('m2');
    helloReceiver(hub, r1, 'tela-1', 'Tela 1');
    helloMobile(hub, m1, TOKEN);
    helloMobile(hub, m2, TOKEN);

    expect(hub.isDesktopPreviewEnabled()).toBe(false);
    expect(r1.ofType('preview-config')).toHaveLength(0);

    // Desktop liga preview -> Receptor recebe preview-config enabled=true
    hub.setDesktopPreviewEnabled(true);
    expect(hub.isDesktopPreviewEnabled()).toBe(true);
    expect(r1.ofType('preview-config').at(-1)).toEqual({
      type: 'preview-config',
      enabled: true,
      intervalMs: 2000
    });

    // Receptor envia frame -> fica em memória no desktop, mas NÃO vai para mobiles não inscritos
    hub.receive(
      'r1',
      JSON.stringify({
        type: 'preview-frame',
        jpegBase64: 'frame1',
        width: 480,
        height: 270,
        capturedAt: 5000,
        displayLabel: 'Tela 2 (Externa)'
      })
    );
    expect(hub.getPreviews()['tela-1']?.jpegBase64).toBe('frame1');
    expect(m1.ofType('preview-update')).toHaveLength(0);
    expect(m2.ofType('preview-update')).toHaveLength(0);

    // Mobile m1 assina preview -> recebe o frame em cache imediatamente, sem reenviar preview-config duplicado ao receptor
    const configsBefore = r1.ofType('preview-config').length;
    hub.receive('m1', JSON.stringify({ type: 'preview-subscribe', enabled: true }));
    expect(r1.ofType('preview-config')).toHaveLength(configsBefore);
    expect(m1.ofType('preview-update')).toHaveLength(1);
    expect(m1.ofType('preview-update')[0]).toMatchObject({
      receiverId: 'tela-1',
      name: 'Tela 1',
      jpegBase64: 'frame1'
    });

    // Desktop desliga preview -> como m1 continua inscrito, receptor NÃO recebe enabled=false
    hub.setDesktopPreviewEnabled(false);
    expect(r1.ofType('preview-config')).toHaveLength(configsBefore);
    expect(hub.getPreviews()).toEqual({});

    // Novo frame chega -> vai apenas para m1 (m2 não inscrito não recebe)
    hub.receive(
      'r1',
      JSON.stringify({
        type: 'preview-frame',
        jpegBase64: 'frame2',
        width: 480,
        height: 270,
        capturedAt: 7000
      })
    );
    expect(m1.ofType('preview-update').at(-1)?.jpegBase64).toBe('frame2');
    expect(m2.ofType('preview-update')).toHaveLength(0);

    // m1 desconecta -> interessados zeram -> receptor recebe enabled=false e cache é limpo
    hub.disconnect('m1');
    expect(r1.ofType('preview-config').at(-1)).toEqual({
      type: 'preview-config',
      enabled: false,
      intervalMs: 2000
    });
  });

  it('novo receptor que conecta com preview já ativo recebe preview-config imediatamente', () => {
    const { hub } = setup();
    hub.setDesktopPreviewEnabled(true);
    const r2 = new FakeTransport('r2');
    helloReceiver(hub, r2, 'tela-2', 'Tela 2');
    expect(r2.ofType('preview-config')[0]).toEqual({
      type: 'preview-config',
      enabled: true,
      intervalMs: 2000
    });
  });

  it('bloqueia preview-frame vindo de mobile e preview-subscribe vindo de receptor', () => {
    const { hub } = setup();
    const r1 = new FakeTransport('r1');
    const m1 = new FakeTransport('m1');
    helloReceiver(hub, r1, 'tela-1');
    helloMobile(hub, m1, TOKEN);

    hub.receive('r1', JSON.stringify({ type: 'preview-subscribe', enabled: true }));
    expect(r1.ofType('error').at(-1)?.code).toBe('forbidden');

    hub.receive(
      'm1',
      JSON.stringify({ type: 'preview-frame', jpegBase64: 'x', width: 1, height: 1, capturedAt: 1 })
    );
    expect(m1.ofType('error').at(-1)?.code).toBe('forbidden');
  });
});
