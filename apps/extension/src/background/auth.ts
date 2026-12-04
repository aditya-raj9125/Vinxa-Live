import { AppError, createLogger, serializeError, toAppError } from '@vinxa/shared';
import { z } from 'zod';
import { getBuildConfig } from '../config';
import { WebToExtSchema, type HandlerResponse } from '../shared/messages';

const log = createLogger('ext:auth');
const AUTH_STORAGE_KEY = 'vinxa_auth_session';
const REFRESH_LEEWAY_SEC = 60;

export const StoredSessionSchema = z.object({
  access_token: z.string().min(10),
  refresh_token: z.string().min(5),
  expires_at: z.number().int(),
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email().optional(),
  }),
});

export type StoredSession = z.infer<typeof StoredSessionSchema>;

const RefreshResponseSchema = z.object({
  access_token: z.string().min(10),
  refresh_token: z.string().min(5),
  expires_at: z.number().int().optional(),
  expires_in: z.number().int().positive().optional(),
});

export function getAllowedWebOrigins(webOrigin = getBuildConfig().webOrigin): Set<string> {
  const origins = new Set<string>(['http://localhost:3000']);
  try {
    origins.add(new URL(webOrigin).origin);
  } catch {
    // ignore malformed build origin
  }
  return origins;
}

export async function getStoredSession(): Promise<StoredSession | null> {
  const result = await chrome.storage.local.get(AUTH_STORAGE_KEY);
  const raw: unknown = result[AUTH_STORAGE_KEY];
  const parsed = StoredSessionSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function storeSession(session: StoredSession): Promise<void> {
  await chrome.storage.local.set({ [AUTH_STORAGE_KEY]: session });
}

export async function signOut(): Promise<void> {
  await chrome.storage.local.remove(AUTH_STORAGE_KEY);
}

let inFlightRefresh: Promise<string | null> | null = null;

/**
 * Returns a valid Supabase access token, refreshing via REST `/auth/v1/token?grant_type=refresh_token`
 * when <60s remain. Single-flight so concurrent callers share one refresh request.
 */
export async function getAccessToken(
  fetchImpl: typeof fetch = fetch,
  nowSec: () => number = () => Math.floor(Date.now() / 1000),
): Promise<string | null> {
  const session = await getStoredSession();
  if (!session) return null;

  if (session.expires_at - nowSec() >= REFRESH_LEEWAY_SEC) {
    return session.access_token;
  }

  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      const { supabaseUrl, supabaseAnonKey } = getBuildConfig();
      if (!supabaseUrl || !supabaseAnonKey) {
        log.error('missing supabase build config for token refresh');
        return null;
      }

      const res = await fetchImpl(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: supabaseAnonKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      });

      if (!res.ok) {
        log.warn('supabase token refresh rejected', { status: res.status });
        if (res.status === 400 || res.status === 401) {
          await signOut();
        }
        return null;
      }

      const body: unknown = await res.json();
      const parsed = RefreshResponseSchema.safeParse(body);
      if (!parsed.success) {
        log.error('unexpected supabase refresh response');
        return null;
      }

      const nextExpiresAt =
        parsed.data.expires_at ??
        nowSec() + (parsed.data.expires_in ?? 3600);

      const updated: StoredSession = {
        ...session,
        access_token: parsed.data.access_token,
        refresh_token: parsed.data.refresh_token,
        expires_at: nextExpiresAt,
      };
      await storeSession(updated);
      return updated.access_token;
    } catch (err) {
      log.error('token refresh failed', {
        err: err instanceof Error ? err.message : String(err),
      });
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export function resetInFlightRefreshForTest(): void {
  inFlightRefresh = null;
}

/**
 * Handles `chrome.runtime.onMessageExternal` from allowed web origins.
 */
export function createExternalMessageHandler(
  allowedOrigins: Set<string> = getAllowedWebOrigins(),
  version = '0.1.0',
  onControl?: (cmd: 'STOP' | 'PAUSE' | 'RESUME') => Promise<void>,
  getStatus?: () => Promise<{ phase: string; meetingId?: string }>,
) {
  return (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: HandlerResponse) => void,
  ): boolean => {
    void chrome.runtime?.lastError;

    const origin = sender.origin;
    if (!origin || !allowedOrigins.has(origin)) {
      log.warn('rejected external message from untrusted origin');
      sendResponse({
        ok: false,
        error: serializeError(new AppError('FORBIDDEN', 'Untrusted origin')),
      });
      return false;
    }

    const parsed = WebToExtSchema.safeParse(message);
    if (!parsed.success) {
      log.warn('rejected malformed external message');
      sendResponse({
        ok: false,
        error: serializeError(new AppError('VALIDATION', 'Invalid external message')),
      });
      return false;
    }

    const msg = parsed.data;
    if (msg.t === 'PING') {
      if (!getStatus) {
        sendResponse({ ok: true, version, connected: true });
        return false;
      }
      getStatus()
        .then((status) => {
          sendResponse({ ok: true, version, connected: true, ...status });
        })
        .catch(() => {
          sendResponse({ ok: true, version, connected: true });
        });
      return true;
    }

    if (msg.t === 'OPEN_POPUP_HINT') {
      sendResponse({ ok: true });
      return false;
    }

    if (msg.t === 'VINXA_AUTH') {
      storeSession(msg.session)
        .then(() => {
          sendResponse({ ok: true });
        })
        .catch((err: unknown) => {
          sendResponse({ ok: false, error: serializeError(toAppError(err, 'INTERNAL')) });
        });
      return true;
    }

    if (msg.t === 'STOP' || msg.t === 'PAUSE' || msg.t === 'RESUME') {
      if (!onControl) {
        sendResponse({
          ok: false,
          error: serializeError(new AppError('INTERNAL', 'Control handler unavailable')),
        });
        return false;
      }
      onControl(msg.t)
        .then(() => sendResponse({ ok: true }))
        .catch((err: unknown) => {
          sendResponse({ ok: false, error: serializeError(toAppError(err, 'INTERNAL')) });
        });
      return true;
    }

    return false;
  };
}
