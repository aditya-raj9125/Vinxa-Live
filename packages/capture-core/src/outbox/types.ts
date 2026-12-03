import type { SegmentInput } from '@vinxa/shared';

export interface OutboxRecord {
  /** `${meeting_id}:${source}:${pass}:${seq}` — the idempotency key. */
  key: string;
  segment: SegmentInput;
  attempts: number;
  nextAttemptAt: number;
}

export function outboxKey(segment: SegmentInput): string {
  return `${segment.meeting_id}:${segment.source}:${segment.pass}:${segment.seq}`;
}

export interface OutboxStorage {
  get(key: string): Promise<OutboxRecord | undefined>;
  put(record: OutboxRecord): Promise<void>;
  getAll(): Promise<OutboxRecord[]>;
  delete(key: string): Promise<void>;
  count(): Promise<number>;
  clear(): Promise<void>;
}

/** The persistence boundary the Outbox retries against (Supabase upsert in web). */
export interface OutboxSink {
  persist(segments: SegmentInput[]): Promise<void>;
}
