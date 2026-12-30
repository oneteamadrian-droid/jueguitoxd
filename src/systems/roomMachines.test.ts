import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../core/types';
import { CAMPAIGN_ROUTE_IDS } from '../core/narrative/narrativeMemory';
import { World } from '../core/World';
import { getBaseWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { applyNetWorldRegionSnapshot, buildNetWorldRegionSnapshot, decodeWorldRegionWire, encodeWorldRegionWire } from '../core/worldRegion/worldRegionNetSync';
import { REGION_CELL, type WorldRegionRuntimeState } from '../core/worldRegion/worldRegionTypes';
import { MACHINE_RULES as RULES, ROOM_MACHINES, type RoomMachineKind } from '../data/roomMachines';
import { createEnemy } from '../entities/Enemy';
import { EventBus } from '../engine/EventBus';
import { updateEnemyAISystem } from './EnemyAISystem';
import { getRegionSolids } from './regionSolids';
import { cellOf, reachFrom } from './regionPaths';
import { resolveRegionForOuting } from './regionVariation';
import { findSectorBoss } from './climaxPlan';
import { machineOverMark, planMachineSpot, planRoomMachine } from './roomMachinePlan';
import { getMachineDanger, getRoomMachine, isInBeam, sluiceFront, tickRoomMachine } from './roomMachines';
import { getEffectiveCollisionCell } from './worldRegionCollision';
import { enterWorldRegion, getActiveWorldRegion, interactWorldRegionNearby } from './worldRegionRuntime';

const ACTS = ['bastionAct1', 'crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5'];
const STEP = 1 / 60;
const IDLE = { worldX: 0, worldY: 0, shooting: false } as never;

/** A room with that machine, planned and entered. */
function enter(kind: RoomMachineKind): World {
  for (const regionId of ACTS) for (const sector of resolveRegionForOuting(getBaseWorldRegionById(regionId)!, 'K7M2QX@la_linea').sectors) {
    if (ROOM_MACHINES[sector.id] !== kind || !planRoomMachine(regionId, sector)) continue;
    const world = new World(new EventBus<GameEvents>(2), 'K7M2QX');
    enterWorldRegion(world, regionId, sector.id, undefined, 'K7M2QX@la_linea');
    world.enemies.length = 0;
    return world;
  }
  throw new Error(`no room with ${kind}`);
}
const stateOf = (w: World): WorldRegionRuntimeState => w.runtime.worldRegion!;
const machine = (w: World) => getRoomMachine(w)!;
function pull(w: World): void {
  const { lever } = machine(w).plan;
  w.player.x = lever.x + 20;
  w.player.y = lever.y;
  assert.equal(interactWorldRegionNearby(w, w.player).kind, 'room_machine');
  tickRoomMachine(w, STEP);
}
function run(w: World, sec: number): void { for (let t = 0; t < sec; t += STEP) tickRoomMachine(w, STEP); }
function put(w: World, x: number, y: number) {
  const e = createEnemy(w.allocId(), 'feinter', { x, y }, 1, w.rngs.ai);

  w.enemies.push(e);
  return e;
}

test('every fighting room of the five acts has its machine, with a floor around it that never closes the way', () => {
  let made = 0;
  for (const regionId of ACTS) for (const route of CAMPAIGN_ROUTE_IDS) for (const seed of ['A1', 'B2', 'C3', 'K7M2QX', 'P9RTLA', 'HHWZ35']) {
    const layout = `${seed}@${route}`;
    const region = resolveRegionForOuting(getBaseWorldRegionById(regionId)!, regionId === 'bastionAct1' ? seed : layout);
    for (const sector of region.sectors) {
      if (!ROOM_MACHINES[sector.id]) continue;
      const plan = planRoomMachine(regionId, sector);
      if (!plan) continue;
      made += 1;
      assert.equal(sector.collisionGrid[cellOf(sector, plan.lever)], REGION_CELL.EMPTY, sector.id);
      if (plan.kind !== 'load') continue;
      const state = { regionId, layoutSeed: sector.layoutKey, activeSectorId: sector.id, marks: [machineOverMark(sector.id)], brokenCoverBySector: {}, crackedCoverBySector: {}, unlockedShortcuts: [] } as unknown as WorldRegionRuntimeState;
      for (const i of plan.cells) assert.equal(getEffectiveCollisionCell(sector, state, i % sector.cols, Math.floor(i / sector.cols)), REGION_CELL.WALL);
      const before = reachFrom(sector, { ...state, marks: [] }, cellOf(sector, plan.lever));
      const after = reachFrom(sector, state, cellOf(sector, plan.lever));
      before.px.forEach((d, i) => { if (Number.isFinite(d) && !plan.cells.includes(i)) assert.ok(Number.isFinite(after.px[i]), `${sector.id} ${layout} closed ${i}`); });
    }
  }
  assert.ok(made > 300, String(made));
});

test('the load warns, crushes what is under it, and stays as a wall for everybody', () => {
  const w = enter('load');
  const { at, cells } = machine(w).plan;
  const e = put(w, at.x, at.y);
  e.hp = e.maxHp = 60;
  const solids = getRegionSolids(w).length;
  pull(w);
  run(w, RULES.load.warnSec * 0.8);
  assert.ok(e.hp === 60 && getMachineDanger(w)!.progress > 0.7);
  run(w, 0.4);
  assert.ok(e.dying || e.hp <= 0);
  assert.equal(getMachineDanger(w), null);
  const { sector, state } = getActiveWorldRegion(w)!;
  assert.ok(cells.every((i) => getEffectiveCollisionCell(sector, state, i % sector.cols, Math.floor(i / sector.cols)) === REGION_CELL.WALL));
  assert.ok(getRegionSolids(w).length > solids);
  assert.notEqual(interactWorldRegionNearby(w, w.player).kind, 'room_machine');
});

test('whoever stands under the load is hurt too, and nobody ends up inside it', () => {
  const w = enter('load');
  pull(w);
  const { at, cells } = machine(w).plan;
  Object.assign(w.player, { x: at.x, y: at.y, invulnTimer: 0, dashTimer: 0 });
  const { hp } = w.player;
  run(w, 1.3);
  assert.ok(w.player.hp < hp);
  assert.ok(!cells.includes(cellOf(getActiveWorldRegion(w)!.sector, w.player)));
});

test('nobody aims inside the beam', () => {
  const w = enter('searchlight');
  pull(w);
  run(w, 0.6);
  const { plan } = machine(w);
  const d = 150 / Math.hypot(plan.at.x - plan.lever.x, plan.at.y - plan.lever.y);
  const e = put(w, plan.lever.x + (plan.at.x - plan.lever.x) * d, plan.lever.y + (plan.at.y - plan.lever.y) * d);
  assert.ok(isInBeam(machine(w), e));
  e.attackState = 'windup';
  updateEnemyAISystem(w, IDLE, STEP);
  assert.equal(e.attackState, 'idle');
  assert.ok(e.attackCooldown > 0.4);
  run(w, RULES.searchlight.onSec);
  assert.ok(!isInBeam(machine(w), e));
});

test('the water crosses once, takes whoever is in the open and puts out what burns', () => {
  const w = enter('sluice');
  const { sector } = getActiveWorldRegion(w)!;
  const { plan } = machine(w);
  const e = put(w, plan.at.x, plan.at.y);
  e.hp = e.maxHp = 500;
  w.statusZones.push({ id: 1, kind: 'fire', x: plan.at.x, y: plan.at.y, radius: 60, life: 90, maxLife: 90 });
  pull(w);
  assert.equal(sluiceFront(machine(w), sector.widthPx), null);
  run(w, 5);
  assert.ok((e.x - plan.at.x) * plan.dir > 40, `${e.x - plan.at.x}`);
  assert.ok(e.hp < 500 && e.hp > 400);
  assert.equal(w.statusZones[0].life, 0);
  assert.ok(machine(w).run.over);
});

test('the dead go to the bell and stay; the living lose interest', () => {
  const w = enter('caller');
  pull(w);
  const { plan } = machine(w);
  const dead = put(w, plan.at.x, plan.at.y);
  dead.faction = 'levantado';
  dead.risenFromCorpseId = 77;
  const living = put(w, plan.at.x + 30, plan.at.y);
  living.faction = 'marea';
  w.player.x = plan.at.x;
  w.player.y = plan.at.y + 60;
  const far = Math.hypot(dead.x - plan.lever.x, dead.y - plan.lever.y);
  run(w, 0.5);
  for (let i = 0; i < 60; i++) { tickRoomMachine(w, STEP); updateEnemyAISystem(w, IDLE, STEP); }
  assert.ok(Math.hypot(dead.x + dead.vx * 0.2 - plan.lever.x, dead.y + dead.vy * 0.2 - plan.lever.y) < far, 'walks to it');
  assert.equal(dead.attackState, 'idle');
  run(w, RULES.caller.livingSec);
  dead.attackState = living.attackState = 'windup';
  dead.attackTimer = living.attackTimer = 5;
  updateEnemyAISystem(w, IDLE, STEP);
  assert.equal(dead.attackState, 'idle');
  assert.equal(living.attackState, 'windup');
});

test('the gas waits for a shot, and goes away without one', () => {
  const shoot = (w: World): void => {
    const { at } = machine(w).plan;
    w.spawnProjectile({ owner: 'player', x: at.x, y: at.y, vx: 300, vy: 0, damage: 1, radius: 3, maxLife: 1, pierceLeft: 0, color: '#fff', kind: 'bolt' });
  };
  const w = enter('gas');
  const { at } = machine(w).plan;
  const e = put(w, at.x + 60, at.y);
  e.hp = e.maxHp = 80;
  pull(w);
  run(w, RULES.gas.warnSec + 0.3);
  assert.equal(e.hp, 80);
  shoot(w);
  run(w, 0.1);
  assert.ok(e.dying || e.hp <= 0);
  const calm = enter('gas');
  pull(calm);
  run(calm, RULES.gas.onSec + 0.2);
  assert.ok(machine(calm).run.over);
});

test('a guest sees the same machine at the same moment, and hurts nobody', () => {
  const host = enter('load');
  const guest = enter('load');
  guest.netRole = 'client';
  const e = put(guest, machine(guest).plan.at.x, machine(guest).plan.at.y);
  const { hp } = e;
  const send = (): void => applyNetWorldRegionSnapshot(guest, decodeWorldRegionWire(encodeWorldRegionWire(buildNetWorldRegionSnapshot(host)!))!);
  send();
  assert.deepEqual(machine(guest).plan, machine(host).plan);
  assert.equal(machine(guest).run.clock, -1);
  pull(host);
  send();
  run(guest, 0.5);
  assert.ok(getMachineDanger(guest)!.progress > 0.4);
  run(host, 1.2);
  run(guest, 1.2);
  assert.ok(!machine(guest).run.over, 'the guest waits for the host to say it');
  send();
  run(guest, 0.05);
  assert.ok(machine(guest).run.over);
  assert.equal(e.hp, hp);
  // Coming back later, for either of them, it is simply on the floor.
  const { sector, state } = getActiveWorldRegion(guest)!;
  assert.equal(getEffectiveCollisionCell(sector, state, machine(guest).plan.cells[0] % sector.cols, Math.floor(machine(guest).plan.cells[0] / sector.cols)), REGION_CELL.WALL);
});

test('whether a boss waits decides the machine, whoever asks first where it would stand', () => {
  let without = 0;
  for (const id of ACTS) for (const seed of ['A1', 'B2', 'C3', 'K7M2QX']) {
    const sectors = resolveRegionForOuting(getBaseWorldRegionById(id)!, id === 'bastionAct1' ? seed : `${seed}@la_linea`).sectors;
    for (const s of sectors) {
      // The marks of the story ask without knowing the region.
      const spot = planMachineSpot(s);
      const boss = Boolean(findSectorBoss(id, s.layoutKey, s.id)?.present);
      assert.equal(planRoomMachine(id, s), boss ? null : spot, `${id} ${s.id} ${seed}`);
      if (boss && spot) without++;
    }
  }
  assert.ok(without > 0);
});
