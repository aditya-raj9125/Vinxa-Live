import { createLogger } from '@vinxa/shared';
import { createExternalMessageHandler, signOut } from './auth';
import { applyBadge } from './badge';
import { handleCommand, injectPillIfSupported } from './commands';
import {
  handleCapturedTabEnded,
  handleOffscreenBroadcast,
  handleUiCommand,
  pauseRecording,
  resumeRecording,
  stopRecording,
} from './recorder';
import { loadSessionState, rehydrateStateOnWake } from './state';
import { OffToBgSchema, UiToBgSchema, safeHandler } from '../shared/messages';

const log = createLogger('ext:bg');

async function syncBadgeFromState(): Promise<void> {
  const state = await loadSessionState();
  await applyBadge(state.recorder, state.lastError !== null).catch(() => {});
}

void rehydrateStateOnWake().then(() => syncBadgeFromState());

chrome.runtime.onInstalled.addListener(() => {
  void rehydrateStateOnWake().then(() => syncBadgeFromState());
});

chrome.runtime.onStartup.addListener(() => {
  void rehydrateStateOnWake().then(() => syncBadgeFromState());
});

chrome.runtime.onMessageExternal.addListener(
  createExternalMessageHandler(
    undefined,
    '0.1.0',
    async (cmd) => {
      if (cmd === 'STOP') await stopRecording();
      else if (cmd === 'PAUSE') await pauseRecording();
      else await resumeRecording();
    },
    async () => {
      const state = await loadSessionState();
      return {
        phase: state.recorder.phase,
        ...(state.recorder.meetingId ? { meetingId: state.recorder.meetingId } : {}),
      };
    },
  ),
);

chrome.commands.onCommand.addListener((command, tab) => {
  void handleCommand(command, tab);
});

const uiHandler = safeHandler(UiToBgSchema, async (msg, sender) => {
  if (msg.t === 'SIGN_OUT') {
    await signOut();
    return {};
  }
  let targetTab = sender.tab;
  if (!targetTab) {
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    targetTab = active;
  }
  const result = await handleUiCommand(msg, targetTab);
  if (msg.t === 'START') {
    await injectPillIfSupported(targetTab?.id ?? null, targetTab?.url);
  }
  await syncBadgeFromState();
  return result;
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const offParsed = OffToBgSchema.safeParse(message);
  if (offParsed.success) {
    handleOffscreenBroadcast(offParsed.data, syncBadgeFromState)
      .then(() => sendResponse({ ok: true }))
      .catch((err: unknown) => {
        log.warn('offscreen broadcast handling failed', {
          err: err instanceof Error ? err.message : String(err),
        });
        sendResponse({ ok: false });
      });
    return true;
  }

  return uiHandler(message, sender, sendResponse);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void handleCapturedTabEnded(tabId, 'closed');
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) {
    void handleCapturedTabEnded(tabId, 'navigated away');
  }
});
