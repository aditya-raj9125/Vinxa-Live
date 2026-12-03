export const PART_DURATION_MS = 5 * 60 * 1000;

/** Part rotation is time-based on the recording timeline, not wall clock. */
export function shouldRotatePart(
  partStartMs: number,
  nowMs: number,
  durationMs = PART_DURATION_MS,
): boolean {
  return nowMs - partStartMs >= durationMs;
}

/** Convert emitted samples (16 kHz) to timeline milliseconds. */
export function samplesToMs(sampleIndex: number): number {
  return Math.floor(sampleIndex / 16);
}

/** Storage filename for one audio part, e.g. `mic-0001.webm`. */
export function audioPartName(source: 'mic' | 'tab', part: number): string {
  const safePart = Math.max(1, Math.trunc(part));
  return `${source}-${safePart.toString().padStart(4, '0')}.webm`;
}

/** Storage path: `{owner_id}/{meeting_id}/{source}-{NNNN}.webm`. */
export function audioPartPath(
  ownerId: string,
  meetingId: string,
  source: 'mic' | 'tab',
  part: number,
): string {
  return `${ownerId}/${meetingId}/${audioPartName(source, part)}`;
}
