'use client';

import { useEffect } from 'react';
import { formatTimestamp } from '@vinxa/shared';
import { useRecorderStore } from '@/lib/stores/useRecorderStore';

const REC_FAVICON =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" fill="#FF4D4F"/></svg>',
  );

/** Document title + favicon recording indicators (docs/06 §4). */
export function useRecordingTitle(): void {
  const phase = useRecorderStore((state) => state.phase);
  const elapsedMs = useRecorderStore((state) => state.elapsedMs);

  useEffect(() => {
    if (phase !== 'recording' && phase !== 'paused') return;

    const previousTitle = document.title;
    const icon = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    const previousHref = icon?.href;

    if (icon !== null && icon !== undefined) icon.href = REC_FAVICON;

    const timer = window.setInterval(() => {
      const elapsed = useRecorderStore.getState().elapsedMs;
      const prefix = useRecorderStore.getState().phase === 'paused' ? '❚❚' : '● REC';
      document.title = `${prefix} ${formatTimestamp(elapsed)} — Vinxa Live`;
    }, 1000);

    document.title = `${phase === 'paused' ? '❚❚' : '● REC'} ${formatTimestamp(elapsedMs)} — Vinxa Live`;

    return () => {
      window.clearInterval(timer);
      if (phase !== 'recording' && phase !== 'paused') {
        document.title = previousTitle;
        if (icon !== null && icon !== undefined && previousHref !== undefined) {
          icon.href = previousHref;
        }
      }
    };
  }, [phase, elapsedMs]);
}
