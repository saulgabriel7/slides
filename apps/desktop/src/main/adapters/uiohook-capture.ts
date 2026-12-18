import { uIOhook, type UiohookKeyboardEvent } from 'uiohook-napi';
import type { PresenterCapture } from '../ports';
import { UIOHOOK_KEYCODE_TO_NAME } from './native-keys';

/**
 * Captura global de teclas do passador USB via `uiohook-napi` (N-API pré-compilado).
 * Emite o nome mapeado (`PageDown`, `Right`, `Enter`, `PageUp`, `Left`, `B`, `Period`) ou `code:<n>`.
 */
export class UiohookCapture implements PresenterCapture {
  private listener: ((e: UiohookKeyboardEvent) => void) | null = null;
  private started = false;

  async start(onKey: (keyName: string) => void): Promise<void> {
    await this.stop();
    this.listener = (event: UiohookKeyboardEvent) => {
      const name = UIOHOOK_KEYCODE_TO_NAME.get(event.keycode) ?? `code:${event.keycode}`;
      onKey(name);
    };
    uIOhook.on('keydown', this.listener);
    uIOhook.start();
    this.started = true;
  }

  async stop(): Promise<void> {
    if (this.listener) {
      uIOhook.off('keydown', this.listener);
      this.listener = null;
    }
    if (this.started) {
      this.started = false;
      try {
        uIOhook.stop();
      } catch {
        // já parado
      }
    }
  }
}
