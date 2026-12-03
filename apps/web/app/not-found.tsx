import Link from 'next/link';
import { Button } from '@vinxa/ui';

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="font-mono text-sm text-muted">404</p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">This page is not here</h1>
      <p className="mt-3 text-muted">
        The link may be old, or the meeting may have been deleted.
      </p>
      <div className="mt-6 flex gap-3">
        <Button asChild>
          <Link href="/">Back home</Link>
        </Button>
        <Button variant="secondary" asChild>
          <Link href="/app">Open dashboard</Link>
        </Button>
      </div>
    </main>
  );
}
