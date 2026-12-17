import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  commandToNativeKey,
  parseClientMessage,
  parseServerMessage
} from './index';

describe('@slidehub/protocol', () => {
  it('mapeia comandos de slide exclusivamente para Right, Left e B', () => {
    expect(commandToNativeKey('next')).toBe('Right');
    expect(commandToNativeKey('prev')).toBe('Left');
    expect(commandToNativeKey('blackout')).toBe('B');
  });

  it('valida mensagem hello de cliente', () => {
    const result = parseClientMessage({
      type: 'hello',
      clientId: 'tela-01',
      name: 'Tela Esquerda',
      platform: 'win32'
    });

    expect(result.success).toBe(true);
  });

  it('rejeita comando inválido vindo do cliente', () => {
    const result = parseClientMessage({
      type: 'command',
      command: 'escape',
      source: 'usb',
      seq: 1,
      sentAt: Date.now()
    });

    expect(result.success).toBe(false);
  });

  it('valida mensagem welcome do servidor com a versão atual do protocolo', () => {
    const result = parseServerMessage({
      type: 'welcome',
      protocolVersion: PROTOCOL_VERSION,
      serverId: 'hub-principal'
    });

    expect(result.success).toBe(true);
  });
});
