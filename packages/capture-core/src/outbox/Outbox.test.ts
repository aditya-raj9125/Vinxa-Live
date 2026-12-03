import { describe, expect, it, vi } from 'vitest';
import type { SegmentInput } from '@vinxa/shared';
import { Outbox } from './Outbox';
import { MemoryOutboxStorage } from './storage';
import type { OutboxSink } from './types';

const MEETING_ID = '11111111-1111-4111-8111-111111111111';
const SPEAKER_ID = '22222222-2222-4222-8222-222222222222';

function segment(seq: number): SegmentInput {
  return {
    meeting_id: MEETING_ID,
    speaker_id: SPEAKER_ID,
    source: 'mic',
    pass: 'live',
    seq,
    start_ms: seq * 1000,
    end_ms: seq * 1000 + 900,
    text: `segment ${seq}`,
    confidence: 0.9,
    words: [],
  };
}

function makeSink(): { sink: OutboxSink; persist: ReturnType<typeof vi.fn> } {
  const persist = vi.fn(() => Promise.resolve());
  return { sink: { persist }, persist };
}

describe('Outbox', () => {
  it('dedupes by (meeting, source, pass, seq)', async () => {
    const outbox = new Outbox(new MemoryOutboxStorage(), makeSink().sink);
    await outbox.enqueue(segment(0));
    await outbox.enqueue(segment(0));
    expect(await outbox.size()).toBe(1);
  });

  it('flushes due records and deletes them after acknowledgement', async () => {
    const storage = new MemoryOutboxStorage();
    const { sink, persist } = makeSink();
    const outbox = new Outbox(storage, sink, { now: () => 1000 });

    await outbox.enqueue(segment(0));
    await outbox.enqueue(segment(1));
    const result = await outbox.flush();

    expect(result).toEqual({ sent: 2, failed: 0 });
    expect(persist).toHaveBeenCalledTimes(1);
    expect(await outbox.size()).toBe(0);
  });

  it('keeps failed records with attempts and a future retry time', async () => {
    const storage = new MemoryOutboxStorage();
    const { sink, persist } = makeSink();
    persist.mockRejectedValueOnce(new Error('offline'));

    let now = 1000;
    const outbox = new Outbox(storage, sink, { now: () => now });

    await outbox.enqueue(segment(0));
    const failed = await outbox.flush();
    expect(failed).toEqual({ sent: 0, failed: 1 });

    const [record] = await storage.getAll();
    expect(record?.attempts).toBe(1);
    expect(record?.nextAttemptAt).toBeGreaterThanOrEqual(1250);

    expect(await outbox.flush()).toEqual({ sent: 0, failed: 0 });

    now += 10_000;
    expect(await outbox.flush()).toEqual({ sent: 1, failed: 0 });
    expect(await outbox.size()).toBe(0);
  });

  it('drain retries until a flush succeeds', async () => {
    const { sink, persist } = makeSink();
    persist
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);

    let now = 1000;
    const outbox = new Outbox(new MemoryOutboxStorage(), sink, {
      now: () => {
        now += 10_000;
        return now;
      },
    });

    await outbox.enqueue(segment(0));
    await outbox.drain(3);
    expect(await outbox.size()).toBe(0);
  });
});
