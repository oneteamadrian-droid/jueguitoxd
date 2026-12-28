/**
 * Bodies that get up. In a Rift room a dead soldier beats twice per second and stands again at 4.11 s unless somebody
 * cuts it with a blade or a blast. Solo/host authoritative: guests only read `runtime.risingCorpses`. The timer is
 * simulation time and the Levantado rolls from its own seeded stream, so same-seed runs stay identical.
 */
import type { ActorFaction, RisingCorpse } from '../core/factionTypes';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { isRiftPresentInRoom } from '../core/world/riftRoom';
import { CORPSE_RULES, isHumanoidArchetype } from '../data/levantados';
import { isResonanteArchetype } from '../data/resonanteEntities';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../entities/Enemy';
import { isReyesDown } from './reyesState';
import { isTruceBody, layTruceBody, mayLeaveTruceBody } from './truceState';
import { normalizeAngleDiff } from './weapons/weaponBallistics';

/** Absorbs the rounding left after adding many frame steps to a timer. */
const TIMER_EPSILON = 1e-6;
const RISE_ATTACK_DELAY_SEC = 0.6;

export function isLevantado(e: EnemyEntity): boolean {
  return e.risenFromCorpseId !== undefined;
}

/** Side of an enemy from what it is, for guests and for runs saved before sides existed. */
export function resolveEnemyFaction(e: EnemyEntity): ActorFaction {
  return isLevantado(e) || isResonanteArchetype(e.archetype) || e.echoName || e.fallenEchoAllyId ? 'levantado' : 'marea';
}

export function hasBeatingCorpses(world: World): boolean {
  return world.runtime.risingCorpses.length > 0;
}

/** Nobody left to fight and nobody about to stand up, Reyes included. A Levantado counts as a living enemy. */
export function isRoomPacified(world: World): boolean {
  return !hasBeatingCorpses(world) && world.livingEnemyCount() === 0 && !isReyesDown(world);
}

function canLeaveBeatingCorpse(e: EnemyEntity): boolean {
  return isHumanoidArchetype(e.archetype) && !e.isBoss && e.faction === 'marea' && !e.echoName && !e.fallenEchoAllyId;
}

/** Called once per death. Past the cap, or outside a Rift room, the body is only remains on the floor. */
export function tryLeaveBeatingCorpse(world: World, e: EnemyEntity): boolean {
  const corpses = world.runtime.risingCorpses;
  if (world.netRole === 'client' || corpses.length >= CORPSE_RULES.maxBeating) return false;
  if (!canLeaveBeatingCorpse(e) || !isRiftPresentInRoom(world) || !mayLeaveTruceBody(world)) return false;
  corpses.push({
    id: e.id,
    archetype: e.archetype,
    x: e.x,
    y: e.y,
    angle: Math.atan2(e.lastHitDirY ?? 0, e.lastHitDirX ?? 1),
    radius: e.radius,
    isElite: e.isElite,
    elapsed: 0,
    maxHp: e.maxHp,
    baseSpeed: e.baseSpeed,
  });
  layTruceBody(world, e.id);
  return true;
}

function cutCorpses(world: World, isTouched: (corpse: RisingCorpse) => boolean): number {
  const corpses = world.runtime.risingCorpses;
  if (world.netRole === 'client' || corpses.length === 0) return 0;
  const cut = corpses.filter((c) => !c.risenAs && !isTruceBody(world, c.id) && isTouched(c));
  if (cut.length === 0) return 0;
  world.runtime.risingCorpses = corpses.filter((c) => !cut.includes(c));
  for (const c of cut) emitCombatPresentationFx(world, { type: 'corpse_cut', x: c.x, y: c.y, radius: c.radius });
  return cut.length;
}

/**
 * Cuts every body inside a swing, with the same reach test the swing uses on enemies. Call it after the swing has
 * dealt its damage: the blade that kills also cuts.
 */
export function cutCorpsesInMeleeArc(world: World, player: PlayerEntity, range: number, arcHalf: number, nearPx: number): number {
  return cutCorpses(world, (c) => {
    const dx = c.x - player.x;
    const dy = c.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > range + c.radius) return false;
    return dist <= player.radius + c.radius + nearPx || Math.abs(normalizeAngleDiff(Math.atan2(dy, dx), player.aimAngle)) <= arcHalf;
  });
}

