import type { NetworkInterfaceInfo } from 'node:os';

export type InterfaceMap = Record<string, NetworkInterfaceInfo[] | undefined>;

const VIRTUAL_NAME =
  /^(docker|br-|veth|vmnet|vboxnet|utun|awdl|llw|bridge|lo\d*$|tun|tap|virbr|vEthernet|wg|tailscale|zt|ppp)/i;

function privateRank(address: string): number | null {
  const [a = 0, b = 0] = address.split('.').map(Number);
  if (a === 192 && b === 168) return 0;
  if (a === 10) return 1;
  if (a === 172 && b >= 16 && b <= 31) return 2;
  return null;
}

function lanCandidates(interfaces: InterfaceMap): Array<{ info: NetworkInterfaceInfo; rank: number }> {
  const out: Array<{ info: NetworkInterfaceInfo; rank: number }> = [];
  for (const [name, list] of Object.entries(interfaces)) {
    if (VIRTUAL_NAME.test(name)) continue;
    for (const info of list ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      const rank = privateRank(info.address);
      if (rank === null) continue;
      out.push({ info, rank });
    }
  }
  return out;
}

/** IPv4 privado da LAN do evento (ignora loopback, link-local, VPN e interfaces virtuais). */
export function pickLanAddress(interfaces: InterfaceMap): string | null {
  const sorted = lanCandidates(interfaces).sort((a, b) => a.rank - b.rank);
  return sorted[0]?.info.address ?? null;
}

export function computeBroadcast(address: string, netmask: string): string {
  const ip = address.split('.').map(Number);
  const mask = netmask.split('.').map(Number);
  return ip.map((octet, i) => (octet & (mask[i] ?? 255)) | (~(mask[i] ?? 255) & 255)).join('.');
}

/** `255.255.255.255` + broadcast de cada sub-rede LAN (alguns SOs só entregam o da sub-rede). */
export function listBroadcastAddresses(interfaces: InterfaceMap): string[] {
  const result = new Set<string>(['255.255.255.255']);
  for (const { info } of lanCandidates(interfaces)) {
    result.add(computeBroadcast(info.address, info.netmask));
  }
  return [...result];
}
