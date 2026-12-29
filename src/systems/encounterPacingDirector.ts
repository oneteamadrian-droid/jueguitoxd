/**
 * Act 1 Bastión Encounter Pacing Director (`encounterPacingDirector.ts`):
 * Five canonical encounter kinds (`docs/design/JUGABILIDAD.md`):
 *   - `acecho` (1–2, dark room, rare tension)
 *   - `duelo` (1–3, bright room, read/parry/punish)
 *   - `escuadra` (5–9, tactical ranks & roles)
 *   - `horda_media` (12–20, short rolling waves)
 *   - `marea` (30+, scripted ONCE at the Bastión surge, rolling waves)
 *
 * Enforced pacing invariants:
 *   1. Never two identical encounter kinds back-to-back.
 *   2. Never > 2 dark (`oscura`) sectors in a row.
 *   3. >= 1 quiet/story beat per 3 combat sectors (`combatSinceQuietBeat <= 3`).
 *   4. Simultaneous living enemies capped at `MAX_SIMULTANEOUS_REGION_ENEMIES` (rolling waves).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { FrontOwner } from '../core/save/bastionSaveTypes';
import type { RoomLightKind } from '../data/roomLight';
import { SeededRng } from '../engine/SeededRng';
import type { BastionSectorRole } from './frontStateSystem';

export type BastionEncounterKind = 'acecho' | 'duelo' | 'escuadra' | 'horda_media' | 'marea';

/**
 * Simultaneous living-enemy cap per active encounter wave.
 * Grounded in `docs/design/DIBUJO_GPU.md` / `docs/design/JUGABILIDAD.md`:
 * 35 simultaneous enemies costs 21.7 ms/frame vs the 16.6 ms 60 FPS frame budget.
 * Large encounters (`horda_media` 12–20, `marea` 30+) spawn in rolling waves under this cap.
 */
export const MAX_SIMULTANEOUS_REGION_ENEMIES = 14 as const;

/** Maximum consecutive dark (`oscura`) sectors permitted before forcing a lit sector. */
export const MAX_CONSECUTIVE_DARK_SECTORS = 2 as const;

/** Maximum consecutive combat sectors permitted before requiring a quiet/story beat. */
export const MAX_COMBAT_BETWEEN_QUIET_BEATS = 3 as const;

export interface EncounterKindSpec {
  readonly kind: BastionEncounterKind;
  readonly minTotal: number;
  readonly maxTotal: number;
  readonly defaultLight: RoomLightKind;
  readonly isDark: boolean;
  readonly scriptedOnce: boolean;
  readonly weight: number;
}

export const ENCOUNTER_KIND_SPECS: Readonly<Record<BastionEncounterKind, EncounterKindSpec>> = {
  acecho: {
    kind: 'acecho',
    minTotal: 1,
    maxTotal: 2,
    defaultLight: 'oscura',
    isDark: true,
    scriptedOnce: false,
    weight: 14,
  },
  duelo: {
    kind: 'duelo',
    minTotal: 1,
    maxTotal: 3,
    defaultLight: 'clara',
    isDark: false,
    scriptedOnce: false,
    weight: 26,
  },
  escuadra: {
    kind: 'escuadra',
    minTotal: 5,
    maxTotal: 9,
    defaultLight: 'penumbra',
    isDark: false,
    scriptedOnce: false,
    weight: 42,
  },
  horda_media: {
    kind: 'horda_media',
    minTotal: 12,
    maxTotal: 20,
    defaultLight: 'cambia',
    isDark: false,
    scriptedOnce: false,
    weight: 18,
  },
  marea: {
    kind: 'marea',
    minTotal: 30,
    maxTotal: 36,
    defaultLight: 'penumbra',
    isDark: false,
    scriptedOnce: true,
    weight: 0,
  },
};

const REGULAR_KINDS: readonly BastionEncounterKind[] = ['acecho', 'duelo', 'escuadra', 'horda_media'] as const;

export interface EncounterPacingState {
  lastEncounterKind: BastionEncounterKind | null;
  consecutiveDarkSectors: number;
  combatSinceQuietBeat: number;
  mareaSurgeUsed: boolean;
  beatsResolved: number;
}

export interface PacingBeatInput {
  readonly sectorId: string;
  readonly role: BastionSectorRole;
  readonly owner: FrontOwner;
  readonly isBastionSurge?: boolean;
  readonly isQuietOrStorySlot?: boolean;
  readonly preferredKind?: BastionEncounterKind;
  readonly playerCount?: number;
}

