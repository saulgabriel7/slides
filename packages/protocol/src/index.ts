import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;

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

export const COMMAND_TO_KEY: Readonly<Record<SlideCommand, SlideKey>> = {
  next: 'Right',
  prev: 'Left',
  blackout: 'B'
};

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('hello'),
    clientId: z.string().min(1),
    name: z.string().min(1).max(64),
    platform: PlatformSchema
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
