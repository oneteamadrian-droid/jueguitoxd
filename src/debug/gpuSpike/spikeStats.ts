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

export type Verdict = 'migrar' | 'no_migrar' | 'dudoso';

/** Below the first saving a migration does not pay for its risk; from the second on it buys room for new effects. */
export const SAVING_MS = { notWorth: 1.5, worth: 3 } as const;

/** Compares the same picture drawn on canvas and with sprites, in the loaded fight. */
export function decide(canvas: Pick<Summary, 'total' | 'p95'>, gpu: Pick<Summary, 'total' | 'p95'>): Verdict {
  const saving = canvas.total - gpu.total;
  if (!(saving >= SAVING_MS.notWorth)) return 'no_migrar';
  return saving >= SAVING_MS.worth && gpu.p95 < canvas.p95 ? 'migrar' : 'dudoso';
}
