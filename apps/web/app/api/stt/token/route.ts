import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError } from '@vinxa/shared';
import { withApi } from '@/lib/api/withApi';
import { checkRateLimit } from '@/lib/api/rateLimit';
import { corsHeaders, parseAllowedExtensionIds } from '@/lib/api/cors';
import { getServerEnv } from '@/lib/env.server';

export const runtime = 'nodejs';

const GrantResponseSchema = z.object({
  access_token: z.string().min(10),
  expires_in: z.number().int().positive().optional(),
});

function extensionCors(request: NextRequest): Record<string, string> | null {
  return corsHeaders(
    request.headers.get('origin'),
    parseAllowedExtensionIds(process.env.ALLOWED_EXTENSION_IDS),
  );
}

export function OPTIONS(request: NextRequest): Response {
  const headers = extensionCors(request) ?? {};
  return new Response(null, {
    status: 204,
    headers: {
      ...headers,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, content-type',
    },
  });
}

/**
 * Mint a ≤120 s Deepgram token for the browser/extension. The long-lived key
 * stays server-side; rate limited to 20/min/user (docs/07 §2).
 */
export const POST = withApi({ auth: 'required' }, async (request, context) => {
  if (context.user === null) throw new AppError('UNAUTHENTICATED', 'No authenticated session');

  const limit = checkRateLimit(`stt-token:${context.user.id}`, 20, 60_000);
  if (!limit.ok) {
    throw new AppError('RATE_LIMITED', 'Too many token requests', { status: 429 });
  }

  const env = getServerEnv();
  const apiKey = env.DEEPGRAM_API_KEY;
  if (apiKey === undefined || apiKey.length < 10) {
    throw new AppError('STT_TOKEN_FAILED', 'DEEPGRAM_API_KEY is not configured', {
      retryable: false,
    });
  }

  let response: Response;
  try {
    response = await fetch('https://api.deepgram.com/v1/auth/grant', {
      method: 'POST',
      headers: {
        Authorization: `Token ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ ttl_seconds: 120 }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    throw new AppError('STT_TOKEN_FAILED', 'Deepgram grant request failed', {
      retryable: true,
      cause: error,
    });
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError('STT_TOKEN_FAILED', 'Deepgram rejected the key (needs Member scope)', {
      retryable: false,
    });
  }
  if (response.status === 402 || response.status === 429) {
    throw new AppError('STT_QUOTA', 'Deepgram credit or rate limit exhausted', {
      retryable: false,
    });
  }
  if (!response.ok) {
    throw new AppError('STT_TOKEN_FAILED', `Deepgram grant failed (${response.status})`, {
      retryable: true,
    });
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch (error) {
    throw new AppError('STT_TOKEN_FAILED', 'Deepgram grant response was not JSON', {
      retryable: true,
      cause: error,
    });
  }

  const parsed = GrantResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new AppError('STT_TOKEN_FAILED', 'Deepgram grant response had an unexpected shape');
  }

  const expiresInSeconds = parsed.data.expires_in ?? 120;
  const headers = extensionCors(request) ?? {};
  return NextResponse.json(
    {
      token: parsed.data.access_token,
      expiresAt: Date.now() + expiresInSeconds * 1000,
    },
    { headers },
  );
});
