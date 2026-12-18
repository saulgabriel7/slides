import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;
export const DEFAULT_PORT = 47800;
export const BEACON_PORT = 47800;
export const BEACON_MAX_BYTES = 512;

export const AppModeSchema = z.enum(['server', 'receiver']);
export type AppMode = z.infer<typeof AppModeSchema>;

export const SlideCommandSchema = z.enum(['next', 'prev', 'blackout']);
export type SlideCommand = z.infer<typeof SlideCommandSchema>;

export const SlideKeySchema = z.enum(['Right', 'Left', 'B']);
export type SlideKey = z.infer<typeof SlideKeySchema>;

export const CommandSourceSchema = z.enum(['usb', 'mobile', 'desktop']);
export type CommandSource = z.infer<typeof CommandSourceSchema>;

export const PlatformSchema = z.enum(['win32', 'darwin', 'linux', 'web']);
export type Platform = z.infer<typeof PlatformSchema>;

export const ClientRoleSchema = z.enum(['receiver', 'mobile']);
export type ClientRole = z.infer<typeof ClientRoleSchema>;

export const COMMAND_TO_KEY: Readonly<Record<SlideCommand, SlideKey>> = {
  next: 'Right',
  prev: 'Left',
  blackout: 'B'
};

export const ReceiverInfoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(64),
  platform: PlatformSchema.optional(),
  latencyMs: z.number().nonnegative().nullable(),
  state: z.enum(['online', 'offline'])
});
export type ReceiverInfo = z.infer<typeof ReceiverInfoSchema>;

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('hello'),
    clientId: z.string().min(1).max(64),
    name: z.string().min(1).max(64),
    platform: PlatformSchema,
    role: ClientRoleSchema,
    token: z.string().max(128).optional()
  }),
  z.object({
    type: z.literal('command'),
    command: SlideCommandSchema,
    source: CommandSourceSchema,
    seq: z.number().int().nonnegative(),
    sentAt: z.number().int().nonnegative()
  }),
  z.object({
    type: z.literal('pong'),
    ts: z.number().int().nonnegative()
  })
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('welcome'),
    protocolVersion: z.literal(PROTOCOL_VERSION),
    serverId: z.string().min(1)
  }),
  z.object({
    type: z.literal('command'),
    command: SlideCommandSchema,
    seq: z.number().int().nonnegative(),
    issuedAt: z.number().int().nonnegative()
  }),
  z.object({
    type: z.literal('ping'),
    ts: z.number().int().nonnegative()
  }),
  z.object({
    type: z.literal('status'),
    receivers: z.array(ReceiverInfoSchema),
    armed: z.boolean(),
    lastKey: z.string().nullable()
  }),
  z.object({
    type: z.literal('error'),
    code: z.string().min(1),
    message: z.string().min(1)
  })
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;

export function parseClientMessage(input: unknown) {
  return ClientMessageSchema.safeParse(input);
}

export function parseServerMessage(input: unknown) {
  return ServerMessageSchema.safeParse(input);
}

export function commandToNativeKey(command: SlideCommand): SlideKey {
  return COMMAND_TO_KEY[command];
}

const BACKOFF_STEPS_MS = [500, 1000, 2000, 3000] as const;

/** Backoff de reconexão (Receptor e Mobile): 0.5 → 1 → 2 → 3 s, estabilizando em 3 s. */
export function nextBackoff(attempt: number): number {
  const index = Math.min(Math.max(attempt, 0), BACKOFF_STEPS_MS.length - 1);
  return BACKOFF_STEPS_MS[index] ?? 3000;
}

/**
 * Tabela única do passador USB: nome da tecla -> comando.
 * Nomes seguem as teclas físicas (DOM `KeyboardEvent.code` simplificado).
 * `Period` e `B` disparam `blackout` (o Receptor sempre injeta `B`).
 */
const PRESENTER_KEY_TABLE: Readonly<Record<string, SlideCommand>> = {
  PageDown: 'next',
  Right: 'next',
  Enter: 'next',
  PageUp: 'prev',
  Left: 'prev',
  B: 'blackout',
  Period: 'blackout'
};

export function mapPresenterKey(keyName: string): SlideCommand | null {
  return Object.hasOwn(PRESENTER_KEY_TABLE, keyName) ? (PRESENTER_KEY_TABLE[keyName] ?? null) : null;
}

const BeaconSchema = z.object({
  app: z.literal('slidehub'),
  v: z.literal(PROTOCOL_VERSION),
  serverId: z.string().min(1).max(64),
  port: z.number().int().min(1).max(65535)
});

export interface Beacon {
  serverId: string;
  port: number;
}

export function encodeBeacon(beacon: Beacon): string {
  return JSON.stringify({ app: 'slidehub', v: PROTOCOL_VERSION, serverId: beacon.serverId, port: beacon.port });
}

export function decodeBeacon(input: string | Uint8Array): Beacon | null {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  if (bytes.byteLength > BEACON_MAX_BYTES) return null;
  const text = typeof input === 'string' ? input : new TextDecoder().decode(bytes);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const result = BeaconSchema.safeParse(json);
  return result.success ? { serverId: result.data.serverId, port: result.data.port } : null;
}
