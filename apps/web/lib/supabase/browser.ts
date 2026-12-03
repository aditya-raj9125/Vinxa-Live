'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@vinxa/shared';
import { getSupabaseEnv } from '@/lib/env.public';

let browserClient: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Browser Supabase client (anon key + RLS). Memoised for the tab. */
export function createClient(): ReturnType<typeof createBrowserClient<Database>> {
  if (browserClient) return browserClient;

  const env = getSupabaseEnv();
  browserClient = createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  return browserClient;
}
