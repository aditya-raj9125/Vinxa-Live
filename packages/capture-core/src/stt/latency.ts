interface CaptureSample {
  sampleIndex: number;
  wallMs: number;
}

function percentile(sorted: readonly number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const rank = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))] ?? null;
}

/**
 * Maps audio sample indices to wall-clock capture times (last 30 s) so final
 * results can be timed. p50/p95 are nearest-rank over recorded latencies.
 */
export class LatencyTracker {
  private capture: CaptureSample[] = [];
  private latencies: number[] = [];

  public constructor(private readonly windowMs = 30_000) {}

  public recordCapture(sampleIndex: number, wallMs: number): void {
    this.capture.push({ sampleIndex, wallMs });
    this.prune(wallMs);
  }

  /** Capture wall time for the latest frame at or before `sampleIndex`. */
  public captureTime(sampleIndex: number): number | null {
    let match: CaptureSample | null = null;
    for (const sample of this.capture) {
      if (sample.sampleIndex <= sampleIndex) {
        if (match === null || sample.sampleIndex > match.sampleIndex) match = sample;
      }
    }
    return match?.wallMs ?? null;
  }

  /** Record a final result and return its latency in ms (null when unknown). */
  public recordFinal(audioEndSampleIndex: number, nowWallMs: number): number | null {
    const capturedAt = this.captureTime(audioEndSampleIndex);
    if (capturedAt === null) return null;

    const latency = Math.max(0, nowWallMs - capturedAt);
    this.latencies.push(latency);
    return latency;
  }

  public p50(): number | null {
    return percentile(this.sorted(), 50);
  }

  public p95(): number | null {
    return percentile(this.sorted(), 95);
  }

  public sampleCount(): number {
    return this.latencies.length;
  }

  public reset(): void {
    this.capture = [];
    this.latencies = [];
  }

  private sorted(): number[] {
    return [...this.latencies].sort((a, b) => a - b);
  }

  private prune(nowWallMs: number): void {
    const cutoff = nowWallMs - this.windowMs;
    this.capture = this.capture.filter((sample) => sample.wallMs >= cutoff);
  }
}
