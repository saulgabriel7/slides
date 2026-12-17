import { describe, expect, it } from 'vitest';
import { computeBroadcast, listBroadcastAddresses, pickLanAddress, type InterfaceMap } from './network';

const iface = (address: string, netmask = '255.255.255.0', internal = false) => ({
  address,
  netmask,
  family: 'IPv4' as const,
  internal,
  mac: '00:00:00:00:00:00',
  cidr: null
});

describe('pickLanAddress (E3)', () => {
  it('escolhe o IPv4 privado da LAN e ignora loopback', () => {
    const map: InterfaceMap = {
      lo0: [iface('127.0.0.1', '255.0.0.0', true)],
      en0: [iface('192.168.1.20')]
    };
    expect(pickLanAddress(map)).toBe('192.168.1.20');
  });

  it('ignora interfaces virtuais (docker, vmnet, utun, vbox...)', () => {
    const map: InterfaceMap = {
      docker0: [iface('172.17.0.1', '255.255.0.0')],
      vmnet8: [iface('192.168.50.1')],
      utun3: [iface('10.8.0.2')],
      vboxnet0: [iface('192.168.56.1')],
      en0: [iface('10.0.0.15')]
    };
    expect(pickLanAddress(map)).toBe('10.0.0.15');
  });

  it('ignora link-local 169.254.x.x e IPv6', () => {
    const map: InterfaceMap = {
      en1: [iface('169.254.10.2', '255.255.0.0')],
      en0: [{ ...iface('fe80::1'), family: 'IPv6' as unknown as 'IPv4' }]
    };
    expect(pickLanAddress(map)).toBeNull();
  });

  it('prefere 192.168 > 10 > 172.16', () => {
    const map: InterfaceMap = {
      en2: [iface('172.20.0.5', '255.255.0.0')],
      en1: [iface('10.1.1.5', '255.0.0.0')],
      en0: [iface('192.168.0.5')]
    };
    expect(pickLanAddress(map)).toBe('192.168.0.5');
  });

  it('retorna null sem rede', () => {
    expect(pickLanAddress({})).toBeNull();
  });
});

describe('broadcast', () => {
  it('computeBroadcast aplica a máscara', () => {
    expect(computeBroadcast('192.168.1.20', '255.255.255.0')).toBe('192.168.1.255');
    expect(computeBroadcast('10.2.3.4', '255.255.0.0')).toBe('10.2.255.255');
  });

  it('listBroadcastAddresses inclui o global e o da sub-rede, sem duplicar', () => {
    const map: InterfaceMap = { en0: [iface('192.168.1.20')], en1: [iface('192.168.1.21')] };
    expect(listBroadcastAddresses(map)).toEqual(['255.255.255.255', '192.168.1.255']);
  });
});
