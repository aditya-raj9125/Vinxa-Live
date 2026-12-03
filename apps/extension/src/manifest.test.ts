import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseExtensionEnv } from './env';

const __dirname = dirname(fileURLToPath(import.meta.url));
const templatePath = join(__dirname, '../public/manifest.template.json');

describe('manifest template & env', () => {
  it('matches docs/07 §5 required MV3 fields', () => {
    const manifest = JSON.parse(readFileSync(templatePath, 'utf8')) as Record<string, unknown>;
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe('Vinxa Live');
    expect(manifest.minimum_chrome_version).toBe('116');
    expect(manifest.permissions).toEqual([
      'tabCapture',
      'offscreen',
      'activeTab',
      'scripting',
      'storage',
      'notifications',
    ]);
    expect(manifest.host_permissions).toEqual([
      'https://meet.google.com/*',
      'https://teams.microsoft.com/*',
      'https://teams.live.com/*',
      'https://*.zoom.us/*',
    ]);
    expect(manifest.commands).toHaveProperty('toggle-recording');
    expect(manifest.commands).toHaveProperty('toggle-pause');
    expect(manifest.commands).toHaveProperty('mark-moment');
  });

  it('validates extension env with zod', () => {
    const env = parseExtensionEnv({
      VINXA_WEB_ORIGIN: 'https://web-iota-two-55.vercel.app',
      VINXA_API_BASE: 'https://web-iota-two-55.vercel.app',
      VINXA_SUPABASE_URL: 'https://example.supabase.co',
      VINXA_SUPABASE_ANON_KEY: 'a'.repeat(30),
    });
    expect(env.VINXA_WEB_ORIGIN).toBe('https://web-iota-two-55.vercel.app');
  });

  it('rejects invalid URLs in extension env', () => {
    expect(() => parseExtensionEnv({ VINXA_WEB_ORIGIN: 'not-a-url' })).toThrow(
      /Invalid extension environment/,
    );
  });
});
