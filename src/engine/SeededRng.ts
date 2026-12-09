/**
 * Deterministic Mulberry32 PRNG for reproducible procedural rooms,
 * enemy spawns, and upgrade drafts from human-readable seeds.
 */
export function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

let entropyCounter = 0;

export function generateSeedCode(rng?: SeededRng): string {
  const source = rng ?? SeededRng.fromEntropy();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[Math.floor(source.next() * alphabet.length)];
  }
  return out;
}

export class SeededRng {
  private state: number;

  public static fromEntropy(): SeededRng {
    entropyCounter = (entropyCounter + 1) >>> 0;
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      return new SeededRng((buf[0] ^ Math.imul(entropyCounter, 0x9e3779b9)) >>> 0);
    }
    return new SeededRng((Date.now() ^ Math.imul(entropyCounter, 0x9e3779b9)) >>> 0);
  }

  constructor(seed: string | number) {
    this.state = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
    if (this.state === 0) {
      this.state = 0x9e3779b9;
    }
  }

  public getState(): number {
    return this.state;
  }

  public setState(state: number): void {
    this.state = state >>> 0;
  }

  /** Returns a float in [0, 1). */
  public next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  public int(min: number, maxInclusive: number): number {
    return Math.floor(this.range(min, maxInclusive + 1));
  }

  public chance(probability: number): boolean {
    return this.next() < probability;
  }

  public pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }

  public shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  /** Derives an independent deterministic sub-stream without mutating parent order. */
  public fork(salt: string | number): SeededRng {
    const saltHash = typeof salt === 'number' ? salt >>> 0 : hashSeed(salt);
    return new SeededRng((this.state ^ Math.imul(saltHash, 0x85ebca6b)) >>> 0);
  }
}
