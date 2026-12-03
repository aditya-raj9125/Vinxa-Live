import { z } from 'zod';
import { CONSENT_VERSION, LIMITS } from '../constants';
import {
  CaptureSurfaceSchema,
  LanguageSchema,
  PlatformSchema,
  SourceSchema,
  WordSchema,
} from './common';

export const MeetingStatusSchema = z.enum([
  'recording',
  'paused',
  'processing',
  'ready',
  'failed',
  'deleting',
]);

export const TitleSourceSchema = z.enum(['auto', 'user', 'ai']);

export const ConsentMethodSchema = z.enum(['modal', 'hotkey_countdown']);

/** One finalized live-transcript segment written directly through RLS. docs/07 §3 */
export const SegmentInputSchema = z
  .object({
    meeting_id: z.string().uuid(),
    speaker_id: z.string().uuid().nullable(),
    source: SourceSchema,
    pass: z.literal('live'),
    seq: z.number().int().nonnegative(),
    start_ms: z.number().int().nonnegative(),
    end_ms: z.number().int().nonnegative(),
    text: z.string().min(1).max(LIMITS.segmentTextMax),
    confidence: z.number().min(0).max(1).nullable(),
    words: z.array(WordSchema).max(1000),
  })
  .refine((value) => value.end_ms >= value.start_ms, {
    message: 'end_ms must be greater than or equal to start_ms',
    path: ['end_ms'],
  });

export type SegmentInput = z.infer<typeof SegmentInputSchema>;

/** Config handed to capture-core by the web recorder or extension. docs/07 §3 */
export const SessionConfigSchema = z.object({
  meetingId: z.string().uuid(),
  language: LanguageSchema,
  roomMode: z.boolean(),
  sources: z.array(SourceSchema).min(1),
  keyterms: z.array(z.string().min(1).max(LIMITS.keytermLengthMax)).max(LIMITS.keytermsMax),
  deviceId: z.string().optional(),
  selfSpeakerId: z.string().uuid(),
  apiBase: z.string().url(),
  supabaseUrl: z.string().url(),
  supabaseAnonKey: z.string().min(20),
});

export type SessionConfig = z.infer<typeof SessionConfigSchema>;

export const SttTokenResponseSchema = z.object({
  token: z.string().min(10),
  expiresAt: z.number().int(),
});

export type SttTokenResponse = z.infer<typeof SttTokenResponseSchema>;

export const ConsentInputSchema = z.object({
  version: z.string().min(1).default(CONSENT_VERSION),
  method: ConsentMethodSchema,
  announceCopied: z.boolean(),
  userAgent: z.string().max(300).optional(),
});

export type ConsentInput = z.infer<typeof ConsentInputSchema>;

export const CreateMeetingInputSchema = z.object({
  title: z.string().trim().max(LIMITS.titleMax).optional(),
  surface: CaptureSurfaceSchema,
  platform: PlatformSchema,
  language: LanguageSchema,
  roomMode: z.boolean(),
  sourceHost: z
    .string()
    .max(253)
    .regex(/^[a-z0-9.-]+$/i, 'hostname only')
    .nullable()
    .optional(),
  consent: ConsentInputSchema,
});

export type CreateMeetingInput = z.infer<typeof CreateMeetingInputSchema>;

export const SettingsPatchSchema = z.object({
  language: LanguageSchema.optional(),
  keyterms: z.array(z.string().min(1).max(LIMITS.keytermLengthMax)).max(LIMITS.keytermsMax).optional(),
  quick_start: z.boolean().optional(),
  theme: z.enum(['system', 'dark', 'light']).optional(),
});

export type SettingsPatch = z.infer<typeof SettingsPatchSchema>;