export interface EncounterWavePlan {
  readonly kind: BastionEncounterKind;
  readonly totalEnemies: number;
  readonly waveSizes: readonly number[];
  readonly maxSimultaneous: number;
  readonly reinforcementThreshold: number;
}

export interface PacingBeatDecision {
  readonly beatKind: 'combat' | 'quiet_story';
  readonly encounterKind: BastionEncounterKind | null;
  readonly lightKind: RoomLightKind;
  readonly isDark: boolean;
  readonly totalEnemies: number;
  readonly waveSizes: readonly number[];
  readonly wavePlan: EncounterWavePlan | null;
  readonly forcedQuietBreather: boolean;
}

export function createEncounterPacingState(): EncounterPacingState {
  return {
    lastEncounterKind: null,
    consecutiveDarkSectors: 0,
    combatSinceQuietBeat: 0,
    mareaSurgeUsed: false,
    beatsResolved: 0,
  };
}

/**
 * Splits `totalEnemies` into deterministic rolling waves so simultaneous living enemies never
 * exceed `maxSimultaneous` (default `MAX_SIMULTANEOUS_REGION_ENEMIES`).
 */
export function buildEncounterWavePlan(
  kind: BastionEncounterKind,
  totalEnemies: number,
  maxSimultaneous: number = MAX_SIMULTANEOUS_REGION_ENEMIES,
): EncounterWavePlan {
  const cap = Math.max(1, Math.floor(maxSimultaneous));
  const total = Math.max(1, Math.floor(totalEnemies));

  if (kind === 'acecho' || kind === 'duelo' || total <= cap && kind === 'escuadra') {
    const first = Math.min(total, cap);
    const waveSizes = first === total ? [total] : [first, total - first];
    return {
      kind,
      totalEnemies: total,
      waveSizes,
      maxSimultaneous: cap,
      reinforcementThreshold: Math.max(2, Math.floor(first * 0.4)),
    };
  }

  // `horda_media` (12–20) spawns in 2–3 short waves; `marea` (30+) spawns in 3–5 rolling waves.
  const desiredWaveCap =
    kind === 'horda_media'
      ? Math.min(cap, Math.max(5, Math.ceil(total / 2)))
      : Math.min(cap, Math.max(8, Math.min(10, cap)));

  const waveSizes: number[] = [];
  let remaining = total;
  while (remaining > 0) {
    const take = Math.min(remaining, desiredWaveCap, cap);
    waveSizes.push(take);
    remaining -= take;
  }

  return {
    kind,
    totalEnemies: total,
    waveSizes,
    maxSimultaneous: cap,
    reinforcementThreshold: Math.max(3, Math.floor(cap * 0.35)),
  };
}

function pickWeightedKind(
  eligible: readonly BastionEncounterKind[],
  owner: FrontOwner,
  rng: SeededRng,
): BastionEncounterKind {
  let totalWeight = 0;
  const weights = eligible.map((k) => {
    let w = ENCOUNTER_KIND_SPECS[k].weight;
    if (owner === 'grieta' && (k === 'horda_media' || k === 'acecho')) w += 10;
    if (owner === 'marea' && (k === 'escuadra' || k === 'duelo')) w += 8;
    if (owner === 'pacto' && (k === 'duelo' || k === 'acecho')) w += 6;
    totalWeight += w;
    return w;
  });
  let roll = rng.range(0, totalWeight);
  for (let i = 0; i < eligible.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return eligible[i];
  }
  return eligible[eligible.length - 1];
}

function resolveLightForCombat(
  kind: BastionEncounterKind,
  owner: FrontOwner,
  consecutiveDarkSectors: number,
  rng: SeededRng,
): { lightKind: RoomLightKind; isDark: boolean } {
  const spec = ENCOUNTER_KIND_SPECS[kind];
  if (spec.isDark && consecutiveDarkSectors < MAX_CONSECUTIVE_DARK_SECTORS) {
    return { lightKind: 'oscura', isDark: true };
  }
  if (kind === 'duelo') return { lightKind: 'clara', isDark: false };
  if (kind === 'horda_media') return { lightKind: rng.chance(0.55) ? 'cambia' : 'penumbra', isDark: false };
  if (kind === 'marea') return { lightKind: 'penumbra', isDark: false };
  if (owner === 'grieta' && consecutiveDarkSectors < MAX_CONSECUTIVE_DARK_SECTORS && rng.chance(0.25)) {
    return { lightKind: 'oscura', isDark: true };
  }
  return { lightKind: rng.chance(0.4) ? 'clara' : 'penumbra', isDark: false };
}

