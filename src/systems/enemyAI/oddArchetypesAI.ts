/**
 * Five enemies that do not fight like a soldier, one per act:
 * - Camillero: goes to the fallen and stands them up again. Attacks nobody; a blow makes it drop the body.
 * - Vertido: burns the floor it walks on. Shots set its metal until it is a statue, and then one close blow breaks it.
 * - Zurdo: mirrors the steps of the player and fires when they fire.
 * - Quieto: does not move while somebody alive aims at it.
 * - Comensal: comes to dinner. Hurt one and all of them get up.
 */
import { emitCombatPresentationFx } from '../../core/net/combatPresentationFx';
import { ODD_CUE, type FallenPlace, type OddArchetypeId, type OddRuntimeState } from '../../core/oddTypes';
import type { EnemyArchetype, EnemyEntity, PlayerEntity, RoomLayout } from '../../core/types';
import type { StrikeInfo } from '../../core/woundTypes';
import type { World } from '../../core/World';
import { isHumanoidArchetype } from '../../data/levantados';
import { ODD_BY_REGION, ODD_MIN_SQUAD, ODD_RULES } from '../../data/oddRules';
import { createEnemy } from '../../entities/Enemy';
import { normalizeAngleDiff } from '../weapons/weaponBallistics';
import { raiseFromTheFloor } from '../corpseRising';
import { armUnifiedEnemyTelegraph } from '../telegraphSystem';
import { stepHands } from '../wounds';
import { getRoomSolids } from './squadTacticsBrain';
import { hasClearLineOfSight } from './tacticalGeometry';

export const CAMILLERO_LIFTING = 1;
export const VERTIDO_STATUE = 2;
export const QUIETO_STILL = 1;
export const COMENSAL_ANGRY = 1;
const MAX_FALLEN = 12;

/** The dead of each room, by the room itself: another room starts with none. */
const fallenByRoom = new WeakMap<RoomLayout, FallenPlace[]>();

const stateOf = (e: EnemyEntity): OddRuntimeState => (e.odd ??= { homeX: e.x, homeY: e.y });

const ODD_IDS: ReadonlySet<EnemyArchetype> = new Set<EnemyArchetype>(['camillero', 'vertido', 'zurdo', 'quieto', 'comensal'] satisfies OddArchetypeId[]);
export const isOddArchetype = (archetype: EnemyArchetype): archetype is OddArchetypeId => ODD_IDS.has(archetype);

export const isCalmComensal = (e: EnemyEntity): boolean => e.archetype === 'comensal' && e.oddStage !== COMENSAL_ANGRY;
const isStatue = (e: EnemyEntity): boolean => e.archetype === 'vertido' && e.oddStage === VERTIDO_STATUE;

/** Bodies of this kind that hurt nobody by touching them. */
export const isOddHarmless = (e: EnemyEntity): boolean => e.archetype === 'camillero' || isCalmComensal(e) || isStatue(e);

/** Remembers where somebody fell, so a Camillero can come for them. Whoever already got up once stays down. */
export function rememberFallen(world: World, e: EnemyEntity): void {
  if (!isHumanoidArchetype(e.archetype) || e.isBoss || e.risenFromCorpseId !== undefined || e.echoName || e.fallenEchoAllyId) return;
  const list = fallenByRoom.get(world.room) ?? [];
  list.push({ x: e.x, y: e.y, archetype: e.archetype });
  if (list.length > MAX_FALLEN) list.shift();
  fallenByRoom.set(world.room, list);
}

function announce(world: World, e: EnemyEntity, cue: number): void {
  emitCombatPresentationFx(world, { type: 'odd_cue', x: e.x, y: e.y, radius: e.radius, value: cue });
}

/** What a blow does to one of them before it counts. Returns the damage that is left. */
export function onOddStruck(world: World, e: EnemyEntity, damage: number, strike: StrikeInfo | undefined): number {
  if (e.archetype === 'vertido') {
    const rules = ODD_RULES.vertido;
    const close = strike !== undefined && strike.kind !== 'shot';
    if (isStatue(e)) return close ? damage + e.hp + e.shield : damage * rules.statueShotMult;
    if (close) return damage;
    const st = stateOf(e);
    st.crust = (st.crust ?? 0) + damage / Math.max(1, e.maxHp * rules.crustHpShare);
    if (st.crust >= 1) {
      st.statueSec = rules.statueSec;
      e.oddStage = VERTIDO_STATUE;
      e.attackState = 'idle';
      e.telegraphTier = undefined;
      announce(world, e, ODD_CUE.statue);
    }
    // It never dies of the shots that set it.
    return Math.min(damage * rules.softShotMult, Math.max(0.5, e.hp + e.shield - 1));
  }
  if (e.archetype === 'comensal') {
    if (e.oddStage !== COMENSAL_ANGRY) announce(world, e, ODD_CUE.dinnerOver);
    for (const other of world.enemies) if (other.archetype === 'comensal' && !other.dying) other.oddStage = COMENSAL_ANGRY;
  } else if (e.archetype === 'camillero' && strike && e.odd) e.odd.liftSec = 0;
  return damage;
}

