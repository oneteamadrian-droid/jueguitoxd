/**
 * Act 1 Bastión Dynamic Front (`frontStateSystem.ts`):
 * - Tracks per-sector ownership (`'pacto' | 'marea' | 'grieta'`) across the connected Bastión.
 * - Deterministic initial front map; refuges (`bastion_r1_casamata_sur`, `bastion_r2_puesto_relevo`)
 *   always remain `'pacto'` and NEVER change owner.
 * - `advanceFront(state, seed)` advances the front by EXACTLY ONE step (invoked when the player
 *   dies and wakes at Mara's table): increments `step` by 1 and flips exactly 1 non-refuge sector.
 * - Ownership drives who waits behind doors (`getSectorSpawnProfileForOwner`) and whether the Rift
 *   is active in that sector (`isBastionSectorRiftPresent`).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { Act1FrontSaveState, FrontOwner } from '../core/save/bastionSaveTypes';
import type { World } from '../core/World';
import type { ExpeditionStageIndex } from '../data/expeditionStages';
import { SeededRng } from '../engine/SeededRng';
import type { EncounterCompositionId } from './encounterDirector';

/** Canonical LDtk WorldRegion ID for Act 1 ("El Bastión Quebrado"). Shared with `bastionAct1Loader.ts`. */
export const BASTION_REGION_ID = 'bastionAct1' as const;

export type BastionSectorRole = 'landmark' | 'refuge' | 'stretch';

export type BastionStorySlotId =
  | 'rollcall'
  | 'tregua'
  | 'lia'
  | 'historia_s1'
  | 'battery_switch_1'
  | 'trapped_crate'
  | 'brun'
  | 'ilsa_letter'
  | 'historia_s2'
  | 'historia_r2'
  | 'battery_switch_2'
  | 'compuerta'
  | 'antechamber'
  | 'centinela';

export interface BastionSectorFrontDef {
  readonly id: string;
  readonly role: BastionSectorRole;
  readonly initialOwner: FrontOwner;
  readonly neighbors: readonly string[];
  readonly stageIndex: ExpeditionStageIndex;
  readonly storySlots: readonly BastionStorySlotId[];
  readonly isBossSector?: boolean;
  readonly isSurgeSector?: boolean;
  readonly isQuietSlot?: boolean;
}

/**
 * Canonical Bastión sector topology (aligned 1:1 with `bastionAct1Loader.ts` & `bastionAct1.ldtk.json`).
 * Refuges (`bastion_r1_casamata_sur`, `bastion_r2_puesto_relevo`) are immutable `'pacto'` safe zones.
 */
export const BASTION_CANONICAL_SECTORS: readonly BastionSectorFrontDef[] = [
  {
    id: 'bastion_r1_casamata_sur',
    role: 'refuge',
    initialOwner: 'pacto',
    neighbors: ['bastion_b1_puerta_dique', 'bastion_b2_patio_municion', 'bastion_b3_galeria_pistones'],
    stageIndex: 1,
    storySlots: ['rollcall'],
    isQuietSlot: true,
  },
  {
    id: 'bastion_b1_puerta_dique',
    role: 'landmark',
    initialOwner: 'pacto',
    neighbors: ['bastion_r1_casamata_sur', 'bastion_s1_trinchera_norte'],
    stageIndex: 1,
    storySlots: ['tregua', 'lia'],
  },
  {
    id: 'bastion_s1_trinchera_norte',
    role: 'stretch',
    initialOwner: 'marea',
    neighbors: ['bastion_b1_puerta_dique', 'bastion_b2_patio_municion'],
    stageIndex: 1,
    storySlots: ['historia_s1'],
  },
  {
    id: 'bastion_b2_patio_municion',
    role: 'landmark',
    initialOwner: 'marea',
    neighbors: ['bastion_s1_trinchera_norte', 'bastion_s2_conducto_aceite', 'bastion_r1_casamata_sur'],
    stageIndex: 2,
    storySlots: ['battery_switch_1', 'trapped_crate', 'brun'],
  },
  {
    id: 'bastion_s2_conducto_aceite',
    role: 'stretch',
    initialOwner: 'marea',
    neighbors: ['bastion_b2_patio_municion', 'bastion_r2_puesto_relevo'],
    stageIndex: 2,
    storySlots: ['ilsa_letter', 'historia_s2'],
  },
  {
    id: 'bastion_r2_puesto_relevo',
    role: 'refuge',
    initialOwner: 'pacto',
    neighbors: [
      'bastion_s2_conducto_aceite',
      'bastion_b3_galeria_pistones',
      'bastion_s3_pasarela_compuerta',
      'bastion_b4_antesala_monolito',
    ],
    stageIndex: 2,
    storySlots: ['historia_r2'],
    isQuietSlot: true,
  },
  {
    id: 'bastion_b3_galeria_pistones',
    role: 'landmark',
    initialOwner: 'grieta',
    neighbors: ['bastion_r2_puesto_relevo', 'bastion_s3_pasarela_compuerta', 'bastion_r1_casamata_sur'],
    stageIndex: 2,
    storySlots: ['battery_switch_2'],
  },
  {
    id: 'bastion_s3_pasarela_compuerta',
    role: 'stretch',
    initialOwner: 'marea',
    neighbors: ['bastion_b3_galeria_pistones', 'bastion_b4_antesala_monolito', 'bastion_r2_puesto_relevo'],
    stageIndex: 2,
    storySlots: ['compuerta'],
    isSurgeSector: true,
  },
  {
    id: 'bastion_b4_antesala_monolito',
    role: 'landmark',
    initialOwner: 'grieta',
    neighbors: ['bastion_s3_pasarela_compuerta', 'bastion_b4_nucleo_monolito', 'bastion_r2_puesto_relevo'],
    stageIndex: 3,
    storySlots: ['antechamber'],
    isQuietSlot: true,
  },
  {
    id: 'bastion_b4_nucleo_monolito',
    role: 'landmark',
    initialOwner: 'grieta',
    neighbors: ['bastion_b4_antesala_monolito'],
    stageIndex: 3,
    storySlots: ['centinela'],
    isBossSector: true,
  },
] as const;

