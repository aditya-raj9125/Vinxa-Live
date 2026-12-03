'use client';

import { useEffect } from 'react';

/**
 * Last-resort boundary. The root layout did not render, so styles may be
 * unavailable; keep this page dependency-free and inline the brand colours.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Error reporting needs the app shell; log the digest only, never PII.
    if (error.digest !== undefined) {
      console.error('[global-error]', error.digest);
    }
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#0A0A0B',
          color: '#F5F3EC',
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        }}
      >
        <main style={{ maxWidth: 420, padding: 24, textAlign: 'center' }}>
          <h1 style={{ fontSize: 24, marginBottom: 8 }}>Vinxa Live could not start</h1>
          <p style={{ color: '#9A9AA3', marginBottom: 24 }}>
            Refresh the page. If it keeps happening, the deployment configuration may be missing.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              background: '#FFD43B',
              color: '#1A1500',
              border: 0,
              borderRadius: 9999,
              padding: '10px 20px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </main>
      </body>
    </html>
  );
}
