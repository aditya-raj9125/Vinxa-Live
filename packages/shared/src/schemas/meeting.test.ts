import { describe, expect, it } from 'vitest';
import {
  CreateMeetingInputSchema,
  SegmentInputSchema,
  SessionConfigSchema,
  SettingsPatchSchema,
} from './meeting';

const segment = {
  meeting_id: '11111111-1111-4111-8111-111111111111',
  speaker_id: '22222222-2222-4222-8222-222222222222',
  source: 'mic' as const,
  pass: 'live' as const,
  seq: 0,
  start_ms: 0,
  end_ms: 900,
  text: 'Hello there',
  confidence: 0.97,
  words: [{ w: 'Hello', s: 0, e: 300 }],
};

describe('SegmentInputSchema', () => {
  it('accepts a valid segment', () => {
    expect(SegmentInputSchema.safeParse(segment).success).toBe(true);
  });

  it('rejects end before start', () => {
    const result = SegmentInputSchema.safeParse({ ...segment, end_ms: 10, start_ms: 20 });
    expect(result.success).toBe(false);
  });

  it('requires a live pass and non-empty text', () => {
    expect(SegmentInputSchema.safeParse({ ...segment, pass: 'refined' }).success).toBe(false);
    expect(SegmentInputSchema.safeParse({ ...segment, text: '' }).success).toBe(false);
  });
});

describe('SessionConfigSchema', () => {
  it('requires at least one source and bounded keyterms', () => {
    const config = {
      meetingId: '11111111-1111-4111-8111-111111111111',
      language: 'en-IN' as const,
      roomMode: false,
      sources: ['mic' as const],
      keyterms: ['Vinxa'],
      selfSpeakerId: '22222222-2222-4222-8222-222222222222',
      apiBase: 'https://app.example.com',
      supabaseUrl: 'https://xyz.supabase.co',
      supabaseAnonKey: 'a'.repeat(40),
    };
    expect(SessionConfigSchema.safeParse(config).success).toBe(true);
    expect(SessionConfigSchema.safeParse({ ...config, sources: [] }).success).toBe(false);
    expect(
      SessionConfigSchema.safeParse({ ...config, keyterms: Array.from({ length: 51 }, () => 'x') })
        .success,
    ).toBe(false);
  });
});

describe('CreateMeetingInputSchema', () => {
  it('accepts hostnames but not full URLs for sourceHost', () => {
    const base = {
      surface: 'web_mic' as const,
      platform: 'google_meet' as const,
      language: 'en-IN' as const,
      roomMode: false,
      consent: { method: 'modal' as const, announceCopied: true },
    };
    expect(CreateMeetingInputSchema.safeParse({ ...base, sourceHost: 'meet.google.com' }).success).toBe(
      true,
    );
    expect(
      CreateMeetingInputSchema.safeParse({ ...base, sourceHost: 'https://meet.google.com/abc' })
        .success,
    ).toBe(false);
  });
});

describe('SettingsPatchSchema', () => {
  it('caps glossary terms at 50', () => {
    expect(SettingsPatchSchema.safeParse({ keyterms: ['a', 'b'] }).success).toBe(true);
    expect(
      SettingsPatchSchema.safeParse({ keyterms: Array.from({ length: 51 }, (_, i) => `k${i}`) })
        .success,
    ).toBe(false);
  });
});