export const BASTION_SECTOR_FRONT_MAP: Readonly<Record<string, BastionSectorFrontDef>> = Object.fromEntries(
  BASTION_CANONICAL_SECTORS.map((s) => [s.id, s]),
);

export const BASTION_REFUGE_SECTOR_IDS: readonly string[] = BASTION_CANONICAL_SECTORS.filter(
  (s) => s.role === 'refuge',
).map((s) => s.id);

export interface SectorSpawnOwnerProfile {
  readonly owner: FrontOwner;
  readonly squadPool: readonly EncounterCompositionId[];
  readonly unitCountMultiplier: number;
  readonly riftPresent: boolean;
  readonly extraElites: number;
  /** Semantic occupant descriptor for encounters & door-listen consumers. */
  readonly occupantKind: 'pacto_contested' | 'marea_line' | 'grieta_incursion';
}

const OWNER_SPAWN_PROFILES: Readonly<Record<FrontOwner, SectorSpawnOwnerProfile>> = {
  pacto: {
    owner: 'pacto',
    squadPool: ['presion_de_recursos', 'yunque_y_martillo'],
    unitCountMultiplier: 0.75,
    riftPresent: false,
    extraElites: 0,
    occupantKind: 'pacto_contested',
  },
  marea: {
    owner: 'marea',
    squadPool: ['yunque_y_martillo', 'reloj_de_prioridad', 'jaula_angular'],
    unitCountMultiplier: 1.0,
    riftPresent: false,
    extraElites: 0,
    occupantKind: 'marea_line',
  },
  grieta: {
    owner: 'grieta',
    squadPool: ['emboscada_de_eco', 'reaccion_en_cadena', 'presion_de_recursos'],
    unitCountMultiplier: 1.1,
    riftPresent: true,
    extraElites: 1,
    occupantKind: 'grieta_incursion',
  },
};

export function isBastionRefugeSector(
  sectorId: string,
  topology: readonly BastionSectorFrontDef[] = BASTION_CANONICAL_SECTORS,
): boolean {
  const def = topology.find((s) => s.id === sectorId);
  return def?.role === 'refuge';
}

export function getBastionSectorFrontDef(sectorId: string): BastionSectorFrontDef | null {
  return BASTION_SECTOR_FRONT_MAP[sectorId] ?? null;
}

/** Deterministic initial Bastión front ownership map (step 0). Refuges are always `'pacto'`. */
export function createInitialFrontState(
  topology: readonly BastionSectorFrontDef[] = BASTION_CANONICAL_SECTORS,
): Act1FrontSaveState {
  const owners: Record<string, FrontOwner> = {};
  for (let i = 0; i < topology.length; i++) {
    const sec = topology[i];
    owners[sec.id] = sec.role === 'refuge' ? 'pacto' : sec.initialOwner;
  }
  return { step: 0, owners };
}

/** Ensures all sectors in the topology have a valid owner and forces every refuge back to `'pacto'`. */
export function normalizeFrontState(
  state: Act1FrontSaveState | undefined | null,
  topology: readonly BastionSectorFrontDef[] = BASTION_CANONICAL_SECTORS,
): Act1FrontSaveState {
  const base = createInitialFrontState(topology);
  if (!state) return base;
  const owners: Record<string, FrontOwner> = { ...base.owners };
  for (let i = 0; i < topology.length; i++) {
    const sec = topology[i];
    if (sec.role === 'refuge') {
      owners[sec.id] = 'pacto';
    } else if (state.owners[sec.id]) {
      owners[sec.id] = state.owners[sec.id];
    }
  }
  return {
    step: Math.max(0, Math.floor(state.step)),
    owners,
  };
}

export function getBastionSectorOwner(
  state: Act1FrontSaveState | undefined | null,
  sectorId: string,
  topology: readonly BastionSectorFrontDef[] = BASTION_CANONICAL_SECTORS,
): FrontOwner {
  if (isBastionRefugeSector(sectorId, topology)) return 'pacto';
  if (state?.owners[sectorId]) return state.owners[sectorId];
  const def = topology.find((s) => s.id === sectorId);
  return def?.initialOwner ?? 'marea';
}

