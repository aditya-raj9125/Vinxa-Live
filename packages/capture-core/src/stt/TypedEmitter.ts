type Listener<P> = (payload: P) => void;

/**
 * Minimal typed event emitter. Listener exceptions are swallowed so a UI
 * callback can never break the transcription pipeline.
 */
export class TypedEmitter<Events extends object> {
  private readonly listeners = new Map<string, Set<(payload: never) => void>>();

  public on<K extends keyof Events>(event: K, callback: Listener<Events[K]>): () => void {
    const key = String(event);
    let set = this.listeners.get(key);
    if (set === undefined) {
      set = new Set();
      this.listeners.set(key, set);
    }

    const listener = callback as (payload: never) => void;
    set.add(listener);

    return () => {
      set.delete(listener);
    };
  }

  protected emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const set = this.listeners.get(String(event));
    if (set === undefined) return;

    for (const callback of set) {
      try {
        (callback as Listener<Events[K]>)(payload);
      } catch {
        // Listener failures are isolated; the pipeline keeps running.
      }
    }
  }

  protected removeAllListeners(): void {
    this.listeners.clear();
  }
}
