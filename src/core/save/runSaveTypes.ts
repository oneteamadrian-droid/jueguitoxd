/**
 * Deterministic Solo Run Suspend-Save Contract (`RunSuspendSaveV1`).
 * Checkpoint-per-room strategy: captured at room entry, calm room (cleared / draft closed)
 * and stage advance. Ephemeral pools (projectiles, particles, floating texts, VFX) are never
 * serialized; RNG stream states are, so the continuation is bit-identical after restore.
 * Pure JSON-serializable types (zero DOM, zero Math.random).
 */
import type { CampaignActId } from '../../data/campaignActs';
import type { RpgClassId } from '../../data/classes';
import type { RunEconomyState } from '../../data/balance';
import type { RpgProfile } from '../../data/rpgCore';
import type { RngStreamSnapshot } from '../../engine/rngStreams';
import type { ClassSkillModifiers } from '../rpg/rpgClasses';
import type {
  BiomeTrapEntity, EnemyEntity, HazardEntity, PetEntity, PickupEntity, PlayerEntity,
  RoomEncounterRuntime, RoomLayout, UpgradeModalMode, UpgradeOption, WeaponId,
} from '../types';
import type { WorldRouteRuntime } from '../world/runMap';
import type { RunSessionState, RunStateStore } from '../world/runStateStore';
import type { ActiveRiskPactState, ActiveSacrificePact } from '../../systems/decisionNodeRuntime';
import type { FactionWorldRuntimeState } from '../../systems/factionWorldState';
import type { ReactiveEventId } from '../../data/reactiveEvents';
import type { CrucibleRunSavePayload } from '../crucibleEndgameTypes';
import type { SquadAllyRunState } from '../../systems/squadAllyTypes';
import type { FallenEchoRunState } from '../../systems/fallenEchoSystem';
import type { Act1RoomsRunState } from '../../systems/act1RoomsSystem';
import type { StoryRoomsRunState } from '../../systems/storyRoomPersistence';

export const RUN_SAVE_SCHEMA_VERSION = 1 as const;
export const RUN_SAVE_STORAGE_KEY = 'jueguitoxd.runSuspend.v1';

/** Why a checkpoint was captured (diagnostics + resume UX copy). */
export type RunCheckpointReason = 'room_entry' | 'room_calm' | 'save_and_exit';

/** Minimal storage surface (browser `localStorage` or in-memory test double). */
export interface RunSaveStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Lightweight metadata rendered by the "Reanudar Expedición" banner without hydrating a World. */
export interface RunSavePreview {
  actId: CampaignActId;
  stageIndex: number;
  roomNodeId: string;
  classId: RpgClassId | null;
  level: number;
  runSeconds: number;
  /** True when the checkpoint was taken at room entry with hostiles alive (restarts the room). */
  roomHostile: boolean;
}

/** `ClassSkillModifiers` with `flags: Set<string>` flattened to `string[]` for JSON. */
export type SerializedClassSkillMods = Omit<ClassSkillModifiers, 'flags'> & { flags: string[] };

/** Solo `PlayerEntity` snapshot (HP/MP/shield, weapons, cooldowns, relics, RPG runtime caches). */
export type SerializedPlayerState = Omit<PlayerEntity, 'classSkillMods'> & {
  classSkillMods?: SerializedClassSkillMods;
};

/** Root PRNG + the five domain streams (`combat`, `ai`, `loot`, `props`, `vfx`). */
export interface RunSaveRngStates extends RngStreamSnapshot {
  root: number;
}

/** Full deterministic simulation payload of the solo expedition at the checkpoint instant. */
export interface RunSaveWorldState {
  runtime: RunStateStore;
  room: RoomLayout;
  enemies: EnemyEntity[];
  pickups: PickupEntity[];
  hazards: HazardEntity[];
  biomeTraps: BiomeTrapEntity[];
  pet: PetEntity | null;
  encounter: RoomEncounterRuntime;
  economy: RunEconomyState;
  route: WorldRouteRuntime;
  rpgProfile: RpgProfile;
  player: SerializedPlayerState;
  score: number;
  shards: number;
  curses: number;
  rerollCountInModal: number;
  combo: number;
  comboDecayTimer: number;
  shotsFired: number;
  shotsHit: number;
  reflexCrits: number;
  reactionSamples: number[];
  appliedUpgrades: string[];
  upgradeChoices: UpgradeOption[];
  upgradeMode: UpgradeModalMode;
  bossWeaponOffer: WeaponId | null;
  pendingWeaponOffer: WeaponId | null;
  pendingAdvanceAfterWeaponSwap: boolean;
  pendingNextRoomNumber: number;
  room1RelicDraftOffered: boolean;
  pendingRelicDraft: boolean;
  roomElapsedTime: number;
  roomClearAnnounced: boolean;
  classRoomGoldTransmuted: number;
}

export interface RunSaveCodexDiscoveries {
  fantasies: string[];
  catalysts: string[];
  peakMoments: string[];
  enemies?: string[];
  affixes?: string[];
}

export interface RunSuspendSaveV1 {
  schemaVersion: typeof RUN_SAVE_SCHEMA_VERSION;
  savedAt: number;
  reason: RunCheckpointReason;
  preview: RunSavePreview;
  seed: string;
  rngStates: RunSaveRngStates;
  session: RunSessionState;
  world: RunSaveWorldState;
  /** Preserves discovered Fantasies, Catalysts, and Peak Moments across Save & Exit -> Reload. */
  codexDiscoveries?: RunSaveCodexDiscoveries;
  /** Optional semi-open LDtk WorldRegion persistence fields (backward-compatible). */
  activeRegionId?: string;
  /** Which floor plans the outing has (`src/systems/regionVariation.ts`). Older runs keep those of the map. */
  layoutSeed?: string;
  activeSectorId?: string;
  clearedZoneIds?: string[];
  regionMarks?: string[];
  unlockedShortcuts?: string[];
  /** Optional Decision Nodes, Forge, Reactive Events & Faction World flags (backward-compatible). */
  activePacts?: ActiveSacrificePact[];
  activeRiskPact?: ActiveRiskPactState | null;
  forgeUsesBySlot?: Record<number, { visitId: string; usesRemaining: number; totalOpsUsed: number }>;
  resolvedEventIds?: ReactiveEventId[];
  factionWorldFlags?: FactionWorldRuntimeState;
  /** Optional Phase 2 Rift Crisis endgame state (backward-compatible). */
  crucibleEndgame?: CrucibleRunSavePayload;
  /** Optional Act 1 Squad Ally state, decision and buff (backward-compatible). */
  squadAlly?: SquadAllyRunState | null;
  /** Optional Fallen Echo once-per-run state (backward-compatible). */
  fallenEcho?: FallenEchoRunState | null;
  /** Optional Act 1 recorded rooms progress (backward-compatible). */
  act1Rooms?: Act1RoomsRunState | null;
  /** Optional Act 1 story rooms progress (backward-compatible). */
  storyRooms?: StoryRoomsRunState | null;
}
