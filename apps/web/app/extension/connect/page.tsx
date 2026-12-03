import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SiteNav } from '@/components/landing/site-nav';
import { SiteFooter } from '@/components/landing/site-footer';
import { createClient } from '@/lib/supabase/server';
import { ConnectClient } from './connect-client';

export const metadata: Metadata = { title: 'Connect extension' };
export const dynamic = 'force-dynamic';

export default async function ExtensionConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ ext?: string }>;
}) {
  const params = await searchParams;
  const extParam = typeof params.ext === 'string' ? params.ext : null;

  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    const nextPath = extParam ? `/extension/connect?ext=${encodeURIComponent(extParam)}` : '/extension/connect';
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  const payload = {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: session.user.id,
      ...(session.user.email ? { email: session.user.email } : {}),
    },
  };

  return (
    <>
      <SiteNav />
      <main id="main" className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <ConnectClient session={payload} extParam={extParam} />
      </main>
      <SiteFooter />
    </>
  );
}
