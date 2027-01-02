/**
 * The corrosive rain of Act 4 (`data/corrosiveRain.ts`). Under the open sky it renews the ordinary poison; under a roof
 * it stops. It bites players, companions and the living soldiers, who look for a roof as they look for cover. The Noise
 * and the risen do not feel it. Host/solo decides; where there is a roof follows from the room, so a guest knows it too.
 * Pure headless TypeScript.
 */
import type { EnemyEntity, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import type { WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { RAIN_ROOFS, RAIN_RULES as RULES } from '../data/corrosiveRain';
import { isHumanoidArchetype } from '../data/levantados';
import { isEnemySurrendered } from './mareaMorale';
import type { SquadOrder } from './enemyAI/squadTacticsBrain';
import { hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import { WALKABLE } from './regionPaths';
import { getRegionSolids } from './regionSolids';
import { getActiveSectorLookup, getEffectiveCollisionCell } from './worldRegionCollision';

// ---------------------------------------------------------------- where it falls

const roofs = new WeakMap<WorldSectorIR, Uint8Array | null>();

/** One per cell: 1 under a roof. Null in a room with no rain of its own. */
export function getRoofGrid(sector: WorldSectorIR): Uint8Array | null {
  let grid = roofs.get(sector);
  if (grid !== undefined) return grid;
  const spec = RAIN_ROOFS[sector.id];
  grid = spec ? new Uint8Array(sector.cols * sector.rows) : null;
  if (grid) {
    for (const stamp of spec.split(' ')) {
      const [x, y, w, h] = stamp.slice(1).split(',').map(Number);
      for (let row = y; row < Math.min(sector.rows, y + h); row++) grid.fill(stamp[0] === '+' ? 1 : 0, row * sector.cols + x, row * sector.cols + Math.min(sector.cols, x + w));
    }
  }
  roofs.set(sector, grid);
  return grid;
}

export function isUnderRoof(sector: WorldSectorIR, x: number, y: number): boolean {
  const grid = getRoofGrid(sector);
  return grid === null || grid[Math.floor(y / sector.tileSize) * sector.cols + Math.floor(x / sector.tileSize)] === 1;
}

/** It rains in this room, whether or not on whoever asks. */
export function isRainyRoom(world: World): boolean {
  const active = getActiveSectorLookup(world);
  return active !== null && getRoofGrid(active.sector) !== null;
}

export function isRainingOn(world: World, at: Readonly<Vec2>): boolean {
  const active = getActiveSectorLookup(world);
  return active !== null && !isUnderRoof(active.sector, at.x, at.y);
}

/** What is left of the rain beside Goran Leal. He carries the filter on his back: on his knees it goes on working. */
export function filterAt(world: World, at: Readonly<Vec2>): number {
  const leal = world.runtime.companions?.field.find((c) => c.id === 'goran_leal');
  return leal && Math.hypot(leal.x - at.x, leal.y - at.y) <= RULES.filterRadiusPx ? RULES.filterMult : 1;
}

// ---------------------------------------------------------------- players

/** How fast the poison of this player runs: the ordinary one, unless all there is of it is the rain. */
export function poisonRateOf(world: World, player: PlayerEntity): number {
  return isRainPoison(world, player) ? RULES.soakRate * filterAt(world, player) : 1;
}

export const isRainPoison = (world: World, player: PlayerEntity): boolean =>
  player.poisonTimer <= RULES.poisonTailSec + 1e-6 && isRainingOn(world, player);

/** A bite of the rain on `world.player`. It waits for whoever cannot be hurt now, and it is no shield against the next blow. */
export function biteOfRain(world: World): boolean {
  const { player } = world;
  if (player.invulnTimer > 0 || player.dashTimer > 0) return false;
  world.damagePlayer(1, RULES.defeatLabel);
  player.invulnTimer = 0;
  return true;
}

// ---------------------------------------------------------------- the living of the other side

const soaked = new WeakMap<object, number>();

export function canRainHurt(e: EnemyEntity): boolean {
  return e.faction === 'marea' && !e.dying && !e.isBoss && isHumanoidArchetype(e.archetype) && !isEnemySurrendered(e);
}

/** Adds to what somebody has on and tells when it bites. Dry, it goes away as it does for a player. */
export function soak(body: Readonly<Vec2>, raining: boolean, everySec: number, dt: number): boolean {
  const before = soaked.get(body) ?? 0;
  const now = raining ? before + dt : Math.max(0, before - dt * 0.6);
  const bites = now >= everySec;
  soaked.set(body, bites ? 0 : now);
  return bites;
}

/** Host/solo tick, once per step of a connected act. */
export function tickCorrosiveRain(world: World, dt: number): void {
  if (world.netRole === 'client' || dt <= 0) return;
  const active = getActiveSectorLookup(world);
  if (!active || !getRoofGrid(active.sector)) return;
  const { sector } = active;
  for (const p of world.players) {
    if (p.hp > 0 && !isUnderRoof(sector, p.x, p.y)) p.poisonTimer = Math.max(p.poisonTimer, RULES.poisonTailSec);
  }
  for (const e of world.enemies) {
    if (!canRainHurt(e) || !soak(e, !isUnderRoof(sector, e.x, e.y), RULES.soldierBiteSec, dt)) continue;
    const floor = e.maxHp * RULES.soldierFloorShare;
    if (e.hp <= floor) continue;
    e.hp = Math.max(floor, e.hp - Math.max(1, Math.round(e.maxHp * RULES.soldierBiteShare)));
    world.spawnParticles(e.x, e.y, '#84cc16', 2, 55, [2, 3.5]);
  }
  for (const c of world.runtime.companions?.field ?? []) {
    if (c.wound.state !== 'active' || !soak(c, !isUnderRoof(sector, c.x, c.y), RULES.companionBiteSec / filterAt(world, c), dt)) continue;
    if (c.wound.aguante > 1) c.wound.aguante -= 1;
    world.spawnParticles(c.x, c.y, '#84cc16', 2, 55, [2, 3.5]);
  }
}

/** The nearest dry floor to somebody, better if whoever they fight can be seen from there. */
export function findRoofNear(world: World, from: Readonly<Vec2>, reachPx: number, seen?: Readonly<Vec2>): Vec2 | null {
  const active = getActiveSectorLookup(world);
  const grid = active && getRoofGrid(active.sector);
  if (!active || !grid) return null;
  const { sector, state } = active;
  const { cols, tileSize: ts } = sector;
  const solids = getRegionSolids(world);
  let best: Vec2 | null = null;
  let bestScore = Infinity;
  for (let i = 0; i < grid.length; i++) {
    if (!grid[i]) continue;
    const x = ((i % cols) + 0.5) * ts;
    const y = (Math.floor(i / cols) + 0.5) * ts;
    const far = Math.hypot(x - from.x, y - from.y);
    if (far > reachPx || far >= bestScore || !WALKABLE.has(getEffectiveCollisionCell(sector, state, i % cols, Math.floor(i / cols)))) continue;
    const score = far + (seen && !hasClearLineOfSight(solids, x, y, seen.x, seen.y) ? reachPx * 0.6 : 0);
    if (score >= bestScore) continue;
    best = { x, y };
    bestScore = score;
  }
  return best;
}

/** Whoever is soaked and is not the one attacking goes under the nearest roof, and shoots from there. */
export function sendSoldiersUnderRoof(world: World, soldiers: readonly EnemyEntity[], orders: Readonly<Record<number, SquadOrder>>): void {
  if (!isRainyRoom(world)) return;
  for (const e of soldiers) {
    const order = orders[e.id];
    if (!order || e.hasAttackToken || !canRainHurt(e)) continue;
    const isWet = (soaked.get(e) ?? 0) >= RULES.soldierSeekSec;
    // Dry, they do not walk out into it only to take a better place.
    if (!isWet && (isRainingOn(world, e) || !isRainingOn(world, { x: order.desiredX, y: order.desiredY }))) continue;
    const target = world.players.find((p) => p.slot === order.targetSlot) ?? world.player;
    const roof = findRoofNear(world, e, RULES.soldierSeekPx, target);
    if (!roof) continue;
    order.desiredX = order.peekX = roof.x;
    order.desiredY = order.peekY = roof.y;
  }
}
