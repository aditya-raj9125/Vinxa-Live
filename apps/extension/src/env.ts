import { z } from 'zod';

export const ExtensionEnvSchema = z.object({
  VINXA_WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
  VINXA_API_BASE: z.string().url().default('http://localhost:3000'),
  VINXA_SUPABASE_URL: z.string().url().optional(),
  VINXA_SUPABASE_ANON_KEY: z.string().min(20).optional(),
  VINXA_EXTENSION_KEY: z.string().min(32).optional(),
});

export type ExtensionEnv = z.infer<typeof ExtensionEnvSchema>;

export function parseExtensionEnv(raw: Record<string, string | undefined>): ExtensionEnv {
  const normalized: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(raw)) {
    const trimmed = value?.trim();
    normalized[key] = trimmed && trimmed.length > 0 ? trimmed : undefined;
  }
  const parsed = ExtensionEnvSchema.safeParse(normalized);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid extension environment: ${details}`);
  }
  return parsed.data;
}
