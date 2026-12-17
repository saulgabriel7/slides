import { mapPresenterKey, type CommandSource, type SlideCommand } from '@slidehub/protocol';
import type { Clock, PresenterCapture } from '../ports';
import { createDebouncer, type Debouncer } from './debounce';

export interface PresenterSink {
  broadcastCommand(command: SlideCommand, source: CommandSource): { seq: number; delivered: number };
  setPresenterState(state: { armed: boolean; lastKey: string | null }): void;
}

export interface PresenterState {
  armed: boolean;
  lastKey: string | null;
}

export interface PresenterServiceOptions {
  capture: PresenterCapture;
  sink: PresenterSink;
  clock: Clock;
  debounceMs: number;
}

/**
 * Liga a captura global do passador ao Hub: mapeia teclas, aplica a chave
 * Armado/Pausado (começa Pausado) e o debounce. `lastKey` é atualizado sempre,
 * mesmo Pausado, para permitir testar o passador.
 */
export class PresenterService {
  private armed = false;
  private lastKey: string | null = null;
  private running = false;
  private readonly debouncer: Debouncer;

  constructor(private readonly opts: PresenterServiceOptions) {
    this.debouncer = createDebouncer({ windowMs: opts.debounceMs, now: () => opts.clock.now() });
  }

  async start(): Promise<void> {
    this.running = true;
    await this.opts.capture.start((key) => this.onKey(key));
    this.publish();
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.opts.capture.stop();
  }

  setArmed(armed: boolean): void {
    this.armed = armed;
    this.publish();
  }

  setDebounce(ms: number): void {
    this.debouncer.setWindow(ms);
  }

  getState(): PresenterState {
    return { armed: this.armed, lastKey: this.lastKey };
  }

  private onKey(keyName: string): void {
    if (!this.running) return;
    this.lastKey = keyName;
    this.publish();
    if (!this.armed) return;
    const command = mapPresenterKey(keyName);
    if (!command) return;
    if (!this.debouncer.accept(command)) return;
    this.opts.sink.broadcastCommand(command, 'usb');
  }

  private publish(): void {
    this.opts.sink.setPresenterState(this.getState());
  }
}
