import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../engine/EventBus';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { decodeWorldRegionWire, encodeWorldRegionWire, applyNetWorldRegionSnapshot, buildNetWorldRegionSnapshot } from '../core/worldRegion/worldRegionNetSync';
import { getBaseWorldRegionById, getWorldRegionById, setActiveRegionOverride } from '../core/worldRegion/ldtkLoader';
import { REGION_CELL, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { CAMPAIGN_ACTS } from '../data/campaignActs';
import { REGION_LAYOUTS } from '../data/regionLayouts';
import { verifySectorAnchorsConnected } from './bastionVariableStretches';
import { activateRegionLayout, applyRegionLayoutPlan, nextLayoutSeedAfterDeath, pickRegionLayoutIndex, resolveRegionForOuting, rollOutingSeed } from './regionVariation';
import { getActiveWorldRegion, enterWorldRegion } from './worldRegionRuntime';
import { triggerRegionEncounterZone } from './worldRegionEncounters';

const ACTS = ['bastionAct1', 'crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5'];
const REGIONS = [...ACTS, 'interlude_diques', 'interlude_cal', 'interlude_pozo'];
const base = (id: string) => getBaseWorldRegionById(id)!;
const regionIdOfAct = (actId: string) => CAMPAIGN_ACTS.find((a) => a.id === actId)?.worldRegionId;
const newWorld = (seed: string) => new World(new EventBus<GameEvents>(2), seed);
const diffCells = (a: WorldSectorIR, b: WorldSectorIR) => a.collisionGrid.reduce((n, v, i) => n + (v === b.collisionGrid[i] ? 0 : 1), 0);

/** Floor nobody can reach on foot from the first spawn. */
const cutOff = (s: WorldSectorIR): number[] => {
  const blocked: number[] = [REGION_CELL.WALL, REGION_CELL.PIT, REGION_CELL.COVER, REGION_CELL.SECRET_WALL];
  const open = (k: number) => !blocked.includes(s.collisionGrid[k]);
  const seen = new Set<number>();
  const queue = [Math.floor(s.spawns[0].y / s.tileSize) * s.cols + Math.floor(s.spawns[0].x / s.tileSize)];
  while (queue.length > 0) {
    const k = queue.pop()!;
    if (seen.has(k) || !open(k)) continue;
    seen.add(k);
    queue.push(k - 1, k + 1, k - s.cols, k + s.cols);
  }
  return [...s.collisionGrid.keys()].filter((k) => open(k) && !seen.has(k));
};

test('every hand-made plan leaves doors, levers and nodes on connected floor, and no open pocket is cut off', () => {
  let rooms = 0;
  for (const id of REGIONS) {
    for (const sector of base(id).sectors) {
      const plans = REGION_LAYOUTS[sector.id];
      if (!plans) continue;
      rooms += 1;
      assert.ok(plans.length >= 3, sector.id);
      const shaped = [sector, ...plans.map((p) => applyRegionLayoutPlan(sector, p))];
      for (let i = 1; i < shaped.length; i++) {
        const s = shaped[i];
        assert.deepEqual(cutOff(s).filter((k) => !cutOff(sector).includes(k)), [], `${sector.id}/${plans[i - 1].id} has a pocket`);
        assert.ok(verifySectorAnchorsConnected(s), `${sector.id}/${plans[i - 1].id}`);
        for (let j = 0; j < i; j++) assert.ok(diffCells(s, shaped[j]) >= 10, `${sector.id}: ${i} and ${j} look alike`);
        const secret = (g: Uint8Array) => [...g].map((v, k) => (v === REGION_CELL.SECRET_WALL ? k : -1)).filter((k) => k >= 0);
        assert.deepEqual(secret(s.collisionGrid), secret(sector.collisionGrid), 'the hidden wall does not move');
      }
    }
  }
  assert.equal(rooms, 56);
  assert.equal(Object.keys(REGION_LAYOUTS).length, rooms);
});

test('two outings in a row change every room of the last two acts and most of the others', () => {
  setActiveRegionOverride(null);
  const world = newWorld('PRIMERA');
  for (const id of [...ACTS, 'interlude_pozo']) activateRegionLayout(id, 'PRIMERA');
  let previous = 'PRIMERA';
  for (let outing = 0; outing < 6; outing++) {
    const seed = rollOutingSeed(world, regionIdOfAct);
    let changed = 0;
    for (const id of ACTS) {
      const before = changed;
      const a = resolveRegionForOuting(base(id), previous);
      const b = resolveRegionForOuting(base(id), seed);
      for (const s of a.sectors) if (REGION_LAYOUTS[s.id] && diffCells(s, b.sectorById[s.id]) > 0) changed += 1;
      if (id === 'cenizasAct4' || id === 'tronoAct5') assert.equal(changed - before, base(id).sectors.length, `${id} ${seed}`);
    }
    for (const id of ACTS) activateRegionLayout(id, seed);
    assert.ok(changed >= 32, `${changed} of 41 with ${seed}`);
    previous = seed;
  }
  setActiveRegionOverride(null);
});

test('most fights bring other people on the next outing', () => {
  const roster = (id: string, sectorId: string, zoneId: string, seed: string): string => {
    const world = newWorld(seed);
    enterWorldRegion(world, id, sectorId, undefined, seed);
    const ctx = getActiveWorldRegion(world)!;
    triggerRegionEncounterZone(world, ctx.sector, ctx.state, ctx.sector.encounterZones.find((z) => z.zoneId === zoneId)!);
    return world.enemies.map((e) => e.archetype).sort().join();
  };
  let fights = 0;
  let changed = 0;
  for (const [a, b] of [['SALIDA1', 'SALIDA2'], ['K7M2QX', 'P9RTLA'], ['HHWZ35', 'BN4CUE']]) {
    for (const id of REGIONS) for (const s of base(id).sectors) for (const z of s.encounterZones) {
      if (z.bossId) continue;
      fights += 1;
      if (roster(id, s.id, z.zoneId, a) !== roster(id, s.id, z.zoneId, b)) changed += 1;
    }
  }
  setActiveRegionOverride(null);
  assert.ok(changed / fights >= 0.75, `${changed}/${fights}`);
});

test('dying puts the changing rooms together another way; the same seed always gives the same ones', () => {
  for (const id of REGIONS) {
    let seed = 'CAIDA1';
    for (let deaths = 0; deaths < 5; deaths++) {
      const next = nextLayoutSeedAfterDeath(id, seed);
      for (const s of base(id).sectors) if (REGION_LAYOUTS[s.id]) assert.notEqual(pickRegionLayoutIndex(s.id, seed), pickRegionLayoutIndex(s.id, next));
      seed = next;
    }
    const a = resolveRegionForOuting(base(id), seed);
    const b = resolveRegionForOuting(base(id), seed);
    a.sectors.forEach((s, i) => assert.deepEqual(s, b.sectors[i]));
  }
});

test('co-op guests stand on the floor of the host', () => {
  const host = newWorld('ANFITRION');
  enterWorldRegion(host, 'cenizasAct4', 'cenizas_l1_trinchera_caidos', undefined, 'ANFITRION');
  const expected = getActiveWorldRegion(host)!.sector.collisionGrid;
  const wire = JSON.parse(JSON.stringify(encodeWorldRegionWire(buildNetWorldRegionSnapshot(host))));
  setActiveRegionOverride(null);
  const guest = newWorld('OTRA');
  applyNetWorldRegionSnapshot(guest, decodeWorldRegionWire(wire));
  assert.deepEqual(getActiveWorldRegion(guest)!.sector.collisionGrid, expected);
  applyNetWorldRegionSnapshot(guest, undefined);
  setActiveRegionOverride(null);
});

test('the seven missing soldiers fight again, each in an act that names them', () => {
  const missing = ['bulwark', 'blinker', 'mortar', 'censor', 'aegis_warden', 'harrier', 'rift_weaver'];
  const seen = new Map<string, Set<string>>();
  for (const id of REGIONS) {
    for (const sector of base(id).sectors) {
      for (const zone of sector.encounterZones) {
        for (let n = 0; n < 10; n++) {
          const seed = `TROPA${n}`;
          const world = newWorld(seed);
          enterWorldRegion(world, id, sector.id, undefined, seed);
          const ctx = getActiveWorldRegion(world)!;
          triggerRegionEncounterZone(world, ctx.sector, ctx.state, ctx.sector.encounterZones.find((z) => z.zoneId === zone.zoneId)!);
          for (const e of world.enemies) {
            if (missing.includes(e.archetype)) (seen.get(e.archetype) ?? seen.set(e.archetype, new Set()).get(e.archetype)!).add(id);
            if (REGION_LAYOUTS[sector.id]) {
              const cell = ctx.sector.collisionGrid[Math.floor(e.y / 64) * ctx.sector.cols + Math.floor(e.x / 64)];
              assert.ok(cell !== REGION_CELL.WALL && cell !== REGION_CELL.PIT, `${e.archetype} inside ${cell} in ${sector.id} ${seed}`);
            }
          }
        }
      }
    }
  }
  setActiveRegionOverride(null);
  for (const m of missing) assert.ok(seen.has(m), m);
  for (const act of CAMPAIGN_ACTS) {
    const region = getWorldRegionById(act.worldRegionId!)!.regionId;
    const wanted = act.hostile.signatureArchetypes.filter((a) => missing.includes(a));
    for (const a of wanted) assert.ok(seen.get(a)!.has(region), `${a} in ${region}`);
  }
});