function steer(e: EnemyEntity, angle: number, speed: number, dt: number): void {
  const grip = Math.min(1, dt * 7);
  e.angle = angle;
  e.vx += (Math.cos(angle) * speed - e.vx) * grip;
  e.vy += (Math.sin(angle) * speed - e.vy) * grip;
}

function halt(e: EnemyEntity, dt: number): void {
  const damp = Math.pow(0.72, dt * 60);
  e.vx *= damp;
  e.vy *= damp;
}

function stepCamillero(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, speedMult: number): void {
  const rules = ODD_RULES.camillero;
  const st = stateOf(e);
  e.oddStage = 0;
  const fallen = fallenByRoom.get(world.room) ?? [];
  let best = -1;
  let bestDist: number = rules.searchPx;
  if ((st.lifted ?? 0) < rules.maxLifted) {
    fallen.forEach((f, i) => {
      const d = Math.hypot(f.x - e.x, f.y - e.y);
      if (d < bestDist) { bestDist = d; best = i; }
    });
  }
  const speed = e.baseSpeed * speedMult;
  if (best < 0) {
    st.liftSec = 0;
    const dist = Math.hypot(player.x - e.x, player.y - e.y);
    if (dist < rules.keepAwayPx) steer(e, Math.atan2(e.y - player.y, e.x - player.x), speed, dt);
    else halt(e, dt);
    return;
  }
  const body = fallen[best];
  if (bestDist > rules.reachPx) {
    st.liftSec = 0;
    steer(e, Math.atan2(body.y - e.y, body.x - e.x), speed, dt);
    return;
  }
  halt(e, dt);
  e.oddStage = CAMILLERO_LIFTING;
  st.liftSec = (st.liftSec ?? 0) + dt;
  if (st.liftSec < rules.liftSec) return;
  st.liftSec = 0;
  st.lifted = (st.lifted ?? 0) + 1;
  fallen.splice(best, 1);
  announce(world, e, ODD_CUE.lifted);
  raiseFromTheFloor(world, body.archetype, body);
}

function stepVertido(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, speedMult: number): void {
  const rules = ODD_RULES.vertido;
  const st = stateOf(e);
  if ((st.statueSec ?? 0) > 0) {
    st.statueSec = Math.max(0, (st.statueSec ?? 0) - dt);
    e.vx = 0;
    e.vy = 0;
    if (st.statueSec <= 0) { st.crust = 0.4; e.oddStage = 1; }
    return;
  }
  st.crust = Math.max(0, (st.crust ?? 0) - rules.meltPerSec * dt);
  e.oddStage = st.crust > 0.45 ? 1 : 0;
  st.puddleSec = (st.puddleSec ?? rules.puddleEverySec) - dt;
  if (st.puddleSec <= 0) {
    st.puddleSec = rules.puddleEverySec;
    world.statusZones.push({ id: world.allocId(), kind: 'fire', x: e.x, y: e.y + e.radius * 0.5, radius: rules.puddleRadius, life: rules.puddleSec, maxLife: rules.puddleSec });
  }
  if (stepHands(world, e, player, dt, 'Vertido')) return;
  // The more it has set, the slower it goes.
  steer(e, Math.atan2(player.y - e.y, player.x - e.x), e.baseSpeed * speedMult * (1 - st.crust * 0.55), dt);
}

function stepZurdo(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, speedMult: number): void {
  const rules = ODD_RULES.zurdo;
  const st = stateOf(e);
  const dx = e.x - player.x;
  const dy = e.y - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  // A mirror stands between the two: a step to the side is the same step, a step forward comes to meet you.
  const along = player.vx * nx + player.vy * ny;
  const drift = Math.max(-1, Math.min(1, (rules.keepPx - dist) / 90)) * e.baseSpeed * rules.driftSpeedMult * speedMult;
  const grip = Math.min(1, dt * 9);
  e.vx += (player.vx - 2 * along * nx + nx * drift - e.vx) * grip;
  e.vy += (player.vy - 2 * along * ny + ny * drift - e.vy) * grip;
  e.angle = Math.atan2(-dy, -dx);

  const heard = world.shotsFired > (st.shotsSeen ?? world.shotsFired);
  st.shotsSeen = world.shotsFired;
  if (e.attackState === 'windup') {
    e.attackTimer -= dt;
    if (e.attackTimer > 0) return;
    e.attackState = 'idle';
    e.telegraphTier = undefined;
    e.attackCooldown = rules.cooldownSec;
    const at = e.telegraphAngle;
    world.spawnProjectile({
      owner: 'enemy', kind: 'enemy', x: e.x + Math.cos(at) * (e.radius + 8), y: e.y + Math.sin(at) * (e.radius + 8),
      vx: Math.cos(at) * rules.shotSpeed, vy: Math.sin(at) * rules.shotSpeed,
      radius: 5.5, damage: 1, damageAmount: 1, maxLife: 1.8, pierceLeft: 0, color: '#f43f5e',
    });
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, variant: 'mirror_shot' });
    return;
  }
  if (!heard || e.attackCooldown > 0 || player.hp <= 0 || dist > rules.rangePx || !hasClearLineOfSight(getRoomSolids(world), e.x, e.y, player.x, player.y)) return;
  e.telegraphAngle = e.angle;
  armUnifiedEnemyTelegraph(world, e, 'T1', rules.windupSec);
}

