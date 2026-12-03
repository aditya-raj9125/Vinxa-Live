import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError } from '@vinxa/shared';

import type { createClient as CreateClient } from '@/lib/supabase/server';

type SupabaseClientInstance = Awaited<ReturnType<typeof CreateClient>>;

const { createClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn<() => Promise<unknown>>(),
}));

vi.mock('@/lib/supabase/server', () => ({ createClient: createClientMock }));

import { withApi } from './withApi';

function fakeSupabase(user: { id: string; email?: string } | null): SupabaseClientInstance {
  return {
    auth: {
      getUser: () =>
        Promise.resolve({
          data: { user },
          error: null,
        }),
    },
  } as unknown as SupabaseClientInstance;
}

function postRequest(body: unknown = {}): NextRequest {
  return new NextRequest('http://localhost/api/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readError(response: Response): Promise<{ code: string; requestId: string }> {
  const json = (await response.json()) as unknown as {
    error: { code: string; requestId: string };
  };
  return json.error;
}

describe('withApi', () => {
  beforeEach(() => {
    createClientMock.mockReset();
  });

  it('returns 400 VALIDATION for an invalid body', async () => {
    createClientMock.mockResolvedValue(fakeSupabase(null));
    const handler = withApi(
      { auth: 'none', body: z.object({ name: z.string().min(1) }) },
      () => new Response('ok'),
    );

    const response = await handler(postRequest({}));
    expect(response.status).toBe(400);
    const error = await readError(response);
    expect(error.code).toBe('VALIDATION');
    expect(error.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers.get('x-request-id')).toBe(error.requestId);
  });

  it('returns 401 UNAUTHENTICATED when a session is required', async () => {
    createClientMock.mockResolvedValue(fakeSupabase(null));
    const handler = withApi({ auth: 'required' }, () => new Response('ok'));

    const response = await handler(postRequest());
    expect(response.status).toBe(401);
    expect((await readError(response)).code).toBe('UNAUTHENTICATED');
  });

  it('returns the thrown AppError status and code', async () => {
    createClientMock.mockResolvedValue(fakeSupabase({ id: 'user-1' }));
    const handler = withApi({ auth: 'required' }, () => {
      throw new AppError('FORBIDDEN', 'not yours');
    });

    const response = await handler(postRequest());
    expect(response.status).toBe(403);
    expect((await readError(response)).code).toBe('FORBIDDEN');
  });

  it('masks unknown errors as 500 INTERNAL', async () => {
    createClientMock.mockResolvedValue(fakeSupabase({ id: 'user-1' }));
    const handler = withApi({ auth: 'required' }, () => {
      throw new Error('database password is hunter2');
    });

    const response = await handler(postRequest());
    expect(response.status).toBe(500);
    const error = await readError(response);
    expect(error.code).toBe('INTERNAL');
    expect(JSON.stringify(error)).not.toContain('hunter2');
  });

  it('passes the authenticated user and parsed body through', async () => {
    createClientMock.mockResolvedValue(fakeSupabase({ id: 'user-1', email: 'a@example.com' }));
    const handler = withApi(
      { auth: 'required', body: z.object({ name: z.string() }) },
      (_request, context) => Response.json({ userId: context.user?.id, name: context.body.name }),
    );

    const response = await handler(postRequest({ name: 'Priya' }));
    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    expect(body).toEqual({ userId: 'user-1', name: 'Priya' });
  });
});
