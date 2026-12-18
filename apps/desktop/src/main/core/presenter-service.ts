import { mapPresenterKey, type CommandSource, type SlideCommand } from '@slidehub/protocol';
import type { PresenterMode, PresenterSignal } from '../../shared/types';
import type { Clock, PresenterCapture } from '../ports';
import { createDebouncer, type Debouncer } from './debounce';

export interface PresenterSink {
  broadcastCommand(command: SlideCommand, source: CommandSource): { seq: number; delivered: number };
  setPresenterState(state: { armed: boolean; lastKey: string | null }): void;
}

export interface PresenterState {
  armed: boolean;
  mode: PresenterMode;
  lastKey: string | null;
  lastSignal: PresenterSignal | null;
}

export interface PresenterServiceOptions {
  capture: PresenterCapture;
  sink: PresenterSink;
  clock: Clock;
  debounceMs: number;
  invert?: boolean;
}

/**
 * Liga a captura global do passador ao Hub: mapeia teclas, aplica a chave
 * Armado/Pausado (começa Pausado), modo Testando (diagnóstico local sem broadcast)
 * e o debounce. `lastKey` e `lastSignal` são atualizados sempre para facilitar testes.
 */
export class PresenterService {
  private armed = false;
  private testing = false;
  private invert = false;
  private lastKey: string | null = null;
  private lastSignal: PresenterSignal | null = null;
  private signalCount = 0;
  private running = false;
  private readonly debouncer: Debouncer;

  constructor(private readonly opts: PresenterServiceOptions) {
    this.invert = opts.invert === true;
    this.debouncer = createDebouncer({ windowMs: opts.debounceMs, now: () => opts.clock.now() });
  }

  async start(): Promise<void> {
    this.running = true;
    await this.opts.capture.start((key) => this.onKey(key));
    this.publish();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.testing = false;
    await this.opts.capture.stop();
  }

  setArmed(armed: boolean): void {
    this.testing = false;
    this.armed = armed;
    this.publish();
  }

  setTesting(testing: boolean): void {
    if (this.testing === testing) return;
    this.testing = testing;
    if (testing) {
      this.signalCount = 0;
      this.lastSignal = null;
    }
    this.publish();
  }

  setDebounce(ms: number): void {
    this.debouncer.setWindow(ms);
  }

  setInvert(invert: boolean): void {
    this.invert = invert;
  }

  getState(): PresenterState {
    const mode: PresenterMode = this.testing ? 'testing' : this.armed ? 'armed' : 'paused';
    return {
      armed: this.armed && !this.testing,
      mode,
      lastKey: this.lastKey,
      lastSignal: this.lastSignal
    };
  }

  private onKey(keyName: string): void {
    if (!this.running) return;
    const rawCommand = mapPresenterKey(keyName);
    const command: SlideCommand | null =
      this.invert && rawCommand === 'next'
        ? 'prev'
        : this.invert && rawCommand === 'prev'
          ? 'next'
          : rawCommand;

    this.signalCount += 1;
    this.lastSignal = {
      key: keyName,
      command,
      at: this.opts.clock.now(),
      count: this.signalCount
    };

    if (command !== null) {
      const actionLabel = command === 'next' ? 'Próximo' : command === 'prev' ? 'Anterior' : 'Tela preta';
      this.lastKey = `${keyName} → ${actionLabel}`;
      this.publish();
    } else if (this.testing) {
      this.publish();
    }

    if (this.testing || !this.armed) return;
    if (!command) return;
    if (!this.debouncer.accept(command)) return;
    this.opts.sink.broadcastCommand(command, 'usb');
  }

  private publish(): void {
    const state = this.getState();
    this.opts.sink.setPresenterState({ armed: state.armed, lastKey: state.lastKey });
  }
}
