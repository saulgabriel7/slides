import type { AppMode } from '@slidehub/protocol';
import type { SettingsStore } from '../ports';
import type { Settings } from './settings';

export interface ModeRuntime {
  stop(): Promise<void>;
}

export interface ModeView {
  mode: AppMode | null;
  settings: Settings;
  error: string | null;
}

export interface ModeControllerOptions {
  store: SettingsStore;
  startServer: (settings: Settings) => Promise<ModeRuntime>;
  startReceiver: (settings: Settings) => Promise<ModeRuntime>;
}

/** Orquestra escolha/persistência/troca de modo, garantindo stop() antes de start(). */
export class ModeController {
  private settings!: Settings;
  private active: { mode: AppMode; runtime: ModeRuntime } | null = null;
  private error: string | null = null;

  constructor(private readonly opts: ModeControllerOptions) {}

  async init(): Promise<ModeView> {
    this.settings = await this.opts.store.load();
    if (this.settings.remember && this.settings.mode) {
      await this.activate(this.settings.mode);
    }
    return this.getView();
  }

  async chooseMode(mode: AppMode, remember: boolean): Promise<ModeView> {
    await this.deactivate();
    const ok = await this.activate(mode);
    if (ok) {
      this.settings = { ...this.settings, mode: remember ? mode : null, remember };
      await this.opts.store.save(this.settings);
    }
    return this.getView();
  }

  async switchMode(): Promise<ModeView> {
    await this.deactivate();
    this.error = null;
    this.settings = { ...this.settings, mode: null };
    await this.opts.store.save(this.settings);
    return this.getView();
  }

  async updateSettings(patch: Partial<Omit<Settings, 'mode' | 'remember'>>): Promise<ModeView> {
    this.settings = { ...this.settings, ...patch };
    await this.opts.store.save(this.settings);
    return this.getView();
  }

  async shutdown(): Promise<void> {
    await this.deactivate();
  }

  getView(): ModeView {
    return { mode: this.active?.mode ?? null, settings: { ...this.settings }, error: this.error };
  }

  private async activate(mode: AppMode): Promise<boolean> {
    this.error = null;
    try {
      const runtime =
        mode === 'server' ? await this.opts.startServer(this.settings) : await this.opts.startReceiver(this.settings);
      this.active = { mode, runtime };
      return true;
    } catch (e) {
      this.active = null;
      this.error = e instanceof Error ? e.message : String(e);
      return false;
    }
  }

  private async deactivate(): Promise<void> {
    const current = this.active;
    this.active = null;
    if (current) await current.runtime.stop();
  }
}
