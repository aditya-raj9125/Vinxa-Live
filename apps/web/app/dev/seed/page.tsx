import { notFound } from 'next/navigation';
import { SeedClient } from './seed-client';

export const dynamic = 'force-dynamic';

export default function SeedPage() {
  if (process.env.NEXT_PUBLIC_ENABLE_SIMULATOR !== '1') notFound();

  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-4 py-12">
      <p className="font-mono text-xs text-muted">DEV ONLY · NEXT_PUBLIC_ENABLE_SIMULATOR=1</p>
      <h1 className="font-display text-2xl font-bold tracking-tight">Seed sample meetings</h1>
      <p className="text-sm text-muted">
        Creates three meetings through the real <code className="font-mono">create_meeting</code>{' '}
        RPC and inserts sample transcript segments under RLS. Safe to run more than once, though it
        will add duplicates.
      </p>
      <SeedClient />
    </main>
  );
}
