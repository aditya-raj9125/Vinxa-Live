'use client';

import type { WebToExt } from '@vinxa/shared';

interface ChromeRuntimeLike {
  sendMessage?: (
    extensionId: string,
    message: unknown,
    callback: (response: unknown) => void,
  ) => void;
  lastError?: { message?: string };
}

function getChromeRuntime(): ChromeRuntimeLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { chrome?: { runtime?: ChromeRuntimeLike } };
  const runtime = win.chrome?.runtime;
  return runtime && typeof runtime.sendMessage === 'function' ? runtime : null;
}

export function getConfiguredExtensionIds(extraId?: string | null): string[] {
  const raw = process.env.NEXT_PUBLIC_EXTENSION_IDS ?? '';
  const list = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (extraId && /^[a-p]{32}$/.test(extraId.trim())) {
    const trimmed = extraId.trim();
    if (!list.includes(trimmed)) {
      list.unshift(trimmed);
    }
  }
  return list;
}

export function sendExternalMessage<T = Record<string, unknown>>(
  extensionId: string,
  payload: WebToExt,
  timeoutMs = 1500,
): Promise<({ ok: true } & T) | { ok: false; error?: { code?: string; message?: string } }> {
  const runtime = getChromeRuntime();
  if (!runtime?.sendMessage) {
    return Promise.resolve({
      ok: false,
      error: { code: 'EXTENSION_UNAVAILABLE', message: 'Extension messaging unavailable in this browser.' },
    });
  }

  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      resolve({
        ok: false,
        error: { code: 'EXTENSION_UNAVAILABLE', message: 'Extension did not respond.' },
      });
    }, timeoutMs);

    try {
      runtime.sendMessage?.(extensionId, payload, (response) => {
        window.clearTimeout(timer);
        const lastErr = runtime.lastError;
        if (lastErr) {
          resolve({
            ok: false,
            error: {
              code: 'EXTENSION_UNAVAILABLE',
              message: lastErr.message ?? 'Extension unavailable.',
            },
          });
          return;
        }
        if (response && typeof response === 'object' && 'ok' in response) {
          resolve(response as { ok: true } & T);
          return;
        }
        resolve({
          ok: false,
          error: { code: 'EXTENSION_UNAVAILABLE', message: 'Unexpected extension response.' },
        });
      });
    } catch {
      window.clearTimeout(timer);
      resolve({
        ok: false,
        error: { code: 'EXTENSION_UNAVAILABLE', message: 'Could not reach extension.' },
      });
    }
  });
}

export interface DetectedExtension {
  extensionId: string;
  version: string;
  phase?: string;
  meetingId?: string;
}

export async function pingExtension(extraId?: string | null): Promise<DetectedExtension | null> {
  const ids = getConfiguredExtensionIds(extraId);
  for (const id of ids) {
    const res = await sendExternalMessage<{
      version?: string;
      connected?: boolean;
      phase?: string;
      meetingId?: string;
    }>(id, {
      t: 'PING',
    });
    if (res.ok) {
      return {
        extensionId: id,
        version: typeof res.version === 'string' ? res.version : '0.1.0',
        ...(typeof res.phase === 'string' ? { phase: res.phase } : {}),
        ...(typeof res.meetingId === 'string' ? { meetingId: res.meetingId } : {}),
      };
    }
  }
  return null;
}
