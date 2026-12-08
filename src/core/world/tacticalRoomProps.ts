/**
 * Deterministic Tactical Interactable Room Props (5 distinct families) & Biome Room Visual Themes.
 * Pure headless simulation (zero DOM, strictly deterministic via SeededRng & combatCaps).
 * Runtime state lives in a WeakMap keyed by World so World.ts stays strictly under its line lock.
 */
import type {
  BiomeId,
  NetTacticalPropState,
  ObstacleRect,
  PlayerEntity,
  RoomLayout,
  RoomShape,
  RoomVisualTheme,
  TacticalPropKind,
  TacticalPropSpawn,
  TacticalPropState,
  Vec2,
} from '../types';
import type { World } from '../World';
import type { SeededRng } from '../../engine/SeededRng';
import { pointInsideObstacles, rectsOverlap } from '../room/roomGeometry';
import {
  resolveBarricadeShatter,
  resolveConduitSwitch,
  resolveElementalRelay,
  resolvePillarCollapse,
  resolveRiskAltarActivation,
} from './tacticalPropResolvers';

export interface TacticalPropEntity {
  id: number;
  kind: TacticalPropKind;
  biomeId: BiomeId;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  state: TacticalPropState;
  telegraphTimer: number;
  maxTelegraphTimer: number;
  cooldownTimer: number;
  maxCooldownTimer: number;
  dirAngle: number;
  hitFlashTimer: number;
  collapseAnimTimer: number;
  triggeredBySlot: number;
}

interface WorldPropRuntime {
  props: TacticalPropEntity[];
  rubbleVersion: number;
}

const worldPropMap = new WeakMap<World, WorldPropRuntime>();

export const BIOME_VISUAL_THEMES: Record<BiomeId, readonly RoomVisualTheme[]> = {
  tech: ['tech_server_vault', 'tech_maintenance_bay', 'tech_reactor_gallery', 'tech_outskirts_gate'],
  lava: ['lava_basalt_bridge', 'lava_sunken_forge', 'lava_magma_chamber', 'lava_slag_foundry'],
  ice: ['ice_fractured_glacier', 'ice_prismatic_gallery', 'ice_frozen_vault', 'ice_cryo_observatory'],
  toxic: ['toxic_spore_nursery', 'toxic_corrosive_drain', 'toxic_fallen_greenhouse', 'toxic_sludge_cistern'],
  void: ['void_astral_observatory', 'void_suspended_rift', 'void_monolith_threshold', 'void_eclipse_nave'],
};

export const TACTICAL_PROP_FAMILIES: readonly TacticalPropKind[] = [
  'collapsible_pillar',
  'elemental_relay',
  'conduit_switch',
  'risk_altar',
  'destructible_barricade',
] as const;

export function pickRoomVisualTheme(
  biomeId: BiomeId,
  roomNumber: number,
  shape: RoomShape,
  isBonusRoom: boolean,
  rng: SeededRng,
): RoomVisualTheme {
  if (isBonusRoom) return 'sanctuary_courtyard';
  const pool = BIOME_VISUAL_THEMES[biomeId] ?? BIOME_VISUAL_THEMES.tech;
  const shapeBias = shape === 'gallery' ? 2 : shape === 'cathedral' ? 3 : shape === 'l_wing' ? 1 : 0;
  return pool[(roomNumber + shapeBias + rng.int(0, pool.length - 1)) % pool.length];
}

/** Pure deterministic fallback (never touches RNG) for rooms constructed without roomVisualTheme. */
export function resolveRoomVisualTheme(room: RoomLayout): RoomVisualTheme {
  if (room.roomVisualTheme) return room.roomVisualTheme;
  if (room.isBonusRoom) return 'sanctuary_courtyard';
  const pool = BIOME_VISUAL_THEMES[room.biomeId] ?? BIOME_VISUAL_THEMES.tech;
  return pool[Math.abs(room.roomNumber * 7 + room.biomeIndex * 3 + room.width) % pool.length];
}

export interface GenerateTacticalPropsParams {
  biomeId: BiomeId;
  roomNumber: number;
  isBossRoom: boolean;
  isBonusRoom: boolean;
  width: number;
  height: number;
  wall: number;
  playerSpawn: Vec2;
  doorZones: readonly ObstacleRect[];
  wallBlocks: readonly ObstacleRect[];
  obstacles: readonly ObstacleRect[];
  avoidPoints: readonly Vec2[];
  rng: SeededRng;
}

