/**
 * Lightweight cross-run memory stored inside `WorldSaveV2.narrativeMemory`.
 * Saves written before this field existed load with the defaults below.
 */
export type CopiedPlayerHabit =
  | 'flank_left'
  | 'flank_right'
  | 'dash_close'
  | 'long_kite'
  | 'melee_rush';

export const COPIED_PLAYER_HABITS: readonly CopiedPlayerHabit[] = [
  'flank_left',
  'flank_right',
  'dash_close',
  'long_kite',
  'melee_rush',
];

export function isCopiedPlayerHabit(raw: unknown): raw is CopiedPlayerHabit {
  return (
    raw === 'flank_left' ||
    raw === 'flank_right' ||
    raw === 'dash_close' ||
    raw === 'long_kite' ||
    raw === 'melee_rush'
  );
}

export interface NarrativeMemory {
  seenCommsIds: string[];
  /** `boss:<id>`, an enemy archetype id, or `hazard`. */
  lastDeathCause: string | null;
  /** 1..5, or 0 outside the campaign / before the first death. */
  lastDeathAct: number;
  /** Expeditions finished with the Act boss defeated. */
  runsCompleted: number;
  oathsTakenCount: number;
  highestRiftPressureSeen: number;
  savedAllies: string[];
  fallenAllies: string[];
  /** Allies that retired hurt. Each one keeps the bandage until it finishes a run without retiring again. */
  bandagedAllies: string[];
  /** Story facts (`StoryFactId`); write them through `recordStoryFact`. */
  facts: string[];
  /** Echoes whose name the player has learned. */
  knownNames: string[];
  /** Echoes laid to rest. */
  restedNames: string[];
  /** Expeditions started since Sergeant Reyes fell. */
  notebookOutings: number;
  /** How many pages of her notebook, from the first, have been read. */
  notebookPagesRead: number;
  /** Single rotating dominant combat habit copied by Levantados on death (replaces prior, never accumulates). */
  copiedHabit?: CopiedPlayerHabit | null;
}

export function createDefaultNarrativeMemory(): NarrativeMemory {
  return {
    seenCommsIds: [],
    lastDeathCause: null,
    lastDeathAct: 0,
    runsCompleted: 0,
    oathsTakenCount: 0,
    highestRiftPressureSeen: 0,
    savedAllies: [],
    fallenAllies: [],
    bandagedAllies: [],
    facts: [],
    knownNames: [],
    restedNames: [],
    notebookOutings: 0,
    notebookPagesRead: 0,
  };
}

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;

const stringList = (v: unknown): string[] =>
  Array.isArray(v)
    ? [...new Set(v.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))]
    : [];

export function sanitizeNarrativeMemory(raw: unknown): NarrativeMemory {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return createDefaultNarrativeMemory();
  const r = raw as Partial<Record<keyof NarrativeMemory, unknown>>;
  return {
    seenCommsIds: stringList(r.seenCommsIds),
    lastDeathCause: typeof r.lastDeathCause === 'string' && r.lastDeathCause.length > 0 ? r.lastDeathCause : null,
    lastDeathAct: count(r.lastDeathAct),
    runsCompleted: count(r.runsCompleted),
    oathsTakenCount: count(r.oathsTakenCount),
    highestRiftPressureSeen: count(r.highestRiftPressureSeen),
    savedAllies: stringList(r.savedAllies),
    fallenAllies: stringList(r.fallenAllies),
    bandagedAllies: stringList(r.bandagedAllies),
    facts: stringList(r.facts),
    knownNames: stringList(r.knownNames),
    restedNames: stringList(r.restedNames),
    notebookOutings: count(r.notebookOutings),
    notebookPagesRead: count(r.notebookPagesRead),
    ...(isCopiedPlayerHabit(r.copiedHabit) ? { copiedHabit: r.copiedHabit } : {}),
  };
}
