import koffi from 'koffi';
import type { SlideKey } from '@slidehub/protocol';
import type { KeyInjector } from '../ports';
import { MAC_KEYCODES, assertInjectableKey, buildWindowsInputs } from './native-keys';

type KoffiType = ReturnType<typeof koffi.struct>;

let windowsTypes: { KEYBDINPUT: KoffiType; INPUT: KoffiType } | null = null;

/** Structs do Win32. `INPUT` = type(4) + pad(4) + union de 32 bytes (ki=24 + 8 de folga) = 40 bytes em x64/arm64. */
export function defineWindowsInputTypes(): { KEYBDINPUT: KoffiType; INPUT: KoffiType } {
  if (windowsTypes) return windowsTypes;
  const KEYBDINPUT = koffi.struct('SlideHubKeybdInput', {
    wVk: 'uint16',
    wScan: 'uint16',
    dwFlags: 'uint32',
    time: 'uint32',
    dwExtraInfo: 'uintptr_t'
  });
  const INPUT = koffi.struct('SlideHubInput', {
    type: 'uint32',
    ki: KEYBDINPUT,
    pad: koffi.array('uint8', 8)
  });
  windowsTypes = { KEYBDINPUT, INPUT };
  return windowsTypes;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface KeyInjectorOptions {
  platform?: NodeJS.Platform;
  /** macOS: retorna true se o app tem permissão de Acessibilidade. */
  isTrusted?: () => boolean;
  /** Pausa entre key-down e key-up. */
  gapMs?: number;
}

type RawPress = (key: SlideKey, gapMs: number) => Promise<void>;

function createWindowsPress(): RawPress {
  const { INPUT } = defineWindowsInputTypes();
  const user32 = koffi.load('user32.dll');
  const SendInput = user32.func('unsigned int __stdcall SendInput(unsigned int cInputs, SlideHubInput *pInputs, int cbSize)');
  const size = koffi.sizeof(INPUT);
  const send = (input: ReturnType<typeof buildWindowsInputs>[number]) => {
    const sent = SendInput(1, { ...input, pad: new Array<number>(8).fill(0) }, size) as number;
    if (sent !== 1) throw new Error('O Windows recusou a tecla (SendInput). O app de slides pode estar rodando como administrador.');
  };
  return async (key, gapMs) => {
    const [down, up] = buildWindowsInputs(key);
    send(down);
    await sleep(gapMs);
    send(up);
  };
}

function createMacPress(): RawPress {
  const appServices = koffi.load('/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices');
  const coreFoundation = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');
  const CGEventCreateKeyboardEvent = appServices.func('void *CGEventCreateKeyboardEvent(void *source, uint16 virtualKey, bool keyDown)');
  const CGEventPost = appServices.func('void CGEventPost(uint32 tap, void *event)');
  const CFRelease = coreFoundation.func('void CFRelease(void *cf)');
  const KCG_HID_EVENT_TAP = 0;

  const post = (code: number, down: boolean) => {
    const event = CGEventCreateKeyboardEvent(null, code, down) as unknown;
    if (!event) throw new Error('Não foi possível criar o evento de teclado (CGEvent).');
    try {
      CGEventPost(KCG_HID_EVENT_TAP, event);
    } finally {
      CFRelease(event);
    }
  };
  return async (key, gapMs) => {
    const code = MAC_KEYCODES[key];
    post(code, true);
    await sleep(gapMs);
    post(code, false);
  };
}

/** Injeção nativa via koffi. Só aceita Right/Left/B; backends nativos são carregados sob demanda. */
export function createKeyInjector(opts: KeyInjectorOptions = {}): KeyInjector {
  const platform = opts.platform ?? process.platform;
  const gapMs = opts.gapMs ?? 8;
  let rawPress: RawPress | null = null;

  return {
    async press(key) {
      const safeKey = assertInjectableKey(key);
      if (platform === 'darwin') {
        if (opts.isTrusted && !opts.isTrusted()) {
          throw new Error('Sem permissão de Acessibilidade: o macOS bloqueia as teclas do SlideHub.');
        }
        rawPress ??= createMacPress();
      } else if (platform === 'win32') {
        rawPress ??= createWindowsPress();
      } else {
        throw new Error(`Plataforma não suportada: ${platform}. Use Windows ou macOS.`);
      }
      await rawPress(safeKey, gapMs);
    }
  };
}
