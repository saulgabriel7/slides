import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../core/settings';
import { FileSettingsStore } from './settings-file';

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slidehub-settings-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('FileSettingsStore (D8)', () => {
  it('arquivo inexistente → padrões com o nome do computador', async () => {
    const store = new FileSettingsStore(path.join(dir, 'settings.json'), 'MeuPC');
    expect(await store.load()).toEqual({ ...DEFAULT_SETTINGS, deviceName: 'MeuPC' });
  });

  it('save → load faz round-trip', async () => {
    const file = path.join(dir, 'settings.json');
    const store = new FileSettingsStore(file, 'MeuPC');
    const s = {
      mode: 'receiver' as const,
      remember: true,
      debounceMs: 300,
      manualHost: '10.0.0.2',
      startMinimized: true,
      deviceName: 'Tela 2',
      preferredUsbId: '046d:c52b',
      invertPresenter: true
    };
    await store.save(s);
    expect(await new FileSettingsStore(file, 'MeuPC').load()).toEqual(s);
  });

  it('cria a pasta se não existir e não deixa .tmp para trás', async () => {
    const file = path.join(dir, 'novo', 'sub', 'settings.json');
    await new FileSettingsStore(file, 'PC').save({ ...DEFAULT_SETTINGS, deviceName: 'PC' });
    expect(fs.readdirSync(path.dirname(file))).toEqual(['settings.json']);
  });

  it('arquivo corrompido → padrões, sem lançar', async () => {
    const file = path.join(dir, 'settings.json');
    fs.writeFileSync(file, '{ não é json');
    expect(await new FileSettingsStore(file, 'PC').load()).toEqual({ ...DEFAULT_SETTINGS, deviceName: 'PC' });
  });
});
