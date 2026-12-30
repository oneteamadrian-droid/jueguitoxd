/**
 * Runs the machine of a room: the load, the searchlight, the sluice, the bell and the gas. What is saved and sent is two
 * marks of the outing, used and over; every clock is local, so a guest sees the same thing without one more field.
 * Host and solo decide what it does to people. Pure headless TypeScript, no dice.
 */
import type { EnemyEntity, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { addRegionMark, hasRegionMark } from '../core/worldRegion/regionMarks';
import { REGION_CELL, type WorldRegionRuntimeState, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { MACHINE_REACH_PX, MACHINE_RULES as RULES, ROOM_MACHINES } from '../data/roomMachines';
import { cutCorpsesInBlast, resolveEnemyFaction } from './corpseRising';
import { clearEnemyAttackCommit, isEnemySurrendered } from './mareaMorale';
import { canStand, cellOf, centreOf, isShotNear, reachFrom, type Reach } from './regionPaths';
import { machineOverMark, machineUsedMark, planRoomMachine, type RoomMachinePlan } from './roomMachinePlan';
import { isTruceHeld } from './truceState';
import { findWalkableSectorPosition, getActiveSectorLookup, getEffectiveCollisionCell } from './worldRegionCollision';

export interface MachineRun {
  readonly sectorKey: string;
  /** Seconds since it was used, or -1 while nobody has. */
  clock: number;
  over: boolean;
  readonly hit: Set<number>;
  way: Reach | null;
}

const runs = new WeakMap<World, MachineRun>();
const keyOf = (sector: WorldSectorIR): string => `${sector.id}:${sector.layoutKey ?? ''}`;

function runOf(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): MachineRun {
  const known = runs.get(world);
  if (known?.sectorKey === keyOf(sector)) return known;
  // Walking into a room where it was used before: what it left is already there.
  const used = hasRegionMark(state, machineUsedMark(sector.id));
  // A load let go and not landed yet, because the outing was saved in that second, still has to land.
  const falling = used && ROOM_MACHINES[sector.id] === 'load' && !hasRegionMark(state, machineOverMark(sector.id));
  const run: MachineRun = { sectorKey: keyOf(sector), clock: falling ? 0 : used ? Infinity : -1, over: used && !falling, hit: new Set(), way: null };
  runs.set(world, run);
  return run;
}

export interface ActiveRoomMachine {
  readonly plan: RoomMachinePlan;
  readonly run: Readonly<MachineRun>;
}

export function getRoomMachine(world: World): ActiveRoomMachine | null {
  const active = getActiveSectorLookup(world);
  const plan = active && planRoomMachine(active.state.regionId, active.sector);
  return active && plan ? { plan, run: runOf(world, active.sector, active.state) } : null;
}

export const isMachineInReach = (plan: RoomMachinePlan, at: Vec2): boolean => Math.hypot(at.x - plan.lever.x, at.y - plan.lever.y) <= MACHINE_REACH_PX;

/** Works it, if it is in reach and still can. */
export function pullRoomMachine(world: World, state: WorldRegionRuntimeState, player: Vec2): boolean {
  const m = getRoomMachine(world);
  if (!m || m.run.clock >= 0 || !isMachineInReach(m.plan, player)) return false;
  addRegionMark(state, machineUsedMark(state.activeSectorId));
  return true;
}

// ---------------------------------------------------------------- what each one is at a given moment

export const isSearchlightOn = ({ plan, run }: ActiveRoomMachine): boolean =>
  plan.kind === 'searchlight' && !run.over && run.clock >= RULES.searchlight.warnSec;

export function searchlightAngle({ plan, run }: ActiveRoomMachine): number {
  const { swing, swingSec, warnSec } = RULES.searchlight;
  const middle = Math.atan2(plan.at.y - plan.lever.y, plan.at.x - plan.lever.x);
  return middle + (run.over || run.clock < 0 ? 0 : Math.sin(((run.clock - warnSec) / swingSec) * Math.PI * 2) * swing);
}

/** Where the front of the water is, or null when it is not crossing. */
export function sluiceFront({ plan, run }: ActiveRoomMachine, widthPx: number): number | null {
  if (plan.kind !== 'sluice' || run.over || run.clock < RULES.sluice.warnSec) return null;
  const done = (run.clock - RULES.sluice.warnSec) * RULES.sluice.speedPx;
  return plan.dir > 0 ? done : widthPx - done;
}

export const gasShare = ({ plan, run }: ActiveRoomMachine): number =>
  plan.kind !== 'gas' || run.over || run.clock < 0 ? 0 : Math.min(1, run.clock / RULES.gas.warnSec);

/** The floor that is about to hurt, for the collector of the telegraphs: under the load, and the gas while it waits. */
export function getMachineDanger(world: World): { x: number; y: number; radius: number; progress: number; remainingSec: number; durationSec: number; lockInActive: boolean } | null {
  const m = getRoomMachine(world);
  if (!m || m.run.over || m.run.clock < 0 || (m.plan.kind !== 'load' && m.plan.kind !== 'gas')) return null;
  const rule = RULES[m.plan.kind];
  const progress = Math.min(1, m.run.clock / rule.warnSec);
  const remainingSec = Math.max(0, rule.warnSec - m.run.clock);
  return { x: m.plan.at.x, y: m.plan.at.y, radius: rule.radiusPx, progress, remainingSec, durationSec: rule.warnSec, lockInActive: m.plan.kind === 'load' && progress > 0.7 };
}

// ---------------------------------------------------------------- while it lasts

const isTouchable = (e: EnemyEntity): boolean => !e.dying && e.hp > 0 && !isTruceHeld(e) && !isEnemySurrendered(e);
const eachPlayer = (world: World, fn: (p: PlayerEntity) => void): void => world.livingPlayers().forEach((p) => world.withPlayer(p, () => fn(p)));

export function tickRoomMachine(world: World, dt: number): void {
  const active = getActiveSectorLookup(world);
  const m = getRoomMachine(world);
  if (!active || !m || dt <= 0) return;
  const { sector, state } = active;
  const { plan } = m;
  const run = runOf(world, sector, state);
  if (run.over) return;
  if (run.clock < 0) {
    if (!hasRegionMark(state, machineUsedMark(sector.id))) return;
    run.clock = 0;
    world.bus.emit('roomMachine', { kind: plan.kind, step: 'used', x: plan.lever.x });
    return;
  }
  const before = run.clock;
  run.clock += dt;
  const passes = (sec: number): boolean => before < sec && run.clock >= sec;
  const isHost = world.netRole !== 'client';
  const finish = (): void => {
    run.over = true;
    if (isHost) addRegionMark(state, machineOverMark(sector.id));
  };
  if (!isHost && hasRegionMark(state, machineOverMark(sector.id)) && plan.kind !== 'sluice') {
    run.over = true;
    if (plan.kind === 'load') world.bus.emit('roomMachine', { kind: 'load', step: 'acts', x: plan.at.x });
    return;
  }
  switch (plan.kind) {
    case 'load':
      if (!isHost || run.clock < RULES.load.warnSec) return;
      world.bus.emit('roomMachine', { kind: 'load', step: 'acts', x: plan.at.x });
      finish();
      dropLoad(world, sector, state, plan);
      return;
    case 'searchlight':
      if (passes(RULES.searchlight.warnSec)) world.bus.emit('roomMachine', { kind: 'searchlight', step: 'acts', x: plan.lever.x });
      if (run.clock >= RULES.searchlight.onSec) finish();
      return;
    case 'caller':
      // It is struck again every second and a half, so nobody forgets it.
      if (Math.floor(before / 1.5) !== Math.floor(run.clock / 1.5)) world.bus.emit('roomMachine', { kind: 'caller', step: 'acts', x: plan.lever.x });
      if (run.clock >= RULES.caller.onSec) finish();
      return;
    case 'gas':
      if (!isHost || run.clock < RULES.gas.warnSec) return;
      if (world.players.length > 0 && isLit(world, plan.at, dt)) {
        finish();
        burnGas(world, plan.at);
      } else if (run.clock >= RULES.gas.onSec) finish();
      return;
    case 'sluice':
      if (passes(RULES.sluice.warnSec)) world.bus.emit('roomMachine', { kind: 'sluice', step: 'acts', x: plan.dir > 0 ? 0 : sector.widthPx });
      sweep(world, sector, state, m, run, isHost, dt);
      if ((run.clock - RULES.sluice.warnSec) * RULES.sluice.speedPx > sector.widthPx + RULES.sluice.bandPx) finish();
  }
}

function dropLoad(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, plan: RoomMachinePlan): void {
  const { radiusPx, damage, bossDamage, playerDamage } = RULES.load;
  const { x, y } = plan.at;
  // Told before the blow: it takes the life of whoever stands under it, not a wall that is already closed.
  for (const e of [...world.enemies]) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (!isTouchable(e) || d > radiusPx + e.radius) continue;
    const [nx, ny] = d > 1 ? [(e.x - x) / d, (e.y - y) / d] : [0, 1];
    world.damageEnemy(e, e.isBoss ? bossDamage : damage, nx * 260, ny * 260, false, { x, y, dirX: nx, dirY: ny, kind: 'blast' });
  }
  cutCorpsesInBlast(world, x, y, radiusPx);
  eachPlayer(world, (p) => {
    if (Math.hypot(p.x - x, p.y - y) <= radiusPx * 0.8) world.damagePlayer(playerDamage, 'La carga de la grúa');
  });
  // Nobody stays inside what has just landed.
  for (const e of [...world.enemies, ...world.players]) {
    if (!plan.cells.includes(cellOf(sector, e))) continue;
    const out = findWalkableSectorPosition(sector, state, e.x, e.y + (e.y >= y ? 1 : -1) * sector.tileSize);
    e.x = out.x;
    e.y = out.y;
  }
  world.spawnParticles(x, y, '#78716c', 26, 260, [2.4, 5.4]);
  world.addFloorDecal(x, y, 'crack', '#292524', 54, 0.6);
}

function isLit(world: World, at: Vec2, dt: number): boolean {
  return isShotNear(world, at, RULES.gas.shotPx, dt) || world.statusZones.some((z) => z.kind === 'fire' && Math.hypot(z.x - at.x, z.y - at.y) < z.radius + RULES.gas.shotPx);
}

function burnGas(world: World, at: Vec2): void {
  const { radiusPx, damage, playerDamage } = RULES.gas;
  world.detonateExplosion(at.x, at.y, radiusPx, damage, 0, 'explosive', true);
  eachPlayer(world, (p) => {
    if (Math.hypot(p.x - at.x, p.y - at.y) <= radiusPx) world.damagePlayer(playerDamage, 'El gas');
  });
  world.statusZones.push({ id: world.allocId(), kind: 'fire', x: at.x, y: at.y, radius: 84, life: 4, maxLife: 4 });
}

/** A wall or a cover upstream, right beside somebody, keeps the water off them. */
export function isShelteredFromWater(sector: WorldSectorIR, state: WorldRegionRuntimeState, at: Vec2, dir: 1 | -1): boolean {
  const cell = getEffectiveCollisionCell(sector, state, Math.floor(at.x / sector.tileSize) - dir, Math.floor(at.y / sector.tileSize));
  return cell === REGION_CELL.WALL || cell === REGION_CELL.COVER;
}

function sweep(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, m: ActiveRoomMachine, run: MachineRun, isHost: boolean, dt: number): void {
  const front = sluiceFront(m, sector.widthPx);
  if (front === null || !isHost) return;
  const { dir } = m.plan;
  const { bandPx, pushPx, damage } = RULES.sluice;
  const isIn = (p: Vec2): boolean => {
    const behind = (front - p.x) * dir;
    return behind >= 0 && behind <= bandPx && !isShelteredFromWater(sector, state, p, dir);
  };
  const drag = (p: Vec2): void => {
    const nx = p.x + dir * pushPx * dt;
    if (canStand(world, sector, state, nx, p.y)) p.x = nx;
  };
  for (const e of world.enemies) {
    if (!isTouchable(e) || e.isBoss || !isIn(e)) continue;
    drag(e);
    if (run.hit.has(e.id)) continue;
    run.hit.add(e.id);
    clearEnemyAttackCommit(world, e);
    e.attackCooldown = Math.max(e.attackCooldown, 1.4);
    world.damageEnemy(e, damage, dir * 120, 0, false);
  }
  for (const p of world.livingPlayers()) if (isIn(p)) drag(p);
  // Water puts out what burns.
  for (const z of world.statusZones) if (z.kind === 'fire' && isIn(z)) z.life = 0;
}

// ---------------------------------------------------------------- what people do about it

export function isInBeam(m: ActiveRoomMachine, at: Vec2): boolean {
  if (!isSearchlightOn(m)) return false;
  const { lever } = m.plan;
  const d = Math.hypot(at.x - lever.x, at.y - lever.y);
  if (d < 40 || d > RULES.searchlight.lengthPx) return false;
  const off = Math.atan2(at.y - lever.y, at.x - lever.x) - searchlightAngle(m);
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= RULES.searchlight.halfAngle;
}

/** Host/solo. True when the machine decides what this body does in this step: blind in the beam, or going to the bell. */
export function stepMachineLure(world: World, e: EnemyEntity, dt: number, speedMult: number): boolean {
  const m = getRoomMachine(world);
  if (!m || m.run.over || m.run.clock < 0 || e.isBoss || e.lurk || !isTouchable(e)) return false;
  if (m.plan.kind === 'searchlight') {
    if (!isInBeam(m, e)) return false;
    if (e.attackState !== 'idle') clearEnemyAttackCommit(world, e);
    e.attackCooldown = Math.max(e.attackCooldown, 0.55);
    // An arm over the eyes and a step back.
    const away = Math.atan2(e.y - m.plan.lever.y, e.x - m.plan.lever.x);
    steer(e, away, e.baseSpeed * RULES.searchlight.slow * speedMult, dt);
    e.angle = away + Math.PI;
    return true;
  }
  if (m.plan.kind !== 'caller' || m.run.clock < RULES.caller.warnSec) return false;
  if (resolveEnemyFaction(e) !== 'levantado' && m.run.clock > RULES.caller.livingSec) return false;
  const active = getActiveSectorLookup(world);
  if (!active) return false;
  const { sector, state } = active;
  const run = runOf(world, sector, state);
  run.way ??= reachFrom(sector, state, cellOf(sector, m.plan.lever));
  if (e.attackState !== 'idle') clearEnemyAttackCommit(world, e);
  e.attackCooldown = Math.max(e.attackCooldown, 0.4);
  const { lever } = m.plan;
  const d = Math.hypot(lever.x - e.x, lever.y - e.y);
  const next = run.way.from[cellOf(sector, e)];
  const to = d < sector.tileSize * 1.6 || next < 0 ? lever : centreOf(sector, next);
  steer(e, Math.atan2(to.y - e.y, to.x - e.x), d <= RULES.caller.keepPx ? 0 : e.baseSpeed * RULES.caller.walkMult * speedMult, dt);
  return true;
}

function steer(e: EnemyEntity, angle: number, speed: number, dt: number): void {
  const grip = Math.min(1, dt * 7);
  e.angle = angle;
  e.vx += (Math.cos(angle) * speed - e.vx) * grip;
  e.vy += (Math.sin(angle) * speed - e.vy) * grip;
}
