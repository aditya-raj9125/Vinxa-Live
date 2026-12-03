import { createLogger, type RecorderState } from '@vinxa/shared';
import { markMoment, pauseRecording, resumeRecording, stopRecording } from './recorder';
import { loadSessionState } from './state';

const log = createLogger('ext:commands');

const SUPPORTED_MEETING_HOSTS = [
  'meet.google.com',
  'teams.microsoft.com',
  'teams.live.com',
  'zoom.us',
];

export function isSupportedMeetingUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return SUPPORTED_MEETING_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  } catch {
    return false;
  }
}

export async function injectPillIfSupported(tabId: number | null, url?: string): Promise<void> {
  if (tabId === null || !isSupportedMeetingUrl(url)) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content-pill.js'],
    });
  } catch (err) {
    log.warn('could not inject pill script', {
      err: err instanceof Error ? err.message : String(err),
    });
  }
}

export type CommandAction =
  | 'inject_consent'
  | 'stop'
  | 'pause'
  | 'resume'
  | 'mark'
  | 'noop';

export function resolveCommandAction(command: string, phase: RecorderState['phase']): CommandAction {
  if (command === 'toggle-recording') {
    if (phase === 'recording' || phase === 'paused' || phase === 'starting') {
      return 'stop';
    }
    return 'inject_consent';
  }
  if (command === 'toggle-pause') {
    if (phase === 'recording') return 'pause';
    if (phase === 'paused') return 'resume';
    return 'noop';
  }
  if (command === 'mark-moment') {
    if (phase === 'recording' || phase === 'paused') return 'mark';
    return 'noop';
  }
  return 'noop';
}

export async function handleCommand(command: string, tab?: chrome.tabs.Tab): Promise<CommandAction> {
  const state = await loadSessionState();
  const action = resolveCommandAction(command, state.recorder.phase);

  if (action === 'inject_consent' && tab?.id !== undefined) {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content-consent.js'],
    });
  } else if (action === 'stop') {
    await stopRecording();
  } else if (action === 'pause') {
    await pauseRecording();
  } else if (action === 'resume') {
    await resumeRecording();
  } else if (action === 'mark') {
    await markMoment();
  }

  return action;
}
