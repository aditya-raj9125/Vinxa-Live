'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@vinxa/ui';
import { pingExtension, type DetectedExtension } from '@/lib/extension/bridge';

export function ExtensionStatusChip({ variant = 'header' }: { variant?: 'header' | 'welcome' }) {
  const [detected, setDetected] = useState<DetectedExtension | null>(null);

  useEffect(() => {
    let active = true;
    void pingExtension().then((res) => {
      if (active) setDetected(res);
    });
    return () => {
      active = false;
    };
  }, []);

  if (variant === 'welcome') {
    if (!detected) return null;
    return <Badge variant="success">Detected · v{detected.version}</Badge>;
  }

  if (!detected) {
    return (
      <Link
        href="/extension"
        className="hidden rounded-pill border border-line bg-surface2 px-2.5 py-1 text-xs text-muted transition-colors hover:text-fg md:inline-flex"
      >
        Extension
      </Link>
    );
  }

  return (
    <Link href="/extension/connect" className="hidden md:inline-flex">
      <Badge variant="success">Extension connected · v{detected.version}</Badge>
    </Link>
  );
}
