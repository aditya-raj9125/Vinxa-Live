'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input, Label } from '@vinxa/ui';
import { AppError, toAppError } from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';
import { getPublicEnv } from '@/lib/env.public';

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const googleEnabled = process.env.NEXT_PUBLIC_ENABLE_GOOGLE === '1';

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);

    try {
      const env = getPublicEnv();
      const supabase = createClient();
      const redirectTo = `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=${encodeURIComponent(next)}`;

      const { error: authError } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectTo },
      });

      if (authError) {
        if (authError.status === 429 || authError.code === 'over_email_send_rate_limit') {
          throw new AppError('RATE_LIMITED', authError.message, {
            userMessage:
              'Too many sign-in emails were requested. Wait a few minutes, or sign in from the Supabase dashboard.',
          });
        }
        throw new AppError('INTERNAL', authError.message);
      }
      setMessage('Check your inbox for a sign-in link. It can take a minute to arrive.');
    } catch (caught) {
      setError(toAppError(caught).userMessage);
    } finally {
      setPending(false);
    }
  }

  async function handleGoogle(): Promise<void> {
    setPending(true);
    setError(null);
    setMessage(null);

    try {
      const env = getPublicEnv();
      const supabase = createClient();
      const redirectTo = `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=${encodeURIComponent(next)}`;
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (authError) {
        if (authError.status === 429 || authError.code === 'over_email_send_rate_limit') {
          throw new AppError('RATE_LIMITED', authError.message, {
            userMessage:
              'Too many sign-in attempts. Wait a few minutes and try again, or use the email option.',
          });
        }
        throw new AppError('INTERNAL', authError.message);
      }
    } catch (caught) {
      setError(toAppError(caught).userMessage);
      setPending(false);
    }
  }

  return (
    <form className="mt-6 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="you@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={pending}
        />
      </div>

      <Button type="submit" className="w-full" loading={pending}>
        Continue with email
      </Button>

      <div aria-live="polite" className="min-h-5">
        {message ? <p className="text-sm text-success">{message}</p> : null}
        {error ? (
          <p role="alert" className="text-sm text-rec">
            {error}
          </p>
        ) : null}
      </div>

      {googleEnabled ? (
        <>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={() => void handleGoogle()}
            disabled={pending}
          >
            Continue with Google
          </Button>
        </>
      ) : null}
    </form>
  );
}
