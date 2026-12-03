import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';
import { storeSession } from './auth';
import { handleCapturedTabEnded, startRecording } from './recorder';
import { createInitialSessionState, resetInMemoryStateForTest, saveSessionState } from './state';

const createClientMock = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => createClientMock(...args) as unknown,
}));

describe('background recorder orchestration', () => {
  beforeEach(() => {
    resetInMemoryStateForTest();
    createClientMock.mockReset();

    const fake = installFakeChrome();
    Object.assign(chrome.runtime, {
      ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' },
    });
    Object.assign(chrome, {
      offscreen: {
        Reason: { USER_MEDIA: 'USER_MEDIA', AUDIO_PLAYBACK: 'AUDIO_PLAYBACK' },
        createDocument: vi.fn(() => {
          fake.setContexts([{ contextType: 'OFFSCREEN_DOCUMENT' } as chrome.runtime.ExtensionContext]);
          return Promise.resolve();
        }),
      },
      tabCapture: {
        getMediaStreamId: vi.fn((_opts: unknown, cb: (id: string) => void) => cb('stream-123')),
      },
      notifications: {
        create: vi.fn(),
      },
    });

    Object.defineProperty(globalThis, '__VINXA_WEB_ORIGIN__', {
      value: 'http://localhost:3000',
      configurable: true,
    });
    Object.defineProperty(globalThis, '__VINXA_API_BASE__', {
      value: 'http://localhost:3000',
      configurable: true,
    });
    Object.defineProperty(globalThis, '__VINXA_SUPABASE_URL__', {
      value: 'https://example.supabase.co',
      configurable: true,
    });
    Object.defineProperty(globalThis, '__VINXA_SUPABASE_ANON_KEY__', {
      value: 'anon-key-12345678901234567890',
      configurable: true,
    });
  });

  it('rejects START with CONFLICT when a recording is already active', async () => {
    const active = createInitialSessionState();
    active.recorder.phase = 'recording';
    await saveSessionState(active);

    await expect(
      startRecording({
        mode: 'mic',
        roomMode: false,
        consent: { method: 'modal', announceCopied: false },
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('rejects START with UNAUTHENTICATED when signed out', async () => {
    await expect(
      startRecording({
        mode: 'mic',
        roomMode: false,
        consent: { method: 'modal', announceCopied: false },
      }),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('orchestrates create_meeting, getMediaStreamId, offscreen doc, and START', async () => {
    await storeSession({
      access_token: 'access-token-1234567890',
      refresh_token: 'refresh-token-123',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: '11111111-1111-4111-8111-111111111111', email: 'priya@example.com' },
    });

    createClientMock.mockReturnValue({
      auth: {
        getUser: () =>
          Promise.resolve({
            data: { user: { id: '11111111-1111-4111-8111-111111111111' } },
          }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: () =>
              Promise.resolve({ data: { language: 'en-IN', keyterms: ['Vinxa'] } }),
          }),
        }),
      }),
      rpc: (fn: string) => {
        if (fn === 'ensure_speaker') {
          return Promise.resolve({
            data: { id: '33333333-3333-4333-8333-333333333333' },
            error: null,
          });
        }
        return Promise.resolve({
          data: { id: '22222222-2222-4222-8222-222222222222' },
          error: null,
        });
      },
    });

    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    const result = await startRecording(
      {
        mode: 'tab_mic',
        roomMode: false,
        consent: { method: 'modal', announceCopied: true },
      },
      { id: 7, url: 'https://meet.google.com/abc-defg-hij' } as chrome.tabs.Tab,
    );

    expect(result.meetingId).toBe('22222222-2222-4222-8222-222222222222');
    expect(sendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        target: 'offscreen',
        t: 'START',
        streamId: 'stream-123',
      }),
    );
  });

  it('stops gracefully and notifies when captured tab closes', async () => {
    const active = createInitialSessionState();
    active.recorder.phase = 'recording';
    active.activeTabId = 7;
    await saveSessionState(active);

    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    await handleCapturedTabEnded(7, 'closed');

    expect(sendSpy).toHaveBeenCalledWith({ target: 'offscreen', t: 'STOP' });
    expect(chrome.notifications.create).toHaveBeenCalled();
  });
});
