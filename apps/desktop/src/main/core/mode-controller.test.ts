import { describe, expect, it } from 'vitest';
import type { SettingsStore } from '../ports';
import { ModeController, type ModeRuntime } from './mode-controller';
import { DEFAULT_SETTINGS, type Settings } from './settings';

class MemoryStore implements SettingsStore {
  saved: Settings[] = [];
  constructor(public current: Settings = { ...DEFAULT_SETTINGS, deviceName: 'PC' }) {}
  async load() {
    return { ...this.current };
  }
  async save(s: Settings) {
    this.current = { ...s };
    this.saved.push({ ...s });
  }
}

function setup(initial?: Partial<Settings>) {
  const log: string[] = [];
  const store = new MemoryStore({ ...DEFAULT_SETTINGS, deviceName: 'PC', ...initial });
  const runtime = (name: string): ModeRuntime => ({
    async stop() {
      log.push(`stop:${name}`);
    }
  });
  const controller = new ModeController({
    store,
    startServer: async () => {
      log.push('start:server');
      return runtime('server');
    },
    startReceiver: async () => {
      log.push('start:receiver');
      return runtime('receiver');
    }
  });
  return { controller, store, log };
}

describe('ModeController (D1)', () => {
  it('sem modo salvo: init não inicia nada e mostra o seletor', async () => {
    const { controller, log } = setup();
    const view = await controller.init();
    expect(view.mode).toBeNull();
    expect(log).toEqual([]);
  });

  it('com modo salvo e remember=true: init abre direto no modo', async () => {
    const { controller, log } = setup({ mode: 'receiver', remember: true });
    const view = await controller.init();
    expect(view.mode).toBe('receiver');
    expect(log).toEqual(['start:receiver']);
  });

  it('chooseMode(remember=true) salva a escolha', async () => {
    const { controller, store } = setup();
    await controller.init();
    await controller.chooseMode('server', true);
    expect(store.current).toMatchObject({ mode: 'server', remember: true });
  });

  it('chooseMode(remember=false) inicia mas NÃO persiste o modo', async () => {
    const { controller, store, log } = setup();
    await controller.init();
    await controller.chooseMode('server', false);
    expect(log).toEqual(['start:server']);
    expect(store.current.mode).toBeNull();
    expect(store.current.remember).toBe(false);
  });

  it('trocar de modo faz stop() do atual antes de start() do novo', async () => {
    const { controller, log } = setup();
    await controller.init();
    await controller.chooseMode('server', false);
    await controller.chooseMode('receiver', false);
    expect(log).toEqual(['start:server', 'stop:server', 'start:receiver']);
  });

  it('switchMode volta ao seletor, encerra o modo e esquece o modo salvo', async () => {
    const { controller, store, log } = setup({ mode: 'server', remember: true });
    await controller.init();
    const view = await controller.switchMode();
    expect(view.mode).toBeNull();
    expect(log).toEqual(['start:server', 'stop:server']);
    expect(store.current.mode).toBeNull();
  });

  it('falha ao iniciar o modo não deixa estado preso e informa o erro', async () => {
    const store = new MemoryStore({ ...DEFAULT_SETTINGS, deviceName: 'PC' });
    const controller = new ModeController({
      store,
      startServer: async () => {
        throw new Error('porta ocupada');
      },
      startReceiver: async () => ({ async stop() {} })
    });
    await controller.init();
    const view = await controller.chooseMode('server', true);
    expect(view.mode).toBeNull();
    expect(view.error).toMatch(/porta ocupada/);
    expect(store.current.mode).toBeNull();
  });

  it('stop encerra o modo ativo (before-quit)', async () => {
    const { controller, log } = setup();
    await controller.init();
    await controller.chooseMode('receiver', false);
    await controller.shutdown();
    expect(log).toEqual(['start:receiver', 'stop:receiver']);
  });

  it('updateSettings persiste ajustes sem mudar o modo', async () => {
    const { controller, store } = setup();
    await controller.init();
    await controller.updateSettings({ debounceMs: 400, manualHost: '10.0.0.2' });
    expect(store.current).toMatchObject({ debounceMs: 400, manualHost: '10.0.0.2' });
  });
});