function propRadiusFor(kind: TacticalPropKind): number {
  if (kind === 'collapsible_pillar' || kind === 'destructible_barricade' || kind === 'risk_altar') return 22;
  return kind === 'elemental_relay' ? 20 : 19;
}

function propMaxHpFor(kind: TacticalPropKind): number {
  if (kind === 'collapsible_pillar') return 55;
  if (kind === 'destructible_barricade') return 44;
  if (kind === 'risk_altar') return 999;
  return kind === 'elemental_relay' ? 30 : 25;
}

export function generateRoomTacticalProps(params: GenerateTacticalPropsParams): TacticalPropSpawn[] {
  const { biomeId, roomNumber, isBossRoom, isBonusRoom, width, height, wall, playerSpawn, doorZones, wallBlocks, obstacles, avoidPoints, rng } = params;
  if (isBonusRoom) return [];

  const allSolids = [...wallBlocks, ...obstacles];
  const areaFactor = (width * height) / (1280 * 800);
  const desiredCount = isBossRoom ? 3 : Math.max(2, Math.min(4, Math.round(2 + areaFactor * 1.15 + (rng.chance(0.45) ? 1 : 0))));
  const kinds: TacticalPropKind[] = [];

  if (isBossRoom) {
    kinds.push('collapsible_pillar', 'elemental_relay', 'collapsible_pillar');
  } else {
    const corePool: TacticalPropKind[] = ['collapsible_pillar', 'elemental_relay', 'conduit_switch', 'destructible_barricade'];
    const startIdx = (roomNumber + rng.int(0, corePool.length - 1)) % corePool.length;
    for (let i = 0; i < desiredCount; i++) kinds.push(corePool[(startIdx + i) % corePool.length]);
    if (rng.chance(0.30)) kinds[kinds.length - 1] = 'risk_altar';
  }

  const out: TacticalPropSpawn[] = [];
  const margin = wall + 115;
  for (let idx = 0; idx < kinds.length; idx++) {
    const kind = kinds[idx];
    const radius = propRadiusFor(kind);
    for (let tries = 0; tries < 60; tries++) {
      const px = Math.round(rng.range(margin, width - margin));
      const py = Math.round(rng.range(margin, height - margin));
      if (Math.hypot(px - playerSpawn.x, py - playerSpawn.y) < 170) continue;
      const box: ObstacleRect = { x: px - radius, y: py - radius, w: radius * 2, h: radius * 2 };
      if (doorZones.some((dz) => rectsOverlap(box, dz, 54))) continue;
      if (pointInsideObstacles(px, py, radius + 48, allSolids)) continue;
      if (avoidPoints.some((pt) => Math.hypot(pt.x - px, pt.y - py) < 82)) continue;
      if (out.some((o) => Math.hypot(o.x - px, o.y - py) < 150)) continue;

      const toCenter = Math.atan2(height * 0.5 - py, width * 0.5 - px);
      const cardinal = Math.round(toCenter / (Math.PI * 0.5)) * (Math.PI * 0.5);
      out.push({
        id: roomNumber * 100 + idx + 1,
        kind,
        biomeId,
        x: px,
        y: py,
        radius,
        facingAngle: kind === 'conduit_switch' || kind === 'destructible_barricade' ? cardinal : 0,
      });
      break;
    }
  }
  return out;
}

function getRuntime(world: World): WorldPropRuntime {
  let rt = worldPropMap.get(world);
  if (!rt) {
    rt = { props: [], rubbleVersion: 0 };
    worldPropMap.set(world, rt);
  }
  return rt;
}

export function initWorldTacticalProps(world: World): void {
  const rt = getRuntime(world);
  const spawns = world.room.tacticalPropSpawns ?? [];
  rt.props = spawns.map((s) => {
    const maxHp = propMaxHpFor(s.kind);
    return {
      id: s.id,
      kind: s.kind,
      biomeId: s.biomeId,
      x: s.x,
      y: s.y,
      radius: s.radius,
      hp: maxHp,
      maxHp,
      state: 'intact',
      telegraphTimer: 0,
      maxTelegraphTimer: s.kind === 'elemental_relay' ? 0.35 : 0.55,
      cooldownTimer: 0,
      maxCooldownTimer: s.kind === 'conduit_switch' ? 8.5 : 7.5,
      dirAngle: s.facingAngle,
      hitFlashTimer: 0,
      collapseAnimTimer: 0,
      triggeredBySlot: 0,
    };
  });
  rt.rubbleVersion += 1;
}

