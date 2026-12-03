import 'server-only';
import { createServerClient } from '@supabase/ssr';
import type { Database } from '@vinxa/shared';
import { cookies } from 'next/headers';
import { getSupabaseEnv } from '@/lib/env.public';

/** Request-scoped Supabase client using the user's cookies (RLS enforced). */
export async function createClient(): Promise<ReturnType<typeof createServerClient<Database>>> {
  const cookieStore = await cookies();
  const env = getSupabaseEnv();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // RSC render cannot set cookies; middleware refreshes the session.
          }
        },
      },
    },
  );
}