/**
 * Plans the next Bastión sector encounter beat deterministically while enforcing every pacing invariant:
 * - Refuges / explicit quiet slots yield a quiet beat (resets combat streak & dark streak).
 * - After 3 consecutive combat sectors (`combatSinceQuietBeat >= 3`), forces a quiet/story breather
 *   unless this is the one-shot scripted `marea` Bastión surge.
 * - Never emits two identical encounter kinds back-to-back.
 * - Never emits > 2 dark (`oscura`) sectors in a row.
 * - Scripted `marea` (30+) fires at most ONCE per run.
 */
export function planNextBastionSectorBeat(
  state: EncounterPacingState,
  input: PacingBeatInput,
  seed: string,
): { decision: PacingBeatDecision; nextState: EncounterPacingState } {
  const beatIndex = state.beatsResolved + 1;
  const rng = new SeededRng(`${seed.trim().toUpperCase()}:pacing:${beatIndex}:${input.sectorId}`);

  const wantsScriptedSurge =
    Boolean(input.isBastionSurge) &&
    !state.mareaSurgeUsed &&
    state.lastEncounterKind !== 'marea' &&
    input.role !== 'refuge';

  // Quiet beat: refuges, explicit quiet/story slots, or mandatory breather after 3 combat sectors.
  const forcedQuiet = !wantsScriptedSurge && state.combatSinceQuietBeat >= MAX_COMBAT_BETWEEN_QUIET_BEATS;
  if (input.role === 'refuge' || input.isQuietOrStorySlot || forcedQuiet) {
    return {
      decision: {
        beatKind: 'quiet_story',
        encounterKind: null,
        lightKind: 'clara',
        isDark: false,
        totalEnemies: 0,
        waveSizes: [],
        wavePlan: null,
        forcedQuietBreather: forcedQuiet && input.role !== 'refuge' && !input.isQuietOrStorySlot,
      },
      nextState: {
        ...state,
        consecutiveDarkSectors: 0,
        combatSinceQuietBeat: 0,
        beatsResolved: beatIndex,
      },
    };
  }

  let kind: BastionEncounterKind;
  if (wantsScriptedSurge) {
    kind = 'marea';
  } else {
    const canBeDark = state.consecutiveDarkSectors < MAX_CONSECUTIVE_DARK_SECTORS;
    const eligible = REGULAR_KINDS.filter((k) => {
      if (k === state.lastEncounterKind) return false;
      if (!canBeDark && ENCOUNTER_KIND_SPECS[k].isDark) return false;
      return true;
    });
    const pref = input.preferredKind;
    if (pref && pref !== 'marea' && eligible.includes(pref)) {
      kind = pref;
    } else {
      kind = pickWeightedKind(eligible.length > 0 ? eligible : ['escuadra'], input.owner, rng);
    }
  }

  const spec = ENCOUNTER_KIND_SPECS[kind];
  const coopAdd = Math.max(0, Math.floor((input.playerCount ?? 1) - 1));
  const rawTotal = rng.int(spec.minTotal, spec.maxTotal);
  const totalEnemies = kind === 'acecho' || kind === 'duelo' ? rawTotal : rawTotal + coopAdd * 2;
  const wavePlan = buildEncounterWavePlan(kind, totalEnemies, MAX_SIMULTANEOUS_REGION_ENEMIES);
  const { lightKind, isDark } = resolveLightForCombat(kind, input.owner, state.consecutiveDarkSectors, rng);

  return {
    decision: {
      beatKind: 'combat',
      encounterKind: kind,
      lightKind,
      isDark,
      totalEnemies: wavePlan.totalEnemies,
      waveSizes: wavePlan.waveSizes,
      wavePlan,
      forcedQuietBreather: false,
    },
    nextState: {
      lastEncounterKind: kind,
      consecutiveDarkSectors: isDark ? state.consecutiveDarkSectors + 1 : 0,
      combatSinceQuietBeat: state.combatSinceQuietBeat + 1,
      mareaSurgeUsed: state.mareaSurgeUsed || kind === 'marea',
      beatsResolved: beatIndex,
    },
  };
}
