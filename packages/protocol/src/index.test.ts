import { describe, expect, it } from 'vitest';
import {
  BEACON_MAX_BYTES,
  PROTOCOL_VERSION,
  commandToNativeKey,
  decodeBeacon,
  encodeBeacon,
  mapPresenterKey,
  parseClientMessage,
  parseServerMessage
} from './index';

describe('@slidehub/protocol', () => {
  it('mapeia comandos de slide exclusivamente para Right, Left e B', () => {
    expect(commandToNativeKey('next')).toBe('Right');
    expect(commandToNativeKey('prev')).toBe('Left');
    expect(commandToNativeKey('blackout')).toBe('B');
  });

  describe('hello (A1)', () => {
    it('aceita receptor sem token', () => {
      const result = parseClientMessage({
        type: 'hello',
        clientId: 'tela-01',
        name: 'Tela Esquerda',
        platform: 'win32',
        role: 'receiver'
      });
      expect(result.success).toBe(true);
    });

    it('aceita mobile com token', () => {
      const result = parseClientMessage({
        type: 'hello',
        clientId: 'cel-01',
        name: 'iPhone',
        platform: 'web',
        role: 'mobile',
        token: 'abc123'
      });
      expect(result.success).toBe(true);
    });

    it('rejeita role inválido ou ausente', () => {
      const base = { type: 'hello', clientId: 'x', name: 'x', platform: 'web' };
      expect(parseClientMessage({ ...base, role: 'admin' }).success).toBe(false);
      expect(parseClientMessage(base).success).toBe(false);
    });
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

  describe('status (A2)', () => {
    it('valida status com receptores (incluindo platform opcional), armado e última tecla', () => {
      const result = parseServerMessage({
        type: 'status',
        receivers: [
          { id: 'r1', name: 'Tela 1', platform: 'win32', latencyMs: 3, state: 'online' },
          { id: 'r2', name: 'Tela 2', latencyMs: null, state: 'offline' }
        ],
        armed: true,
        lastKey: 'PageDown'
      });
      expect(result.success).toBe(true);
    });

    it('rejeita estado de receptor desconhecido e latência negativa', () => {
      const bad = (receiver: object) =>
        parseServerMessage({ type: 'status', receivers: [receiver], armed: false, lastKey: null });
      expect(bad({ id: 'r', name: 'n', latencyMs: 1, state: 'zumbi' }).success).toBe(false);
      expect(bad({ id: 'r', name: 'n', latencyMs: -1, state: 'online' }).success).toBe(false);
    });
  });

  describe('mapPresenterKey (A3)', () => {
    it('mapeia PageDown, Right e Enter para next', () => {
      expect(mapPresenterKey('PageDown')).toBe('next');
      expect(mapPresenterKey('Right')).toBe('next');
      expect(mapPresenterKey('Enter')).toBe('next');
    });

    it('mapeia PageUp e Left para prev', () => {
      expect(mapPresenterKey('PageUp')).toBe('prev');
      expect(mapPresenterKey('Left')).toBe('prev');
    });

    it('mapeia B e ponto (Period) para blackout', () => {
      expect(mapPresenterKey('B')).toBe('blackout');
      expect(mapPresenterKey('Period')).toBe('blackout');
    });

    it('retorna null para teclas fora da tabela', () => {
      expect(mapPresenterKey('A')).toBeNull();
      expect(mapPresenterKey('Escape')).toBeNull();
      expect(mapPresenterKey('')).toBeNull();
    });
  });

  describe('beacon UDP (A4)', () => {
    it('faz round-trip de encode/decode', () => {
      const raw = encodeBeacon({ serverId: 'hub-1', port: 47800 });
      expect(decodeBeacon(raw)).toEqual({ serverId: 'hub-1', port: 47800 });
    });

    it('aceita Uint8Array/Buffer', () => {
      const raw = encodeBeacon({ serverId: 'hub-1', port: 47801 });
      expect(decodeBeacon(new TextEncoder().encode(raw))).toEqual({ serverId: 'hub-1', port: 47801 });
    });

    it('rejeita lixo, JSON de outro app e porta inválida', () => {
      expect(decodeBeacon('não é json')).toBeNull();
      expect(decodeBeacon('{"app":"outro","v":1,"serverId":"x","port":1}')).toBeNull();
      expect(decodeBeacon('{"app":"slidehub","v":1,"serverId":"x","port":70000}')).toBeNull();
    });

    it('rejeita versão diferente do protocolo', () => {
      const raw = JSON.stringify({ app: 'slidehub', v: PROTOCOL_VERSION + 1, serverId: 'x', port: 1234 });
      expect(decodeBeacon(raw)).toBeNull();
    });

    it(`rejeita mensagens maiores que ${BEACON_MAX_BYTES} bytes`, () => {
      const raw = JSON.stringify({
        app: 'slidehub',
        v: PROTOCOL_VERSION,
        serverId: 'x'.repeat(BEACON_MAX_BYTES),
        port: 1234
      });
      expect(decodeBeacon(raw)).toBeNull();
    });
  });

  describe('preview messages', () => {
    it('valida preview-config (Servidor -> Receptor) e rejeita intervalMs inválido', () => {
      expect(
        parseServerMessage({ type: 'preview-config', enabled: true, intervalMs: 2000 }).success
      ).toBe(true);
      expect(
        parseServerMessage({ type: 'preview-config', enabled: false, intervalMs: 2000 }).success
      ).toBe(true);
      expect(
        parseServerMessage({ type: 'preview-config', enabled: true, intervalMs: 10 }).success
      ).toBe(false);
    });

    it('valida preview-frame (Receptor -> Servidor) e bloqueia jpegBase64 acima de 140_000 chars', () => {
      expect(
        parseClientMessage({
          type: 'preview-frame',
          jpegBase64: '/9j/4AAQSkZJRg==',
          width: 480,
          height: 270,
          capturedAt: 1000,
          displayLabel: 'Tela 2 (Externa)'
        }).success
      ).toBe(true);

      expect(
        parseClientMessage({
          type: 'preview-frame',
          jpegBase64: '',
          width: 0,
          height: 0,
          capturedAt: 1000,
          permissionMissing: true
        }).success
      ).toBe(true);

      expect(
        parseClientMessage({
          type: 'preview-frame',
          jpegBase64: 'A'.repeat(140_001),
          width: 480,
          height: 270,
          capturedAt: 1000
        }).success
      ).toBe(false);
    });

    it('valida preview-subscribe (Mobile -> Servidor) e preview-update (Servidor -> Mobile)', () => {
      expect(parseClientMessage({ type: 'preview-subscribe', enabled: true }).success).toBe(true);
      expect(parseClientMessage({ type: 'preview-subscribe', enabled: 'yes' }).success).toBe(false);

      expect(
        parseServerMessage({
          type: 'preview-update',
          receiverId: 'tela-1',
          name: 'Tela Esquerda',
          jpegBase64: 'abc',
          capturedAt: 2000,
          permissionMissing: false
        }).success
      ).toBe(true);
    });
  });
});
