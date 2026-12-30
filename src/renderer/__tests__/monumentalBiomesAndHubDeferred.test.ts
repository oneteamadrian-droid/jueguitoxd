import assert from 'node:assert/strict';
import test from 'node:test';
import { createCityHubState, setCityHubState } from '../../core/hub/cityHubState';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ARENA_LOOKS } from '../../data/arenaLooks';
import { ALL_BIOME_IDS } from '../../data/visualPalette';
import { EventBus } from '../../engine/EventBus';
import { enterWorldRegion } from '../../systems/worldRegionRuntime';
import { collectHubDynamicLightsPooled, renderHubEmissivePass, renderHubNormalPass, renderWorldRegionEmissivePass, renderWorldRegionNormalPass } from '../depth/hubAndRegionDeferredOverhaul';
import { bakeRoomNormalMapToContext } from '../hybrid/roomNormalMapBake';
import { createDynamicLightPool } from '../layers/lightingLayer';
import { getArenaLook, paintArena } from '../regionArt/arenaBake';

function mock2D(fills: string[]): CanvasRenderingContext2D {
  let fill = '';
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    get fillStyle() { return fill; }, set fillStyle(v: string) { fill = String(v); },
    strokeStyle: '', lineWidth: 1, globalAlpha: 1, globalCompositeOperation: 'source-over',
    save: noop, restore: noop, beginPath: noop, closePath: noop, clip: noop, rect: noop,
    moveTo: noop, lineTo: noop, arc: noop, ellipse: noop, stroke: noop, fill: noop,
    translate: noop, rotate: noop, scale: noop, quadraticCurveTo: noop, bezierCurveTo: noop, roundRect: noop, arcTo: noop, setLineDash: noop, fillText: noop,
    clearRect: noop, strokeRect: noop, drawImage: noop, setTransform: noop,
    fillRect(x: number, y: number, w: number, h: number) { assert.ok(Number.isFinite(x + y + w + h)); fills.push(fill); },
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => null,
  } as unknown as CanvasRenderingContext2D;
}

test('no two kinds of run room share ground, walls and cover, and each paints its colour and its relief', () => {
  const looks = Object.values(ARENA_LOOKS);
  assert.equal(new Set(looks.map((l) => [l.ground, l.path, l.patches, l.face, l.cover, l.edge, l.decor].join('|'))).size, looks.length);
  const world = new World(new EventBus<GameEvents>(3), 'MATERIALS-ALL-5');
  const grounds = new Set<string>();
  for (const biomeId of ALL_BIOME_IDS) {
    world.room.biomeId = biomeId;
    world.room.roomVisualTheme = undefined;
    grounds.add(getArenaLook(world.room).ground);
    const colour: string[] = [];
    paintArena(mock2D(colour), world.room, 'color');
    assert.ok(colour.length > 100, `${biomeId} has a painted ground`);
    const normals: string[] = [];
    bakeRoomNormalMapToContext(mock2D(normals), world.room);
    assert.ok(normals.length > 10 && normals.every((c) => c.startsWith('rgb(')));
  }
  assert.equal(grounds.size, ALL_BIOME_IDS.length, 'each act stands on its own ground');
});

test('Hub and LDtk WorldRegion deferred hooks emit opaque normals and emissive passes safely on mock 2D contexts', () => {
  const world = new World(new EventBus<GameEvents>(3), 'HUB-REGION-DEFERRED');
  const hub = setCityHubState(world, createCityHubState(world.rpgProfile));
  assert.ok(collectHubDynamicLightsPooled(hub, 1.2, createDynamicLightPool()) >= 6);
  const hubNorms: string[] = [];
  assert.equal(renderHubNormalPass(mock2D(hubNorms), world), true);
  assert.ok(hubNorms.length > 10 && hubNorms.every((c) => c.startsWith('rgb(') && !c.startsWith('rgba(')));
  assert.equal(renderHubEmissivePass(mock2D([]), world), true);

  assert.ok(enterWorldRegion(world));
  const regNorms: string[] = [];
  assert.equal(renderWorldRegionNormalPass(mock2D(regNorms), world), true);
  assert.ok(regNorms.length > 10 && regNorms.every((c) => c.startsWith('rgb(') && !c.startsWith('rgba(')));
  assert.equal(renderWorldRegionEmissivePass(mock2D([]), world, 1.2), true);
});
