export type EventHandler<T> = (payload: T) => void;

/**
 * Typed publish/subscribe EventBus with recursion depth protection
 * so future roguelike relic/synergy triggers cannot create infinite loops.
 */
export class EventBus<Events extends Record<string, unknown>> {
  private readonly listeners = new Map<keyof Events, Set<EventHandler<unknown>>>();
  private readonly maxDepth: number;
  private currentDepth = 0;

  constructor(maxDepth = 3) {
    this.maxDepth = maxDepth;
  }

  public on<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as EventHandler<unknown>);
    return () => this.off(event, handler);
  }

  public off<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(handler as EventHandler<unknown>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  public emit<K extends keyof Events>(event: K, payload: Events[K]): boolean {
    if (this.currentDepth >= this.maxDepth) {
      return false;
    }
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return true;

    this.currentDepth += 1;
    try {
      for (const handler of set) {
        handler(payload);
      }
    } finally {
      this.currentDepth -= 1;
    }
    return true;
  }

  public clear(): void {
    this.listeners.clear();
    this.currentDepth = 0;
  }
}
