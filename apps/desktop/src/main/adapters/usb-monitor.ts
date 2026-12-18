import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { UsbDevice } from '../../shared/types';
import type { UsbDeviceMonitor } from '../ports';

const execFileAsync = promisify(execFile);

const HUB_OR_INTERNAL_NAME = /\b(hub|root\s*hub|host\s*controller|bluetooth|facetime|touch\s*bar|t2|card\s*reader|internal\s+keyboard|apple\s+internal|composite\s+device)\b/i;

function normalizeHex4(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = /0x([0-9a-f]{1,4})/i.exec(raw) ?? /^([0-9a-f]{4})$/i.exec(raw.trim());
  if (!match?.[1]) return null;
  return match[1].toLowerCase().padStart(4, '0');
}

interface MacUsbNode {
  _name?: unknown;
  vendor_id?: unknown;
  product_id?: unknown;
  manufacturer?: unknown;
  Built_in_Device?: unknown;
  'Built-in_Device'?: unknown;
  USBDeviceKeyVendorID?: unknown;
  USBDeviceKeyProductID?: unknown;
  USBDeviceKeyVendorName?: unknown;
  USBKeyHardwareType?: unknown;
  _items?: unknown;
}

const UNNAMED_DEVICE = /^unnamed\s+device$/i;

/** Parser puro da saída JSON de `system_profiler` (`SPUSBDataType` e `SPUSBHostDataType`, macOS). */
export function parseMacSystemProfilerUsb(jsonText: string): UsbDevice[] {
  if (!jsonText.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [];
  }
  const obj = parsed as { SPUSBDataType?: unknown; SPUSBHostDataType?: unknown };
  const roots: unknown[] = [
    ...(Array.isArray(obj?.SPUSBHostDataType) ? obj.SPUSBHostDataType : []),
    ...(Array.isArray(obj?.SPUSBDataType) ? obj.SPUSBDataType : [])
  ];
  if (roots.length === 0) return [];

  const found = new Map<string, UsbDevice>();

  const walk = (nodes: unknown[]) => {
    for (const raw of nodes) {
      if (typeof raw !== 'object' || raw === null) continue;
      const node = raw as MacUsbNode;
      if (Array.isArray(node._items)) {
        walk(node._items);
      }

      const rawName = typeof node._name === 'string' ? node._name.trim() : '';
      const rawManufacturer =
        typeof node.manufacturer === 'string' && node.manufacturer.trim()
          ? node.manufacturer.trim()
          : typeof node.USBDeviceKeyVendorName === 'string' && node.USBDeviceKeyVendorName.trim()
            ? node.USBDeviceKeyVendorName.trim()
            : null;
      const name = UNNAMED_DEVICE.test(rawName) && rawManufacturer ? rawManufacturer : rawName;
      const builtIn =
        node.Built_in_Device === 'Yes' ||
        node['Built-in_Device'] === 'Yes' ||
        node.USBKeyHardwareType === 'Built-in';
      const vendorId = normalizeHex4(node.vendor_id ?? node.USBDeviceKeyVendorID);
      const productId = normalizeHex4(node.product_id ?? node.USBDeviceKeyProductID);
      if (!name || builtIn || !vendorId || !productId) continue;
      if (HUB_OR_INTERNAL_NAME.test(name)) continue;

      const id = `${vendorId}:${productId}`;
      if (!found.has(id)) {
        found.set(id, {
          id,
          name,
          manufacturer: rawManufacturer,
          vendorId,
          productId
        });
      }
    }
  };

  walk(roots);
  return [...found.values()];
}

interface WinPnpNode {
  FriendlyName?: unknown;
  Name?: unknown;
  Manufacturer?: unknown;
  InstanceId?: unknown;
  DeviceID?: unknown;
}

