import { DEFAULT_PORT, nextBackoff } from '@slidehub/protocol';

export { nextBackoff };

export interface HostPort {
  host: string;
  port: number;
}

/** Interpreta o IP/host manual digitado pelo operador (aceita `ws://`, `http://`, `:porta`). */
export function parseHostPort(input: string): HostPort | null {
  const cleaned = input
    .trim()
    .replace(/^(?:wss?|https?):\/\//i, '')
    .replace(/\/+$/, '');
  const match = /^([A-Za-z0-9.-]+)(?::(\d{1,5}))?$/.exec(cleaned);
  if (!match || !match[1]) return null;
  const port = match[2] === undefined ? DEFAULT_PORT : Number(match[2]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host: match[1], port };
}

export function toWsUrl(target: HostPort): string {
  return `ws://${target.host}:${target.port}/ws`;
}
