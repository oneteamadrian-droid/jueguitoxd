/** Numbers of the GPU spike: summary of a path and the rule, fixed before measuring, that turns them into a decision. */
export interface Sample {
  /** Script time of the frame. */
  readonly cpuMs: number;
  /** Until the GPU has finished it. */
  readonly totalMs: number;
  readonly draws: number;
  readonly uploadBytes: number;
}

export interface Summary { readonly cpu: number; readonly total: number; readonly p95: number; readonly draws: number; readonly uploadMb: number }

function percentile(values: readonly number[], share: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
}

export function summarize(samples: readonly Sample[]): Summary {
  const totals = samples.map((s) => s.totalMs);
  return {
    cpu: percentile(samples.map((s) => s.cpuMs), 0.5),
    total: percentile(totals, 0.5),
    p95: percentile(totals, 0.95),
    draws: percentile(samples.map((s) => s.draws), 0.5),
    // The mean, not the median: a picture uploaded now and then has to show up.
    uploadMb: samples.reduce((sum, s) => sum + s.uploadBytes, 0) / Math.max(1, samples.length) / (1024 * 1024),
  };
}

export type Verdict = 'migrar' | 'no_migrar' | 'dudoso' | 'no_fiable';

/** Below the first saving a migration does not pay for its risk; from the second on it buys room for new effects. */
export const SAVING_MS = { notWorth: 1.5, worth: 3 } as const;
/** Share of rounds that have to agree on who is faster. */
const AGREEMENT = 0.8;
/** The normal fight draws less than the loaded one: if it takes longer than this, the clock of the GPU was moving. */
const MAX_INVERSION = 1.1;

export interface Saving { readonly median: number; readonly low: number; readonly high: number; readonly agreement: number }

/** `canvas[i]` and `gpu[i]` are the medians of the same round, taken one right after the other. */
export function pairedSaving(canvas: readonly number[], gpu: readonly number[]): Saving {
  const savings = canvas.map((ms, i) => ms - gpu[i]);
  const median = percentile(savings, 0.5);
  return {
    median,
    low: percentile(savings, 0.1),
    high: percentile(savings, 0.9),
    agreement: savings.filter((ms) => Math.sign(ms) === Math.sign(median)).length / Math.max(1, savings.length),
  };
}

/** True when the lighter fight did not take clearly longer than the loaded one on any path. */
export function loadsMakeSense(normal: readonly number[], loaded: readonly number[]): boolean {
  return normal.every((ms, i) => ms <= loaded[i] * MAX_INVERSION);
}

export function decide(saving: Saving, consistent: boolean): Verdict {
  if (!consistent || !Number.isFinite(saving.median)) return 'no_fiable';
  if (saving.median < SAVING_MS.notWorth) return 'no_migrar';
  if (saving.agreement < AGREEMENT) return 'no_fiable';
  return saving.median >= SAVING_MS.worth ? 'migrar' : 'dudoso';
}
