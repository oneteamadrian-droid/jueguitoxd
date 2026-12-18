import { isRuleEliteAffixId } from '../../data/eliteAffixes';
import { isIncursionProfileId } from '../../data/incursionProfiles';
import { ENCOUNTER_COMPOSITION_MAP, type EncounterCompositionId } from '../../systems/encounterDirector';
import type { RuleEliteAffixId } from '../types';
import {
  WORLD_REGION_TILE_SIZE,
  type EncounterZoneEntityIR,
  type InteractableNodeEntityIR,
  type InteractableNodeKind,
  type PlayerSpawnEntityIR,
  type RegionLightIR,
  type RegionRespawnMode,
  type SectorGateEntityIR,
  type ShortcutSwitchEntityIR,
} from './worldRegionTypes';

export interface LdtkFieldInstance {
  __identifier: string;
  __value: unknown;
}

export interface LdtkEntityInstance {
  __identifier: string;
  iid?: string;
  px: [number, number];
  __pivot?: [number, number];
  width: number;
  height: number;
  fieldInstances: LdtkFieldInstance[];
}

const VALID_INTERACTABLES: ReadonlySet<string> = new Set<InteractableNodeKind>([
  'expedition_portal', 'camp_forge', 'shrine', 'npc_hub', 'reactive_event', 'region_portal',
]);
const VALID_RESPAWN: ReadonlySet<string> = new Set<RegionRespawnMode>(['never', 'on_reenter', 'elite_once']);

export function getLdtkField(fields: readonly LdtkFieldInstance[] | undefined, name: string): unknown {
  if (!fields) return undefined;
  for (let i = 0; i < fields.length; i++) if (fields[i].__identifier === name) return fields[i].__value;
  return undefined;
}

export function getLdtkStr(fields: readonly LdtkFieldInstance[] | undefined, name: string, fallback = ''): string {
  const v = getLdtkField(fields, name);
  return typeof v === 'string' ? v.trim() : fallback;
}

export function getLdtkNum(fields: readonly LdtkFieldInstance[] | undefined, name: string, fallback: number): number {
  const v = getLdtkField(fields, name);
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function getLdtkBool(fields: readonly LdtkFieldInstance[] | undefined, name: string, fallback = false): boolean {
  const v = getLdtkField(fields, name);
  return typeof v === 'boolean' ? v : fallback;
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
    if (typeof id === 'string' && id in ENCOUNTER_COMPOSITION_MAP) valid.push(id as EncounterCompositionId);
  }
  return valid.length > 0 ? valid : ['yunque_y_martillo'];
}

export interface ParsedSectorEntities {
  spawns: PlayerSpawnEntityIR[];
  gates: SectorGateEntityIR[];
  switches: ShortcutSwitchEntityIR[];
  encounterZones: EncounterZoneEntityIR[];
  interactables: InteractableNodeEntityIR[];
}

