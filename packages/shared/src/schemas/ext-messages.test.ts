import { describe, expect, it } from 'vitest';
import { OffToBgSchema, UiToBgSchema, WebToExtSchema } from './ext-messages';

describe('UiToBgSchema', () => {
  it('accepts START with consent metadata', () => {
    const message = {
      t: 'START',
      mode: 'tab_mic',
      roomMode: false,
      consent: { method: 'hotkey_countdown', announceCopied: true },
    };
    expect(UiToBgSchema.safeParse(message).success).toBe(true);
  });

  it('rejects unknown message types', () => {
    expect(UiToBgSchema.safeParse({ t: 'DELETE_EVERYTHING' }).success).toBe(false);
  });
});

describe('OffToBgSchema', () => {
  it('accepts a recording state', () => {
    const message = {
      t: 'STATE',
      state: {
        phase: 'recording',
        elapsedMs: 12_000,
        stt: {
          mic: { state: 'open', retries: 0 },
          tab: { state: 'reconnecting', retries: 1 },
        },
        unsynced: 0,
      },
    };
    expect(OffToBgSchema.safeParse(message).success).toBe(true);
  });

  it('rejects negative elapsed time', () => {
    expect(
      OffToBgSchema.safeParse({
        t: 'STATE',
        state: {
          phase: 'recording',
          elapsedMs: -1,
          stt: { mic: { state: 'idle', retries: 0 }, tab: { state: 'idle', retries: 0 } },
          unsynced: 0,
        },
      }).success,
    ).toBe(false);
  });
});

describe('WebToExtSchema', () => {
  it('accepts the auth bridge payload', () => {
    const message = {
      t: 'VINXA_AUTH',
      session: {
        access_token: 'access',
        refresh_token: 'refresh',
        expires_at: 1_800_000_000,
        user: { id: '11111111-1111-4111-8111-111111111111', email: 'a@example.com' },
      },
    };
    expect(WebToExtSchema.safeParse(message).success).toBe(true);
  });
});
