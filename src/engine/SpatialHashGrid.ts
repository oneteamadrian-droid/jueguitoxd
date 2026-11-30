export interface SpatialEntry {
  id: number;
  x: number;
  y: number;
  radius: number;
}

/**
 * Uniform Spatial Hash Grid for O(1) broad-phase neighbor queries.
 * Reuses internal bucket arrays across frames to avoid GC churn.
 */
export class SpatialHashGrid<T extends SpatialEntry> {
  private readonly cellSize: number;
  private readonly buckets = new Map<number, T[]>();
  private readonly activeKeys: number[] = [];
  private readonly seenIds = new Set<number>();

  constructor(cellSize = 96) {
    this.cellSize = cellSize;
  }

  private hashCell(cx: number, cy: number): number {
    // Supports coordinates up to ±32767 cells without collision
    return ((cx + 32768) << 16) ^ (cy + 32768);
  }

  public clear(): void {
    for (let i = 0; i < this.activeKeys.length; i++) {
      const bucket = this.buckets.get(this.activeKeys[i]);
      if (bucket) bucket.length = 0;
    }
    this.activeKeys.length = 0;
  }

  public insert(item: T): void {
    const minX = Math.floor((item.x - item.radius) / this.cellSize);
    const maxX = Math.floor((item.x + item.radius) / this.cellSize);
    const minY = Math.floor((item.y - item.radius) / this.cellSize);
    const maxY = Math.floor((item.y + item.radius) / this.cellSize);

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const key = this.hashCell(cx, cy);
        let bucket = this.buckets.get(key);
        if (!bucket) {
          bucket = [];
          this.buckets.set(key, bucket);
        }
        if (bucket.length === 0) {
          this.activeKeys.push(key);
        }
        bucket.push(item);
      }
    }
  }

  public queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    this.seenIds.clear();

    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minY = Math.floor((y - radius) / this.cellSize);
    const maxY = Math.floor((y + radius) / this.cellSize);

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.buckets.get(this.hashCell(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!this.seenIds.has(item.id)) {
            this.seenIds.add(item.id);
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  public querySegment(x1: number, y1: number, x2: number, y2: number, padding: number, out: T[] = []): T[] {
    const minX = Math.min(x1, x2) - padding;
    const maxX = Math.max(x1, x2) + padding;
    const minY = Math.min(y1, y2) - padding;
    const maxY = Math.max(y1, y2) + padding;
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const radius = Math.max(maxX - minX, maxY - minY) * 0.5;
    return this.queryRadius(cx, cy, radius, out);
  }
}
