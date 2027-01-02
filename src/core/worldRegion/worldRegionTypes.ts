/**
 * Backend-agnostic Intermediate Representation (WorldRegionIR) for LDtk 1.5+ semi-open regions,
 * serializable live runtime state, co-op snapshot payload, and IGameRenderer visual snapshot contract.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { BiomeId, CampaignRouteId, RuleEliteAffixId } from '../types';
import type { ArenaBossId } from '../../data/arenaBosses';
import type { IncursionProfileId } from '../../data/incursionProfiles';
import type { Act1FrontSaveState, FrontOwner } from '../save/bastionSaveTypes';
import type { EncounterCompositionId } from '../../systems/encounterDirector';
import type { NetEnding } from '../../systems/endings/endingState';
import type { BastionEncounterKind, EncounterPacingState } from '../../systems/encounterPacingDirector';

export const WORLD_REGION_TILE_SIZE = 64 as const;
export const WORLD_REGION_COVER_MAX_HP = 2 as const;
export const WORLD_REGION_SECRET_WALL_HEAVY_HITS = 3 as const;
export const COOP_SECTOR_GATE_COUNTDOWN_SEC = 3.0 as const;

/** IntGrid `Collision` codes compiled into a flat Uint8Array for O(1) queries. */
export const REGION_CELL = {
  EMPTY: 0,
  WALL: 1,
  PIT: 2,
  COVER: 3,
  BRIDGE: 4,
  SECRET_WALL: 5,
  VOLTAIC_CONDUIT: 6,
  PHASE_GATE: 7,
} as const;

export type CollisionCellCode = (typeof REGION_CELL)[keyof typeof REGION_CELL];

export type TerrainSurfaceFlag = 'stone' | 'embers' | 'shallow_water';

export const TERRAIN_SURFACE_CODE: Readonly<Record<TerrainSurfaceFlag, number>> = {
  stone: 0,
  embers: 1,
  shallow_water: 2,
};

export const TERRAIN_SURFACE_BY_CODE: readonly TerrainSurfaceFlag[] = [
  'stone',
  'embers',
  'shallow_water',
];

export type RegionRespawnMode = 'never' | 'on_reenter' | 'elite_once';

export type InteractableNodeKind = 'expedition_portal' | 'camp_forge' | 'shrine' | 'npc_hub' | 'reactive_event' | 'region_portal';

export type SubBiomeId =
  | 'bastion_frontier'
  | 'slag_workshops'
  | 'crucible_crown'
  | 'capacitor_galleries'
  | 'sovereign_spire'
  | 'ashen_salinar'
  | 'trono_del_fin';

export interface TerrainTileIR {
  readonly col: number;
  readonly row: number;
  readonly tileId: number;
  readonly surface: TerrainSurfaceFlag;
}

export interface RegionLightIR {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly radius: number;
  readonly flicker: number;
}

export interface PlayerSpawnEntityIR {
  readonly kind: 'PlayerSpawn';
  readonly id: string;
  readonly spawnId: string;
  readonly x: number;
  readonly y: number;
}

export interface SectorGateEntityIR {
  readonly kind: 'SectorGate';
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly targetSectorId: string;
  readonly targetSpawnId: string;
  readonly lockKey?: string;
  readonly label: string;
}

export interface ShortcutSwitchEntityIR {
  readonly kind: 'ShortcutSwitch';
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly shortcutId: string;
  readonly unlocksGateKey: string;
  readonly label: string;
}

export interface EncounterZoneEntityIR {
  readonly kind: 'EncounterZone';
  readonly id: string;
  readonly zoneId: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly budget: number;
  readonly squadPool: readonly EncounterCompositionId[];
  readonly respawnMode: RegionRespawnMode;
  readonly isElite: boolean;
  readonly bossId?: ArenaBossId;
  readonly miniBossName?: string;
  readonly dualAffixes?: readonly RuleEliteAffixId[];
}

export interface InteractableNodeEntityIR {
  readonly kind: 'InteractableNode';
  readonly id: string;
  readonly nodeId: string;
  readonly nodeKind: InteractableNodeKind;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly label: string;
  readonly incursionProfile?: IncursionProfileId;
  readonly waypointId?: string;
  readonly targetRegionId?: string;
}

