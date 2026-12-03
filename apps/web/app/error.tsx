'use client';

import { useEffect } from 'react';
import { ErrorState } from '@vinxa/ui';
import { reportError } from '@/lib/client/reportError';

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void reportError({
      area: 'route-error',
      message: error.message.slice(0, 500),
      ...(error.digest === undefined ? {} : { meta: { digest: error.digest } }),
    });
  }, [error]);

  return (
    <main id="main" className="mx-auto flex min-h-[70vh] w-full max-w-xl flex-col justify-center px-4">
      <ErrorState
        title="This page hit a snag"
        message="The page could not finish loading. Retry, or go back to the dashboard."
        onRetry={reset}
      />
    </main>
  );
}
