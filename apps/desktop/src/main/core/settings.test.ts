import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, normalizeSettings } from './settings';

describe('normalizeSettings', () => {
  it('usa padrões quando o arquivo está vazio/inválido', () => {
    expect(normalizeSettings(undefined, 'MeuPC')).toEqual({ ...DEFAULT_SETTINGS, deviceName: 'MeuPC' });
    expect(normalizeSettings('lixo', 'MeuPC').mode).toBeNull();
    expect(normalizeSettings(null, 'MeuPC').debounceMs).toBe(250);
  });

  it('preserva valores válidos', () => {
    const s = normalizeSettings(
      {
        mode: 'receiver',
        remember: true,
        debounceMs: 400,
        manualHost: '10.0.0.2',
        startMinimized: true,
        deviceName: 'Tela 1',
        preferredUsbId: '046d:c52b',
        invertPresenter: true
      },
      'x'
    );
    expect(s).toEqual({
      mode: 'receiver',
      remember: true,
      debounceMs: 400,
      manualHost: '10.0.0.2',
      startMinimized: true,
      deviceName: 'Tela 1',
      preferredUsbId: '046d:c52b',
      invertPresenter: true
    });
  });

  it('corrige campos inválidos individualmente', () => {
    const s = normalizeSettings({ mode: 'hacker', remember: 'sim', debounceMs: -5, deviceName: '' }, 'MeuPC');
    expect(s.mode).toBeNull();
    expect(s.remember).toBe(false);
    expect(s.debounceMs).toBe(250);
    expect(s.deviceName).toBe('MeuPC');
  });

  it('limita debounce ao intervalo 0–2000 ms', () => {
    expect(normalizeSettings({ debounceMs: 99999 }, 'x').debounceMs).toBe(2000);
    expect(normalizeSettings({ debounceMs: 0 }, 'x').debounceMs).toBe(0);
  });

  it('remember=false nunca mantém modo salvo', () => {
    expect(normalizeSettings({ mode: 'server', remember: false }, 'x').mode).toBeNull();
  });
});
