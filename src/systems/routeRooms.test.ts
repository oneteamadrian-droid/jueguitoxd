import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../core/types';
import { CAMPAIGN_ROUTE_IDS } from '../core/narrative/narrativeMemory';
import { World } from '../core/World';
import { getBaseWorldRegionById, getWorldRegionById, setActiveRegionOverride } from '../core/worldRegion/ldtkLoader';
import { withRouteRoom } from '../core/worldRegion/routeRoomRegion';
import { routeOfSeed, seedForRegion, seedWithoutRoute } from '../core/worldRegion/routeSeed';
import { applyNetWorldRegionSnapshot, buildNetWorldRegionSnapshot, decodeWorldRegionWire, encodeWorldRegionWire } from '../core/worldRegion/worldRegionNetSync';
import { hasOwnRoomLook } from '../data/regionRooms';
import { REGION_LAYOUTS } from '../data/regionLayouts';
import { ROUTE_ROOMS } from '../data/routeRooms';
import { EventBus } from '../engine/EventBus';
import { planRoomTraces } from '../renderer/regionArt/roomTraces';
import { verifySectorAnchorsConnected } from './bastionVariableStretches';
import { planActClimaxes } from './climaxPlan';
import { activateRegionLayout, nextLayoutSeedAfterDeath, resolveRegionForOuting } from './regionVariation';
import { enterWorldRegion, getActiveWorldRegion } from './worldRegionRuntime';

const ACTS = ['crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5'];
const base = (id: string) => getBaseWorldRegionById(id)!;
const newWorld = (seed: string): World => new World(new EventBus<GameEvents>(2), seed);

test('the route goes in the seed from Act 2 on, and comes out of it whole', () => {
  assert.equal(seedForRegion('bastionAct1', 'K7M2QX', { activeRouteId: 'la_orilla' }), 'K7M2QX');
  const seed = seedForRegion('cenizasAct4', 'K7M2QX', { activeRouteId: 'la_orilla' });
  assert.equal(routeOfSeed(seed), 'la_orilla');
  assert.equal(seedWithoutRoute(seed), 'K7M2QX');
  const after = nextLayoutSeedAfterDeath('cenizasAct4', seed);
  assert.equal(routeOfSeed(after), 'la_orilla');
  assert.notEqual(after, seed);
  assert.equal(routeOfSeed('K7M2QX'), null);
  assert.equal(routeOfSeed(seedForRegion('cenizasAct4', 'RARA@la_linea~4', { activeRouteId: 'el_umbral' })), 'el_umbral');
  assert.equal(routeOfSeed(seedForRegion('cenizasAct4', 'K7M2QX', {})), 'la_linea');
});

test('with the same seed two routes give other rooms in Acts 2 to 5', () => {
  for (const id of ACTS) for (const seed of ['K7M2QX', 'P9RTLA', 'CAIDA1']) {
    const [a, b, c] = CAMPAIGN_ROUTE_IDS.map((r) => resolveRegionForOuting(base(id), `${seed}@${r}`));
    for (const s of base(id).sectors) {
      if (!REGION_LAYOUTS[s.id]) continue;
      for (const [p, q] of [[a, b], [b, c], [a, c]]) {
        assert.notDeepEqual(p.sectorById[s.id].collisionGrid, q.sectorById[s.id].collisionGrid, `${s.id} ${seed}`);
      }
      // The people of each route left their own things, and never those of another.
      const left = [a, b, c].map((r) => planRoomTraces(r.sectorById[s.id])[0]?.kind);
      assert.equal(new Set(left).size, 3, `${s.id} ${seed} looks the same for two routes`);
    }
  }
  const kinds = CAMPAIGN_ROUTE_IDS.map((r) => ACTS.flatMap((id) => planActClimaxes(id, `K7M2QX@${r}`).map((c) => c.kind)).join());
  assert.equal(new Set(kinds).size, 3);
});

test('each route has one room of its own per act, joined on foot to its two neighbours in every shape', () => {
  assert.equal(ROUTE_ROOMS.length, 12);
  for (const def of ROUTE_ROOMS) {
    assert.ok(hasOwnRoomLook(def.id), def.id);
    assert.equal(base(def.regionId).sectorById[def.id], undefined);
    for (const seed of ['A1', 'B2', 'C3', 'D4', 'E5', 'F6', 'G7', 'H8', 'J9', 'K7M2QX', 'P9RTLA', 'HHWZ35']) {
      const region = resolveRegionForOuting(base(def.regionId), `${seed}@${def.route}`);
      const own = region.sectorById[def.id];
      assert.ok(verifySectorAnchorsConnected(own), def.id);
      assert.equal(own.gates.length, 2);
      for (const g of own.gates) assert.ok(region.sectorById[g.targetSectorId].spawns.some((s) => s.spawnId === g.targetSpawnId), `${def.id} > ${g.targetSectorId}`);
      for (const [id] of def.from) {
        const host = region.sectorById[id];
        const gate = host.gates.find((g) => g.targetSectorId === def.id) ?? assert.fail(id);
        assert.ok(own.spawns.some((s) => s.spawnId === gate.targetSpawnId));
        assert.ok(verifySectorAnchorsConnected(host), `${id} ${seed}`);
      }
    }
  }
});

test('a guest who chose another route stands in the room of the host', () => {
  const def = ROUTE_ROOMS.find((r) => r.id === 'ruta4_umbral')!;
  const seed = 'ANFITRION@el_umbral';
  const host = newWorld(seed);
  enterWorldRegion(host, def.regionId, def.id, undefined, seed);
  const wire = JSON.parse(JSON.stringify(encodeWorldRegionWire(buildNetWorldRegionSnapshot(host))));
  const wanted = getActiveWorldRegion(host)!.sector;
  setActiveRegionOverride(null);
  const guest = newWorld('INVITADO');
  guest.netRole = 'client';
  applyNetWorldRegionSnapshot(guest, decodeWorldRegionWire(wire));
  assert.deepEqual(getActiveWorldRegion(guest)?.sector, wanted);
  setActiveRegionOverride(null);
});

test('a run saved before routes keeps its rooms', () => {
  activateRegionLayout('cenizasAct4', 'VIEJA~2');
  assert.equal(getWorldRegionById('cenizasAct4')!.sectors.length, base('cenizasAct4').sectors.length);
  setActiveRegionOverride(null);
});

test('on the map, the room of the route covers no other', () => {
  const covered: string[] = [];
  for (const def of ROUTE_ROOMS) {
    const sectors = withRouteRoom(base(def.regionId), def.route).sectors;
    const { x, y } = sectors.find((s) => s.id === def.id)!.mapPos!;
    for (const s of sectors) {
      if (s.id === def.id) continue;
      if (def.id.startsWith('ruta2') || def.id.startsWith('ruta3')) assert.ok(s.mapPos, s.id);
      if (s.mapPos && Math.abs(s.mapPos.x - x) < 1 && Math.abs(s.mapPos.y - y) < 1) covered.push(`${def.id} ${x},${y} / ${s.id} ${s.mapPos.x},${s.mapPos.y}`);
    }
  }
  assert.deepEqual(covered, []);
});
