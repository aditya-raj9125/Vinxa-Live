import { createHmac, randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIPv4, isIPv6 } from 'node:net';
import { AppError } from '@vinxa/shared';

export function isPrivateOrLoopbackIp(ip: string): boolean {
  if (isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a = 0, b = 0] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrLoopbackIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

export async function assertSafeWebhookUrl(
  rawUrl: string,
  resolveHost: (hostname: string) => Promise<Array<{ address: string }>> = (h) =>
    lookup(h, { all: true }),
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new AppError('VALIDATION', 'Invalid webhook URL');
  }
  if (url.protocol !== 'https:') {
    throw new AppError('FORBIDDEN', 'Webhook URL must use HTTPS');
  }
  if (isIPv4(url.hostname) || isIPv6(url.hostname)) {
    if (isPrivateOrLoopbackIp(url.hostname)) {
      throw new AppError('FORBIDDEN', 'Webhook target IP is not allowed');
    }
    return url;
  }

  const records = await resolveHost(url.hostname);
  if (records.length === 0 || records.some((r) => isPrivateOrLoopbackIp(r.address))) {
    throw new AppError('FORBIDDEN', 'Webhook host resolves to a restricted address');
  }
  return url;
}

export function signWebhookPayload(rawBody: string, secret: string): string {
  const hex = createHmac('sha256', secret).update(rawBody).digest('hex');
  return `sha256=${hex}`;
}

export async function deliverSignedWebhook(opts: {
  url: string;
  secret: string;
  payload: Record<string, unknown>;
  fetchImpl?: typeof fetch;
  resolveHost?: (hostname: string) => Promise<Array<{ address: string }>>;
}): Promise<{ delivered: boolean; status: number }> {
  await assertSafeWebhookUrl(opts.url, opts.resolveHost);
  const rawBody = JSON.stringify(opts.payload);
  const fetchFn = opts.fetchImpl ?? fetch;

  const res = await fetchFn(opts.url, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
    headers: {
      'content-type': 'application/json',
      'X-Vinxa-Signature': signWebhookPayload(rawBody, opts.secret),
      'X-Vinxa-Event': 'vinxa.meeting.completed',
      'X-Vinxa-Delivery': randomUUID(),
    },
    body: rawBody,
  });

  if (res.status >= 300 && res.status < 400) {
    throw new AppError('FORBIDDEN', 'Webhook redirects are not allowed');
  }

  return { delivered: res.ok, status: res.status };
}
