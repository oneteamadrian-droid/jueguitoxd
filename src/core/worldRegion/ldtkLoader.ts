/**
 * Deterministic LDtk 1.5+ JSON -> Agnostic WorldRegionIR Loader & Validator.
 * Parses Collision (IntGrid 0..5 -> flat Uint8Array), Terrain (AutoLayer/Tiles -> 64x64 surface flags),
 * Entities (PlayerSpawn, SectorGate, ShortcutSwitch, EncounterZone, InteractableNode), and Lights.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import outskirtsLdtkJson from '../../data/maps/outskirtsRegion.ldtk.json';
import crucibleRegion1LdtkJson from '../../data/maps/crucibleRegion1.ldtk.json';
import voltaicSanctum2LdtkJson from '../../data/maps/voltaicSanctum2.ldtk.json';
import bastionAct1LdtkJson from '../../data/maps/bastionAct1.ldtk.json';
import cenizasAct4LdtkJson from '../../data/maps/cenizasAct4.ldtk.json';
import tronoAct5LdtkJson from '../../data/maps/tronoAct5.ldtk.json';
import type { BiomeId } from '../types';
import { getInterludeRegion } from './interludeRegions';
import {
  getLdtkField,
  getLdtkNum,
  getLdtkStr,
  parseLdtkSectorEntities,
  parseLdtkSectorLights,
  type LdtkEntityInstance,
  type LdtkFieldInstance,
} from './ldtkEntityParser';
import {
  REGION_CELL,
  TERRAIN_SURFACE_BY_CODE,
  TERRAIN_SURFACE_CODE,
  WORLD_REGION_TILE_SIZE,
  type SubBiomeId,
  type TerrainSurfaceFlag,
  type TerrainTileIR,
  type WorldRegionIR,
  type WorldSectorIR,
} from './worldRegionTypes';

export const PILOT_REGION_ID = 'outskirts_region' as const;
export const CRUCIBLE_REGION_1_ID = 'crucible_region_1' as const;
export const VOLTAIC_SANCTUM_2_ID = 'voltaic_sanctum_2' as const;
export const BASTION_REGION_ID = 'bastionAct1' as const;
export const CENIZAS_REGION_ID = 'cenizasAct4' as const;
export const TRONO_REGION_ID = 'tronoAct5' as const;

type UnknownRecord = Record<string, unknown>;

interface LdtkTileInstance {
  px: [number, number];
  t: number;
}

interface LdtkLayerInstance {
  __identifier: string;
  __type: string;
  __cWid: number;
  __cHei: number;
  __gridSize: number;
  intGridCsv?: number[];
  autoLayerTiles?: LdtkTileInstance[];
  gridTiles?: LdtkTileInstance[];
  entityInstances?: LdtkEntityInstance[];
}

interface LdtkLevel {
  identifier: string;
  pxWid: number;
  pxHei: number;
  fieldInstances?: LdtkFieldInstance[];
  layerInstances: LdtkLayerInstance[];
}

interface LdtkDocument {
  jsonVersion: string;
  levels: LdtkLevel[];
}

const VALID_BIOMES: ReadonlySet<string> = new Set<BiomeId>(['tech', 'lava', 'ice', 'toxic', 'void']);
const VALID_SUB_BIOMES: ReadonlySet<string> = new Set<SubBiomeId>([
  'bastion_frontier',
  'slag_workshops',
  'crucible_crown',
  'capacitor_galleries',
  'sovereign_spire',
  'ashen_salinar',
  'trono_del_fin',
]);

const isRecord = (v: unknown): v is UnknownRecord => typeof v === 'object' && v !== null && !Array.isArray(v);

function parseVersionMajorMinor(version: string): [number, number] {
  const parts = version.split('.');
  return [Number(parts[0] ?? 0), Number(parts[1] ?? 0)];
}

function surfaceFromTileOrCsv(tileId: number, csvVal: number): TerrainSurfaceFlag {
  if (csvVal === 2) return 'embers';
  if (csvVal === 3) return 'shallow_water';
  if (csvVal === 1) return 'stone';
  if (tileId >= 20) return 'shallow_water';
  if (tileId >= 10) return 'embers';
  return 'stone';
}

function findRequiredLayer(level: LdtkLevel, name: string): LdtkLayerInstance {
  const layer = level.layerInstances.find((l) => l.__identifier === name);
  if (!layer) throw new Error(`[ldtkLoader] Level "${level.identifier}" is missing required layer "${name}".`);
  return layer;
}

function parseSector(level: LdtkLevel): WorldSectorIR {
  if (!Array.isArray(level.layerInstances)) {
    throw new Error(`[ldtkLoader] Level "${level.identifier}" has no layerInstances.`);
  }
  const collisionLayer = findRequiredLayer(level, 'Collision');
  const terrainLayer = findRequiredLayer(level, 'Terrain');
  const entitiesLayer = findRequiredLayer(level, 'Entities');
  const lightsLayer = findRequiredLayer(level, 'Lights');

  if (collisionLayer.__type !== 'IntGrid') {
    throw new Error(`[ldtkLoader] Level "${level.identifier}" Collision layer must be IntGrid.`);
  }
  const cols = Math.max(1, Math.floor(collisionLayer.__cWid));
  const rows = Math.max(1, Math.floor(collisionLayer.__cHei));
  const gridSize = Math.max(1, Math.floor(collisionLayer.__gridSize));
  const totalCells = cols * rows;

  const csv = collisionLayer.intGridCsv;
  if (!Array.isArray(csv) || csv.length !== totalCells) {
    throw new Error(`[ldtkLoader] Level "${level.identifier}" Collision intGridCsv length (${csv?.length ?? 0}) !== ${totalCells}.`);
  }
  const collisionGrid = new Uint8Array(totalCells);
  for (let i = 0; i < totalCells; i++) {
    const v = csv[i];
    collisionGrid[i] = v >= REGION_CELL.EMPTY && v <= REGION_CELL.PHASE_GATE ? v : REGION_CELL.EMPTY;
  }

  const terrainSurfaceGrid = new Uint8Array(totalCells);
  const terrainTileIds = new Uint16Array(totalCells);
  const terrainCsv = Array.isArray(terrainLayer.intGridCsv) ? terrainLayer.intGridCsv : null;
  const rawTiles =
    Array.isArray(terrainLayer.autoLayerTiles) && terrainLayer.autoLayerTiles.length > 0
      ? terrainLayer.autoLayerTiles
      : Array.isArray(terrainLayer.gridTiles)
        ? terrainLayer.gridTiles
        : [];
  const tGridSize = Math.max(1, Math.floor(terrainLayer.__gridSize || gridSize));

  if (terrainCsv && terrainCsv.length === totalCells) {
    for (let i = 0; i < totalCells; i++) {
      terrainSurfaceGrid[i] = TERRAIN_SURFACE_CODE[surfaceFromTileOrCsv(0, terrainCsv[i])];
    }
  }
  for (let i = 0; i < rawTiles.length; i++) {
    const tile = rawTiles[i];
    const col = Math.floor(tile.px[0] / tGridSize);
    const row = Math.floor(tile.px[1] / tGridSize);
    if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
    const idx = row * cols + col;
    const tileId = Math.max(0, Math.floor(tile.t));
    terrainTileIds[idx] = tileId;
    const csvVal = terrainCsv && idx < terrainCsv.length ? terrainCsv[idx] : 0;
    terrainSurfaceGrid[idx] = TERRAIN_SURFACE_CODE[surfaceFromTileOrCsv(tileId, csvVal)];
  }
  const terrainTiles: TerrainTileIR[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      terrainTiles.push({
        col, row, tileId: terrainTileIds[idx],
        surface: TERRAIN_SURFACE_BY_CODE[terrainSurfaceGrid[idx]] ?? 'stone',
      });
    }
  }

  const entScale = WORLD_REGION_TILE_SIZE / Math.max(1, Math.floor(entitiesLayer.__gridSize || gridSize));
  const parsedEnts = parseLdtkSectorEntities(
    level.identifier,
    Array.isArray(entitiesLayer.entityInstances) ? entitiesLayer.entityInstances : [],
    entScale,
  );
  if (parsedEnts.spawns.length === 0) {
    throw new Error(`[ldtkLoader] Level "${level.identifier}" requires at least one PlayerSpawn.`);
  }
  const lightScale = WORLD_REGION_TILE_SIZE / Math.max(1, Math.floor(lightsLayer.__gridSize || gridSize));
  const lights = parseLdtkSectorLights(
    level.identifier,
    Array.isArray(lightsLayer.entityInstances) ? lightsLayer.entityInstances : [],
    lightScale,
  );

  const rawBiome = getLdtkStr(level.fieldInstances, 'biomeId', 'tech');
  const biomeId: BiomeId = VALID_BIOMES.has(rawBiome) ? (rawBiome as BiomeId) : 'tech';
  const biomeIndex = Math.max(0, Math.floor(getLdtkNum(level.fieldInstances, 'biomeIndex', 0)));
  const name = getLdtkStr(level.fieldInstances, 'displayName', level.identifier);
  const rawSubBiome = getLdtkStr(level.fieldInstances, 'subBiomeId');
  const subBiomeId = VALID_SUB_BIOMES.has(rawSubBiome) ? (rawSubBiome as SubBiomeId) : undefined;
  const subBiomeName = getLdtkStr(level.fieldInstances, 'subBiomeName') || undefined;
  const ambientColor = getLdtkStr(level.fieldInstances, 'ambientColor') || undefined;
  const rawMapX = getLdtkField(level.fieldInstances, 'mapX');
  const rawMapY = getLdtkField(level.fieldInstances, 'mapY');
  const mapPos = typeof rawMapX === 'number' && typeof rawMapY === 'number' ? { x: rawMapX, y: rawMapY } : undefined;

  return {
    id: level.identifier, name, biomeId, biomeIndex,
    ...(subBiomeId ? { subBiomeId } : {}),
    ...(subBiomeName ? { subBiomeName } : {}),
    ...(ambientColor ? { ambientColor } : {}),
    ...(mapPos ? { mapPos } : {}),
    cols, rows, tileSize: WORLD_REGION_TILE_SIZE,
    widthPx: cols * WORLD_REGION_TILE_SIZE, heightPx: rows * WORLD_REGION_TILE_SIZE,
    collisionGrid, terrainSurfaceGrid, terrainTileIds, terrainTiles,
    ...parsedEnts, lights,
  };
}

/** Parses and validates a standard LDtk 1.5+ JSON document into an immutable `WorldRegionIR`. */
export function parseLdtkWorldRegion(
  rawJson: unknown,
  meta?: { regionId?: string; title?: string; entrySectorId?: string; entrySpawnId?: string },
): WorldRegionIR {
  if (!isRecord(rawJson) || typeof rawJson.jsonVersion !== 'string' || !Array.isArray(rawJson.levels)) {
    throw new Error('[ldtkLoader] Invalid LDtk JSON root: expected jsonVersion and levels[].');
  }
  const [major, minor] = parseVersionMajorMinor(rawJson.jsonVersion);
  if (major < 1 || (major === 1 && minor < 5)) {
    throw new Error(`[ldtkLoader] Unsupported LDtk jsonVersion "${rawJson.jsonVersion}" (expected >= 1.5).`);
  }
  const doc = rawJson as unknown as LdtkDocument;
  if (doc.levels.length === 0) throw new Error('[ldtkLoader] LDtk document must contain at least one level/sector.');

  const sectors: WorldSectorIR[] = [];
  const sectorById: Record<string, WorldSectorIR> = {};
  for (let i = 0; i < doc.levels.length; i++) {
    const sector = parseSector(doc.levels[i]);
    if (sectorById[sector.id]) throw new Error(`[ldtkLoader] Duplicate sector identifier "${sector.id}".`);
    sectors.push(sector);
    sectorById[sector.id] = sector;
  }

  for (let i = 0; i < sectors.length; i++) {
    const sec = sectors[i];
    for (let g = 0; g < sec.gates.length; g++) {
      const gate = sec.gates[g];
      const target = sectorById[gate.targetSectorId];
      if (!target) throw new Error(`[ldtkLoader] Gate "${gate.id}" targets unknown sector "${gate.targetSectorId}".`);
      if (!target.spawns.some((sp) => sp.spawnId === gate.targetSpawnId)) {
        throw new Error(`[ldtkLoader] Gate "${gate.id}" targets unknown spawnId "${gate.targetSpawnId}" in "${gate.targetSectorId}".`);
      }
    }
  }

  const entrySector = sectorById[meta?.entrySectorId ?? sectors[0].id] ?? sectors[0];
  const entrySpawnId = meta?.entrySpawnId ?? entrySector.spawns[0].spawnId;

  return {
    regionId: meta?.regionId ?? PILOT_REGION_ID,
    title: meta?.title ?? 'Afueras de la Ciudadela',
    tileSize: WORLD_REGION_TILE_SIZE,
    entrySectorId: entrySector.id,
    entrySpawnId,
    sectors,
    sectorById,
  };
}

