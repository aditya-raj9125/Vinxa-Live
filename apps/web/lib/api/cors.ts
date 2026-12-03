export function parseAllowedExtensionIds(raw: string | undefined): string[] {
  if (raw === undefined) return [];
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

/**
 * CORS for browser extensions calling /api/stt/token with a bearer JWT.
 * Only exact `chrome-extension://<id>` origins from ALLOWED_EXTENSION_IDS are
 * allowed; web requests use cookies and need no CORS headers.
 */
export function corsHeaders(
  origin: string | null,
  allowedExtensionIds: readonly string[],
): Record<string, string> | null {
  if (origin === null || origin.length === 0) return null;

  const allowed = allowedExtensionIds.some(
    (id) => origin === `chrome-extension://${id}` || origin === `moz-extension://${id}`,
  );
  if (!allowed) return null;

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}
