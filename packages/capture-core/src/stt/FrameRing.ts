export interface SttFrame {
  /** Number of 16 kHz samples emitted before this frame (master clock). */
  sampleIndex: number;
  /** Absolute end of this frame on the recording timeline. */
  endMs: number;
  pcm: Int16Array;
}

/** Ring buffer of recent frames so a reconnect can resend un-acknowledged audio. */
export class FrameRing {
  private frames: SttFrame[] = [];

  public constructor(private readonly capacity = 200) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new Error('FrameRing capacity must be a positive integer');
    }
  }

  public push(frame: SttFrame): void {
    this.frames.push(frame);
    while (this.frames.length > this.capacity) this.frames.shift();
  }

  /** Frames whose end time is at or before this point are no longer needed. */
  public ack(endMs: number): void {
    this.frames = this.frames.filter((frame) => frame.endMs > endMs);
  }

  public unacked(): SttFrame[] {
    return [...this.frames];
  }

  public size(): number {
    return this.frames.length;
  }

  public clear(): void {
    this.frames = [];
  }
}
