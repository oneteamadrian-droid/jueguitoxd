export interface Poolable {
  active: boolean;
}

export type ObjectPoolOverflowPolicy = 'grow' | 'recycle-oldest' | 'drop';
export type ObjectPoolExhaustedFallback = 'recycle-oldest' | 'drop';

export interface ObjectPoolOptions<T extends Poolable = Poolable> {
  /**
   * Explicit saturation behavior when every pre-allocated slot is active.
   * Defaults to `'drop'` so pools never silently steal an active item.
   */
  overflowPolicy?: ObjectPoolOverflowPolicy;
  /**
   * Hard upper bound for controlled growth when `overflowPolicy === 'grow'`.
   * Defaults to `2 * initialCapacity` for `'grow'` pools and `initialCapacity` otherwise.
   */
  maxCapacity?: number;
  /**
   * Deterministic fallback once a `'grow'` pool reaches `maxCapacity`.
   * Defaults to `'drop'`.
   */
  exhaustedFallback?: ObjectPoolExhaustedFallback;
  /**
   * Optional deterministic priority scorer used when recycling an active slot.
   * Lower scores are recycled first; ties break deterministically by ring cursor order.
   */
  recyclePriority?: (item: T) => number;
}

/**
 * Pre-allocated object pool with explicit, observable overflow policies to eliminate
 * per-frame GC churn while protecting critical active gameplay entities.
 */
export class ObjectPool<T extends Poolable> {
  private readonly items: T[];
  private readonly factory: () => T;
  private readonly _overflowPolicy: ObjectPoolOverflowPolicy;
  private readonly _exhaustedFallback: ObjectPoolExhaustedFallback;
  private readonly _maxCapacity: number;
  private readonly recyclePriority?: (item: T) => number;
  private cursor = 0;
  private _activeCount = 0;
  private _peakActive = 0;
  private _overflowCount = 0;

  constructor(capacity: number, factory: () => T, options?: ObjectPoolOptions<T>) {
    const initialCapacity = Math.max(0, Math.floor(capacity));
    this.factory = factory;
    this._overflowPolicy = options?.overflowPolicy ?? 'drop';
    this._exhaustedFallback = options?.exhaustedFallback ?? 'drop';
    this.recyclePriority = options?.recyclePriority;

    if (this._overflowPolicy === 'grow') {
      const requestedMax = options?.maxCapacity;
      const defaultMax = initialCapacity > 0 ? initialCapacity * 2 : 0;
      this._maxCapacity =
        requestedMax !== undefined && Number.isFinite(requestedMax)
          ? Math.max(initialCapacity, Math.floor(requestedMax))
          : defaultMax;
    } else {
      this._maxCapacity = initialCapacity;
    }

    this.items = new Array<T>(initialCapacity);
    for (let i = 0; i < initialCapacity; i++) {
      const item = factory();
      item.active = false;
      this.items[i] = item;
    }
  }

  public get capacity(): number {
    return this.items.length;
  }

  public get maxCapacity(): number {
    return this._maxCapacity;
  }

  public get overflowPolicy(): ObjectPoolOverflowPolicy {
    return this._overflowPolicy;
  }

  public get overflowCount(): number {
    return this._overflowCount;
  }

  public get peakActive(): number {
    return this._peakActive;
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
   * Acquires an inactive slot, or applies the configured overflow policy:
   * - `'grow'`: expands deterministically up to `maxCapacity` without stealing active items,
   *   then records saturation and applies `exhaustedFallback`.
   * - `'recycle-oldest'`: records saturation and recycles the lowest-priority / oldest slot.
   * - `'drop'`: records saturation and returns `null` without disturbing active items.
   */
  public acquire(): T | null {
    const len = this.items.length;
    for (let offset = 0; offset < len; offset++) {
      const idx = (this.cursor + offset) % len;
      const candidate = this.items[idx];
      if (!candidate.active) {
        candidate.active = true;
        this.cursor = (idx + 1) % len;
        this._activeCount += 1;
        if (this._activeCount > this._peakActive) {
          this._peakActive = this._activeCount;
        }
        return candidate;
      }
    }

    // All existing slots are active; resync counter before growth or saturation handling.
    this._activeCount = len;
    if (this._activeCount > this._peakActive) {
      this._peakActive = this._activeCount;
    }

    if (this._overflowPolicy === 'grow' && len < this._maxCapacity) {
      const created = this.factory();
      created.active = true;
      this.items.push(created);
      this._activeCount += 1;
      if (this._activeCount > this._peakActive) {
        this._peakActive = this._activeCount;
      }
      return created;
    }

    this._overflowCount += 1;

    const fallback: ObjectPoolExhaustedFallback =
      this._overflowPolicy === 'grow' ? this._exhaustedFallback : this._overflowPolicy;
    if (fallback === 'drop' || len === 0) {
      return null;
    }

    return this.recycleSlot(len);
  }

  public release(item: T): void {
    if (!item.active) return;
    item.active = false;
    if (this._activeCount > 0) {
      this._activeCount -= 1;
    }
  }

  public clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
    this.cursor = 0;
    this._activeCount = 0;
  }

  public resetMetrics(): void {
    this._overflowCount = 0;
    this._peakActive = this.activeCount();
  }

  public forEachActive(callback: (item: T) => void): void {
    const len = this.items.length;
    for (let i = 0; i < len; i++) {
      const item = this.items[i];
      if (item.active) {
        callback(item);
      }
    }
  }

  private recycleSlot(len: number): T {
    let victimIdx = this.cursor % len;
    if (this.recyclePriority) {
      let bestScore = this.recyclePriority(this.items[victimIdx]);
      for (let offset = 1; offset < len; offset++) {
        const idx = (this.cursor + offset) % len;
        const score = this.recyclePriority(this.items[idx]);
        if (score < bestScore) {
          bestScore = score;
          victimIdx = idx;
        }
      }
    }
    const recycled = this.items[victimIdx];
    this.cursor = (victimIdx + 1) % len;
    recycled.active = true;
    return recycled;
  }
}
