import assert from 'node:assert/strict';
import test from 'node:test';
import { World } from '../core/World';
import type { GameEvents } from '../core/types';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { applyNetWorldRegionSnapshot, buildNetWorldRegionSnapshot, decodeWorldRegionWire, encodeWorldRegionWire } from '../core/worldRegion/worldRegionNetSync';
import { REGION_CELL, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { REGION_YARDS } from '../data/regionYards';
import { EventBus } from '../engine/EventBus';
import { areRegionDoorsHeld, findPendingRoomFight, findReachableCells, isWholeRoomZone } from './regionRoomFight';
import { getRegionSolids } from './regionSolids';
import { getWagonBox, getWagonCell } from './regionWagon';
import { getEffectiveCollisionCell, resolveWorldRegionActorCollision } from './worldRegionCollision';
import { enterWorldRegion, getActiveWorldRegion, interactWorldRegionNearby, updateWorldRegionRuntime } from './worldRegionRuntime';

const REGIONS = ['outskirts_region', 'bastionAct1', 'crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5'];
const PATIO = 'bastion_b2_patio_municion';
const DT = 1 / 60;

function open(regionId: string, sectorId: string, spawnId?: string): { world: World; sector: WorldSectorIR } {
  const world = new World(new EventBus<GameEvents>(), 'ROOM_FIGHT');
  enterWorldRegion(world, regionId, sectorId, spawnId);
  const active = getActiveWorldRegion(world);
  assert.ok(active, `${regionId}/${sectorId}`);
  return { world, sector: active.sector };
}

function step(world: World, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) updateWorldRegionRuntime(world, DT);
}

const cellOf = (sector: WorldSectorIR, p: { x: number; y: number }): number =>
  Math.floor(p.y / sector.tileSize) * sector.cols + Math.floor(p.x / sector.tileSize);

test('every room with a fight of its own starts it at the door, from any door, with the ways out shut', () => {
  let rooms = 0;
  for (const regionId of REGIONS) {
    const region = getWorldRegionById(regionId);
    assert.ok(region, regionId);
    for (const { id, spawns } of region.sectors) {
      for (const spawn of spawns) {
        const { world, sector } = open(regionId, id, spawn.spawnId);
        const zone = sector.encounterZones.find((z) => isWholeRoomZone(world, regionId, sector, z));
        if (!zone) continue;
        const state = world.runtime.worldRegion!;
        if (!findPendingRoomFight(world, sector, state)) continue;
        rooms += 1;
        const label = `${id} from ${spawn.spawnId}`;
        assert.equal(areRegionDoorsHeld(world), true, `${label}: a door is open before the fight`);
        step(world, 0.2);
        if (!state.activeEncounterZoneId) {
          assert.ok(['cz_l2_refineria_coro', 'tr_l4_marga_soler'].includes(zone.zoneId), `${label}: nobody came`);
          continue;
        }
        const reachable = findReachableCells(sector, state, [world.player]);
        assert.ok(world.room.enemySpawns.length >= 4, `${label}: ${world.room.enemySpawns.length} places`);
        for (const p of world.room.enemySpawns) assert.equal(reachable[cellOf(sector, p)], 1, `${label}: place out of reach at ${p.x},${p.y}`);
        for (const e of world.enemies) {
          assert.equal(reachable[cellOf(sector, e)], 1, `${label}: ${e.archetype} out of reach`);
          assert.ok(Math.hypot(e.x - world.player.x, e.y - world.player.y) > 200, `${label}: ${e.archetype} on top of the player`);
        }
        for (const gate of sector.gates) {
          world.player.x = gate.x + gate.width / 2;
          world.player.y = gate.y + gate.height / 2;
          step(world, 4);
          assert.equal(world.runtime.worldRegion!.activeSectorId, id, `${label}: walked out by ${gate.id}`);
        }
      }
    }
  }
  assert.ok(rooms > 25, `${rooms} rooms`);
});

