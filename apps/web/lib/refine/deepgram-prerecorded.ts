import { z } from 'zod';
import { AppError, type Word } from '@vinxa/shared';

const DeepgramWordSchema = z.object({
  word: z.string(),
  punctuated_word: z.string().optional(),
  start: z.number(),
  end: z.number(),
  confidence: z.number().min(0).max(1).optional(),
  speaker: z.number().int().nonnegative().optional(),
});

const DeepgramPrerecordedSchema = z.object({
  results: z
    .object({
      channels: z
        .array(
          z.object({
            alternatives: z.array(
              z.object({
                words: z.array(DeepgramWordSchema).default([]),
              }),
            ),
          }),
        )
        .default([]),
    })
    .optional(),
});

export interface PrerecordedWord extends Word {
  diarIndex: number;
}

export async function transcribeSignedUrl(opts: {
  url: string;
  language: string;
  diarize: boolean;
  keyterms: string[];
  apiKey: string;
  partStartMs: number;
  fetchImpl?: typeof fetch;
}): Promise<PrerecordedWord[]> {
  const params = new URLSearchParams({
    model: 'nova-3',
    language: opts.language,
    smart_format: 'true',
    punctuate: 'true',
    utterances: 'true',
  });
  if (opts.diarize) params.set('diarize', 'true');
  for (const term of opts.keyterms.slice(0, 50)) {
    const t = term.trim().slice(0, 60);
    if (t.length > 0) params.append('keyterm', t);
  }

  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn(`https://api.deepgram.com/v1/listen?${params.toString()}`, {
    method: 'POST',
    headers: {
      Authorization: `Token ${opts.apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ url: opts.url }),
    signal: AbortSignal.timeout(45_000),
  });

  if (res.status === 402 || res.status === 429) {
    throw new AppError('STT_QUOTA', `Deepgram pre-recorded quota/rate limit (${res.status})`, {
      retryable: res.status === 429,
    });
  }
  if (!res.ok) {
    throw new AppError('STT_CONNECTION', `Deepgram pre-recorded failed (${res.status})`, {
      retryable: res.status >= 500,
    });
  }

  const raw: unknown = await res.json();
  const parsed = DeepgramPrerecordedSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError('STT_CONNECTION', 'Unexpected Deepgram pre-recorded response shape');
  }

  const rawWords = parsed.data.results?.channels[0]?.alternatives[0]?.words ?? [];
  return rawWords.map((w) => {
    const startMs = opts.partStartMs + Math.max(0, Math.round(w.start * 1000));
    const endMs = Math.max(startMs, opts.partStartMs + Math.round(w.end * 1000));
    return {
      w: w.punctuated_word ?? w.word,
      s: startMs,
      e: endMs,
      ...(w.confidence !== undefined ? { c: w.confidence } : {}),
      diarIndex: w.speaker ?? 0,
    };
  });
}
