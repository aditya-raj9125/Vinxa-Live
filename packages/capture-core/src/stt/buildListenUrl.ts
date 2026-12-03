export interface ListenConfig {
  model: string;
  language: string;
  sampleRate: number;
  channels: number;
  interimResults: boolean;
  smartFormat: boolean;
  punctuate: boolean;
  endpointing: number;
  utteranceEndMs: number;
  vadEvents: boolean;
  /** Enables streaming diarization via `diarize_model=latest` (v2 is rejected on streaming). */
  diarize: boolean;
  keyterms: string[];
}

export const DEFAULT_LISTEN_CONFIG: ListenConfig = {
  model: 'nova-3',
  language: 'en-IN',
  sampleRate: 16_000,
  channels: 1,
  interimResults: true,
  smartFormat: true,
  punctuate: true,
  endpointing: 400,
  utteranceEndMs: 1200,
  vadEvents: true,
  diarize: false,
  keyterms: [],
};

const MAX_KEYTERMS = 50;
const MAX_KEYTERM_LENGTH = 60;

function boolParam(value: boolean): string {
  return value ? 'true' : 'false';
}

/**
 * Build the Deepgram streaming URL. Parameter names verified against
 * @deepgram/sdk@5.21.0 `ListenV1*` types (docs/04 §12). Never sets the
 * deprecated `diarize=true`; uses `diarize_model=latest` instead.
 */
export function buildListenUrl(
  config: ListenConfig,
  baseUrl = 'wss://api.deepgram.com/v1/listen',
): string {
  const url = new URL(baseUrl);

  url.searchParams.set('model', config.model);
  url.searchParams.set('language', config.language);
  url.searchParams.set('encoding', 'linear16');
  url.searchParams.set('sample_rate', String(config.sampleRate));
  url.searchParams.set('channels', String(config.channels));
  url.searchParams.set('interim_results', boolParam(config.interimResults));
  url.searchParams.set('smart_format', boolParam(config.smartFormat));
  url.searchParams.set('punctuate', boolParam(config.punctuate));
  url.searchParams.set('endpointing', String(config.endpointing));
  url.searchParams.set('utterance_end_ms', String(config.utteranceEndMs));
  url.searchParams.set('vad_events', boolParam(config.vadEvents));

  if (config.diarize) url.searchParams.set('diarize_model', 'latest');

  for (const rawTerm of config.keyterms.slice(0, MAX_KEYTERMS)) {
    const term = rawTerm.trim().slice(0, MAX_KEYTERM_LENGTH);
    if (term.length > 0) url.searchParams.append('keyterm', term);
  }

  return url.toString();
}
