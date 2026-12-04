import { z } from 'zod';
import { SessionConfigSchema } from './meeting';

/** Runtime message protocol between popup/content, background and offscreen docs. docs/07 §4 */

export const SerializedErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  retryable: z.boolean(),
  requestId: z.string().optional(),
});

export const SttStatusSchema = z.object({
  state: z.enum(['idle', 'connecting', 'open', 'reconnecting', 'closed', 'error']),
  retries: z.number().int().nonnegative(),
});

export type SttStatus = z.infer<typeof SttStatusSchema>;

export const RecorderStateSchema = z.object({
  phase: z.enum(['idle', 'starting', 'recording', 'paused', 'stopping', 'stopped', 'error']),
  meetingId: z.string().uuid().optional(),
  elapsedMs: z.number().int().nonnegative(),
  stt: z.object({ mic: SttStatusSchema, tab: SttStatusSchema }),
  unsynced: z.number().int().nonnegative(),
  startedAtWall: z.number().int().nonnegative().optional(),
});

export type RecorderState = z.infer<typeof RecorderStateSchema>;

const ConsentMessageSchema = z.object({
  method: z.enum(['modal', 'hotkey_countdown']),
  announceCopied: z.boolean(),
});

// popup/content → background
export const UiToBgSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('GET_STATE') }),
  z.object({
    t: z.literal('START'),
    mode: z.enum(['tab_mic', 'mic']),
    roomMode: z.boolean(),
    consent: ConsentMessageSchema,
  }),
  z.object({ t: z.literal('STOP') }),
  z.object({ t: z.literal('PAUSE') }),
  z.object({ t: z.literal('RESUME') }),
  z.object({ t: z.literal('MARK'), note: z.string().max(500).optional() }),
  z.object({ t: z.literal('SIGN_OUT') }),
  z.object({ t: z.literal('OPEN_LIVE_VIEW') }),
  z.object({ t: z.literal('RESET_IDLE') }),
]);

export type UiToBg = z.infer<typeof UiToBgSchema>;

// background → offscreen
export const BgToOffSchema = z.discriminatedUnion('t', [
  z.object({
    target: z.literal('offscreen'),
    t: z.literal('START'),
    config: SessionConfigSchema,
    streamId: z.string().optional(),
  }),
  z.object({ target: z.literal('offscreen'), t: z.literal('STOP') }),
  z.object({ target: z.literal('offscreen'), t: z.literal('PAUSE') }),
  z.object({ target: z.literal('offscreen'), t: z.literal('RESUME') }),
  z.object({ target: z.literal('offscreen'), t: z.literal('PING') }),
  z.object({
    target: z.literal('offscreen'),
    t: z.literal('TOKEN'),
    reqId: z.string(),
    token: z.string().nullable(),
  }),
]);

export type BgToOff = z.infer<typeof BgToOffSchema>;

// offscreen → background (broadcast to popup/content)
export const OffToBgSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('STATE'), state: RecorderStateSchema }),
  z.object({ t: z.literal('LEVELS'), mic: z.number(), tab: z.number() }),
  z.object({
    t: z.literal('PREVIEW'),
    lines: z.array(
      z.object({ speaker: z.string(), text: z.string(), partial: z.boolean() }),
    ),
  }),
  z.object({ t: z.literal('NEED_TOKEN'), reqId: z.string() }),
  z.object({ t: z.literal('ERROR'), error: SerializedErrorSchema }),
  z.object({
    t: z.literal('STOPPED'),
    meetingId: z.string().uuid(),
    unsynced: z.number().int().nonnegative(),
  }),
]);

export type OffToBg = z.infer<typeof OffToBgSchema>;

// web page → extension (externally_connectable)
export const WebToExtSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('PING') }),
  z.object({
    t: z.literal('VINXA_AUTH'),
    session: z.object({
      access_token: z.string(),
      refresh_token: z.string(),
      expires_at: z.number().int(),
      user: z.object({ id: z.string().uuid(), email: z.string().email().optional() }),
    }),
  }),
  z.object({ t: z.literal('OPEN_POPUP_HINT') }),
  z.object({ t: z.literal('STOP') }),
  z.object({ t: z.literal('PAUSE') }),
  z.object({ t: z.literal('RESUME') }),
]);

export type WebToExt = z.infer<typeof WebToExtSchema>;
