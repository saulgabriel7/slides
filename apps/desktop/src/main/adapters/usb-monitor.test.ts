import { describe, expect, it } from 'vitest';
import type { UsbDevice } from '../../shared/types';
import {
  PollingUsbMonitor,
  parseMacSystemProfilerUsb,
  parseWindowsPnpUsb
} from './usb-monitor';

describe('parseMacSystemProfilerUsb', () => {
  it('extrai dispositivos USB externos recursivamente e filtra hubs/dispositivos internos do Mac', () => {
    const sample = JSON.stringify({
      SPUSBDataType: [
        {
          _name: 'USB31Bus',
          _items: [
            {
              _name: 'Apple Internal Keyboard / Trackpad',
              vendor_id: '0x05ac (Apple Inc.)',
              product_id: '0x0341',
              manufacturer: 'Apple Inc.',
              Built_in_Device: 'Yes'
            },
            {
              _name: 'USB3.0 Hub',
              vendor_id: '0x2109 (VIA Labs, Inc.)',
              product_id: '0x0817',
              _items: [
                {
                  _name: 'USB Receiver',
                  vendor_id: '0x046d (Logitech Inc.)',
                  product_id: '0xc52b',
                  manufacturer: 'Logitech'
                }
              ]
            }
          ]
        }
      ]
    });

    expect(parseMacSystemProfilerUsb(sample)).toEqual([
      {
        id: '046d:c52b',
        name: 'USB Receiver',
        manufacturer: 'Logitech',
        vendorId: '046d',
        productId: 'c52b'
      }
    ]);
  });

  it('retorna lista vazia para JSON inválido ou sem dispositivos externos', () => {
    expect(parseMacSystemProfilerUsb('not json')).toEqual([]);
    expect(parseMacSystemProfilerUsb('{}')).toEqual([]);
  });
});

describe('parseWindowsPnpUsb', () => {
  it('aceita objeto único (PowerShell com 1 item) e extrai VID/PID', () => {
    const single = JSON.stringify({
      FriendlyName: 'Logitech Wireless Presenter R500',
      Manufacturer: 'Logitech',
      InstanceId: 'USB\\VID_046D&PID_C53E&MI_00\\6&12345&0&0000'
    });

    expect(parseWindowsPnpUsb(single)).toEqual([
      {
        id: '046d:c53e',
        name: 'Logitech Wireless Presenter R500',
        manufacturer: 'Logitech',
        vendorId: '046d',
        productId: 'c53e'
      }
    ]);
  });

  it('aceita array, filtra hubs/root hubs e deduplica por vendorId:productId', () => {
    const list = JSON.stringify([
      {
        FriendlyName: 'USB Root Hub (USB 3.0)',
        Manufacturer: '(Standard USB HUBs)',
        InstanceId: 'USB\\ROOT_HUB30\\4&123'
      },
      {
        FriendlyName: 'Generic USB Hub',
        Manufacturer: '(Generic USB Hub)',
        InstanceId: 'USB\\VID_05E3&PID_0610\\5&abc'
      },
      {
        FriendlyName: 'USB Input Device',
        Manufacturer: '(Standard system devices)',
        InstanceId: 'HID\\VID_1D57&PID_AD03&MI_00\\7&1'
      },
      {
        FriendlyName: 'USB Input Device',
        Manufacturer: '(Standard system devices)',
        InstanceId: 'HID\\VID_1D57&PID_AD03&MI_01\\7&2'
      }
    ]);

    expect(parseWindowsPnpUsb(list)).toEqual([
      {
        id: '1d57:ad03',
        name: 'USB Input Device',
        manufacturer: '(Standard system devices)',
        vendorId: '1d57',
        productId: 'ad03'
      }
    ]);
  });

  it('retorna lista vazia para saída vazia ou inválida', () => {
    expect(parseWindowsPnpUsb('')).toEqual([]);
    expect(parseWindowsPnpUsb('invalid')).toEqual([]);
  });
});

describe('PollingUsbMonitor', () => {
  it('emite onChange apenas quando a lista de dispositivos muda (plug/unplug)', async () => {
    let current: UsbDevice[] = [];
    const emitted: UsbDevice[][] = [];
    const monitor = new PollingUsbMonitor(async () => current);

    await monitor.start((devices) => emitted.push(devices), 50);
    expect(emitted).toEqual([[]]);

    // Sem mudança → refresh não re-emite duplicado
    await monitor.refresh();
    expect(emitted).toHaveLength(1);

    // Receptor plugado → emite
    current = [{ id: '046d:c52b', name: 'USB Receiver', manufacturer: 'Logitech', vendorId: '046d', productId: 'c52b' }];
    await monitor.refresh();
    expect(emitted).toHaveLength(2);
    expect(emitted[1]?.[0]?.id).toBe('046d:c52b');

    // Receptor desplugado → emite
    current = [];
    await monitor.refresh();
    expect(emitted).toHaveLength(3);
    expect(emitted[2]).toEqual([]);

    await monitor.stop();
  });
});
