/**
 * Reconnect delay: min(8000, 250 * 2^attempt) + jitter in [0, 250].
 * `rng` is injectable so tests get deterministic schedules.
 */
export function backoffDelayMs(attempt: number, rng: () => number = Math.random): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  const base = Math.min(8000, 250 * 2 ** safeAttempt);
  const jitter = Math.min(250, Math.floor(rng() * 251));
  return base + jitter;
}
