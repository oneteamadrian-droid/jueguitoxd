/**
 * Nadir and Anhel once they are an echo. The Rift recorded how each of them fought, and that is how you know who it is:
 * - Nadir stands where she was and shoots three times. The first always goes past.
 * - Anhel walks with the lantern and says three names. Each one is a light that closes on the floor, and the third is
 *   yours. Whoever lies inside a light when it closes gets up.
 * They only look for the players. Host and solo only. Pure headless TypeScript (no RNG).
 */
import type { FallenEchoState } from '../core/enemyEntityTypes';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { EnemyEntity, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { getStageEnemyProjSpeedMultiplier } from '../data/balance';
import { ANHEL_ECHO, NADIR_ECHO, NAMELESS } from '../data/fallenEchoes';
import { FIGURE_HEX } from '../data/visualPalette';
import { raiseBodiesInside } from './corpseRising';
import { computeAdaptiveLeadAngle } from './enemyAI/reactiveEnemyBehaviors';
import { getRoomSolids } from './enemyAI/squadTacticsBrain';
import { hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import type { FallenEchoSatchelCharge } from './fallenEchoSystem';
import { armUnifiedEnemyTelegraph } from './telegraphSystem';

const sees = (world: World, a: Readonly<Vec2>, b: Readonly<Vec2>): boolean =>
  hasClearLineOfSight(getRoomSolids(world), a.x, a.y, b.x, b.y);

// ---------------------------------------------------------------- Nadir

/** From the spot with the longest view: it sees the most of the others, and the nearest player is far. */
export function pickNadirPost(world: World, spots: readonly Vec2[], players: readonly Readonly<Vec2>[]): Vec2 | null {
  let best: Vec2 | null = null;
  let bestScore = -Infinity;
  for (const spot of spots) {
    const seen = spots.filter((other) => other !== spot && sees(world, spot, other)).length;
    const gap = Math.min(NADIR_ECHO.sightPx, ...players.map((p) => Math.hypot(p.x - spot.x, p.y - spot.y)));
    const score = seen + (gap / NADIR_ECHO.sightPx) * spots.length * 0.5;
    if (score <= bestScore) continue;
    best = spot;
    bestScore = score;
  }
  return best;
}

/** Past the head of whoever she looks at, on the side they are not going to. Nothing of this shot can touch anybody. */
function warn(world: World, e: EnemyEntity, player: PlayerEntity): void {
  const angle = Math.atan2(player.y - e.y, player.x - e.x);
  const dist = Math.max(60, Math.hypot(player.x - e.x, player.y - e.y));
  const side = -Math.sin(angle) * player.vx + Math.cos(angle) * player.vy > 0 ? -1 : 1;
  e.angle = angle + side * Math.atan2(NADIR_ECHO.missPx, dist);
  e.squashX = 0.86;
  e.squashY = 1.12;
  emitCombatPresentationFx(world, { type: 'echo_warning', x: e.x, y: e.y, value: e.angle, radius: reachOf(world, e, e.angle) });
}

/** How far a straight line gets from here before a wall. */
function reachOf(world: World, from: Readonly<Vec2>, angle: number): number {
  const solids = getRoomSolids(world);
  for (let px = 40; px < NADIR_ECHO.tracerPx; px += 24) {
    const x = from.x + Math.cos(angle) * px;
    const y = from.y + Math.sin(angle) * px;
    if (x < 0 || y < 0 || x > world.room.width || y > world.room.height || !hasClearLineOfSight(solids, from.x, from.y, x, y, 0)) return px;
  }
  return NADIR_ECHO.tracerPx;
}

function shoot(world: World, e: EnemyEntity): void {
  const speed = NADIR_ECHO.shotSpeed * getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const cos = Math.cos(e.telegraphAngle);
  const sin = Math.sin(e.telegraphAngle);
  world.spawnProjectile({
    owner: 'enemy', kind: 'enemy', x: e.x + cos * (e.radius + 6), y: e.y + sin * (e.radius + 6), vx: cos * speed, vy: sin * speed,
    radius: 5.5, damage: 1, damageAmount: 1, maxLife: 2.2, pierceLeft: 0, color: FIGURE_HEX.nameRim,
  });
  world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'sniper', x: e.x, y: e.y });
}

