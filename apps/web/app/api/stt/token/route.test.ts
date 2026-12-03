import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { createClient as CreateClient } from '@/lib/supabase/server';

type SupabaseClientInstance = Awaited<ReturnType<typeof CreateClient>>;

const { createClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn<() => Promise<unknown>>(),
}));

vi.mock('@/lib/supabase/server', () => ({ createClient: createClientMock }));
vi.mock('@/lib/env.server', () => ({
  getServerEnv: () => ({ DEEPGRAM_API_KEY: process.env.DEEPGRAM_API_KEY }),
}));

import { POST } from './route';

function fakeSupabase(user: { id: string } | null): SupabaseClientInstance {
  return {
    auth: { getUser: () => Promise.resolve({ data: { user }, error: null }) },
  } as unknown as SupabaseClientInstance;
}

function request(origin?: string): NextRequest {
  return new NextRequest('http://localhost/api/stt/token', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(origin === undefined ? {} : { origin }),
    },
    body: '{}',
  });
}

async function errorCode(response: Response): Promise<string> {
  const json = (await response.json()) as unknown as { error: { code: string } };
  return json.error.code;
}

describe('POST /api/stt/token', () => {
  beforeEach(() => {
    createClientMock.mockReset();
    process.env.DEEPGRAM_API_KEY = 'k'.repeat(30);
    process.env.ALLOWED_EXTENSION_IDS = 'ext-1';
  });

  afterAll(() => {
    delete process.env.DEEPGRAM_API_KEY;
    delete process.env.ALLOWED_EXTENSION_IDS;
  });

  it('mints a token and adds CORS for an allowed extension', async () => {
    createClientMock.mockResolvedValue(fakeSupabase({ id: 'user-cors' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          Response.json({ access_token: 'token_1234567890', expires_in: 120 }),
        ),
      ),
    );

    const response = await POST(request('chrome-extension://ext-1'));
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('chrome-extension://ext-1');

    const body = (await response.json()) as unknown as { token: string; expiresAt: number };
    expect(body.token).toBe('token_1234567890');
    expect(body.expiresAt).toBeGreaterThan(Date.now());
  });

  it('requires authentication', async () => {
    createClientMock.mockResolvedValue(fakeSupabase(null));
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe('UNAUTHENTICATED');
  });

  it('maps Deepgram 401 to STT_TOKEN_FAILED', async () => {
    createClientMock.mockResolvedValue(fakeSupabase({ id: 'user-401' }));
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('nope', { status: 401 }))));

    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(await errorCode(response)).toBe('STT_TOKEN_FAILED');
  });

  it('maps Deepgram 429 to STT_QUOTA', async () => {
    createClientMock.mockResolvedValue(fakeSupabase({ id: 'user-429' }));
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('quota', { status: 429 }))));

    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(await errorCode(response)).toBe('STT_QUOTA');
  });

  it('rate limits a user after 20 requests per minute', async () => {
    createClientMock.mockResolvedValue(fakeSupabase({ id: 'user-rate' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(Response.json({ access_token: 'token_1234567890', expires_in: 60 })),
      ),
    );

    for (let index = 0; index < 20; index += 1) {
      const response = await POST(request());
      expect(response.status).toBe(200);
    }

    const limited = await POST(request());
    expect(limited.status).toBe(429);
    expect(await errorCode(limited)).toBe('RATE_LIMITED');
  });
});
