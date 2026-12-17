import { describe, expect, it } from 'vitest';
import { MAC_PERMISSION_GUIDANCE, permissionStatusFor } from './permissions';

describe('texto de permissão macOS (aprovado)', () => {
  it('cita Acessibilidade, o nome alternativo recente e Monitoração de Entrada', () => {
    expect(MAC_PERMISSION_GUIDANCE).toContain(
      "Acessibilidade (ou 'Ignorar Proteção do Sistema e dos Apps' nas versões recentes do macOS)"
    );
    expect(MAC_PERMISSION_GUIDANCE).toContain('Monitoração de Entrada');
  });
});

describe('permissionStatusFor', () => {
  it('Windows e Linux: sempre concedido, sem texto', () => {
    expect(permissionStatusFor('win32', false)).toEqual({ granted: true, guidance: null });
    expect(permissionStatusFor('linux', false)).toEqual({ granted: true, guidance: null });
  });

  it('macOS concedido: sem texto', () => {
    expect(permissionStatusFor('darwin', true)).toEqual({ granted: true, guidance: null });
  });

  it('macOS negado: devolve o texto orientativo', () => {
    expect(permissionStatusFor('darwin', false)).toEqual({ granted: false, guidance: MAC_PERMISSION_GUIDANCE });
  });
});
