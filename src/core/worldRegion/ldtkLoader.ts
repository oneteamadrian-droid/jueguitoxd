/**
 * Deterministic LDtk 1.5+ JSON -> Agnostic WorldRegionIR Loader & Validator.
 * Parses Collision (IntGrid -> flat Uint8Array), Terrain (AutoLayer/Tiles -> 64x64 surface flags),
 * Entities (PlayerSpawn, SectorGate, ShortcutSwitch, EncounterZone, InteractableNode),
 * and Lights (static emitters for the pooled 24-light pipeline).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import outskirtsLdtkJson from '../../data/maps/outskirtsRegion.ldtk.json';
import { ENCOUNTER_COMPOSITION_MAP, type EncounterCompositionId } from '../../systems/encounterDirector';
import type { BiomeId } from '../types';
import {
  REGION_CELL,
  TERRAIN_SURFACE_BY_CODE,
  TERRAIN_SURFACE_CODE,
  WORLD_REGION_TILE_SIZE,
  type EncounterZoneEntityIR,
  type InteractableNodeEntityIR,
  type InteractableNodeKind,
  type PlayerSpawnEntityIR,
  type RegionLightIR,
  type RegionRespawnMode,
  type SectorGateEntityIR,
  type ShortcutSwitchEntityIR,
  type TerrainSurfaceFlag,
  type TerrainTileIR,
  type WorldRegionIR,
  type WorldSectorIR,
} from './worldRegionTypes';

export const PILOT_REGION_ID = 'outskirts_region' as const;

type UnknownRecord = Record<string, unknown>;

interface LdtkFieldInstance {
  __identifier: string;
  __value: unknown;
}

interface LdtkTileInstance {
  px: [number, number];
  t: number;
}

interface LdtkEntityInstance {
  __identifier: string;
  iid?: string;
  px: [number, number];
  __pivot?: [number, number];
  width: number;
  height: number;
  fieldInstances: LdtkFieldInstance[];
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
const VALID_INTERACTABLES: ReadonlySet<string> = new Set<InteractableNodeKind>([
  'expedition_portal',
  'camp_forge',
  'shrine',
  'npc_hub',
]);
const VALID_RESPAWN: ReadonlySet<string> = new Set<RegionRespawnMode>(['never', 'on_reenter', 'elite_once']);

function isRecord(v: unknown): v is UnknownRecord {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function getField(fields: readonly LdtkFieldInstance[] | undefined, name: string): unknown {
  if (!fields) return undefined;
  for (let i = 0; i < fields.length; i++) {
    if (fields[i].__identifier === name) return fields[i].__value;
  }
  return undefined;
}

function getStr(fields: readonly LdtkFieldInstance[] | undefined, name: string, fallback = ''): string {
  const v = getField(fields, name);
  return typeof v === 'string' ? v.trim() : fallback;
}

function getNum(fields: readonly LdtkFieldInstance[] | undefined, name: string, fallback: number): number {
  const v = getField(fields, name);
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function getBool(fields: readonly LdtkFieldInstance[] | undefined, name: string, fallback = false): boolean {
  const v = getField(fields, name);
  return typeof v === 'boolean' ? v : fallback;
}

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

function entityCenter(e: LdtkEntityInstance, scale: number): { x: number; y: number } {
  const pvX = Array.isArray(e.__pivot) ? Number(e.__pivot[0] ?? 0) : 0;
  const pvY = Array.isArray(e.__pivot) ? Number(e.__pivot[1] ?? 0) : 0;
  return {
    x: Math.round((e.px[0] + (0.5 - pvX) * e.width) * scale),
    y: Math.round((e.px[1] + (0.5 - pvY) * e.height) * scale),
  };
}

function entityRect(e: LdtkEntityInstance, scale: number): { x: number; y: number; width: number; height: number } {
  const pvX = Array.isArray(e.__pivot) ? Number(e.__pivot[0] ?? 0) : 0;
  const pvY = Array.isArray(e.__pivot) ? Number(e.__pivot[1] ?? 0) : 0;
  return {
    x: Math.round((e.px[0] - pvX * e.width) * scale),
    y: Math.round((e.px[1] - pvY * e.height) * scale),
    width: Math.max(WORLD_REGION_TILE_SIZE, Math.round(e.width * scale)),
    height: Math.max(WORLD_REGION_TILE_SIZE, Math.round(e.height * scale)),
  };
}

function parseSquadPool(raw: unknown): EncounterCompositionId[] {
  if (!Array.isArray(raw)) return ['yunque_y_martillo'];
  const valid: EncounterCompositionId[] = [];
  for (let i = 0; i < raw.length; i++) {
    const id = raw[i];
    if (typeof id === 'string' && id in ENCOUNTER_COMPOSITION_MAP) {
      valid.push(id as EncounterCompositionId);
    }
  }
  return valid.length > 0 ? valid : ['yunque_y_martillo'];
}

function findRequiredLayer(level: LdtkLevel, name: string): LdtkLayerInstance {
  const layer = level.layerInstances.find((l) => l.__identifier === name);
  if (!layer) {
    throw new Error(`[ldtkLoader] Level "${level.identifier}" is missing required layer "${name}".`);
  }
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
  const scale = WORLD_REGION_TILE_SIZE / gridSize;
  const totalCells = cols * rows;

  const csv = collisionLayer.intGridCsv;
  if (!Array.isArray(csv) || csv.length !== totalCells) {
    throw new Error(
      `[ldtkLoader] Level "${level.identifier}" Collision intGridCsv length (${csv?.length ?? 0}) !== ${totalCells}.`,
    );
  }
  const collisionGrid = new Uint8Array(totalCells);
  for (let i = 0; i < totalCells; i++) {
    const v = csv[i];
    collisionGrid[i] = v >= REGION_CELL.EMPTY && v <= REGION_CELL.BRIDGE ? v : REGION_CELL.EMPTY;
  }

  // Terrain layer: AutoLayer or Tiles (64x64 logical parity for Canvas2D & PixiJS)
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
      const surf = surfaceFromTileOrCsv(0, terrainCsv[i]);
      terrainSurfaceGrid[i] = TERRAIN_SURFACE_CODE[surf];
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
        col,
        row,
        tileId: terrainTileIds[idx],
        surface: TERRAIN_SURFACE_BY_CODE[terrainSurfaceGrid[idx]] ?? 'stone',
      });
    }
  }

  // Entities layer
  const spawns: PlayerSpawnEntityIR[] = [];
  const gates: SectorGateEntityIR[] = [];
  const switches: ShortcutSwitchEntityIR[] = [];
  const encounterZones: EncounterZoneEntityIR[] = [];
  const interactables: InteractableNodeEntityIR[] = [];

  const entScale = WORLD_REGION_TILE_SIZE / Math.max(1, Math.floor(entitiesLayer.__gridSize || gridSize));
  const rawEntities = Array.isArray(entitiesLayer.entityInstances) ? entitiesLayer.entityInstances : [];
  for (let i = 0; i < rawEntities.length; i++) {
    const e = rawEntities[i];
    const id = e.iid ?? `${level.identifier}_${e.__identifier}_${i}`;
    if (e.__identifier === 'PlayerSpawn') {
      const spawnId = getStr(e.fieldInstances, 'spawnId');
      if (!spawnId) throw new Error(`[ldtkLoader] PlayerSpawn in "${level.identifier}" missing spawnId.`);
      const c = entityCenter(e, entScale);
      spawns.push({ kind: 'PlayerSpawn', id, spawnId, x: c.x, y: c.y });
    } else if (e.__identifier === 'SectorGate') {
      const targetSectorId = getStr(e.fieldInstances, 'targetSectorId');
      const targetSpawnId = getStr(e.fieldInstances, 'targetSpawnId');
      if (!targetSectorId || !targetSpawnId) {
        throw new Error(`[ldtkLoader] SectorGate in "${level.identifier}" missing targetSectorId/targetSpawnId.`);
      }
      const lockKey = getStr(e.fieldInstances, 'lockKey') || undefined;
      const label = getStr(e.fieldInstances, 'label', targetSectorId);
      const r = entityRect(e, entScale);
      gates.push({ kind: 'SectorGate', id, ...r, targetSectorId, targetSpawnId, ...(lockKey ? { lockKey } : {}), label });
    } else if (e.__identifier === 'ShortcutSwitch') {
      const shortcutId = getStr(e.fieldInstances, 'shortcutId');
      const unlocksGateKey = getStr(e.fieldInstances, 'unlocksGateKey');
      if (!shortcutId || !unlocksGateKey) {
        throw new Error(`[ldtkLoader] ShortcutSwitch in "${level.identifier}" missing shortcutId/unlocksGateKey.`);
      }
      const c = entityCenter(e, entScale);
      const label = getStr(e.fieldInstances, 'label', 'Activar Atajo');
      switches.push({ kind: 'ShortcutSwitch', id, shortcutId, unlocksGateKey, x: c.x, y: c.y, label });
    } else if (e.__identifier === 'EncounterZone') {
      const zoneId = getStr(e.fieldInstances, 'zoneId', `${level.identifier}_zone_${i}`);
      const budget = Math.max(4, getNum(e.fieldInstances, 'budget', 10));
      const squadPool = parseSquadPool(getField(e.fieldInstances, 'squadPool'));
      const rawRespawn = getStr(e.fieldInstances, 'respawnMode', 'never');
      const respawnMode: RegionRespawnMode = VALID_RESPAWN.has(rawRespawn)
        ? (rawRespawn as RegionRespawnMode)
        : 'never';
      const isElite = getBool(e.fieldInstances, 'isElite', respawnMode === 'elite_once');
      const r = entityRect(e, entScale);
      encounterZones.push({ kind: 'EncounterZone', id, zoneId, ...r, budget, squadPool, respawnMode, isElite });
    } else if (e.__identifier === 'InteractableNode') {
      const rawKind = getStr(e.fieldInstances, 'kind');
      if (!VALID_INTERACTABLES.has(rawKind)) {
        throw new Error(`[ldtkLoader] InteractableNode in "${level.identifier}" has invalid kind "${rawKind}".`);
      }
      const nodeId = getStr(e.fieldInstances, 'nodeId', `${level.identifier}_${rawKind}_${i}`);
      const label = getStr(e.fieldInstances, 'label', rawKind);
      const radius = Math.max(24, getNum(e.fieldInstances, 'radius', 36));
      const c = entityCenter(e, entScale);
      interactables.push({
        kind: 'InteractableNode',
        id,
        nodeId,
        nodeKind: rawKind as InteractableNodeKind,
        x: c.x,
        y: c.y,
        radius,
        label,
      });
    }
  }

  // Lights layer
  const lights: RegionLightIR[] = [];
  const lightScale = WORLD_REGION_TILE_SIZE / Math.max(1, Math.floor(lightsLayer.__gridSize || gridSize));
  const rawLights = Array.isArray(lightsLayer.entityInstances) ? lightsLayer.entityInstances : [];
  for (let i = 0; i < rawLights.length; i++) {
    const l = rawLights[i];
    const c = entityCenter(l, lightScale);
    lights.push({
      id: l.iid ?? `${level.identifier}_light_${i}`,
      x: c.x,
      y: c.y,
      color: getStr(l.fieldInstances, 'color', '#f97316'),
      radius: Math.max(32, getNum(l.fieldInstances, 'radius', 180)),
      flicker: Math.max(0, Math.min(1, getNum(l.fieldInstances, 'flicker', 0.15))),
    });
  }

  if (spawns.length === 0) {
    throw new Error(`[ldtkLoader] Level "${level.identifier}" requires at least one PlayerSpawn.`);
  }

  const rawBiome = getStr(level.fieldInstances, 'biomeId', 'tech');
  const biomeId: BiomeId = VALID_BIOMES.has(rawBiome) ? (rawBiome as BiomeId) : 'tech';
  const biomeIndex = Math.max(0, Math.floor(getNum(level.fieldInstances, 'biomeIndex', 0)));
  const name = getStr(level.fieldInstances, 'displayName', level.identifier);

  return {
    id: level.identifier,
    name,
    biomeId,
    biomeIndex,
    cols,
    rows,
    tileSize: WORLD_REGION_TILE_SIZE,
    widthPx: cols * WORLD_REGION_TILE_SIZE,
    heightPx: rows * WORLD_REGION_TILE_SIZE,
    collisionGrid,
    terrainSurfaceGrid,
    terrainTileIds,
    terrainTiles,
    spawns,
    gates,
    switches,
    encounterZones,
    interactables,
    lights,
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
  if (doc.levels.length === 0) {
    throw new Error('[ldtkLoader] LDtk document must contain at least one level/sector.');
  }

  const sectors: WorldSectorIR[] = [];
  const sectorById: Record<string, WorldSectorIR> = {};
  for (let i = 0; i < doc.levels.length; i++) {
    const sector = parseSector(doc.levels[i]);
    if (sectorById[sector.id]) {
      throw new Error(`[ldtkLoader] Duplicate sector identifier "${sector.id}".`);
    }
    sectors.push(sector);
    sectorById[sector.id] = sector;
  }

  // Validate SectorGate references deterministically
  for (let i = 0; i < sectors.length; i++) {
    const sec = sectors[i];
    for (let g = 0; g < sec.gates.length; g++) {
      const gate = sec.gates[g];
      const target = sectorById[gate.targetSectorId];
      if (!target) {
        throw new Error(`[ldtkLoader] Gate "${gate.id}" targets unknown sector "${gate.targetSectorId}".`);
      }
      if (!target.spawns.some((sp) => sp.spawnId === gate.targetSpawnId)) {
        throw new Error(
          `[ldtkLoader] Gate "${gate.id}" targets unknown spawnId "${gate.targetSpawnId}" in "${gate.targetSectorId}".`,
        );
      }
    }
  }

  const entrySectorId = meta?.entrySectorId ?? sectors[0].id;
  const entrySector = sectorById[entrySectorId] ?? sectors[0];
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

export function getWorldRegionById(regionId: string): WorldRegionIR | null {
  if (regionId === PILOT_REGION_ID) return getPilotWorldRegion();
  return null;
}