/** Parser puro da saída JSON do PowerShell `Get-PnpDevice` (Windows). */
export function parseWindowsPnpUsb(jsonText: string): UsbDevice[] {
  if (!jsonText.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [];
  }
  const items: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
  const found = new Map<string, UsbDevice>();

  for (const raw of items) {
    if (typeof raw !== 'object' || raw === null) continue;
    const node = raw as WinPnpNode;
    const instanceId =
      typeof node.InstanceId === 'string'
        ? node.InstanceId
        : typeof node.DeviceID === 'string'
          ? node.DeviceID
          : '';
    const match = /VID_([0-9A-F]{4})&PID_([0-9A-F]{4})/i.exec(instanceId);
    if (!match?.[1] || !match[2]) continue;

    const rawName =
      typeof node.FriendlyName === 'string' && node.FriendlyName.trim()
        ? node.FriendlyName.trim()
        : typeof node.Name === 'string' && node.Name.trim()
          ? node.Name.trim()
          : '';
    if (!rawName || HUB_OR_INTERNAL_NAME.test(rawName)) continue;

    const vendorId = match[1].toLowerCase();
    const productId = match[2].toLowerCase();
    const id = `${vendorId}:${productId}`;
    if (!found.has(id)) {
      found.set(id, {
        id,
        name: rawName,
        manufacturer: typeof node.Manufacturer === 'string' && node.Manufacturer.trim() ? node.Manufacturer.trim() : null,
        vendorId,
        productId
      });
    }
  }

  return [...found.values()];
}

function signature(devices: UsbDevice[]): string {
  return devices.map((d) => `${d.id}:${d.name}`).sort().join('|');
}

/** Monitor leve por polling (padrão 3000 ms), emitindo apenas quando há plug/unplug. */
export class PollingUsbMonitor implements UsbDeviceMonitor {
  private timer: NodeJS.Timeout | null = null;
  private onChange: ((devices: UsbDevice[]) => void) | null = null;
  private lastSig: string | null = null;
  private inFlight = false;

  constructor(private readonly fetcher: () => Promise<UsbDevice[]>) {}

  async list(): Promise<UsbDevice[]> {
    try {
      return await this.fetcher();
    } catch {
      return [];
    }
  }

  async start(onChange: (devices: UsbDevice[]) => void, intervalMs = 3000): Promise<void> {
    await this.stop();
    this.onChange = onChange;
    this.lastSig = null;
    await this.refresh();
    this.timer = setInterval(() => {
      void this.refresh();
    }, intervalMs);
  }

  async refresh(): Promise<UsbDevice[]> {
    if (this.inFlight) return [];
    this.inFlight = true;
    try {
      const devices = await this.list();
      const sig = signature(devices);
      if (this.onChange && sig !== this.lastSig) {
        this.lastSig = sig;
        this.onChange(devices);
      }
      return devices;
    } finally {
      this.inFlight = false;
    }
  }

  async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.onChange = null;
    this.lastSig = null;
  }
}

let macHostDataTypeSupported = true;

async function queryMacSystemProfiler(dataType: 'SPUSBHostDataType' | 'SPUSBDataType'): Promise<UsbDevice[]> {
  const { stdout } = await execFileAsync('/usr/sbin/system_profiler', [dataType, '-json'], {
    timeout: 4000,
    maxBuffer: 2 * 1024 * 1024
  });
  return parseMacSystemProfilerUsb(stdout);
}

async function listMacUsb(): Promise<UsbDevice[]> {
  if (macHostDataTypeSupported) {
    try {
      const hostDevices = await queryMacSystemProfiler('SPUSBHostDataType');
      if (hostDevices.length > 0) return hostDevices;
    } catch {
      macHostDataTypeSupported = false;
    }
  }
  return queryMacSystemProfiler('SPUSBDataType');
}

const WIN_USB_PS_SCRIPT =
  'Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match "^(USB|HID)\\\\VID_" } | Select-Object FriendlyName,Manufacturer,InstanceId | ConvertTo-Json -Compress';

async function listWindowsUsb(): Promise<UsbDevice[]> {
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', WIN_USB_PS_SCRIPT],
    {
      timeout: 4000,
      maxBuffer: 2 * 1024 * 1024,
      windowsHide: true
    }
  );
  return parseWindowsPnpUsb(stdout);
}

export function createUsbDeviceMonitor(platform: NodeJS.Platform = process.platform): UsbDeviceMonitor {
  if (platform === 'darwin') return new PollingUsbMonitor(listMacUsb);
  if (platform === 'win32') return new PollingUsbMonitor(listWindowsUsb);
  return new PollingUsbMonitor(async () => []);
}