function stepNadir(world: World, e: EnemyEntity, st: FallenEchoState, player: PlayerEntity, dt: number): void {
  st.postX ??= e.x;
  st.postY ??= e.y;
  e.x = st.postX;
  e.y = st.postY;
  e.vx = 0;
  e.vy = 0;
  st.clock = Math.max(0, (st.clock ?? 0) - dt);
  const step = st.step ?? 0;
  if (step === 0) {
    e.attackState = 'idle';
    e.angle = Math.atan2(player.y - e.y, player.x - e.x);
    const inSight = Math.hypot(player.x - e.x, player.y - e.y) <= NADIR_ECHO.sightPx && sees(world, e, player);
    if (st.cooldown > 0 || e.attackCooldown > 0 || !inSight) return;
    warn(world, e, player);
    st.step = 1;
    st.clock = NADIR_ECHO.warnSec - NADIR_ECHO.aimSec[0];
    return;
  }
  if (e.attackState !== 'windup') {
    // The shot that warned is still in the air.
    if (st.clock > 0) return;
    armUnifiedEnemyTelegraph(world, e, 'T1', NADIR_ECHO.aimSec[step - 1]);
  }
  // First to where you are. Then to where you are going.
  if (e.attackTimer > NADIR_ECHO.lockSec) {
    e.telegraphAngle = step === 1 ? Math.atan2(player.y - e.y, player.x - e.x) : computeAdaptiveLeadAngle(e.x, e.y, player, NADIR_ECHO.shotSpeed, 1);
  }
  e.angle = e.telegraphAngle;
  e.attackTimer -= dt;
  if (e.attackTimer > 0) return;
  shoot(world, e);
  e.attackState = 'idle';
  st.step = step + 1;
  if (step < NADIR_ECHO.aimSec.length) return;
  st.step = 0;
  st.cooldown = NADIR_ECHO.restSec;
}

// ---------------------------------------------------------------- Anhel

/** What was written on the plate. The seats of a squad without a name are numbers, and he does not say numbers. */
export const nameForTheList = (player: Pick<PlayerEntity, 'name'>): string => {
  const name = player.name.trim();
  return name === '' || name === 'Jugador' || /^J\d$/.test(name) ? NAMELESS : name;
};

function light(e: EnemyEntity, at: Readonly<Vec2>, name: string, closeSec: number, follows?: number): FallenEchoSatchelCharge {
  return {
    ownerEnemyId: e.id, startX: e.x, startY: e.y, targetX: at.x, targetY: at.y, fuseRemaining: closeSec, fuseTotal: closeSec,
    radius: ANHEL_ECHO.radius, damage: ANHEL_ECHO.damage, name, ...(follows === undefined ? {} : { follows }),
  };
}

/** Where the first name falls: on a body that is still warm, if there is one by you. He is saying the dead. */
function placeOfTheDead(world: World, player: PlayerEntity): Vec2 {
  let best: Vec2 = player;
  let gap: number = ANHEL_ECHO.bodyNearPx;
  for (const body of world.runtime.risingCorpses) {
    const d = Math.hypot(body.x - player.x, body.y - player.y);
    if (d >= gap) continue;
    gap = d;
    best = body;
  }
  return best;
}

function sayNextName(world: World, e: EnemyEntity, st: FallenEchoState, player: PlayerEntity, lights: FallenEchoSatchelCharge[]): void {
  const { names, closeSec, yoursCloseSec, leadSec } = ANHEL_ECHO;
  const list = st.lists ?? 0;
  const step = st.step ?? 0;
  if (step === 2) {
    const living = world.livingPlayers();
    const called = living[list % living.length] ?? player;
    lights.push(light(e, called, nameForTheList(called), yoursCloseSec, called.slot));
  } else {
    const at = step === 0 ? placeOfTheDead(world, player) : { x: player.x + player.vx * leadSec, y: player.y + player.vy * leadSec };
    lights.push(light(e, at, names[(list * 2 + step) % names.length], closeSec));
  }
}

