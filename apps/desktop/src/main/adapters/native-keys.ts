import { SlideKeySchema, type SlideKey } from '@slidehub/protocol';

// ---- Windows (SendInput) ----
export const INPUT_KEYBOARD = 1;
export const KEYEVENTF_EXTENDEDKEY = 0x0001;
export const KEYEVENTF_KEYUP = 0x0002;

/** Virtual-key codes do Windows. Setas exigem a flag de tecla estendida. */
const WINDOWS_KEYS: Readonly<Record<SlideKey, { vk: number; extended: boolean }>> = {
  Right: { vk: 0x27, extended: true },
  Left: { vk: 0x25, extended: true },
  B: { vk: 0x42, extended: false }
};

export interface WindowsKeyInput {
  type: typeof INPUT_KEYBOARD;
  ki: { wVk: number; wScan: number; dwFlags: number; time: number; dwExtraInfo: number };
}

export function buildWindowsInputs(key: SlideKey): [WindowsKeyInput, WindowsKeyInput] {
  const { vk, extended } = WINDOWS_KEYS[key];
  const base = extended ? KEYEVENTF_EXTENDEDKEY : 0;
  const make = (flags: number): WindowsKeyInput => ({
    type: INPUT_KEYBOARD,
    ki: { wVk: vk, wScan: 0, dwFlags: flags, time: 0, dwExtraInfo: 0 }
  });
  return [make(base), make(base | KEYEVENTF_KEYUP)];
}

// ---- macOS (CGEventPost) ----
/** Virtual keycodes ANSI do CoreGraphics (kVK_RightArrow, kVK_LeftArrow, kVK_ANSI_B). */
export const MAC_KEYCODES: Readonly<Record<SlideKey, number>> = { Right: 124, Left: 123, B: 11 };

/** Única porta de entrada de teclas: qualquer coisa fora de Right/Left/B é recusada. */
export function assertInjectableKey(key: unknown): SlideKey {
  const parsed = SlideKeySchema.safeParse(key);
  if (!parsed.success) {
    throw new Error(`Tecla não permitida: ${String(key)}. Apenas Right, Left e B podem ser injetadas.`);
  }
  return parsed.data;
}

// ---- Captura do passador (uiohook-napi) ----
/** Códigos do uiohook (UiohookKey): confirmados contra `uiohook-napi` instalado. */
export const UIOHOOK_KEYCODE_TO_NAME: ReadonlyMap<number, string> = new Map([
  [3665, 'PageDown'],
  [3657, 'PageUp'],
  [57421, 'Right'],
  [57419, 'Left'],
  [28, 'Enter'],
  [48, 'B'],
  [52, 'Period'],
  // Teclas de diagnóstico (não mapeadas para comando, exibidas com nome legível em modo Testar)
  [63, 'F5'],
  [1, 'Escape'],
  [15, 'Tab']
]);
