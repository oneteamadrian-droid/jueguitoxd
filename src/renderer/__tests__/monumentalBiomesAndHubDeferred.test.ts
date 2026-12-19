import assert from 'node:assert/strict';
import test from 'node:test';
import { createCityHubState, setCityHubState } from '../../core/hub/cityHubState';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ALL_BIOME_IDS } from '../../data/visualPalette';
import { EventBus } from '../../engine/EventBus';
import { enterWorldRegion } from '../../systems/worldRegionRuntime';
import { BIOME_MATERIAL_PROFILES, getBiomeLandmarkRects } from '../depth/allBiomesMaterialBake';
import { BIOME_MONUMENTAL_PROFILES, drawMonumentalArchitectureEmissive, drawMonumentalGatesEmissive } from '../depth/allBiomesMonumental25D';
import { collectHubDynamicLightsPooled, renderHubEmissivePass, renderHubNormalPass, renderWorldRegionEmissivePass, renderWorldRegionNormalPass } from '../depth/hubAndRegionDeferredOverhaul';
import { bakeRoomNormalMapToContext } from '../hybrid/roomNormalMapBake';
import { createDynamicLightPool } from '../layers/lightingLayer';

function mock2D(fills: string[]): CanvasRenderingContext2D {
  let fill = '';
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    get fillStyle() { return fill; }, set fillStyle(v: string) { fill = String(v); },
    strokeStyle: '', lineWidth: 1, globalAlpha: 1, globalCompositeOperation: 'source-over',
    save: noop, restore: noop, beginPath: noop, closePath: noop, clip: noop, rect: noop,
    moveTo: noop, lineTo: noop, arc: noop, ellipse: noop, stroke: noop, fill: noop,
    clearRect: noop, strokeRect: noop, drawImage: noop, setTransform: noop,
    fillRect(x: number, y: number, w: number, h: number) { assert.ok(Number.isFinite(x + y + w + h)); fills.push(fill); },
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => null,
  } as unknown as CanvasRenderingContext2D;
}

test('all 5 biomes resolve distinct dark materiality & monumental profiles and emit finite normal/emissive geometry', () => {
  assert.equal(new Set(ALL_BIOME_IDS.map((b) => BIOME_MATERIAL_PROFILES[b].floorPrimaryHex)).size, 5);
  assert.equal(new Set(ALL_BIOME_IDS.map((b) => BIOME_MATERIAL_PROFILES[b].landmarkKind)).size, 5);
  assert.equal(new Set(ALL_BIOME_IDS.map((b) => BIOME_MONUMENTAL_PROFILES[b].pillarStyle)).size, 5);
  const world = new World(new EventBus<GameEvents>(3), 'MONUMENTAL-ALL-5');
  for (const biomeId of ALL_BIOME_IDS) {
    assert.ok(BIOME_MATERIAL_PROFILES[biomeId].aoSpreadPx >= 28);
    world.room.biomeId = biomeId;
    const fills: string[] = [];
    const ctx = mock2D(fills);
    bakeRoomNormalMapToContext(ctx, world.room);
    drawMonumentalArchitectureEmissive(ctx, world.room);
    drawMonumentalGatesEmissive(ctx, world.room);
    assert.ok(fills.length > 10 && getBiomeLandmarkRects(world.room).every((r) => Number.isFinite(r.x + r.y + r.w + r.h)));
  }
});

test('Hub and LDtk WorldRegion deferred hooks emit opaque normals and emissive passes safely on mock 2D contexts', () => {
  const world = new World(new EventBus<GameEvents>(3), 'HUB-REGION-DEFERRED');
  const hub = setCityHubState(world, createCityHubState(world.rpgProfile));
  assert.ok(collectHubDynamicLightsPooled(hub, 1.2, createDynamicLightPool()) >= 6);
  const hubNorms: string[] = [];
  assert.equal(renderHubNormalPass(mock2D(hubNorms), world), true);
  assert.ok(hubNorms.length > 10 && hubNorms.every((c) => c.startsWith('rgb(') && !c.startsWith('rgba(')));
  assert.equal(renderHubEmissivePass(mock2D([]), world, 1.2), true);

  assert.ok(enterWorldRegion(world));
  const regNorms: string[] = [];
  assert.equal(renderWorldRegionNormalPass(mock2D(regNorms), world), true);
  assert.ok(regNorms.length > 10 && regNorms.every((c) => c.startsWith('rgb(') && !c.startsWith('rgba(')));
  assert.equal(renderWorldRegionEmissivePass(mock2D([]), world, 1.2), true);
});