export interface WorldSectorIR {
  readonly id: string;
  readonly name: string;
  readonly biomeId: BiomeId;
  readonly biomeIndex: number;
  readonly subBiomeId?: SubBiomeId;
  readonly subBiomeName?: string;
  readonly ambientColor?: string;
  readonly mapPos?: { readonly x: number; readonly y: number };
  readonly cols: number;
  readonly rows: number;
  readonly tileSize: number;
  readonly widthPx: number;
  readonly heightPx: number;
  /** Flat row-major Uint8Array (`rows * cols`) with values from `REGION_CELL`. */
  readonly collisionGrid: Uint8Array;
  /** Flat row-major Uint8Array (`rows * cols`) with values from `TERRAIN_SURFACE_CODE`. */
  readonly terrainSurfaceGrid: Uint8Array;
  /** Flat row-major Uint16Array (`rows * cols`) of LDtk tile IDs (64x64 logical). */
  readonly terrainTileIds: Uint16Array;
  readonly terrainTiles: readonly TerrainTileIR[];
  readonly spawns: readonly PlayerSpawnEntityIR[];
  readonly gates: readonly SectorGateEntityIR[];
  readonly switches: readonly ShortcutSwitchEntityIR[];
  readonly encounterZones: readonly EncounterZoneEntityIR[];
  readonly interactables: readonly InteractableNodeEntityIR[];
  readonly lights: readonly RegionLightIR[];
  /** Set when the room was changed for this outing: whoever caches its picture needs it in the key. */
  readonly layoutKey?: string;
}

export interface WorldRegionIR {
  readonly regionId: string;
  readonly title: string;
  readonly tileSize: typeof WORLD_REGION_TILE_SIZE;
  readonly entrySectorId: string;
  readonly entrySpawnId: string;
  readonly sectors: readonly WorldSectorIR[];
  readonly sectorById: Readonly<Record<string, WorldSectorIR>>;
}

export interface SectorGateTransitionState {
  gateId: string;
  targetSectorId: string;
  targetSpawnId: string;
  countdownSec: number;
  maxCountdownSec: number;
  insideSlots: number[];
  aliveCount: number;
}

/** Serializable live runtime state stored at `world.runtime.worldRegion`. */
export interface WorldRegionRuntimeState {
  regionId: string;
  /** Which floor plans this outing has. Without it (runs saved before they changed), those of the map. */
  layoutSeed?: string;
  activeSectorId: string;
  activeSpawnId: string;
  /** Flat tile indices (`row * cols + col`) of permanently broken cover cells per sector. */
  brokenCoverBySector: Record<string, number[]>;
  /** Flat tile indices of damaged (1 HP remaining) cover cells per sector. */
  crackedCoverBySector: Record<string, number[]>;
  /** Flat tile indices of permanently breached IntGrid 5 secret wall cells per sector. */
  openedSecretCellsBySector?: Record<string, number[]>;
  /** Accumulated heavy/charged hits (0..3) on IntGrid 5 secret wall cells per sector. */
  secretWallHitsBySector?: Record<string, Record<number, number>>;
  /** Discovered secret IDs (e.g. `crucible_region_1:ruined_courtyard`). */
  discoveredSecrets?: string[];
  clearedZoneIds: string[];
  triggeredZoneIds: string[];
  activeEncounterZoneId: string | null;
  /** Breath left before the next fight of the same room. */
  nextFightDelaySec?: number;
  /** Left end of each wagon and the stop it goes to, in px (`regionWagon.ts`). */
  wagonBySector?: Record<string, { x: number; target: number }>;
  unlockedShortcuts: string[];
  usedInteractableIds: string[];
  /** What already happened in the scenes of an interlude (`interludeRegions.ts`). */
  marks?: string[];
  gateTransition: SectorGateTransitionState | null;
  /** Optional Act 1 Bastión live front state (synced with `WorldSaveV2.act1Front`). */
  bastionFront?: Act1FrontSaveState;
  /** Optional Act 1 Bastión encounter pacing director state. */
  bastionPacing?: EncounterPacingState;
  /** Optional queued rolling encounter waves for large region fights (`horda_media` / `marea`). */
  activeEncounterWaves?: {
    kind: BastionEncounterKind;
    remainingWaveSizes: number[];
    compositionId: EncounterCompositionId;
    owner?: FrontOwner;
    isElite: boolean;
    reinforcementThreshold: number;
    spawnCooldownSec: number;
  } | null;
  /** Encounter kind resolved for the active Bastión sector (used by pacing & door cues). */
  activeSectorEncounterKind?: BastionEncounterKind | null;
  /** Deterministic ground decal seeds active in this sector ("Memoria del Barro"). */
  activeSectorDecalSeeds?: number[];
  /** Optional Act 2 Crisol Profano active campaign route & opening title (backward-compatible). */
  act2RouteId?: CampaignRouteId;
  act2OpeningTitle?: string;
  /** Optional Act 3 Ciudadela del Velo active campaign route & confidant framing (backward-compatible). */
  act3RouteId?: CampaignRouteId;
  act3ConfidantId?: 'kael' | 'yhara' | 'mara';
  /** Optional Act 4 Territorio de las Cenizas active campaign route, chapter title & El Depósito ally count (backward-compatible). */
  act4RouteId?: CampaignRouteId;
  act4OpeningTitle?: string;
  act4DepositoAlliesCount?: number;
  /** Optional Act 5 El Trono del Fin active campaign route & Antesala survivor count (backward-compatible). */
  act5RouteId?: CampaignRouteId;
  act5AntesalaSurvivorCount?: number;
}

