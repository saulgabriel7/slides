import type { CommandSource, SlideCommand } from '@slidehub/protocol';
import { describe, expect, it } from 'vitest';
import type { PresenterCapture } from '../ports';
import { PresenterService } from './presenter-service';

class FakeCapture implements PresenterCapture {
  handler: ((k: string) => void) | null = null;
  started = false;
  async start(onKey: (k: string) => void) {
    this.handler = onKey;
    this.started = true;
  }
  async stop() {
    this.handler = null;
    this.started = false;
  }
  press(key: string) {
    this.handler?.(key);
  }
}

function setup(opts: { armed?: boolean } = {}) {
  const capture = new FakeCapture();
  const sent: Array<{ command: SlideCommand; source: CommandSource }> = [];
  const states: Array<{ armed: boolean; lastKey: string | null }> = [];
  const clock = { t: 1000, now() { return this.t; } };
  const service = new PresenterService({
    capture,
    sink: {
      broadcastCommand: (command, source) => {
        sent.push({ command, source });
        return { seq: sent.length, delivered: 3 };
      },
      setPresenterState: (s) => states.push(s)
    },
    clock,
    debounceMs: 250
  });
  if (opts.armed) service.setArmed(true);
  return { capture, sent, states, clock, service };
}

describe('PresenterService (B6)', () => {
  it('começa Pausado (seguro): tecla mapeada não dispara', async () => {
    const { capture, sent, service } = setup();
    await service.start();
    capture.press('PageDown');
    expect(sent).toHaveLength(0);
  });

  it('Armado: PageDown/PageUp/B/Period viram next/prev/blackout com source usb', async () => {
    const { capture, sent, clock, service } = setup({ armed: true });
    await service.start();
    for (const k of ['PageDown', 'PageUp', 'B', 'Period']) {
      capture.press(k);
      clock.t += 300;
    }
    expect(sent).toEqual([
      { command: 'next', source: 'usb' },
      { command: 'prev', source: 'usb' },
      { command: 'blackout', source: 'usb' },
      { command: 'blackout', source: 'usb' }
    ]);
  });

  it('Pausado: ponto (Period) fica livre, mas a última tecla mapeada é registrada em formato amigável', async () => {
    const { capture, sent, states, service } = setup();
    await service.start();
    capture.press('Period');
    expect(sent).toHaveLength(0);
    expect(service.getState()).toMatchObject({ armed: false, mode: 'paused', lastKey: 'Period → Tela preta' });
    expect(states.at(-1)).toEqual({ armed: false, lastKey: 'Period → Tela preta' });
  });

  it('teclas fora da tabela (ex.: code:57, F5) NUNCA atualizam lastKey nem publicam estado fora de testing', async () => {
    const { capture, sent, states, service } = setup({ armed: true });
    await service.start();
    const statesBefore = states.length;
    capture.press('code:57');
    capture.press('F5');
    expect(sent).toHaveLength(0);
    expect(service.getState().lastKey).toBeNull();
    expect(states).toHaveLength(statesBefore);
  });

  it('debounce de 250 ms descarta repetição do mesmo comando', async () => {
    const { capture, sent, clock, service } = setup({ armed: true });
    await service.start();
    capture.press('PageDown');
    clock.t += 100;
    capture.press('Right');
    clock.t += 200;
    capture.press('PageDown');
    expect(sent.map((s) => s.command)).toEqual(['next', 'next']);
  });

  it('setDebounce altera a janela em runtime', async () => {
    const { capture, sent, clock, service } = setup({ armed: true });
    await service.start();
    service.setDebounce(1000);
    capture.press('PageDown');
    clock.t += 500;
    capture.press('PageDown');
    expect(sent).toHaveLength(1);
  });

  it('stop encerra a captura e ignora teclas', async () => {
    const { capture, sent, service } = setup({ armed: true });
    await service.start();
    await service.stop();
    capture.press('PageDown');
    expect(capture.started).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('setArmed publica o novo estado imediatamente', async () => {
    const { states, service } = setup();
    await service.start();
    service.setArmed(true);
    expect(states.at(-1)?.armed).toBe(true);
  });

  describe('modo testing (diagnóstico local sem avançar telas)', () => {
    it('em testing, captura qualquer tecla, informa ação mapeada e contador, mas faz ZERO broadcasts', async () => {
      const { capture, sent, clock, service } = setup({ armed: true });
      await service.start();
      service.setTesting(true);
      expect(service.getState().mode).toBe('testing');

      clock.t = 2000;
      capture.press('PageDown');
      expect(sent).toHaveLength(0);
      expect(service.getState().lastSignal).toEqual({
        key: 'PageDown',
        command: 'next',
        at: 2000,
        count: 1
      });

      clock.t = 2050;
      capture.press('code:99');
      expect(sent).toHaveLength(0);
      expect(service.getState().lastKey).toBe('PageDown → Próximo');
      expect(service.getState().lastSignal).toEqual({
        key: 'code:99',
        command: null,
        at: 2050,
        count: 2
      });
    });

    it('ao encerrar testing, restaura o estado anterior (Armado ou Pausado)', async () => {
      const { capture, sent, service } = setup({ armed: true });
      await service.start();
      service.setTesting(true);
      expect(service.getState().mode).toBe('testing');
      service.setTesting(false);
      expect(service.getState().mode).toBe('armed');
      expect(service.getState().armed).toBe(true);
      capture.press('PageDown');
      expect(sent).toHaveLength(1);
    });

    it('ao encerrar testing vindo de Pausado, volta para Pausado', async () => {
      const { service } = setup({ armed: false });
      await service.start();
      service.setTesting(true);
      service.setTesting(false);
      expect(service.getState().mode).toBe('paused');
      expect(service.getState().armed).toBe(false);
    });
  });

  describe('invert (inverter avançar/voltar)', () => {
    it('quando ativo, inverte next ↔ prev e mantém blackout inalterado (em broadcast e em testing)', async () => {
      const { capture, sent, clock, service } = setup({ armed: true });
      await service.start();
      service.setInvert(true);

      for (const k of ['PageDown', 'PageUp', 'Right', 'Left', 'B']) {
        capture.press(k);
        clock.t += 300;
      }
      expect(sent).toEqual([
        { command: 'prev', source: 'usb' },
        { command: 'next', source: 'usb' },
        { command: 'prev', source: 'usb' },
        { command: 'next', source: 'usb' },
        { command: 'blackout', source: 'usb' }
      ]);

      service.setTesting(true);
      capture.press('PageUp');
      expect(service.getState().lastSignal?.command).toBe('next');

      service.setInvert(false);
      capture.press('PageUp');
      expect(service.getState().lastSignal?.command).toBe('prev');
    });
  });
});