export function getWorldTacticalProps(world: World): TacticalPropEntity[] {
  return getRuntime(world).props;
}

export function getWorldRubbleVersion(world: World): number {
  return getRuntime(world).rubbleVersion;
}

export function buildNetTacticalProps(world: World): NetTacticalPropState[] {
  return getRuntime(world).props.map((p) => ({
    id: p.id,
    kind: p.kind,
    biomeId: p.biomeId,
    x: Math.round(p.x),
    y: Math.round(p.y),
    radius: p.radius,
    hp: Math.round(p.hp),
    maxHp: p.maxHp,
    state: p.state,
    telegraphTimer: Math.round(p.telegraphTimer * 100) / 100,
    cooldownTimer: Math.round(p.cooldownTimer * 100) / 100,
    dirAngle: Math.round(p.dirAngle * 100) / 100,
  }));
}

export function applyNetTacticalProps(world: World, states: readonly NetTacticalPropState[]): void {
  const rt = getRuntime(world);
  const existing = new Map<number, TacticalPropEntity>();
  for (const p of rt.props) existing.set(p.id, p);
  let rubbleChanged = false;
  rt.props = states.map((s) => {
    const prev = existing.get(s.id);
    if (prev && prev.state !== 'collapsed' && s.state === 'collapsed') rubbleChanged = true;
    return {
      id: s.id,
      kind: s.kind,
      biomeId: s.biomeId,
      x: s.x,
      y: s.y,
      radius: s.radius,
      hp: s.hp,
      maxHp: s.maxHp,
      state: s.state,
      telegraphTimer: s.telegraphTimer,
      maxTelegraphTimer: s.kind === 'elemental_relay' ? 0.35 : 0.55,
      cooldownTimer: s.cooldownTimer,
      maxCooldownTimer: s.kind === 'conduit_switch' ? 8.5 : 7.5,
      dirAngle: s.dirAngle,
      hitFlashTimer: prev ? Math.max(0, prev.hitFlashTimer) : 0,
      collapseAnimTimer: prev && prev.state !== 'collapsed' && s.state === 'collapsed' ? 0.42 : (prev?.collapseAnimTimer ?? 0),
      triggeredBySlot: prev?.triggeredBySlot ?? 0,
    };
  });
  if (rubbleChanged) rt.rubbleVersion += 1;
}

export function isSolidTacticalProp(prop: TacticalPropEntity): boolean {
  if (prop.kind === 'collapsible_pillar') return prop.state === 'intact' || prop.state === 'telegraph';
  if (prop.kind === 'destructible_barricade') return prop.state === 'intact';
  return false;
}

export function isNearInteractableTacticalProp(world: World, actor?: PlayerEntity): TacticalPropEntity | null {
  const p = actor ?? world.player;
  const props = getRuntime(world).props;
  let best: TacticalPropEntity | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    if (prop.state !== 'intact') continue;
    if (prop.kind !== 'elemental_relay' && prop.kind !== 'conduit_switch' && prop.kind !== 'risk_altar') continue;
    const d = Math.hypot(p.x - prop.x, p.y - prop.y);
    if (d <= prop.radius + p.radius + 54 && d < bestDist) {
      bestDist = d;
      best = prop;
    }
  }
  return best;
}

function beginPropTelegraph(
  world: World,
  prop: TacticalPropEntity,
  duration: number,
  angle: number,
  slot: number,
  callout: string,
  color: string,
): void {
  prop.state = 'telegraph';
  prop.telegraphTimer = duration;
  prop.maxTelegraphTimer = duration;
  prop.dirAngle = angle;
  prop.triggeredBySlot = slot;
  world.spawnFloatingText(prop.x, prop.y - 34, callout, color, 1.02);
  world.spawnParticles(prop.x, prop.y, color, 10, 175, [2, 4.2]);
  world.bus.emit('tacticalPropTriggered', {
    propId: prop.id,
    kind: prop.kind,
    action: 'telegraph',
    x: prop.x,
    y: prop.y,
    biomeId: prop.biomeId,
  });
}

