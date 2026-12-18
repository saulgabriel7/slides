import { describe, expect, it } from 'vitest';
import {
  KEYEVENTF_EXTENDEDKEY,
  KEYEVENTF_KEYUP,
  MAC_KEYCODES,
  UIOHOOK_KEYCODE_TO_NAME,
  assertInjectableKey,
  buildWindowsInputs
} from './native-keys';

describe('buildWindowsInputs (G1)', () => {
  it('Right: VK 0x27, down + up, ambos com flag de tecla estendida', () => {
    const [down, up] = buildWindowsInputs('Right');
    expect(down).toEqual({
      type: 1,
      ki: { wVk: 0x27, wScan: 0, dwFlags: KEYEVENTF_EXTENDEDKEY, time: 0, dwExtraInfo: 0 }
    });
    expect(up?.ki.dwFlags).toBe(KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP);
    expect(up?.ki.wVk).toBe(0x27);
  });

  it('Left: VK 0x25 estendida', () => {
    const [down, up] = buildWindowsInputs('Left');
    expect(down?.ki.wVk).toBe(0x25);
    expect(down?.ki.dwFlags).toBe(KEYEVENTF_EXTENDEDKEY);
    expect(up?.ki.dwFlags).toBe(KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP);
  });

  it('B: VK 0x42 sem flag estendida; up só com KEYUP', () => {
    const [down, up] = buildWindowsInputs('B');
    expect(down?.ki).toMatchObject({ wVk: 0x42, dwFlags: 0 });
    expect(up?.ki).toMatchObject({ wVk: 0x42, dwFlags: KEYEVENTF_KEYUP });
  });

  it('sempre devolve exatamente 2 eventos de teclado (type 1)', () => {
    for (const k of ['Right', 'Left', 'B'] as const) {
      const inputs = buildWindowsInputs(k);
      expect(inputs).toHaveLength(2);
      expect(inputs.every((i) => i.type === 1)).toBe(true);
    }
  });
});

describe('macOS keycodes', () => {
  it('Right=124, Left=123, B=11 (virtual keycodes ANSI do CoreGraphics)', () => {
    expect(MAC_KEYCODES).toEqual({ Right: 124, Left: 123, B: 11 });
  });
});

describe('assertInjectableKey (G4 — só Right/Left/B)', () => {
  it('aceita as 3 teclas', () => {
    expect(assertInjectableKey('Right')).toBe('Right');
    expect(assertInjectableKey('Left')).toBe('Left');
    expect(assertInjectableKey('B')).toBe('B');
  });

  it('recusa qualquer outra tecla', () => {
    for (const bad of ['Escape', 'Enter', 'F4', 'Delete', 'a', 'b', '', 'Right ', 'Alt', null, undefined, 39]) {
      expect(() => assertInjectableKey(bad)).toThrow(/não permitida/i);
    }
  });
});

describe('UIOHOOK_KEYCODE_TO_NAME (passador)', () => {
  it('traduz PageDown/PageUp/setas/Enter/B/ponto e teclas de diagnóstico (F5/Escape/Tab)', () => {
    expect(UIOHOOK_KEYCODE_TO_NAME.get(3665)).toBe('PageDown');
    expect(UIOHOOK_KEYCODE_TO_NAME.get(3657)).toBe('PageUp');
    expect(UIOHOOK_KEYCODE_TO_NAME.get(57421)).toBe('Right');
    expect(UIOHOOK_KEYCODE_TO_NAME.get(57419)).toBe('Left');
    expect(UIOHOOK_KEYCODE_TO_NAME.get(28)).toBe('Enter');
    expect(UIOHOOK_KEYCODE_TO_NAME.get(48)).toBe('B');
    expect(UIOHOOK_KEYCODE_TO_NAME.get(52)).toBe('Period');
    expect(UIOHOOK_KEYCODE_TO_NAME.get(63)).toBe('F5');
    expect(UIOHOOK_KEYCODE_TO_NAME.get(1)).toBe('Escape');
    expect(UIOHOOK_KEYCODE_TO_NAME.get(15)).toBe('Tab');
  });
});
