import { describe, expect, it, vi } from 'vitest';
import {
  assertSafeWebhookUrl,
  deliverSignedWebhook,
  isPrivateOrLoopbackIp,
  signWebhookPayload,
} from './send-webhook';

describe('webhook SSRF guard & HMAC signature', () => {
  it('blocks private/loopback IPs and non-https URLs', async () => {
    expect(isPrivateOrLoopbackIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrLoopbackIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrLoopbackIp('192.168.1.10')).toBe(true);
    expect(isPrivateOrLoopbackIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrLoopbackIp('::1')).toBe(true);
    expect(isPrivateOrLoopbackIp('93.184.216.34')).toBe(false);

    await expect(assertSafeWebhookUrl('http://example.com/hook')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      assertSafeWebhookUrl('https://internal.local/hook', () =>
        Promise.resolve([{ address: '127.0.0.1' }]),
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('signs payload with sha256 HMAC and blocks redirects', async () => {
    const sig = signWebhookPayload('{"hello":"world"}', 'secret-key');
    expect(sig).toMatch(/^sha256=[0-9a-f]{64}$/);

    const redirectFetch = vi.fn(() => Promise.resolve(new Response(null, { status: 302 })));
    await expect(
      deliverSignedWebhook({
        url: 'https://hooks.example.com/vinxa',
        secret: 'secret-key',
        payload: { ok: true },
        fetchImpl: redirectFetch,
        resolveHost: () => Promise.resolve([{ address: '93.184.216.34' }]),
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
