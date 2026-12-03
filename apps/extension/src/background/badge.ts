import type { RecorderState } from '@vinxa/shared';

export interface BadgeSpec {
  text: string;
  color: string;
  recordingIcon: boolean;
  title: string;
}

export function getBadgeSpec(state: RecorderState, hasError: boolean): BadgeSpec {
  if (state.phase === 'recording') {
    return {
      text: 'REC',
      color: '#ef4444',
      recordingIcon: true,
      title: 'Vinxa Live is recording this tab and your microphone.',
    };
  }
  if (state.phase === 'paused') {
    return {
      text: 'II',
      color: '#f59e0b',
      recordingIcon: true,
      title: 'Vinxa Live is paused.',
    };
  }
  if (state.phase === 'error' || hasError) {
    return {
      text: '!',
      color: '#ef4444',
      recordingIcon: false,
      title: 'Vinxa Live — attention needed.',
    };
  }
  if (state.unsynced > 0) {
    return {
      text: String(Math.min(99, state.unsynced)),
      color: '#f59e0b',
      recordingIcon: false,
      title: `Vinxa Live — ${state.unsynced} unsynced segments`,
    };
  }
  return {
    text: '',
    color: '#6366f1',
    recordingIcon: false,
    title: 'Vinxa Live',
  };
}

export async function applyBadge(state: RecorderState, hasError: boolean): Promise<void> {
  const spec = getBadgeSpec(state, hasError);
  const prefix = spec.recordingIcon ? 'rec-' : '';
  await Promise.all([
    chrome.action.setBadgeText({ text: spec.text }),
    chrome.action.setBadgeBackgroundColor({ color: spec.color }),
    chrome.action.setTitle({ title: spec.title }),
    chrome.action.setIcon({
      path: {
        16: `icons/${prefix}16.png`,
        32: `icons/${prefix}32.png`,
        48: `icons/${prefix}48.png`,
        128: `icons/${prefix}128.png`,
      },
    }),
  ]);
}
