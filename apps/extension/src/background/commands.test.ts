import { describe, expect, it } from 'vitest';
import { getBadgeSpec } from './badge';
import { isSupportedMeetingUrl, resolveCommandAction } from './commands';
import { createIdleRecorderState } from './state';

describe('badge state mapping', () => {
  it('maps recording, paused, error, unsynced, and idle states', () => {
    const base = createIdleRecorderState();
    expect(getBadgeSpec(base, false)).toMatchObject({ text: '', recordingIcon: false });

    expect(getBadgeSpec({ ...base, phase: 'recording' }, false)).toMatchObject({
      text: 'REC',
      color: '#ef4444',
      recordingIcon: true,
    });

    expect(getBadgeSpec({ ...base, phase: 'paused' }, false)).toMatchObject({
      text: 'II',
      color: '#f59e0b',
      recordingIcon: true,
    });

    expect(getBadgeSpec(base, true)).toMatchObject({
      text: '!',
      color: '#ef4444',
      recordingIcon: false,
    });

    expect(getBadgeSpec({ ...base, unsynced: 4 }, false)).toMatchObject({
      text: '4',
      color: '#f59e0b',
    });
  });
});

describe('command routing', () => {
  it('routes toggle-recording, toggle-pause, and mark-moment', () => {
    expect(resolveCommandAction('toggle-recording', 'idle')).toBe('inject_consent');
    expect(resolveCommandAction('toggle-recording', 'recording')).toBe('stop');
    expect(resolveCommandAction('toggle-pause', 'recording')).toBe('pause');
    expect(resolveCommandAction('toggle-pause', 'paused')).toBe('resume');
    expect(resolveCommandAction('toggle-pause', 'idle')).toBe('noop');
    expect(resolveCommandAction('mark-moment', 'recording')).toBe('mark');
    expect(resolveCommandAction('mark-moment', 'idle')).toBe('noop');
  });

  it('matches supported meeting hosts only', () => {
    expect(isSupportedMeetingUrl('https://meet.google.com/abc-defg-hij')).toBe(true);
    expect(isSupportedMeetingUrl('https://teams.microsoft.com/l/meetup')).toBe(true);
    expect(isSupportedMeetingUrl('https://us02web.zoom.us/wc/123')).toBe(true);
    expect(isSupportedMeetingUrl('https://example.com')).toBe(false);
  });
});
