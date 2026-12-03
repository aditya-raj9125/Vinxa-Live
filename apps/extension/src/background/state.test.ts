import { beforeEach, describe, expect, it } from 'vitest';
import { installFakeChrome } from '../test/fakeChrome';
import {
  createInitialSessionState,
  rehydrateStateOnWake,
  resetInMemoryStateForTest,
  saveSessionState,
} from './state';

describe('background state rehydration', () => {
  beforeEach(() => {
    resetInMemoryStateForTest();
  });

  it('pings offscreen doc when context exists on wake', async () => {
    const fake = installFakeChrome();
    fake.setContexts([{ contextType: 'OFFSCREEN_DOCUMENT' } as chrome.runtime.ExtensionContext]);

    const initial = createInitialSessionState();
    initial.recorder.phase = 'recording';
    await saveSessionState(initial);

    const state = await rehydrateStateOnWake();
    expect(state.recorder.phase).toBe('recording');
    expect(fake.sentMessages).toContainEqual({ target: 'offscreen', t: 'PING' });
  });

  it('resets stale active phase to idle when offscreen doc is gone', async () => {
    const fake = installFakeChrome();
    fake.setContexts([]);

    const initial = createInitialSessionState();
    initial.recorder.phase = 'recording';
    initial.activeTabId = 42;
    await saveSessionState(initial);

    const state = await rehydrateStateOnWake();
    expect(state.recorder.phase).toBe('idle');
    expect(state.activeTabId).toBeNull();
  });
});
