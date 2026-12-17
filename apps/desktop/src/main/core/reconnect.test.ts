import { describe, expect, it } from 'vitest';
import { nextBackoff, parseHostPort } from './reconnect';

describe('nextBackoff', () => {
  it('cresce 0.5 → 1 → 2 → 3 s e estabiliza em 3 s', () => {
    expect([0, 1, 2, 3, 4, 10].map(nextBackoff)).toEqual([500, 1000, 2000, 3000, 3000, 3000]);
  });
});

describe('parseHostPort', () => {
  it('aceita IP simples com porta padrão', () => {
    expect(parseHostPort('192.168.0.10')).toEqual({ host: '192.168.0.10', port: 47800 });
  });

  it('aceita IP:porta e remove espaços e protocolo', () => {
    expect(parseHostPort('  ws://192.168.0.10:5000/ ')).toEqual({ host: '192.168.0.10', port: 5000 });
    expect(parseHostPort('http://10.0.0.2:8080')).toEqual({ host: '10.0.0.2', port: 8080 });
  });

  it('aceita hostname', () => {
    expect(parseHostPort('palco-central.local')).toEqual({ host: 'palco-central.local', port: 47800 });
  });

  it('rejeita vazio, porta inválida e caracteres perigosos', () => {
    expect(parseHostPort('')).toBeNull();
    expect(parseHostPort('   ')).toBeNull();
    expect(parseHostPort('10.0.0.1:0')).toBeNull();
    expect(parseHostPort('10.0.0.1:99999')).toBeNull();
    expect(parseHostPort('10.0.0.1:abc')).toBeNull();
    expect(parseHostPort('a b')).toBeNull();
    expect(parseHostPort('evil.com/../x?y')).toBeNull();
  });
});
