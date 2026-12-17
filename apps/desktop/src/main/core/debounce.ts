export interface Debouncer {
  /** Retorna true se o disparo deve passar; descartes não prorrogam a janela. */
  accept(key: string): boolean;
  setWindow(ms: number): void;
}

export function createDebouncer(opts: { windowMs: number; now: () => number }): Debouncer {
  let windowMs = opts.windowMs;
  const lastAccepted = new Map<string, number>();
  return {
    accept(key) {
      const now = opts.now();
      const last = lastAccepted.get(key);
      if (last !== undefined && now - last < windowMs) return false;
      lastAccepted.set(key, now);
      return true;
    },
    setWindow(ms) {
      windowMs = Math.max(0, ms);
    }
  };
}
