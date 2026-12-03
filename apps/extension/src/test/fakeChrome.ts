export function installFakeChrome() {
  const localStore = new Map<string, unknown>();
  const sessionStore = new Map<string, unknown>();
  let contexts: chrome.runtime.ExtensionContext[] = [];
  const sentMessages: unknown[] = [];

  const fakeChrome = {
    runtime: {
      lastError: undefined as chrome.runtime.LastError | undefined,
      ContextType: {
        OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT',
      },
      getContexts: () => Promise.resolve(contexts),
      sendMessage: (msg: unknown) => {
        sentMessages.push(msg);
        return Promise.resolve({ ok: true });
      },
      getURL: (path: string) => `chrome-extension://test-ext-id/${path}`,
    },
    storage: {
      local: {
        get: (key: string) => Promise.resolve({ [key]: localStore.get(key) }),
        set: (items: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(items)) {
            localStore.set(k, v);
          }
          return Promise.resolve();
        },
        remove: (key: string) => {
          localStore.delete(key);
          return Promise.resolve();
        },
      },
      session: {
        get: (key: string) => Promise.resolve({ [key]: sessionStore.get(key) }),
        set: (items: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(items)) {
            sessionStore.set(k, v);
          }
          return Promise.resolve();
        },
      },
    },
  };

  Object.defineProperty(globalThis, 'chrome', {
    value: fakeChrome,
    writable: true,
    configurable: true,
  });

  return {
    localStore,
    sessionStore,
    sentMessages,
    setContexts(next: chrome.runtime.ExtensionContext[]) {
      contexts = next;
    },
  };
}
