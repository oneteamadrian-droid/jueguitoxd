import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { World } from '../../core/World';
import { getBaseWorldRegionById } from '../../core/worldRegion/ldtkLoader';
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import { ROUTE_TRACES } from '../../data/roomTraces';
import { getRouteRoom } from '../../data/routeRooms';
import { resolveRegionForOuting } from '../../systems/regionVariation';
import { planRoomLife, stepRoomLife } from '../layers/roomLifeLayer';
import { resolveRoomLook } from './roomLook';
import { planRoomTraces } from './roomTraces';

const REGIONS = ['crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5'];
const ROUTES = ['la_linea', 'la_orilla', 'el_umbral'] as const;
const outing = (id: string, seed: string) => { const base = getBaseWorldRegionById(id); assert.ok(base); return resolveRegionForOuting(base, seed); };

test('every room that was there keeps something of whoever took that route, on free floor and clear of the doors', () => {
  for (const id of REGIONS) for (const seed of ['A1', 'B2', 'C3']) for (const route of ROUTES) {
    for (const s of outing(id, `${seed}@${route}`).sectors) {
      const traces = planRoomTraces(s);
      if (getRouteRoom(s.id) || s.id === 'descenso_fogon') { assert.equal(traces.length, 0); continue; }
      assert.ok(traces.length > 0, `${s.id} ${seed} ${route}`);
      for (const t of traces) {
        assert.ok(ROUTE_TRACES[route].includes(t.kind));
        assert.equal(s.collisionGrid[Math.floor(t.y / s.tileSize) * s.cols + Math.floor(t.x / s.tileSize)], REGION_CELL.EMPTY);
        for (const g of s.gates) assert.ok(Math.hypot(g.x + g.width / 2 - t.x, g.y + g.height / 2 - t.y) >= 170);
      }
    }
  }
});

test('Act 1 and outings from before the routes have no traces', () => {
  for (const s of [...outing('bastionAct1', 'A1').sectors, ...outing('cenizasAct4', 'A1').sectors]) assert.equal(planRoomTraces(s).length, 0);
});

test('a room keeps the walls and the ground it had whatever the route', () => {
  for (const id of REGIONS) for (const s of outing(id, 'A1').sectors) {
    for (const route of ROUTES) {
      const mine = outing(id, `A1@${route}`).sectorById[s.id];
      const { ground, face, cover } = resolveRoomLook(mine);
      const was = resolveRoomLook(s);
      assert.deepEqual([ground, face, cover], [was.ground, was.face, was.cover], s.id);
    }
  }
});

test('an animal stays until somebody comes near, runs away and is not seen again', () => {
  const sector = outing('bastionAct1', 'A1').sectors.find((s) => planRoomLife(s).animals.length > 0);
  assert.ok(sector);
  const life = planRoomLife(sector);
  const [rat] = life.animals;
  const player = { x: rat.x + 5000, y: rat.y };
  const world = { players: [player], getLocalPlayer: () => player, projectiles: { forEachActive: () => undefined } } as unknown as World;
  stepRoomLife(life, world, sector, 0.05);
  assert.equal(rat.fled, -1);
  player.x = rat.x - 60;
  for (let i = 0; i < 40; i++) stepRoomLife(life, world, sector, 0.05);
  assert.ok(rat.fled > 1.3);
  assert.equal(sector.collisionGrid[Math.floor(rat.y / sector.tileSize) * sector.cols + Math.floor(rat.x / sector.tileSize)], REGION_CELL.EMPTY);
});
