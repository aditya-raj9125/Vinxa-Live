import 'server-only';
import { parseEnv } from '@vinxa/shared';
import { z } from 'zod';

const ServerEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  DEEPGRAM_API_KEY: z.string().min(10).optional(),
  GEMINI_API_KEY: z.string().min(10).optional(),
  GEMINI_MODEL: z.string().min(1).optional(),
  GROQ_API_KEY: z.string().min(10).optional(),
  GROQ_MODEL: z.string().min(1).optional(),
  CLOUDFLARE_ACCOUNT_ID: z.string().min(10).optional(),
  CLOUDFLARE_API_TOKEN: z.string().min(10).optional(),
  CLOUDFLARE_MODEL: z.string().min(1).optional(),
  ALLOWED_EXTENSION_IDS: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).optional(),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

/** Server-only secrets. Never import this module from a client component. */
export function getServerEnv(): ServerEnv {
  return parseEnv(ServerEnvSchema, {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    DEEPGRAM_API_KEY: process.env.DEEPGRAM_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
    CLOUDFLARE_MODEL: process.env.CLOUDFLARE_MODEL,
    ALLOWED_EXTENSION_IDS: process.env.ALLOWED_EXTENSION_IDS,
    LOG_LEVEL: process.env.LOG_LEVEL,
  });
}
