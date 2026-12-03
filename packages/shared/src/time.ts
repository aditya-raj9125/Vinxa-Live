/** Clamp a number into [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

/**
 * Format a recording offset (ms) as `m:ss`, or `h:mm:ss` past an hour.
 * Negative values clamp to zero.
 */
export function formatTimestamp(ms: number): string {
  const totalSeconds = Math.floor(clamp(ms, 0, Number.MAX_SAFE_INTEGER) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

/**
 * Format a duration for display: `12s`, `2m 05s`, or `1h 02m`.
 * Negative values clamp to zero.
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(clamp(ms, 0, Number.MAX_SAFE_INTEGER) / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return hours > 0 ? `${hours}h ${pad(minutes)}m` : `${minutes}m ${pad(seconds)}s`;
}
