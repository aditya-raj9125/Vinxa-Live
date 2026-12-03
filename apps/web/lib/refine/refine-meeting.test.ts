import { describe, expect, it, vi } from 'vitest';
import { buildRefinedSegments, runRefinementJob } from './refine-meeting';
import type { PrerecordedWord } from './deepgram-prerecorded';

describe('buildRefinedSegments', () => {
  it('keeps word offsets, suppresses speaker echo, and enforces the 30% word guard', () => {
    const tabWords: PrerecordedWord[] = [
      { w: 'We', s: 1000, e: 1200, c: 0.95, diarIndex: 0 },
      { w: 'will', s: 1200, e: 1400, c: 0.95, diarIndex: 0 },
      { w: 'launch', s: 1400, e: 1600, c: 0.95, diarIndex: 0 },
      { w: 'on', s: 1600, e: 1700, c: 0.95, diarIndex: 0 },
      { w: 'Friday.', s: 1700, e: 2000, c: 0.95, diarIndex: 0 },
    ];
    const micEcho: PrerecordedWord[] = [
      { w: 'We', s: 1050, e: 1250, c: 0.9, diarIndex: 0 },
      { w: 'will', s: 1250, e: 1450, c: 0.9, diarIndex: 0 },
      { w: 'launch', s: 1450, e: 1650, c: 0.9, diarIndex: 0 },
      { w: 'on', s: 1650, e: 1750, c: 0.9, diarIndex: 0 },
      { w: 'Friday.', s: 1750, e: 2050, c: 0.9, diarIndex: 0 },
    ];

    const res = buildRefinedSegments({
      micWords: micEcho,
      tabWords,
      liveWordCount: 5,
      roomMode: false,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.tab).toHaveLength(1);
      expect(res.mic).toHaveLength(0);
    }

    const tooFew = buildRefinedSegments({
      micWords: [],
      tabWords: [{ w: 'Hi', s: 0, e: 200, c: 0.9, diarIndex: 0 }],
      liveWordCount: 20,
      roomMode: false,
    });
    expect(tooFew).toMatchObject({ ok: false, reason: 'INSUFFICIENT_WORDS' });
  });
});

describe('runRefinementJob idempotency', () => {
  it('returns existing refined count without calling Deepgram if already succeeded', async () => {
    const transcribePart = vi.fn();
    const userClient = {
      from: (table: string) => {
        if (table === 'meetings') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: { id: 'm1', owner_id: 'u1', language: 'en-IN', room_mode: false },
                    error: null,
                  }),
              }),
            }),
          };
        }
        if (table === 'jobs') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: () =>
                    Promise.resolve({ data: { id: 'j1', status: 'done', attempts: 1 }, error: null }),
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              eq: () => Promise.resolve({ count: 12, error: null }),
            }),
          }),
        };
      },
    };

    const res = await runRefinementJob({
      meetingId: 'm1',
      userClient: userClient as never,
      serviceClient: {} as never,
      transcribePart,
    });

    expect(res).toEqual({ status: 'succeeded', segmentCount: 12 });
    expect(transcribePart).not.toHaveBeenCalled();
  });
});
