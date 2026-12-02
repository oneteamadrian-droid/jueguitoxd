/** Persistent player profile (stored in this browser only): records, totals and daily-challenge bests. */
export interface Profile {
  runs: number;
  coopRuns: number;
  bestStage: number;
  bestRoom: number;
  kills: number;
  playSeconds: number;
  /** Best score per daily-challenge date (YYYY-MM-DD). Only the last 30 days are kept. */
  daily: Record<string, number>;
}

export interface RunResult {
  stage: number;
  roomInStage: number;
  kills: number;
  seconds: number;
  coop: boolean;
  score: number;
  /** Date key if this run used that day's challenge seed. */
  dailyKey: string | null;
}

const KEY = 'jueguitoxd.profile.v1';

export function emptyProfile(): Profile {
  return { runs: 0, coopRuns: 0, bestStage: 0, bestRoom: 0, kills: 0, playSeconds: 0, daily: {} };
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Accepts anything (corrupted or hand-edited storage) and always returns a valid profile. */
export function sanitizeProfile(raw: unknown): Profile {
  const base = emptyProfile();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const daily: Record<string, number> = {};
  if (r.daily && typeof r.daily === 'object') {
    for (const [k, v] of Object.entries(r.daily as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) daily[k] = num(v);
    }
  }
  return {
    runs: num(r.runs),
    coopRuns: num(r.coopRuns),
    bestStage: num(r.bestStage),
    bestRoom: num(r.bestRoom),
    kills: num(r.kills),
    playSeconds: num(r.playSeconds),
    daily,
  };
}

export function loadProfile(): Profile {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? sanitizeProfile(JSON.parse(raw)) : emptyProfile();
  } catch {
    return emptyProfile();
  }
}

export function saveProfile(p: Profile): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked: progress simply is not remembered */
  }
}

/** Pure: returns the updated profile plus which records were just broken. */
export function applyRun(prev: Profile, run: RunResult): { profile: Profile; records: string[] } {
  const records: string[] = [];
  const next: Profile = { ...prev, daily: { ...prev.daily } };
  next.runs += 1;
  if (run.coop) next.coopRuns += 1;
  next.kills += Math.max(0, Math.floor(run.kills));
  next.playSeconds += Math.max(0, Math.floor(run.seconds));
  const stageScore = run.stage * 100 + run.roomInStage;
  if (stageScore > next.bestStage * 100 + next.bestRoom) {
    if (run.stage > next.bestStage) records.push(`Nueva mejor etapa: ${run.stage}`);
    next.bestStage = run.stage;
    next.bestRoom = run.roomInStage;
  }
  if (run.dailyKey) {
    const old = next.daily[run.dailyKey] ?? 0;
    if (run.score > old) {
      next.daily[run.dailyKey] = Math.floor(run.score);
      records.push('Nuevo mejor puntaje del reto diario');
    }
    const keys = Object.keys(next.daily).sort().slice(-30);
    next.daily = Object.fromEntries(keys.map((k) => [k, next.daily[k]]));
  }
  return { profile: next, records };
}

export function dailyKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Same 6-character seed for everybody on the same calendar day (FNV-1a hash of the date). */
export function dailySeed(date: Date = new Date()): string {
  let h = 0x811c9dc5;
  const text = `jueguitoxd-daily-${dailyKey(date)}`;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

export function formatPlayTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
