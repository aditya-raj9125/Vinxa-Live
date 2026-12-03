'use client';

import { createLogger } from '@vinxa/shared';

const log = createLogger('client-error-report');

export interface ReportErrorInput {
  area: string;
  code?: string;
  message: string;
  meta?: Record<string, string | number | boolean | null>;
}

/**
 * Fire-and-forget client error report. Never throws and never includes
 * transcript text, audio, tokens or emails (caller responsibility).
 */
export async function reportError(input: ReportErrorInput): Promise<void> {
  try {
    const response = await fetch('/api/client-errors', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      log.warn('client error report rejected', { status: response.status });
    }
  } catch (error) {
    log.warn('client error report failed', {
      reason: error instanceof Error ? error.message : 'unknown',
    });
  }
}
