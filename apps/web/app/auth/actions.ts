'use server';

import { redirect } from 'next/navigation';
import { createLogger } from '@vinxa/shared';
import { createClient } from '@/lib/supabase/server';

const log = createLogger('auth');

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error !== null) {
    log.warn('sign out failed', { code: error.name });
  }

  redirect('/');
}