function stepAnhel(world: World, e: EnemyEntity, st: FallenEchoState, player: PlayerEntity, dt: number, speedMult: number, lights: FallenEchoSatchelCharge[]): void {
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const inSight = sees(world, e, player);
  // Close he backs away, far or behind a wall he comes: slowly, always, and he never stops to fight.
  const way = dist < ANHEL_ECHO.nearPx && inSight ? -1 : dist > ANHEL_ECHO.farPx || !inSight ? 1 : 0;
  const grip = Math.min(1, dt * 5);
  e.vx += ((dx / dist) * way * ANHEL_ECHO.walk * speedMult - e.vx) * grip;
  e.vy += ((dy / dist) * way * ANHEL_ECHO.walk * speedMult - e.vy) * grip;
  e.angle = Math.atan2(dy, dx);
  const step = st.step ?? 0;
  st.clock = Math.max(0, (st.clock ?? 0) - dt);
  // Saying a name is his gesture. It does not reach you: the light does.
  e.attackState = step > 0 ? 'recovery' : 'idle';
  if (step === 0 && (st.cooldown > 0 || e.attackCooldown > 0)) return;
  if (st.clock > 0) return;
  sayNextName(world, e, st, player, lights);
  st.clock = ANHEL_ECHO.betweenSec;
  if (step < 2) {
    st.step = step + 1;
    return;
  }
  st.step = 0;
  st.clock = 0;
  st.lists = (st.lists ?? 0) + 1;
  st.cooldown = ANHEL_ECHO.listEverySec - ANHEL_ECHO.betweenSec * 2;
}

/** The third light goes after whoever was named, and stays where they were a moment before it closes. */
export function followListLight(world: World, c: FallenEchoSatchelCharge): void {
  if (c.follows === undefined || c.fuseRemaining <= ANHEL_ECHO.yoursLockSec) return;
  const called = world.livingPlayers().find((p) => p.slot === c.follows);
  if (!called) return;
  c.targetX = called.x;
  c.targetY = called.y;
}

/** A name has been said: whoever stands there pays for it, and whoever lay there gets up. */
export function closeListLight(world: World, c: FallenEchoSatchelCharge): void {
  emitCombatPresentationFx(world, { type: 'echo_light', x: c.targetX, y: c.targetY, radius: c.radius });
  raiseBodiesInside(world, c.targetX, c.targetY, c.radius);
  for (const p of world.livingPlayers()) {
    if (Math.hypot(p.x - c.targetX, p.y - c.targetY) > c.radius + p.radius * 0.5) continue;
    world.withPlayer(p, () => world.damagePlayer(c.damage, 'Eco de Anhel (La lista)'));
  }
}

// ---------------------------------------------------------------- the step of both

/** True when this enemy is one of them: nothing of the archetype it was made from moves it. */
export function stepCompanionEcho(world: World, e: EnemyEntity, dt: number, ambientOnly: boolean, speedMult: number): boolean {
  if (e.fallenEchoAllyId !== 'nadir' && e.fallenEchoAllyId !== 'anhel') return false;
  const player = world.nearestLivingPlayer(e.x, e.y);
  const run = world.runtime.fallenEcho;
  const st = e.fallenEchoState;
  if (ambientOnly || !player || !run || !st) {
    e.vx = 0;
    e.vy = 0;
    return true;
  }
  if (e.fallenEchoAllyId === 'nadir') stepNadir(world, e, st, player, dt * speedMult);
  else stepAnhel(world, e, st, player, dt, speedMult, run.pendingCharges);
  return true;
}
