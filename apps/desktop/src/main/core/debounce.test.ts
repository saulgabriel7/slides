import { describe, expect, it } from 'vitest';
import { createDebouncer } from './debounce';

describe('createDebouncer (B1)', () => {
  it('aceita o primeiro disparo', () => {
    const t = 1000;
    const d = createDebouncer({ windowMs: 250, now: () => t });
    expect(d.accept('next')).toBe(true);
  });

  it('descarta o segundo disparo da mesma chave dentro da janela de 250 ms', () => {
    let t = 1000;
    const d = createDebouncer({ windowMs: 250, now: () => t });
    expect(d.accept('next')).toBe(true);
    t += 249;
    expect(d.accept('next')).toBe(false);
  });

  it('aceita de novo quando a janela expira (>= 250 ms)', () => {
    let t = 1000;
    const d = createDebouncer({ windowMs: 250, now: () => t });
    d.accept('next');
    t += 250;
    expect(d.accept('next')).toBe(true);
  });

  it('debounce é por chave: next não bloqueia blackout', () => {
    const d = createDebouncer({ windowMs: 250, now: () => 1000 });
    expect(d.accept('next')).toBe(true);
    expect(d.accept('blackout')).toBe(true);
  });

  it('descartes não prorrogam a janela', () => {
    let t = 1000;
    const d = createDebouncer({ windowMs: 250, now: () => t });
    d.accept('next');
    t += 200;
    d.accept('next');
    t += 60;
    expect(d.accept('next')).toBe(true);
  });

  it('janela configurável em runtime e 0 desativa o debounce', () => {
    let t = 1000;
    const d = createDebouncer({ windowMs: 250, now: () => t });
    d.setWindow(0);
    expect(d.accept('next')).toBe(true);
    expect(d.accept('next')).toBe(true);
    d.setWindow(500);
    t += 10;
    expect(d.accept('next')).toBe(false);
  });
});