let cachedPilotRegion: WorldRegionIR | null = null;
let cachedCrucibleRegion1: WorldRegionIR | null = null;
let cachedVoltaicSanctum2: WorldRegionIR | null = null;
let cachedBastionAct1: WorldRegionIR | null = null;
let cachedCenizasAct4: WorldRegionIR | null = null;
let cachedTronoAct5: WorldRegionIR | null = null;
let activeRegionOverride: WorldRegionIR | null = null;

/** Returns the canonical immutable `WorldRegionIR` for Act 5 ("El Trono del Fin", 6 sectors). */
export function getTronoAct5Region(): WorldRegionIR {
  if (!cachedTronoAct5) {
    cachedTronoAct5 = parseLdtkWorldRegion(tronoAct5LdtkJson, {
      regionId: TRONO_REGION_ID,
      title: 'El Trono del Fin',
      entrySectorId: 'trono_r1_antesala',
      entrySpawnId: 'hub_entry',
    });
  }
  return cachedTronoAct5;
}

/** Returns the canonical immutable `WorldRegionIR` for Act 4 ("Territorio de las Cenizas", 8 sectors). */
export function getCenizasAct4Region(): WorldRegionIR {
  if (!cachedCenizasAct4) {
    cachedCenizasAct4 = parseLdtkWorldRegion(cenizasAct4LdtkJson, {
      regionId: CENIZAS_REGION_ID,
      title: 'Territorio de las Cenizas',
      entrySectorId: 'cenizas_r1_tercer_poste',
      entrySpawnId: 'hub_entry',
    });
  }
  return cachedCenizasAct4;
}

