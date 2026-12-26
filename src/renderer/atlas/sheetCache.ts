/** Least-recently-used cache limited by bytes. Memory first: one entry larger than the cap is not kept. */
export class SheetCache<V> {
  private readonly entries = new Map<string, { readonly value: V; readonly bytes: number }>();
  private total = 0;

  constructor(
    private readonly capBytes: number,
    private readonly release: (value: V) => void = () => undefined,
  ) {}

  public get bytes(): number { return this.total; }
  public get size(): number { return this.entries.size; }

  public get(key: string): V | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  public set(key: string, value: V, bytes: number): void {
    this.drop(key);
    this.entries.set(key, { value, bytes });
    this.total += bytes;
    for (const oldest of this.entries.keys()) {
      if (this.total <= this.capBytes) return;
      this.drop(oldest);
    }
  }

  public clear(): void {
    for (const key of [...this.entries.keys()]) this.drop(key);
  }

  private drop(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.total -= entry.bytes;
    this.release(entry.value);
  }
}
