import { parseEnv } from '@vinxa/shared';
import { z } from 'zod';

const AppUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((value) => !/[\r\n]/.test(value), {
    message: 'must be a single URL with no newlines',
  })
  .transform((value) => value.replace(/\/+$/, ''));

const SupabaseEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().trim().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().trim().min(20),
});

const PublicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().trim().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().trim().min(20),
  NEXT_PUBLIC_APP_URL: AppUrlSchema.default('http://localhost:3000'),
  NEXT_PUBLIC_ENABLE_SIMULATOR: z.enum(['0', '1']).default('0'),
  NEXT_PUBLIC_ENABLE_GOOGLE: z.enum(['0', '1']).default('0'),
});

export type SupabasePublicEnv = z.infer<typeof SupabaseEnvSchema>;

/**
 * Only the Supabase credentials. Used by clients and middleware so that a
 * misconfigured app URL cannot take down every route.
 */
export function getSupabaseEnv(): SupabasePublicEnv {
  return parseEnv(SupabaseEnvSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

export type PublicEnv = z.infer<typeof PublicEnvSchema>;

/**
 * Validate browser-safe environment variables. Values are referenced literally
 * so Next can inline `NEXT_PUBLIC_*` at build time.
 */
export function getPublicEnv(): PublicEnv {
  return parseEnv(PublicEnvSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_ENABLE_SIMULATOR: process.env.NEXT_PUBLIC_ENABLE_SIMULATOR,
    NEXT_PUBLIC_ENABLE_GOOGLE: process.env.NEXT_PUBLIC_ENABLE_GOOGLE,
  });
}