/** Returns the canonical immutable `WorldRegionIR` for Act 1 ("Bastión Quebrado", 10 sectors). */
export function getBastionAct1Region(): WorldRegionIR {
  if (!cachedBastionAct1) {
    cachedBastionAct1 = parseLdtkWorldRegion(bastionAct1LdtkJson, {
      regionId: BASTION_REGION_ID,
      title: 'Bastión Quebrado',
      entrySectorId: 'bastion_r1_casamata_sur',
      entrySpawnId: 'hub_entry',
    });
  }
  return cachedBastionAct1;
}

/** Installs (or clears, with null) the rooms of this outing for one region. With undefined, only answers what is there. */
export function setActiveRegionOverride(region: WorldRegionIR | null | undefined): WorldRegionIR | null {
  if (region !== undefined) activeRegionOverride = region;
  return activeRegionOverride;
}

/** Returns the cached immutable `WorldRegionIR` for Region 1 ("Las Tierras del Crisol", 9 sectors). */
export function getCrucibleRegion1(): WorldRegionIR {
  if (!cachedCrucibleRegion1) {
    cachedCrucibleRegion1 = parseLdtkWorldRegion(crucibleRegion1LdtkJson, {
      regionId: CRUCIBLE_REGION_1_ID,
      title: 'Las Tierras del Crisol',
      entrySectorId: 'outpost_gate',
      entrySpawnId: 'hub_entry',
    });
  }
  return cachedCrucibleRegion1;
}

