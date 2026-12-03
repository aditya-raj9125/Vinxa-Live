'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, Label } from '@vinxa/ui';
import { AppError, toAppError } from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';
import { getPublicEnv } from '@/lib/env.public';

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      const supabase = createClient();

      if (mode === 'signin') {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) {
          throw new AppError('UNAUTHENTICATED', authError.message, {
            userMessage:
              authError.message === 'Invalid login credentials'
                ? 'Invalid email or password.'
                : authError.message,
          });
        }
        router.push(next);
        router.refresh();
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (signUpError) {
        if (signUpError.status === 429 || signUpError.code === 'over_email_send_rate_limit') {
          throw new AppError('RATE_LIMITED', signUpError.message, {
            userMessage: 'Too many sign-up attempts. Wait a few minutes and try again.',
          });
        }
        throw new AppError('VALIDATION', signUpError.message, {
          userMessage: signUpError.message,
        });
      }

      if (data.session) {
        router.push(next);
        router.refresh();
        return;
      }

      setMessage(
        'Account created. You can sign in now (if email confirmation is enabled in Supabase, confirm your email first).',
      );
      setMode('signin');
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
        throw new AppError('INTERNAL', authError.message);
      }
    } catch (caught) {
      setError(toAppError(caught).userMessage);
      setPending(false);
    }
  }

  return (
    <form className="mt-6 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
      <div className="grid grid-cols-2 gap-2 rounded-lg border border-line bg-surface2 p-1">
        <button
          type="button"
          onClick={() => {
            setMode('signin');
            setError(null);
            setMessage(null);
          }}
          className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
            mode === 'signin' ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg'
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setError(null);
            setMessage(null);
          }}
          className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
            mode === 'signup' ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg'
          }`}
        >
          Create account
        </button>
      </div>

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

      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          required
          minLength={6}
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          placeholder="At least 6 characters"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={pending}
        />
      </div>

      <Button type="submit" className="w-full" loading={pending}>
        {mode === 'signin' ? 'Sign in' : 'Create account'}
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