export function parseLdtkSectorEntities(
  levelId: string,
  rawEntities: readonly LdtkEntityInstance[],
  entScale: number,
): ParsedSectorEntities {
  const spawns: PlayerSpawnEntityIR[] = [];
  const gates: SectorGateEntityIR[] = [];
  const switches: ShortcutSwitchEntityIR[] = [];
  const encounterZones: EncounterZoneEntityIR[] = [];
  const interactables: InteractableNodeEntityIR[] = [];

  for (let i = 0; i < rawEntities.length; i++) {
    const e = rawEntities[i];
    const id = e.iid ?? `${levelId}_${e.__identifier}_${i}`;
    if (e.__identifier === 'PlayerSpawn') {
      const spawnId = getLdtkStr(e.fieldInstances, 'spawnId');
      if (!spawnId) throw new Error(`[ldtkLoader] PlayerSpawn in "${levelId}" missing spawnId.`);
      spawns.push({ kind: 'PlayerSpawn', id, spawnId, ...entityCenter(e, entScale) });
    } else if (e.__identifier === 'SectorGate') {
      const targetSectorId = getLdtkStr(e.fieldInstances, 'targetSectorId');
      const targetSpawnId = getLdtkStr(e.fieldInstances, 'targetSpawnId');
      if (!targetSectorId || !targetSpawnId) {
        throw new Error(`[ldtkLoader] SectorGate in "${levelId}" missing targetSectorId/targetSpawnId.`);
      }
      const lockKey = getLdtkStr(e.fieldInstances, 'lockKey') || undefined;
      const label = getLdtkStr(e.fieldInstances, 'label', targetSectorId);
      gates.push({ kind: 'SectorGate', id, ...entityRect(e, entScale), targetSectorId, targetSpawnId, ...(lockKey ? { lockKey } : {}), label });
    } else if (e.__identifier === 'ShortcutSwitch') {
      const shortcutId = getLdtkStr(e.fieldInstances, 'shortcutId');
      const unlocksGateKey = getLdtkStr(e.fieldInstances, 'unlocksGateKey');
      if (!shortcutId || !unlocksGateKey) {
        throw new Error(`[ldtkLoader] ShortcutSwitch in "${levelId}" missing shortcutId/unlocksGateKey.`);
      }
      const label = getLdtkStr(e.fieldInstances, 'label', 'Activar Atajo');
      switches.push({ kind: 'ShortcutSwitch', id, shortcutId, unlocksGateKey, ...entityCenter(e, entScale), label });
    } else if (e.__identifier === 'EncounterZone') {
      const zoneId = getLdtkStr(e.fieldInstances, 'zoneId', `${levelId}_zone_${i}`);
      const budget = Math.max(4, getLdtkNum(e.fieldInstances, 'budget', 10));
      const squadPool = parseSquadPool(getLdtkField(e.fieldInstances, 'squadPool'));
      const rawRespawn = getLdtkStr(e.fieldInstances, 'respawnMode', 'never');
      const respawnMode: RegionRespawnMode = VALID_RESPAWN.has(rawRespawn) ? (rawRespawn as RegionRespawnMode) : 'never';
      const isElite = getLdtkBool(e.fieldInstances, 'isElite', respawnMode === 'elite_once');
      const rawBoss = getLdtkStr(e.fieldInstances, 'bossId');
      const bossId =
        rawBoss === 'crucible_architect' || rawBoss === 'rift_weaver' || rawBoss === 'aether_sovereign'
          ? rawBoss
          : undefined;
      const miniBossName = getLdtkStr(e.fieldInstances, 'miniBossName') || undefined;
      const rawAffixes = getLdtkField(e.fieldInstances, 'dualAffixes');
      const dualAffixes = Array.isArray(rawAffixes)
        ? rawAffixes.filter((a): a is RuleEliteAffixId => typeof a === 'string' && isRuleEliteAffixId(a))
        : [];
      encounterZones.push({
        kind: 'EncounterZone', id, zoneId, ...entityRect(e, entScale), budget, squadPool, respawnMode, isElite,
        ...(bossId ? { bossId } : {}),
        ...(miniBossName ? { miniBossName } : {}),
        ...(dualAffixes.length > 0 ? { dualAffixes } : {}),
      });
    } else if (e.__identifier === 'InteractableNode') {
      const rawKind = getLdtkStr(e.fieldInstances, 'kind');
      if (!VALID_INTERACTABLES.has(rawKind)) {
        throw new Error(`[ldtkLoader] InteractableNode in "${levelId}" has invalid kind "${rawKind}".`);
      }
      const nodeId = getLdtkStr(e.fieldInstances, 'nodeId', `${levelId}_${rawKind}_${i}`);
      const label = getLdtkStr(e.fieldInstances, 'label', rawKind);
      const radius = Math.max(24, getLdtkNum(e.fieldInstances, 'radius', 36));
      const rawInc = getLdtkStr(e.fieldInstances, 'incursionProfile');
      const incursionProfile = isIncursionProfileId(rawInc) ? rawInc : undefined;
      const waypointId = getLdtkStr(e.fieldInstances, 'waypointId') || undefined;
      const targetRegionId = getLdtkStr(e.fieldInstances, 'targetRegionId') || undefined;
      interactables.push({
        kind: 'InteractableNode', id, nodeId, nodeKind: rawKind as InteractableNodeKind,
        ...entityCenter(e, entScale), radius, label,
        ...(incursionProfile ? { incursionProfile } : {}),
        ...(waypointId ? { waypointId } : {}),
        ...(targetRegionId ? { targetRegionId } : {}),
      });
    }
  }
  return { spawns, gates, switches, encounterZones, interactables };
}

export function parseLdtkSectorLights(
  levelId: string,
  rawLights: readonly LdtkEntityInstance[],
  lightScale: number,
): RegionLightIR[] {
  const lights: RegionLightIR[] = [];
  for (let i = 0; i < rawLights.length; i++) {
    const l = rawLights[i];
    lights.push({
      id: l.iid ?? `${levelId}_light_${i}`,
      ...entityCenter(l, lightScale),
      color: getLdtkStr(l.fieldInstances, 'color', '#f97316'),
      radius: Math.max(32, getLdtkNum(l.fieldInstances, 'radius', 180)),
      flicker: Math.max(0, Math.min(1, getLdtkNum(l.fieldInstances, 'flicker', 0.15))),
    });
  }
  return lights;
}
