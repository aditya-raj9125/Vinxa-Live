'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@vinxa/ui';
import { pingExtension, type DetectedExtension } from '@/lib/extension/bridge';

export function ExtensionStatusChip({
  variant = 'header',
}: {
  variant?: 'header' | 'welcome' | 'hotkey';
}) {
  const [detected, setDetected] = useState<DetectedExtension | null>(null);

  useEffect(() => {
    let active = true;
    const poll = () => {
      void pingExtension().then((res) => {
        if (active) setDetected(res);
      });
    };
    poll();
    const timer = window.setInterval(poll, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const isLive =
    detected?.phase === 'recording' ||
    detected?.phase === 'paused' ||
    detected?.phase === 'starting';

  if (variant === 'welcome') {
    if (!detected) return null;
    return <Badge variant="success">Detected · v{detected.version}</Badge>;
  }

  if (variant === 'hotkey') {
    if (!detected) {
      return (
        <Link href="/extension" className="ml-1 inline-flex">
          <Badge variant="neutral">Extension not connected</Badge>
        </Link>
      );
    }
    if (isLive) {
      const href = detected.meetingId ? `/app/meetings/${detected.meetingId}/live` : '/app';
      return (
        <Link href={href} className="ml-1 inline-flex">
          <Badge variant="rec" className="gap-1.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
            {detected.phase === 'paused' ? 'Paused in extension' : 'Recording live'}
          </Badge>
        </Link>
      );
    }
    return (
      <Badge variant="success" className="ml-1 gap-1.5">
        <span className="h-2 w-2 rounded-full bg-current" />
        Extension ready · v{detected.version}
      </Badge>
    );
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

  if (isLive) {
    const href = detected.meetingId ? `/app/meetings/${detected.meetingId}/live` : '/app';
    return (
      <Link href={href} className="hidden md:inline-flex">
        <Badge variant="rec" className="gap-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
          {detected.phase === 'paused' ? 'Paused' : 'Recording live'}
        </Badge>
      </Link>
    );
  }

  return (
    <Link href="/extension/connect" className="hidden md:inline-flex">
      <Badge variant="success">Extension connected · v{detected.version}</Badge>
    </Link>
  );
}
