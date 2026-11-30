export interface Poolable {
  active: boolean;
}

/**
 * Fixed-capacity pre-allocated object pool to eliminate per-frame allocations
 * and GC pauses for projectiles, particles, and floating combat texts.
 */
export class ObjectPool<T extends Poolable> {
  private readonly items: T[];
  private cursor = 0;

  constructor(capacity: number, factory: () => T) {
    this.items = new Array<T>(capacity);
    for (let i = 0; i < capacity; i++) {
      const item = factory();
      item.active = false;
      this.items[i] = item;
    }
  }

  public get capacity(): number {
    return this.items.length;
  }

  public get raw(): readonly T[] {
    return this.items;
  }

  public activeCount(): number {
    let count = 0;
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].active) count += 1;
    }
    return count;
  }

  /**
   * Acquires an inactive slot, or recycles the oldest ring slot when full
   * so high-density combat bursts never throw or stall.
   */
  public acquire(): T {
    const len = this.items.length;
    for (let offset = 0; offset < len; offset++) {
      const idx = (this.cursor + offset) % len;
      if (!this.items[idx].active) {
        this.items[idx].active = true;
        this.cursor = (idx + 1) % len;
        return this.items[idx];
      }
    }
    const recycled = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % len;
    recycled.active = true;
    return recycled;
  }

  public release(item: T): void {
    item.active = false;
  }

  public clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
    this.cursor = 0;
  }

  public forEachActive(callback: (item: T) => void): void {
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.active) {
        callback(item);
      }
    }
  }
}
