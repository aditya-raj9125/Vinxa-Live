import type { AppError } from '@vinxa/shared';

export type SttStatus =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'paused'
  | 'closing'
  | 'closed'
  | 'failed';

export interface SttWord {
  word: string;
  /** Absolute ms on the recording timeline. */
  startMs: number;
  endMs: number;
  confidence: number;
  speaker?: number;
}

export interface SttPartial {
  text: string;
}

export interface SttFinal {
  text: string;
  /** Empty words with speechFinal=true signals an UtteranceEnd. */
  words: SttWord[];
  speechFinal: boolean;
  /** Absolute end of the audio covered by this result. */
  audioEndMs: number;
}

export interface SttMetrics {
  latencyMs: number;
  p50: number | null;
  p95: number | null;
}

export interface ProviderEvents {
  partial: SttPartial;
  final: SttFinal;
  status: SttStatus;
  metric: SttMetrics;
  error: AppError;
}

/** Contract from docs/04 §5, implemented by DeepgramProvider and MockProvider. */
export interface StreamingProvider {
  start(): Promise<void>;
  sendFrame(pcm: Int16Array, sampleIndex: number): void;
  pause(): void;
  resume(): void;
  stop(): Promise<void>;
  on<K extends keyof ProviderEvents>(
    event: K,
    callback: (payload: ProviderEvents[K]) => void,
  ): () => void;
}