export function getSectorSpawnProfileForOwner(owner: FrontOwner): SectorSpawnOwnerProfile {
  return OWNER_SPAWN_PROFILES[owner];
}

interface FrontCandidateMove {
  readonly sectorId: string;
  readonly nextOwner: FrontOwner;
}

const FALLBACK_CYCLE: Readonly<Record<FrontOwner, FrontOwner>> = {
  pacto: 'marea',
  marea: 'grieta',
  grieta: 'marea',
};

/**
 * Advances the Bastión front by EXACTLY ONE step (invoked on player death / wake at Mara's table).
 * - Pure and deterministic via `SeededRng`.
 * - Increments `step` by 1 and flips EXACTLY ONE eligible non-refuge sector to an adjacent
 *   opposing faction (falling back to external pressure if no internal frontier edge exists).
 * - Refuges NEVER change owner.
 */
export function advanceFront(
  state: Act1FrontSaveState,
  seed: string,
  topology: readonly BastionSectorFrontDef[] = BASTION_CANONICAL_SECTORS,
): Act1FrontSaveState {
  const normalized = normalizeFrontState(state, topology);
  const nextStep = normalized.step + 1;
  const rng = new SeededRng(`${seed.trim().toUpperCase()}:act1_front:${nextStep}`);
  const owners: Record<string, FrontOwner> = { ...normalized.owners };

  // Collect contested non-refuge frontier edges; also inject subtle external faction pressure
  // so no single faction permanently locks out the map over long campaigns.
  const candidates: FrontCandidateMove[] = [];
  const seen = new Set<string>();
  const addCandidate = (sectorId: string, nextOwner: FrontOwner): void => {
    if (owners[sectorId] === nextOwner) return;
    const key = `${sectorId}->${nextOwner}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ sectorId, nextOwner });
  };

  for (let i = 0; i < topology.length; i++) {
    const sec = topology[i];
    if (sec.role === 'refuge' || sec.isBossSector) continue;
    const cur = owners[sec.id];
    for (let j = 0; j < sec.neighbors.length; j++) {
      const nbId = sec.neighbors[j];
      const nbOwner = owners[nbId];
      if (nbOwner && nbOwner !== cur) {
        addCandidate(sec.id, nbOwner);
      }
    }
  }

  // Fallback if every non-refuge, non-boss sector converged on one owner.
  if (candidates.length === 0) {
    for (let i = 0; i < topology.length; i++) {
      const sec = topology[i];
      if (sec.role === 'refuge' || sec.isBossSector) continue;
      addCandidate(sec.id, FALLBACK_CYCLE[owners[sec.id]]);
    }
  }

  if (candidates.length > 0) {
    const chosen = rng.pick(candidates);
    owners[chosen.sectorId] = chosen.nextOwner;
  }

  // Hard invariant: every refuge stays `'pacto'`.
  for (let i = 0; i < topology.length; i++) {
    if (topology[i].role === 'refuge') owners[topology[i].id] = 'pacto';
  }

  return { step: nextStep, owners };
}

/** Returns the active Bastión front state on `world` (or null when outside `BASTION_REGION_ID`). */
export function getLiveBastionFrontState(world: World): Act1FrontSaveState | null {
  const wr = world.runtime.worldRegion;
  if (!wr || wr.regionId !== BASTION_REGION_ID) return null;
  if (!wr.bastionFront) wr.bastionFront = createInitialFrontState();
  return wr.bastionFront;
}

/** Returns the current Bastión sector's owner (`'pacto' | 'marea' | 'grieta'`), or `null` outside Bastión. */
export function getActiveBastionSectorOwner(world: World): FrontOwner | null {
  const wr = world.runtime.worldRegion;
  if (!wr || wr.regionId !== BASTION_REGION_ID) return null;
  const front = getLiveBastionFrontState(world);
  return getBastionSectorOwner(front, wr.activeSectorId);
}

/** True if the active Bastión sector is `'grieta'`-owned and not a refuge. */
export function isBastionSectorRiftPresent(world: World): boolean {
  const wr = world.runtime.worldRegion;
  if (!wr || wr.regionId !== BASTION_REGION_ID) return false;
  if (isBastionRefugeSector(wr.activeSectorId)) return false;
  return getActiveBastionSectorOwner(world) === 'grieta';
}

/** True if any neighbor of `sectorId` in the Bastión is currently `'grieta'`-owned (threshold pre-warning). */
export function hasAdjacentGrietaSector(
  world: World,
  sectorId?: string,
  topology: readonly BastionSectorFrontDef[] = BASTION_CANONICAL_SECTORS,
): boolean {
  const wr = world.runtime.worldRegion;
  if (!wr || wr.regionId !== BASTION_REGION_ID) return false;
  const activeId = sectorId ?? wr.activeSectorId;
  const def = topology.find((s) => s.id === activeId);
  if (!def) return false;
  const front = getLiveBastionFrontState(world);
  return def.neighbors.some((nbId) => !isBastionRefugeSector(nbId, topology) && getBastionSectorOwner(front, nbId, topology) === 'grieta');
}