export interface HudWorldRegionSnapshot {
  regionId: string;
  regionTitle: string;
  activeSectorId: string;
  sectorName: string;
  subBiomeName: string;
  ambientColor: string;
  unlockedShortcuts: string[];
  clearedZoneIds: string[];
  discoveredSecrets: string[];
  atWaypoint: boolean;
}

/** Compact co-op snapshot payload synchronized from host to clients. */
export interface NetWorldRegionSnapshot {
  regionId: string;
  layoutSeed?: string;
  sectorId: string;
  brokenCovers: number[];
  crackedCovers: number[];
  clearedZoneIds: string[];
  unlockedShortcuts: string[];
  usedInteractableIds: string[];
  gateId?: string;
  gateCountdownSec?: number;
  gateInsideSlots?: number[];
  /** Wagon of the sector: left end and the stop it goes to. */
  wagon?: [number, number];
  marks?: string[];
  /** Flight of the sluices: front of the water, what comes with it (x, y, facing) and the gates that are shut. */
  brine?: [waterX: number, x: number, y: number, facing: number, sluices: number];
  ending?: NetEnding;
  /** Shaft of the furnace: clock, cage, door, who sits, then breath and getting up of each of the four slots. */
  descent?: number[];
}

/** Read-only backend-agnostic visual state exposed by `IGameRenderer.getWorldRegionVisualState?()`. */
export interface WorldRegionVisualState {
  readonly regionId: string;
  readonly sectorId: string;
  readonly sectorName: string;
  readonly cols: number;
  readonly rows: number;
  readonly tileSize: number;
  readonly terrainTiles: readonly TerrainTileIR[];
  readonly brokenCovers: readonly number[];
  readonly crackedCovers: readonly number[];
  readonly openedSecrets?: readonly number[];
  readonly subBiomeName?: string;
  readonly ambientColor?: string;
  readonly gates: readonly {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly label: string;
    readonly locked: boolean;
    readonly lockKey?: string;
    readonly countdownSec: number;
    readonly insideCount: number;
    readonly aliveCount: number;
  }[];
  readonly switches: readonly {
    readonly id: string;
    readonly shortcutId: string;
    readonly unlocksGateKey: string;
    readonly x: number;
    readonly y: number;
    readonly unlocked: boolean;
    readonly label: string;
  }[];
  readonly interactables: readonly {
    readonly id: string;
    readonly nodeId: string;
    readonly nodeKind: InteractableNodeKind;
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly label: string;
    readonly used: boolean;
  }[];
  readonly lights: readonly RegionLightIR[];
}
