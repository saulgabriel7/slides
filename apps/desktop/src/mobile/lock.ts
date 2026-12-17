export interface LockOptions {
  /** Tempo segurando o cadeado para destravar. */
  holdMs: number;
  /** Trava sozinha após este tempo sem uso. */
  autoLockMs: number;
}

export interface Lock {
  isLocked(now: number): boolean;
  holdStart(now: number): void;
  /** Retorna true se o gesto destravou. */
  holdEnd(now: number): boolean;
  /** 0..1 para animar o botão. */
  holdProgress(now: number): number;
  activity(now: number): void;
  lockNow(): void;
}

/** Trava simples contra toque acidental: segure 1 s para destravar; trava sozinha em 10 s. */
export function createLock(opts: LockOptions): Lock {
  let lastActivity: number | null = null;
  let holdStartedAt: number | null = null;

  const progress = (now: number) =>
    holdStartedAt === null ? 0 : Math.min(1, Math.max(0, (now - holdStartedAt) / opts.holdMs));

  return {
    isLocked(now) {
      if (lastActivity === null) return true;
      if (now - lastActivity >= opts.autoLockMs) {
        lastActivity = null;
        return true;
      }
      return false;
    },
    holdStart(now) {
      holdStartedAt = now;
    },
    holdEnd(now) {
      const unlocked = progress(now) >= 1;
      holdStartedAt = null;
      if (unlocked) lastActivity = now;
      return unlocked;
    },
    holdProgress: progress,
    activity(now) {
      if (lastActivity !== null) lastActivity = now;
    },
    lockNow() {
      lastActivity = null;
    }
  };
}