/** Returns the cached immutable `WorldRegionIR` for Region 2 ("El Sagrario Voltaico", 8 sectors). */
export function getVoltaicSanctumRegion2(): WorldRegionIR {
  if (!cachedVoltaicSanctum2) {
    cachedVoltaicSanctum2 = parseLdtkWorldRegion(voltaicSanctum2LdtkJson, {
      regionId: VOLTAIC_SANCTUM_2_ID,
      title: 'El Sagrario Voltaico',
      entrySectorId: 'sanctum_threshold',
      entrySpawnId: 'hub_entry',
    });
  }
  return cachedVoltaicSanctum2;
}

/** Returns the cached immutable `WorldRegionIR` for the 3-sector pilot region (`outskirts_region`). */
export function getPilotWorldRegion(): WorldRegionIR {
  if (!cachedPilotRegion) {
    cachedPilotRegion = parseLdtkWorldRegion(outskirtsLdtkJson, {
      regionId: PILOT_REGION_ID,
      title: 'Afueras de la Ciudadela',
      entrySectorId: 'sector_a',
      entrySpawnId: 'hub_entry',
    });
  }
  return cachedPilotRegion;
}

/** The rooms of a region as they are in this outing (`src/systems/regionVariation.ts`). */
export function getWorldRegionById(regionId: string): WorldRegionIR | null {
  if (activeRegionOverride?.regionId === regionId) return activeRegionOverride;
  const base = getBaseWorldRegionById(regionId);
  return base && activeRegionOverride?.regionId === base.regionId ? activeRegionOverride : base;
}

/** The rooms of a region as drawn in its map. */
export function getBaseWorldRegionById(regionId: string): WorldRegionIR | null {
  if (regionId === BASTION_REGION_ID) return getBastionAct1Region();
  if (regionId === CENIZAS_REGION_ID) return getCenizasAct4Region();
  if (regionId === TRONO_REGION_ID) return getTronoAct5Region();
  if (regionId === CRUCIBLE_REGION_1_ID || regionId === 'crucibleRegion1') return getCrucibleRegion1();
  if (regionId === VOLTAIC_SANCTUM_2_ID || regionId === 'voltaicSanctum2') return getVoltaicSanctumRegion2();
  if (regionId === PILOT_REGION_ID) return getPilotWorldRegion();
  return getInterludeRegion(regionId);
}