/** Somebody alive points a weapon at it with nothing in between. */
export function isBeingAimedAt(world: World, e: EnemyEntity): boolean {
  const rules = ODD_RULES.quieto;
  return world.players.some((p) =>
    p.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= rules.aimRangePx &&
    Math.abs(normalizeAngleDiff(Math.atan2(e.y - p.y, e.x - p.x), p.aimAngle)) <= rules.aimHalfAngleRad &&
    hasClearLineOfSight(getRoomSolids(world), p.x, p.y, e.x, e.y));
}

function stepQuieto(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, speedMult: number): void {
  if (isBeingAimedAt(world, e)) {
    e.oddStage = QUIETO_STILL;
    e.vx = 0;
    e.vy = 0;
    // The blow it had begun waits with it.
    if (e.attackState === 'windup') { e.attackState = 'idle'; e.telegraphTier = undefined; }
    return;
  }
  e.oddStage = 0;
  if (stepHands(world, e, player, dt, 'Quieto')) return;
  steer(e, Math.atan2(player.y - e.y, player.x - e.x), e.baseSpeed * speedMult, dt);
}

function stepComensal(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, speedMult: number): void {
  const rules = ODD_RULES.comensal;
  const st = stateOf(e);
  if (!isCalmComensal(e)) {
    if (!stepHands(world, e, player, dt, 'Un Comensal')) steer(e, Math.atan2(player.y - e.y, player.x - e.x), e.baseSpeed * rules.angrySpeedMult * speedMult, dt);
    return;
  }
  e.attackState = 'idle';
  // Dinner is over when nobody else is left: they go back the way they came.
  const over = world.livingEnemyCount() === 0;
  let x = st.homeX;
  let y = st.homeY;
  if (!over) {
    const guests = world.enemies.filter((o) => o.archetype === 'comensal' && !o.dying);
    x = guests.reduce((sum, o) => sum + (o.odd?.homeX ?? o.x), 0) / guests.length;
    y = guests.reduce((sum, o) => sum + (o.odd?.homeY ?? o.y), 0) / guests.length;
  }
  // Something in the way does not keep them in the room for ever.
  st.leaveSec = over ? (st.leaveSec ?? 0) + dt : 0;
  if (Math.hypot(x - e.x, y - e.y) > (over ? e.radius : rules.arrivePx) && st.leaveSec < rules.leaveMaxSec) {
    steer(e, Math.atan2(y - e.y, x - e.x), e.baseSpeed * speedMult * (over ? rules.leaveSpeedMult : 1), dt);
    return;
  }
  halt(e, dt);
  if (!over) { e.angle = Math.atan2(y - e.y, x - e.x); return; }
  const at = world.enemies.indexOf(e);
  if (at >= 0) world.enemies.splice(at, 1);
}

/** Host/solo. Returns true when the body is one of the five and has already moved. */
export function stepOddArchetype(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, ambientOnly: boolean, speedMult: number): boolean {
  if (!isOddArchetype(e.archetype)) return false;
  if (ambientOnly) halt(e, dt);
  else if (e.archetype === 'camillero') stepCamillero(world, e, player, dt, speedMult);
  else if (e.archetype === 'vertido') stepVertido(world, e, player, dt, speedMult);
  else if (e.archetype === 'zurdo') stepZurdo(world, e, player, dt, speedMult);
  else if (e.archetype === 'quieto') stepQuieto(world, e, player, dt, speedMult);
  else stepComensal(world, e, player, dt, speedMult);
  return true;
}

/** Puts the one of this act in a squad that has just come in, in place of its last ordinary soldiers. */
export function injectActOddity(world: World, regionId: string): void {
  const odd = ODD_BY_REGION[regionId];
  if (!odd || world.enemies.length < ODD_MIN_SQUAD || !world.rngs.ai.chance(odd.chance)) return;
  const taken = world.enemies.filter((e) => !e.isElite && !e.isBoss && !e.echoName && !e.fallenEchoAllyId && !e.truceHold && (!e.mareaRank || e.mareaRank === 'orillero')).slice(-1);
  if (taken.length === 0) return;
  const at = { x: taken[0].x, y: taken[0].y };
  world.enemies.splice(world.enemies.indexOf(taken[0]), 1);
  for (let i = 0; i < odd.count; i++) {
    const spot = i === 0 ? at : { x: at.x + Math.cos(i * 2.1) * 58, y: at.y + Math.sin(i * 2.1) * 58 };
    world.enemies.push(createEnemy(world.allocId(), odd.id, spot, Math.max(1, world.room.floorNumber), world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount }));
  }
}
