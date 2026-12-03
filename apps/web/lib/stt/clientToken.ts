import {
  AppError,
  SttTokenResponseSchema,
  type SttTokenResponse,
} from '@vinxa/shared';

/**
 * Ask the server for a short-lived Deepgram token. The browser never sees the
 * long-lived API key. Aborts after 8 s.
 */
export async function fetchSttToken(signal?: AbortSignal): Promise<SttTokenResponse> {
  let response: Response;
  try {
    response = await fetch('/api/stt/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
      signal: signal ?? AbortSignal.timeout(8000),
    });
  } catch (error) {
    throw new AppError('STT_TOKEN_FAILED', 'Could not reach the token endpoint', {
      retryable: true,
      cause: error,
    });
  }

  if (!response.ok) {
    throw new AppError('STT_TOKEN_FAILED', `Token request failed (${response.status})`, {
      retryable: response.status >= 500,
    });
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch (error) {
    throw new AppError('STT_TOKEN_FAILED', 'Token response was not JSON', {
      retryable: true,
      cause: error,
    });
  }

  const parsed = SttTokenResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new AppError('STT_TOKEN_FAILED', 'Token response had an unexpected shape');
  }
  return parsed.data;
}
