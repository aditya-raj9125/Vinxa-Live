'use client';

import { useEffect } from 'react';
import { ErrorState } from '@vinxa/ui';
import { reportError } from '@/lib/client/reportError';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void reportError({
      area: 'dashboard-error',
      message: error.message.slice(0, 500),
      ...(error.digest === undefined ? {} : { meta: { digest: error.digest } }),
    });
  }, [error]);

  return (
    <ErrorState
      title="The dashboard could not load"
      message="Your data is safe. Retry, or sign out and back in if this keeps happening."
      onRetry={reset}
    />
  );
}
