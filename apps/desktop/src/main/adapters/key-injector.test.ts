import koffi from 'koffi';
import { describe, expect, it } from 'vitest';
import { createKeyInjector, defineWindowsInputTypes } from './key-injector';

describe('layout nativo do INPUT do Windows (G2) — verificável em qualquer SO', () => {
  it('INPUT tem 40 bytes (x64/arm64) com `ki` no offset 8', () => {
    const { INPUT } = defineWindowsInputTypes();
    expect(koffi.sizeof(INPUT)).toBe(40);
    expect(koffi.offsetof(INPUT, 'ki')).toBe(8);
  });

  it('KEYBDINPUT tem 24 bytes', () => {
    const { KEYBDINPUT } = defineWindowsInputTypes();
    expect(koffi.sizeof(KEYBDINPUT)).toBe(24);
  });

  it('é idempotente (não redefine structs do koffi)', () => {
    expect(defineWindowsInputTypes()).toBe(defineWindowsInputTypes());
  });
});

describe('createKeyInjector — segurança (G4)', () => {
  it('recusa teclas fora de Right/Left/B ANTES de tocar no SO', async () => {
    const injector = createKeyInjector({ platform: 'darwin', isTrusted: () => true });
    await expect(injector.press('Escape' as never)).rejects.toThrow(/não permitida/i);
  });

  it('macOS sem permissão de Acessibilidade → erro claro (e nada é enviado)', async () => {
    const injector = createKeyInjector({ platform: 'darwin', isTrusted: () => false });
    await expect(injector.press('Right')).rejects.toThrow(/Acessibilidade/);
  });

  it('plataforma não suportada → erro claro', async () => {
    const injector = createKeyInjector({ platform: 'linux', isTrusted: () => true });
    await expect(injector.press('Right')).rejects.toThrow(/não suportada/i);
  });
});
