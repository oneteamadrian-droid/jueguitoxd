/**
 * Dedicated Qualitative Endgame Types (`Rift Crisis` / Crucible Mutators, Corrupted Sectors,
 * Rift Crystals, Shared/Daily Seeds, Style Score, HUD Snapshot & Renderer Visual Contract).
 * Kept in its own module so `hudTypes.ts` stays at 0 net added lines.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { CrucibleMutatorId, CrucibleRelicId } from '../data/crucibleMutators';
import type { RuleEliteAffixId } from './types';

export interface RiftCrystalEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  shockwaveVisualTimer: number;
}

export interface CorruptedSectorEntry {
  sectorId: string;
  rotatingMutatorId: CrucibleMutatorId;
  purified: boolean;
  heraldZoneId: string | null;
  heraldSpawned: boolean;
  heraldDefeated: boolean;
  crystals: RiftCrystalEntity[];
}

export interface CrucibleStyleMetrics {
  parries: number;
  t3Interrupts: number;
  envPitKills: number;
  catalysts: number;
  elapsedSec: number;
  styleScore: number;
}

export interface CrucibleRuntimeState {
  seedCode: string;
  isDaily: boolean;
  dailyDateUtc: string | null;
  activeMutators: CrucibleMutatorId[];
  riftPressure: number;
  corruptedSectors: CorruptedSectorEntry[];
  purifiedSectorIds: string[];
  style: CrucibleStyleMetrics;
  valveCooldownBySlot: Record<number, number>;
  chaliceCooldownBySlot: Record<number, number>;
  markedEliteIdBySector: Record<string, number>;
  extraRerollsBySlot: Record<number, number>;
  activeHeraldAffixesByEnemyId: Record<number, RuleEliteAffixId[]>;
  coverTrimmedKeys: string[];
}

/** Compact JSON-safe slice persisted in `RunSuspendSaveV1.crucibleEndgame`. */
export interface CrucibleRunSavePayload {
  seedCode: string;
  isDaily: boolean;
  dailyDateUtc: string | null;
  activeMutators: CrucibleMutatorId[];
  riftPressure: number;
  corruptedSectors: CorruptedSectorEntry[];
  purifiedSectorIds: string[];
  style: CrucibleStyleMetrics;
}

/** HUD view of the Rift Crisis endgame attached to `HudWorldBackboneSnapshot` (0 lines in `hudTypes.ts`). */
export interface HudCrucibleEndgameSnapshot {
  readonly seedCode: string;
  readonly isDaily: boolean;
  readonly dailyDateUtc: string | null;
  readonly activeMutators: readonly CrucibleMutatorId[];
  readonly effectiveMutators: readonly CrucibleMutatorId[];
  readonly crucibleLevel: number;
  readonly maxSelectableLevel: number;
  readonly endgameUnlocked: boolean;
  readonly riftPressure: number;
  readonly purifiedSectorsCount: number;
  readonly maxCrucibleLevel: number;
  readonly unlockedCrucibleRelics: readonly CrucibleRelicId[];
  readonly dailyBestScore: number;
  readonly dailyBestScores: Readonly<Record<string, number>>;
  readonly style: CrucibleStyleMetrics;
  readonly corruptedSectors: readonly {
    readonly sectorId: string;
    readonly rotatingMutatorId: CrucibleMutatorId;
    readonly purified: boolean;
    readonly crystalsRemaining: number;
    readonly crystalsTotal: number;
  }[];
  readonly activeSectorCorruption: {
    readonly sectorId: string;
    readonly rotatingMutatorId: CrucibleMutatorId;
    readonly purified: boolean;
    readonly crystalsRemaining: number;
    readonly crystalsTotal: number;
  } | null;
}

/** Optional backend-agnostic visual state exposed via `IGameRenderer.getCrucibleEndgameVisualState?()`. */
export interface CrucibleEndgameVisualState {
  readonly active: boolean;
  readonly riftPressure: number;
  readonly crucibleLevel: number;
  readonly isDaily: boolean;
  readonly seedCode: string;
  readonly activeMutators: readonly CrucibleMutatorId[];
  readonly badgeLabel: string | null;
  readonly riftTint: { readonly color: string; readonly alpha: number } | null;
  readonly corruptedSectorActive: boolean;
  readonly rotatingMutatorId: CrucibleMutatorId | null;
  readonly crystals: readonly {
    readonly id: number;
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly destroyed: boolean;
    readonly shockwaveVisualTimer: number;
  }[];
}
