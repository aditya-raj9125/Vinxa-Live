import { z } from 'zod';

const DeepgramWordSchema = z.object({
  word: z.string(),
  start: z.number(),
  end: z.number(),
  confidence: z.number(),
  speaker: z.number().optional(),
  punctuated_word: z.string().optional(),
});

export const DeepgramResultsSchema = z.object({
  type: z.literal('Results'),
  is_final: z.boolean().optional(),
  speech_final: z.boolean().optional(),
  start: z.number(),
  duration: z.number(),
  channel: z.object({
    alternatives: z.array(
      z.object({
        transcript: z.string(),
        confidence: z.number(),
        words: z.array(DeepgramWordSchema),
      }),
    ),
  }),
});

export const DeepgramUtteranceEndSchema = z.object({
  type: z.literal('UtteranceEnd'),
  channel: z.array(z.number()),
  last_word_end: z.number(),
});

export const DeepgramSpeechStartedSchema = z.object({
  type: z.literal('SpeechStarted'),
  channel: z.array(z.number()),
  timestamp: z.number(),
});

export const DeepgramMetadataSchema = z.object({
  type: z.literal('Metadata'),
  request_id: z.string(),
  duration: z.number(),
  channels: z.number(),
});

export const DeepgramServerMessageSchema = z.discriminatedUnion('type', [
  DeepgramResultsSchema,
  DeepgramUtteranceEndSchema,
  DeepgramSpeechStartedSchema,
  DeepgramMetadataSchema,
]);

export type DeepgramServerMessage = z.infer<typeof DeepgramServerMessageSchema>;
export type DeepgramResults = z.infer<typeof DeepgramResultsSchema>;

/**
 * Parse one server frame. Unknown message types and malformed payloads return
 * null so the provider can ignore them without crashing the stream.
 */
export function parseDeepgramMessage(raw: unknown): DeepgramServerMessage | null {
  if (typeof raw !== 'string') return null;

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }

  const result = DeepgramServerMessageSchema.safeParse(json);
  return result.success ? result.data : null;
}
