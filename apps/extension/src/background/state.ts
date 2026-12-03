import { createLogger } from '@vinxa/shared';
import type { RecorderState } from '../shared/messages';

const log = createLogger('ext:state');
const SESSION_KEY = 'vinxa_recorder_state';

export interface PreviewLine {
  speaker: string;
  text: string;
  partial: boolean;
}

export interface PersistedSessionState {
  recorder: RecorderState;
  activeTabId: number | null;
  levels: { mic: number; tab: number };
  previewLines: PreviewLine[];
  lastError: { code: string; message: string; retryable: boolean } | null;
}

export function createIdleRecorderState(): RecorderState {
  return {
    phase: 'idle',
    elapsedMs: 0,
    stt: {
      mic: { state: 'idle', retries: 0 },
      tab: { state: 'idle', retries: 0 },
    },
    unsynced: 0,
  };
}

export function createInitialSessionState(): PersistedSessionState {
  return {
    recorder: createIdleRecorderState(),
    activeTabId: null,
    levels: { mic: 0, tab: 0 },
    previewLines: [],
    lastError: null,
  };
}

let inMemoryState: PersistedSessionState | null = null;

export async function loadSessionState(): Promise<PersistedSessionState> {
  if (inMemoryState) return inMemoryState;
  try {
    const data = await chrome.storage.session.get(SESSION_KEY);
    const stored = data[SESSION_KEY] as PersistedSessionState | undefined;
    inMemoryState = stored ?? createInitialSessionState();
  } catch (err) {
    log.warn('failed to read chrome.storage.session', {
      err: err instanceof Error ? err.message : String(err),
    });
    inMemoryState = createInitialSessionState();
  }
  return inMemoryState;
}

export async function saveSessionState(next: PersistedSessionState): Promise<void> {
  inMemoryState = next;
  try {
    await chrome.storage.session.set({ [SESSION_KEY]: next });
  } catch (err) {
    log.warn('failed to write chrome.storage.session', {
      err: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function updateSessionState(
  updater: (prev: PersistedSessionState) => PersistedSessionState,
): Promise<PersistedSessionState> {
  const prev = await loadSessionState();
  const next = updater(prev);
  await saveSessionState(next);
  return next;
}

export function resetInMemoryStateForTest(): void {
  inMemoryState = null;
}

/**
 * Rehydrates state on service worker wake. If an offscreen document is alive,
 * pings it to resync live state; otherwise resets any stale active phase to idle.
 */
export async function rehydrateStateOnWake(): Promise<PersistedSessionState> {
  const state = await loadSessionState();
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });

  if (contexts.length > 0) {
    try {
      await chrome.runtime.sendMessage({ target: 'offscreen', t: 'PING' });
    } catch (err) {
      log.warn('offscreen PING on wake failed', {
        err: err instanceof Error ? err.message : String(err),
      });
    }
    return state;
  }

  const activePhases = new Set(['starting', 'recording', 'paused', 'stopping']);
  if (activePhases.has(state.recorder.phase)) {
    const reset: PersistedSessionState = {
      ...state,
      recorder: createIdleRecorderState(),
      activeTabId: null,
      levels: { mic: 0, tab: 0 },
    };
    await saveSessionState(reset);
    return reset;
  }

  return state;
}
