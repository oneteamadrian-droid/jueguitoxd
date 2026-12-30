/**
 * What each trade leaves in the room after [Q]. The skill does its work at once; the tool stays and keeps working:
 * a parapet that stops bullets, a beacon that points, a trap where you were, quicklime where nobody gets up again and
 * a charge with its clock running. One of each per person. Tools live among the class zones, so guests see them.
 */
import type { World } from '../../core/World';
import type { ClassSkillZoneEntity, PlayerEntity } from '../../core/types';
import { TRADE_HEX } from '../../data/visualPalette';
import { cutCorpsesInBlast } from '../corpseRising';
import { isEnemyPassiveDamageTarget } from '../enemyTargetability';
import { isEchoWavering } from '../echoWavering';
import { pushClassZone } from './classes/classSkillShared';

export type TradeToolKind = 'parapet' | 'beacon' | 'snare' | 'lime' | 'charge';

export const TOOL_RULES = {
  parapet: { lifeSec: 7, halfWidth: 46, reach: 11, bulletsHeld: 12, heavyCost: 4, ahead: 46, shardRadius: 95, shardDamage: 26, fractureSec: 3 },
  beacon: { lifeSec: 8, radius: 210, everySec: 0.5, markSec: 1.2 },
  snare: { lifeSec: 10, radius: 24, armSec: 0.5, damage: 40, stunSec: 1.6, bossStunSec: 0.5, bleedSec: 4 },
  lime: { lifeSec: 9, radius: 112, everySec: 0.25 },
  charge: { lifeSec: 3.5, radius: 120, damage: 58 },
} as const;

const TOOL_COLORS: Readonly<Record<TradeToolKind, string>> = {
  parapet: TRADE_HEX.iron_vanguard,
  beacon: TRADE_HEX.sigil_acolyte,
  snare: TRADE_HEX.abyss_stalker,
  lime: TRADE_HEX.plague_alchemist,
  charge: TRADE_HEX.chrono_warden,
};

export function isTradeTool(zone: Pick<ClassSkillZoneEntity, 'kind'>): zone is ClassSkillZoneEntity & { kind: TradeToolKind } {
  return zone.kind in TOOL_COLORS;
}

function toolRadius(kind: TradeToolKind): number {
  return kind === 'parapet' ? TOOL_RULES.parapet.halfWidth : TOOL_RULES[kind].radius;
}

/** Leaves the tool on the floor and picks up the one of the same kind that this person had out. */
export function plantTool(world: World, player: PlayerEntity, kind: TradeToolKind, x: number, y: number, angle = 0): ClassSkillZoneEntity {
  world.classSkillZones = world.classSkillZones.filter((z) => z.kind !== kind || z.ownerSlot !== player.slot);
  const { lifeSec } = TOOL_RULES[kind];
  return pushClassZone(world, {
    kind,
    ownerSlot: player.slot,
    x,
    y,
    radius: toolRadius(kind),
    timer: lifeSec,
    maxTimer: lifeSec,
    color: TOOL_COLORS[kind],
    secondaryColor: TOOL_COLORS[kind],
    damage: 0,
    flags: [],
    accumDamage: 0,
    tickAccum: 0,
    angle,
  });
}

function canBeTouched(world: World, at: number): boolean {
  const e = world.enemies[at];
  return isEnemyPassiveDamageTarget(e) && !isEchoWavering(e);
}

function stopBullets(world: World, z: ClassSkillZoneEntity): void {
  const rules = TOOL_RULES.parapet;
  const faceX = Math.cos(z.angle ?? 0);
  const faceY = Math.sin(z.angle ?? 0);
  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'enemy' || (z.accumDamage ?? 0) >= rules.bulletsHeld) return;
    const dx = proj.x - z.x;
    const dy = proj.y - z.y;
    if (Math.abs(dx * faceX + dy * faceY) > rules.reach + proj.radius) return;
    if (Math.abs(dy * faceX - dx * faceY) > rules.halfWidth + proj.radius) return;
    z.accumDamage = (z.accumDamage ?? 0) + (proj.isHeavyTelegraph ? rules.heavyCost : 1);
    world.spawnParticles(proj.x, proj.y, z.color, 4, 130, [1.6, 3]);
    world.projectiles.release(proj);
  });
}

function burstParapet(world: World, owner: PlayerEntity, z: ClassSkillZoneEntity): void {
  const { shardRadius, shardDamage, fractureSec } = TOOL_RULES.parapet;
  world.spawnShockwave(z.x, z.y, shardRadius, z.color, 0.28);
  world.spawnParticles(z.x, z.y, z.color, 18, 260, [2, 5]);
  world.withPlayer(owner, () => {
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!canBeTouched(world, i) || Math.hypot(e.x - z.x, e.y - z.y) > shardRadius + e.radius) continue;
      e.fractureTimer = Math.max(e.fractureTimer ?? 0, fractureSec);
      world.damageEnemy(e, shardDamage, 0, 0, false);
    }
  });
}

function springSnare(world: World, owner: PlayerEntity, z: ClassSkillZoneEntity): boolean {
  const rules = TOOL_RULES.snare;
  if (z.maxTimer - z.timer < rules.armSec) return false;
  const caught = world.enemies.findIndex((e, i) => canBeTouched(world, i) && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius * 0.6);
  if (caught < 0) return false;
  const e = world.enemies[caught];
  e.stunTimer = Math.max(e.stunTimer ?? 0, e.isBoss ? rules.bossStunSec : rules.stunSec);
  e.bleedTimer = Math.max(e.bleedTimer ?? 0, rules.bleedSec);
  world.spawnParticles(z.x, z.y, z.color, 12, 200, [2, 4]);
  world.withPlayer(owner, () => world.damageEnemy(e, rules.damage, 0, 0, true));
  return true;
}

/** One tick of a tool. Returns true when it is spent and must be taken away. */
export function tickTradeTool(world: World, owner: PlayerEntity, z: ClassSkillZoneEntity & { kind: TradeToolKind }, dt: number): boolean {
  const isOver = z.timer <= 0;
  switch (z.kind) {
    case 'parapet': {
      stopBullets(world, z);
      if (!isOver && (z.accumDamage ?? 0) < TOOL_RULES.parapet.bulletsHeld) return false;
      burstParapet(world, owner, z);
      return true;
    }
    case 'snare':
      return springSnare(world, owner, z) || isOver;
    case 'charge': {
      if (!isOver) return false;
      world.withPlayer(owner, () => world.detonateExplosion(z.x, z.y, z.radius, TOOL_RULES.charge.damage, 0, 'explosive', false));
      return true;
    }
    default: {
      z.tickAccum = (z.tickAccum ?? 0) + dt;
      if (z.tickAccum >= TOOL_RULES[z.kind].everySec) {
        z.tickAccum = 0;
        if (z.kind === 'lime') cutCorpsesInBlast(world, z.x, z.y, z.radius);
        else pointEnemies(world, z);
      }
      return isOver;
    }
  }
}

function pointEnemies(world: World, z: ClassSkillZoneEntity): void {
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!canBeTouched(world, i) || Math.hypot(e.x - z.x, e.y - z.y) > z.radius + e.radius) continue;
    e.markTimer = Math.max(e.markTimer ?? 0, TOOL_RULES.beacon.markSec);
  }
}
