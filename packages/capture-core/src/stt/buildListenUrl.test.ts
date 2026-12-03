import { describe, expect, it } from 'vitest';
import { DEFAULT_LISTEN_CONFIG, buildListenUrl } from './buildListenUrl';

function params(url: string): URLSearchParams {
  return new URL(url).searchParams;
}

describe('buildListenUrl', () => {
  it('sets the verified core parameters', () => {
    const url = buildListenUrl(DEFAULT_LISTEN_CONFIG);
    const query = params(url);

    expect(url.startsWith('wss://api.deepgram.com/v1/listen?')).toBe(true);
    expect(query.get('model')).toBe('nova-3');
    expect(query.get('language')).toBe('en-IN');
    expect(query.get('encoding')).toBe('linear16');
    expect(query.get('sample_rate')).toBe('16000');
    expect(query.get('channels')).toBe('1');
    expect(query.get('interim_results')).toBe('true');
    expect(query.get('smart_format')).toBe('true');
    expect(query.get('punctuate')).toBe('true');
    expect(query.get('endpointing')).toBe('400');
    expect(query.get('utterance_end_ms')).toBe('1200');
    expect(query.get('vad_events')).toBe('true');
  });

  it('uses diarize_model=latest and never the deprecated diarize flag', () => {
    const query = params(buildListenUrl({ ...DEFAULT_LISTEN_CONFIG, diarize: true }));
    expect(query.get('diarize_model')).toBe('latest');
    expect(query.get('diarize')).toBeNull();
  });

  it('repeats keyterm, caps at 50 and trims blanks', () => {
    const keyterms = Array.from({ length: 55 }, (_, index) => ` term${index} `);
    const query = params(buildListenUrl({ ...DEFAULT_LISTEN_CONFIG, keyterms: ['Vinxa', '   '] }));
    expect(query.getAll('keyterm')).toEqual(['Vinxa']);

    const capped = new URL(
      buildListenUrl({ ...DEFAULT_LISTEN_CONFIG, keyterms }),
    ).searchParams.getAll('keyterm');
    expect(capped).toHaveLength(50);
    expect(capped[0]).toBe('term0');
  });

  it('honours a custom base URL (tests)', () => {
    const url = buildListenUrl(DEFAULT_LISTEN_CONFIG, 'wss://example.test/listen');
    expect(url.startsWith('wss://example.test/listen?')).toBe(true);
  });
});
