import type { SegmentInput } from '@vinxa/shared';
import { backoffDelayMs } from '../stt/backoff';
import { type OutboxRecord, type OutboxSink, type OutboxStorage, outboxKey } from './types';

export interface OutboxOptions {
  now?: () => number;
}

export interface FlushResult {
  sent: number;
  failed: number;
}

/**
 * Offline-first queue for transcript segments. Records are deduped by the
 * database's idempotency key, retried with jittered backoff, and deleted only
 * after the sink confirms persistence.
 */
export class Outbox {
  public constructor(
    private readonly storage: OutboxStorage,
    private readonly sink: OutboxSink,
    private readonly options: OutboxOptions = {},
  ) {}

  /** Queue a segment. A repeated (meeting, source, pass, seq) is a no-op. */
  public async enqueue(segment: SegmentInput): Promise<void> {
    const key = outboxKey(segment);
    const existing = await this.storage.get(key);
    if (existing !== undefined) return;

    const record: OutboxRecord = {
      key,
      segment,
      attempts: 0,
      nextAttemptAt: this.now(),
    };
    await this.storage.put(record);
  }

  public size(): Promise<number> {
    return this.storage.count();
  }

  /** Attempt all due records. Failures stay queued with a future retry time. */
  public async flush(): Promise<FlushResult> {
    const now = this.now();
    const all = await this.storage.getAll();
    const due = all.filter((record) => record.nextAttemptAt <= now);
    if (due.length === 0) return { sent: 0, failed: 0 };

    try {
      await this.sink.persist(due.map((record) => record.segment));
      for (const record of due) {
        await this.storage.delete(record.key);
      }
      return { sent: due.length, failed: 0 };
    } catch {
      for (const record of due) {
        const attempts = record.attempts + 1;
        await this.storage.put({
          ...record,
          attempts,
          nextAttemptAt: now + backoffDelayMs(attempts - 1),
        });
      }
      return { sent: 0, failed: due.length };
    }
  }

  /** Flush repeatedly (used on stop); returns early once nothing is failing. */
  public async drain(maxRounds = 5): Promise<void> {
    for (let round = 0; round < maxRounds; round += 1) {
      const result = await this.flush();
      if (result.failed === 0) return;
    }
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }
}