test('a yard keeps its doors, objects, levers and barrels on ground that can be walked, wherever the wagon is', () => {
  for (const sectorId of Object.keys(REGION_YARDS)) {
    const yard = REGION_YARDS[sectorId];
    const { world, sector } = open('bastionAct1', sectorId);
    const state = world.runtime.worldRegion!;
    const ts = sector.tileSize;
    for (const stop of yard.wagon.stops) {
      state.wagonBySector = { [sectorId]: { x: stop * ts, target: stop * ts } };
      for (const spawn of sector.spawns) {
        const reach = findReachableCells(sector, state, [spawn]);
        for (const p of [...sector.spawns, ...sector.interactables, ...sector.switches, ...yard.wagon.levers, ...yard.barrels]) {
          assert.equal(reach[cellOf(sector, p)], 1, `${sectorId}: ${p.x},${p.y} out of reach from ${spawn.spawnId}`);
        }
        for (const g of sector.gates) assert.equal(reach[cellOf(sector, { x: g.x + g.width / 2, y: g.y + g.height / 2 })], 1, `${sectorId}: ${g.id}`);
      }
      for (let c = 0; c < yard.wagon.cols; c++) assert.equal(sector.collisionGrid[yard.wagon.row * sector.cols + stop + c], REGION_CELL.PIT);
    }
    for (const [c, r] of yard.crane.legCells) assert.equal(sector.collisionGrid[r * sector.cols + c], REGION_CELL.WALL);
    assert.equal(world.hazards.length, yard.barrels.length);
  }
});

test('the wagon is a bridge with a wall on it, carries who stands on it and never drops anybody in the pit', () => {
  const { world, sector } = open('bastionAct1', PATIO);
  const state = world.runtime.worldRegion!;
  const track = REGION_YARDS[PATIO].wagon;
  const ts = sector.tileSize;
  const [from, to] = track.stops;
  assert.equal(getWagonCell(sector, state, from, track.row), REGION_CELL.BRIDGE);
  assert.equal(getWagonCell(sector, state, from + 1, track.row), REGION_CELL.WALL);
  assert.equal(getEffectiveCollisionCell(sector, state, to + 2, track.row), REGION_CELL.PIT);
  const parked = getRegionSolids(world);

  const p = world.player;
  p.x = track.levers[0].x;
  p.y = track.levers[0].y;
  assert.deepEqual(interactWorldRegionNearby(world, p), { kind: 'wagon_lever', x: p.x });
  assert.equal(interactWorldRegionNearby(world, p).kind, 'none', 'pulled twice on the way');
  p.x = (from + 0.5) * ts;
  p.y = (track.row + 1) * ts;
  let seconds = 0;
  while (getWagonBox(sector, state)!.moving) {
    updateWorldRegionRuntime(world, DT);
    // The rider walks against the edges all the way.
    p.x += seconds % 1 < 0.5 ? -4 : 4;
    p.y += 4;
    resolveWorldRegionActorCollision(world, p, false);
    const wagon = getWagonBox(sector, state)!;
    assert.ok(p.x >= wagon.x && p.x <= wagon.x + ts && p.y <= wagon.y + wagon.h, `fell at ${p.x},${p.y}`);
    if (wagon.moving) assert.equal(getEffectiveCollisionCell(sector, state, from, track.row), REGION_CELL.PIT);
    assert.ok((seconds += DT) < 5, 'never arrives');
  }
  assert.equal(getEffectiveCollisionCell(sector, state, Math.floor(p.x / ts), Math.floor(p.y / ts)), REGION_CELL.BRIDGE);
  assert.equal(getWagonCell(sector, state, to + 1, track.row), REGION_CELL.WALL);
  assert.notDeepEqual(getRegionSolids(world), parked);
});

test('the squad of a guest sees the wagon where the host has it', () => {
  const { world } = open('bastionAct1', PATIO);
  world.runtime.worldRegion!.wagonBySector = { [PATIO]: { x: 700, target: 896 } };
  const wire = JSON.parse(JSON.stringify(encodeWorldRegionWire(buildNetWorldRegionSnapshot(world))));
  const { world: guest } = open('bastionAct1', PATIO);
  applyNetWorldRegionSnapshot(guest, decodeWorldRegionWire(wire));
  assert.deepEqual(guest.runtime.worldRegion!.wagonBySector, { [PATIO]: { x: 700, target: 896 } });
});
