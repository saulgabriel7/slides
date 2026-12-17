import { describe, expect, it } from 'vitest';
import { createLock } from './lock';

describe('trava anti-toque (E5)', () => {
  it('começa travada', () => {
    const lock = createLock({ holdMs: 1000, autoLockMs: 10_000 });
    expect(lock.isLocked(0)).toBe(true);
  });

  it('toque curto no cadeado NÃO destrava', () => {
    const lock = createLock({ holdMs: 1000, autoLockMs: 10_000 });
    lock.holdStart(100);
    expect(lock.holdEnd(600)).toBe(false);
    expect(lock.isLocked(600)).toBe(true);
  });

  it('segurar por 1 s destrava', () => {
    const lock = createLock({ holdMs: 1000, autoLockMs: 10_000 });
    lock.holdStart(100);
    expect(lock.holdEnd(1100)).toBe(true);
    expect(lock.isLocked(1100)).toBe(false);
  });

  it('holdProgress informa 0..1 para animar o botão', () => {
    const lock = createLock({ holdMs: 1000, autoLockMs: 10_000 });
    expect(lock.holdProgress(0)).toBe(0);
    lock.holdStart(0);
    expect(lock.holdProgress(500)).toBe(0.5);
    expect(lock.holdProgress(5000)).toBe(1);
    lock.holdEnd(5000);
    expect(lock.holdProgress(5001)).toBe(0);
  });

  it('trava sozinha após 10 s sem uso', () => {
    const lock = createLock({ holdMs: 1000, autoLockMs: 10_000 });
    lock.holdStart(0);
    lock.holdEnd(1000);
    expect(lock.isLocked(10_999)).toBe(false);
    expect(lock.isLocked(11_000)).toBe(true);
  });

  it('cada uso (activity) renova os 10 s', () => {
    const lock = createLock({ holdMs: 1000, autoLockMs: 10_000 });
    lock.holdStart(0);
    lock.holdEnd(1000);
    lock.activity(9000);
    expect(lock.isLocked(18_999)).toBe(false);
    expect(lock.isLocked(19_000)).toBe(true);
  });

  it('lockNow trava imediatamente', () => {
    const lock = createLock({ holdMs: 1000, autoLockMs: 10_000 });
    lock.holdStart(0);
    lock.holdEnd(1000);
    lock.lockNow();
    expect(lock.isLocked(1001)).toBe(true);
  });
});