/** Cuts every body an explosive blast touches, whoever set it off. */
export function cutCorpsesInBlast(world: World, x: number, y: number, radius: number): number {
  return cutCorpses(world, (c) => Math.hypot(c.x - x, c.y - y) <= radius + c.radius);
}

/** The body fell where nobody can reach it. */
export function removeBeatingCorpse(world: World, corpseId: number): void {
  world.runtime.risingCorpses = world.runtime.risingCorpses.filter((c) => c.id !== corpseId);
}

function raiseLevantado(world: World, corpse: RisingCorpse): EnemyEntity {
  const rng = new SeededRng(`${world.seed}:levantado:${world.room.roomNumber}:${corpse.id}`);
  const e = createEnemy(world.allocId(), corpse.archetype, corpse, Math.max(1, world.room.floorNumber), rng, {
    isElite: corpse.isElite,
    noHpBloat: true,
  });
  e.faction = 'levantado';
  e.risenFromCorpseId = corpse.id;
  if (corpse.risenAs) e.risenAs = corpse.risenAs;
  e.radius = corpse.radius;
  e.baseRadius = corpse.radius;
  e.maxHp = Math.max(1, Math.round(corpse.maxHp * CORPSE_RULES.risenHpFraction));
  e.hp = e.maxHp;
  e.baseSpeed = corpse.baseSpeed * CORPSE_RULES.risenSpeedFraction;
  e.speed = e.baseSpeed;
  e.attackCooldown = Math.max(e.attackCooldown, RISE_ATTACK_DELAY_SEC);
  world.enemies.push(e);
  emitCombatPresentationFx(world, { type: 'levantado_rise', x: e.x, y: e.y, radius: e.radius });
  return e;
}

/** Host/solo tick, once per simulation step. */
export function updateCorpseRisingSystem(world: World, dt: number): void {
  if (world.netRole === 'client' || dt <= 0) return;
  if (!world.runtime.riftWarningSent && isRiftPresentInRoom(world)) {
    world.runtime.riftWarningSent = true;
    world.bus.emit('riftRoomEntered', { roomNumber: world.room.roomNumber });
  }
  if (!hasBeatingCorpses(world)) return;
  const risen: RisingCorpse[] = [];
  for (const c of world.runtime.risingCorpses) {
    // The blow still pushes the body for a moment after it dies.
    const falling = world.enemies.find((e) => e.id === c.id && e.dying);
    if (falling) {
      c.x = falling.x;
      c.y = falling.y;
    }
    c.elapsed += dt;
    if (c.elapsed >= CORPSE_RULES.riseSec - TIMER_EPSILON) risen.push(c);
  }
  if (risen.length === 0) return;
  world.runtime.risingCorpses = world.runtime.risingCorpses.filter((c) => !risen.includes(c));
  for (const c of risen) raiseLevantado(world, c);
}

/** Second death: remains on the floor and nothing else. No score, loot, mastery, codex or kill hooks. */
export function settleLevantadoDeath(world: World, e: EnemyEntity): void {
  emitCombatPresentationFx(world, { type: 'levantado_fall', x: e.x, y: e.y, radius: e.radius });
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Bodies of a save: anything missing or broken is dropped, so runs saved before this feature resume with none. */
export function sanitizeRisingCorpses(raw: unknown): RisingCorpse[] {
  if (!Array.isArray(raw)) return [];
  const out: RisingCorpse[] = [];
  for (const entry of raw as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { id, archetype, x, y, angle, radius, isElite, elapsed, maxHp, baseSpeed, risenAs } = entry as Partial<RisingCorpse>;
    if (!archetype || !(archetype in ENEMY_CONFIGS) || !isHumanoidArchetype(archetype)) continue;
    if (!finite(id) || !finite(x) || !finite(y) || !finite(angle) || !finite(elapsed)) continue;
    if (!finite(radius) || radius <= 0 || !finite(maxHp) || maxHp <= 0 || !finite(baseSpeed) || baseSpeed <= 0) continue;
    const isSomebody = risenAs === 'reyes';
    if (out.some((c) => c.id === id) || (!isSomebody && out.length >= CORPSE_RULES.maxBeating)) continue;
    out.push({
      id, archetype, x, y, angle, radius, isElite: isElite === true,
      elapsed: Math.max(0, Math.min(CORPSE_RULES.riseSec, elapsed)), maxHp, baseSpeed,
      ...(isSomebody ? { risenAs } : {}),
    });
  }
  return out;
}
