import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';
import {
  createExternalMessageHandler,
  getAccessToken,
  getStoredSession,
  resetInFlightRefreshForTest,
  storeSession,
} from './auth';

describe('background auth', () => {
  beforeEach(() => {
    installFakeChrome();
    resetInFlightRefreshForTest();
    Object.defineProperty(globalThis, '__VINXA_SUPABASE_URL__', {
      value: 'https://example.supabase.co',
      configurable: true,
    });
    Object.defineProperty(globalThis, '__VINXA_SUPABASE_ANON_KEY__', {
      value: 'anon-key-12345678901234567890',
      configurable: true,
    });
  });

  it('rejects external messages from untrusted origins', () => {
    const handler = createExternalMessageHandler(new Set(['http://localhost:3000']));
    const sendResponse = vi.fn();
    handler({ t: 'PING' }, { origin: 'https://evil.example.com' }, sendResponse);
    expect(sendResponse).toHaveBeenCalledWith({
      ok: false,
      error: expect.objectContaining({ code: 'FORBIDDEN' }) as unknown,
    });
  });

  it('rejects malformed VINXA_AUTH sessions with VALIDATION', () => {
    const handler = createExternalMessageHandler(new Set(['http://localhost:3000']));
    const sendResponse = vi.fn();
    handler(
      { t: 'VINXA_AUTH', session: { access_token: 'abc' } },
      { origin: 'http://localhost:3000' },
      sendResponse,
    );
    expect(sendResponse).toHaveBeenCalledWith({
      ok: false,
      error: expect.objectContaining({ code: 'VALIDATION' }) as unknown,
    });
  });

  it('stores valid VINXA_AUTH session from trusted origin', async () => {
    const handler = createExternalMessageHandler(new Set(['http://localhost:3000']));
    const sendResponse = vi.fn();
    const isAsync = handler(
      {
        t: 'VINXA_AUTH',
        session: {
          access_token: 'access-token-1234567890',
          refresh_token: 'refresh-token-123',
          expires_at: 2_000_000_000,
          user: { id: '11111111-1111-4111-8111-111111111111', email: 'priya@example.com' },
        },
      },
      { origin: 'http://localhost:3000' },
      sendResponse,
    );
    expect(isAsync).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
    const stored = await getStoredSession();
    expect(stored?.user.email).toBe('priya@example.com');
  });

  it('dedupes concurrent token refreshes (single-flight)', async () => {
    await storeSession({
      access_token: 'old-access-token-123456',
      refresh_token: 'old-refresh-token',
      expires_at: 1000,
      user: { id: '11111111-1111-4111-8111-111111111111' },
    });

    const fetchMock = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return new Response(
        JSON.stringify({
          access_token: 'new-access-token-123456',
          refresh_token: 'new-refresh-token',
          expires_in: 3600,
        }),
        { status: 200 },
      );
    });

    const [t1, t2] = await Promise.all([
      getAccessToken(fetchMock as unknown as typeof fetch, () => 990),
      getAccessToken(fetchMock as unknown as typeof fetch, () => 990),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(t1).toBe('new-access-token-123456');
    expect(t2).toBe('new-access-token-123456');
  });

  it('forwards external STOP command when onControl is provided', async () => {
    const onControl = vi.fn(() => Promise.resolve());
    const handler = createExternalMessageHandler(new Set(['http://localhost:3000']), '0.1.0', onControl);
    const sendResponse = vi.fn();
    const isAsync = handler({ t: 'STOP' }, { origin: 'http://localhost:3000' }, sendResponse);
    expect(isAsync).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(onControl).toHaveBeenCalledWith('STOP');
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
  });
});
