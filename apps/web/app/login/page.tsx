import type { Metadata } from 'next';
import Link from 'next/link';
import { GlassCard, Logo } from '@vinxa/ui';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = params.next?.startsWith('/') === true ? params.next : '/app';

  return (
    <main id="main" className="relative min-h-dvh overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--navy-a),var(--navy-b)_65%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 surface-grid opacity-20" />

      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
        <Link href="/" className="mx-auto" aria-label="Vinxa Live home">
          <Logo />
        </Link>

        <GlassCard className="mt-8 p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold tracking-tight">Sign in to Vinxa</h1>
          <p className="mt-2 text-sm text-muted">
            We will email you a magic link. No password to remember.
          </p>

          {params.error === 'auth' ? (
            <p role="alert" className="mt-4 rounded border border-rec bg-surface2 px-3 py-2 text-sm text-rec">
              That sign-in link expired or was already used. Request a new one below.
            </p>
          ) : null}

          <LoginForm next={next} />
        </GlassCard>

        <p className="mt-6 text-center text-xs text-muted">
          Email OTP is rate-limited on the free tier. Ask the demo owner for a test account if you
          hit a limit.
        </p>
      </div>
    </main>
  );
}
