import { describe, expect, it } from 'vitest';
import { parseDeepgramMessage } from './deepgramMessages';

const results = {
  type: 'Results',
  is_final: true,
  speech_final: true,
  start: 0.5,
  duration: 1.2,
  channel: {
    alternatives: [
      {
        transcript: 'hello world',
        confidence: 0.97,
        words: [
          { word: 'hello', start: 0.5, end: 0.9, confidence: 0.98, speaker: 0 },
          { word: 'world', start: 1.0, end: 1.4, confidence: 0.96, speaker: 0 },
        ],
      },
    ],
  },
};

describe('parseDeepgramMessage', () => {
  it('parses a Results message', () => {
    const message = parseDeepgramMessage(JSON.stringify(results));
    expect(message?.type).toBe('Results');
    if (message?.type === 'Results') {
      expect(message.channel.alternatives[0]?.words).toHaveLength(2);
    }
  });

  it('parses UtteranceEnd, SpeechStarted and Metadata', () => {
    expect(
      parseDeepgramMessage(JSON.stringify({ type: 'UtteranceEnd', channel: [0], last_word_end: 2 })),
    ).toMatchObject({ type: 'UtteranceEnd', last_word_end: 2 });
    expect(
      parseDeepgramMessage(JSON.stringify({ type: 'SpeechStarted', channel: [0], timestamp: 1 })),
    ).toMatchObject({ type: 'SpeechStarted' });
    expect(
      parseDeepgramMessage(
        JSON.stringify({ type: 'Metadata', request_id: 'r', duration: 3, channels: 1 }),
      ),
    ).toMatchObject({ type: 'Metadata' });
  });

  it('returns null for unknown types, invalid JSON and non-strings', () => {
    expect(parseDeepgramMessage(JSON.stringify({ type: 'Wormhole' }))).toBeNull();
    expect(parseDeepgramMessage('{not json')).toBeNull();
    expect(parseDeepgramMessage(new Blob())).toBeNull();
  });
});
