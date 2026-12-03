import { describe, expect, it, vi } from 'vitest';
import { formatMeetingMarkdown, renderMeetingPdf, slugifyTitle } from './export/format-meeting';
import { permanentlyDeleteMeeting } from './meetings/delete-meeting';
import { sanitizeSearchSnippet } from './search/sanitize-snippet';

describe('search snippet sanitizer', () => {
  it('allows <mark> tags and escapes any injected HTML', () => {
    const out = sanitizeSearchSnippet('We <mark>agreed</mark> <script>alert(1)</script> on Jan 15');
    expect(out).toBe('We <mark>agreed</mark> &lt;script&gt;alert(1)&lt;/script&gt; on Jan 15');
  });
});

describe('meeting export (md + pdf + slug)', () => {
  it('slugifies titles and formats Markdown & PDF', async () => {
    expect(slugifyTitle('Vinxa Beta Launch Sync!')).toBe('vinxa-beta-launch-sync');
    const model = {
      title: 'Vinxa Beta Launch',
      startedAt: '2026-12-04T10:00:00Z',
      overview: 'Aligned on Jan 15 launch.',
      keyPoints: ['Budget is ₹50,000'],
      decisions: [{ text: 'Launch Jan 15', rationale: null }],
      actionItems: [{ task: 'Finish landing page', ownerName: 'Arjun', dueText: 'Friday', done: false }],
      transcript: [{ startMs: 0, speaker: 'Priya', text: 'Let us launch on 15 January.' }],
    };
    const md = formatMeetingMarkdown(model);
    expect(md).toContain('# Vinxa Beta Launch');
    expect(md).toContain('- [ ] Finish landing page (Owner: Arjun, Due: Friday)');
    expect(md).toContain('[0:00] Priya: Let us launch on 15 January.');

    const pdf = await renderMeetingPdf(model);
    expect(pdf.subarray(0, 4).toString('ascii')).toBe('%PDF');
  });
});

describe('permanent deletion orchestration', () => {
  it('throws DELETE_STORAGE_FAILED (502) and leaves deleting status when storage count mismatches', async () => {
    const userClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: () => Promise.resolve({ data: { id: 'm1', owner_id: 'u1' }, error: null }),
          }),
        }),
        update: () => ({
          eq: () => Promise.resolve({ error: null }),
        }),
      }),
      rpc: vi.fn(),
    };

    const serviceClient = {
      storage: {
        from: () => ({
          list: () => Promise.resolve({ data: [{ name: 'mic-0001.webm' }, { name: 'tab-0001.webm' }], error: null }),
          remove: () => Promise.resolve({ data: [{ name: 'mic-0001.webm' }], error: null }),
        }),
      },
    };

    await expect(
      permanentlyDeleteMeeting({
        meetingId: 'm1',
        userClient: userClient as never,
        serviceClient: serviceClient as never,
      }),
    ).rejects.toMatchObject({ code: 'DELETE_STORAGE_FAILED', status: 502 });
    expect(userClient.rpc).not.toHaveBeenCalled();
  });

  it('removes storage objects, calls delete_meeting_rows, and returns receipt', async () => {
    let deleted = false;
    const userClient = {
      from: () => ({
        select: (_cols: string, opts?: { count?: string; head?: boolean }) => ({
          eq: () => {
            if (opts?.head) return Promise.resolve({ count: deleted ? 0 : 1, error: null });
            return {
              maybeSingle: () => Promise.resolve({ data: { id: 'm1', owner_id: 'u1' }, error: null }),
            };
          },
        }),
        update: () => ({
          eq: () => Promise.resolve({ error: null }),
        }),
      }),
      rpc: vi.fn(() => {
        deleted = true;
        return Promise.resolve({ data: { storage_objects_deleted: 1 }, error: null });
      }),
    };

    const serviceClient = {
      storage: {
        from: () => ({
          list: () => Promise.resolve({ data: deleted ? [] : [{ name: 'mic-0001.webm' }], error: null }),
          remove: () => Promise.resolve({ data: [{ name: 'mic-0001.webm' }], error: null }),
        }),
      },
    };

    const res = await permanentlyDeleteMeeting({
      meetingId: 'm1',
      userClient: userClient as never,
      serviceClient: serviceClient as never,
    });
    expect(res.receipt).toEqual({ storage_objects_deleted: 1 });
  });
});
