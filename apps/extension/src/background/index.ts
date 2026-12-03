import { createLogger } from '@vinxa/shared';
import { createExternalMessageHandler, signOut } from './auth';
import {
  handleCapturedTabEnded,
  handleOffscreenBroadcast,
  handleUiCommand,
} from './recorder';
import { rehydrateStateOnWake } from './state';
import { OffToBgSchema, UiToBgSchema, safeHandler } from '../shared/messages';

const log = createLogger('ext:bg');

void rehydrateStateOnWake();

chrome.runtime.onInstalled.addListener(() => {
  void rehydrateStateOnWake();
});

chrome.runtime.onStartup.addListener(() => {
  void rehydrateStateOnWake();
});

chrome.runtime.onMessageExternal.addListener(createExternalMessageHandler());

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
  return await handleUiCommand(msg, targetTab);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const offParsed = OffToBgSchema.safeParse(message);
  if (offParsed.success) {
    handleOffscreenBroadcast(offParsed.data)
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