export function interactWithNearbyTacticalProp(world: World, actor?: PlayerEntity): boolean {
  const p = actor ?? world.player;
  const prop = isNearInteractableTacticalProp(world, p);
  if (!prop) return false;
  if (prop.kind === 'risk_altar') {
    resolveRiskAltarActivation(world, prop, p.slot);
    return true;
  }
  if (prop.kind === 'elemental_relay') {
    beginPropTelegraph(world, prop, 0.35, prop.dirAngle, p.slot, '¡RELEVO CARGANDO!', '#fbbf24');
    return true;
  }
  if (prop.kind === 'conduit_switch') {
    beginPropTelegraph(world, prop, 0.55, prop.dirAngle, p.slot, '¡CONDUCTO SOBRECARGADO!', '#38bdf8');
    return true;
  }
  return false;
}

export function damageTacticalProp(
  world: World,
  prop: TacticalPropEntity,
  damage: number,
  impactAngle: number,
  isPulse = false,
  attackerSlot = world.player.slot,
): boolean {
  if (prop.state !== 'intact' || prop.kind === 'risk_altar') return false;
  prop.hitFlashTimer = 0.14;
  if (prop.kind === 'elemental_relay') {
    beginPropTelegraph(world, prop, 0.35, impactAngle, attackerSlot, '¡RELEVO ACTIVADO!', '#fbbf24');
    return true;
  }
  if (prop.kind === 'conduit_switch') {
    beginPropTelegraph(world, prop, 0.55, prop.dirAngle, attackerSlot, '¡CONDUCTO ACTIVADO!', '#38bdf8');
    return true;
  }

  const effectiveDmg = isPulse ? Math.max(damage, prop.maxHp) : Math.max(8, damage);
  prop.hp = Math.max(0, prop.hp - effectiveDmg);
  world.spawnParticles(prop.x, prop.y, '#d6d3cb', 6, 150, [1.8, 3.6]);
  if (prop.hp <= 0) {
    if (prop.kind === 'collapsible_pillar') {
      beginPropTelegraph(world, prop, 0.55, impactAngle, attackerSlot, '¡PILAR COLAPSANDO!', '#d92638');
      return true;
    }
    if (prop.kind === 'destructible_barricade') {
      const rt = getRuntime(world);
      resolveBarricadeShatter(world, prop, impactAngle, attackerSlot, () => {
        rt.rubbleVersion += 1;
      });
      return true;
    }
  }
  return false;
}

export function applyPulseToTacticalProps(world: World, x: number, y: number, radius: number, slot: number): void {
  const props = getRuntime(world).props;
  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    if (prop.state !== 'intact') continue;
    if (Math.hypot(prop.x - x, prop.y - y) <= radius + prop.radius) {
      damageTacticalProp(world, prop, 60, Math.atan2(prop.y - y, prop.x - x), true, slot);
    }
  }
}

export function applyMeleeToTacticalProps(
  world: World,
  x: number,
  y: number,
  aimAngle: number,
  range: number,
  arcHalf: number,
  damage: number,
  slot: number,
): void {
  const props = getRuntime(world).props;
  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    if (prop.state !== 'intact' || prop.kind === 'risk_altar') continue;
    const dx = prop.x - x;
    const dy = prop.y - y;
    if (Math.hypot(dx, dy) <= range + prop.radius) {
      const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - aimAngle), Math.cos(Math.atan2(dy, dx) - aimAngle)));
      if (diff <= arcHalf + 0.16) damageTacticalProp(world, prop, Math.max(damage, 30), aimAngle, false, slot);
    }
  }
}

export function updateTacticalRoomProps(world: World, dt: number): void {
  const rt = getRuntime(world);
  for (let i = 0; i < rt.props.length; i++) {
    const prop = rt.props[i];
    if (prop.hitFlashTimer > 0) prop.hitFlashTimer = Math.max(0, prop.hitFlashTimer - dt);
    if (prop.collapseAnimTimer > 0) prop.collapseAnimTimer = Math.max(0, prop.collapseAnimTimer - dt);

    if (prop.state === 'telegraph') {
      prop.telegraphTimer -= dt;
      if (prop.telegraphTimer <= 0) {
        prop.telegraphTimer = 0;
        if (prop.kind === 'collapsible_pillar') {
          resolvePillarCollapse(world, prop, () => {
            rt.rubbleVersion += 1;
          });
        } else if (prop.kind === 'elemental_relay') {
          resolveElementalRelay(world, prop);
        } else if (prop.kind === 'conduit_switch') {
          resolveConduitSwitch(world, prop);
        }
      }
    } else if (prop.state === 'cooldown') {
      prop.cooldownTimer -= dt;
      if (prop.cooldownTimer <= 0) {
        prop.cooldownTimer = 0;
        prop.state = 'intact';
        prop.hp = prop.maxHp;
      }
    }
  }
}
