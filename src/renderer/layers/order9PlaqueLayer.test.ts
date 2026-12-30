import assert from 'node:assert/strict';
import test from 'node:test';
import { BIOME_PALETTES } from '../../core/config';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ACT1_LAMP_AMBER_HEX } from '../../data/visualPalette';
import { EventBus } from '../../engine/EventBus';
import { enterWorldRegion, getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { renderWorldRegionEmissivePass } from '../depth/hubAndRegionDeferredOverhaul';
import { parsePenColor } from '../gpu/penColor';
import { ORDER_9_PLATE_LABEL } from './order9PlaqueLayer';
import { drawRegionNames } from './regionObjectsLayer';
import { drawWorldRegionSector } from './worldRegionLayer';

/** Records what is written and where the fills land; everything else is accepted and ignored. */
function recorder(): { ctx: CanvasRenderingContext2D; texts: [string, number, number][]; rects: number[][] } {
  const texts: [string, number, number][] = [];
  const rects: number[][] = [];
  const target: Record<string, unknown> = {
    fillText: (t: string, x: number, y: number) => texts.push([t, x, y]),
    fillRect: (...r: number[]) => rects.push(r),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
  };
  const ctx = new Proxy(target, { get: (t, k) => t[k as string] ?? (() => undefined) });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts, rects };
}

function sectorWorld(sectorId: string, nodeId: string): { world: World; x: number; y: number } {
  const world = new World(new EventBus<GameEvents>(), 'PLACA');
  enterWorldRegion(world, 'bastionAct1', sectorId);
  const node = getActiveWorldRegion(world)!.sector.interactables.find((n) => n.nodeId === nodeId)!;
  return { world, x: node.x, y: node.y };
}

test('ORDEN 9 is painted on its node in the pass that canvas, gpu and hybrid share, and lit in the hybrid emissive pass', () => {
  const { world, x, y } = sectorWorld('bastion_b4_antesala_monolito', 'bastion_b4_orden_9');
  const rec = recorder();
  assert.equal(drawWorldRegionSector(rec.ctx, world, BIOME_PALETTES[0], 0), true);
  const label = rec.texts.filter(([t]) => t === ORDER_9_PLATE_LABEL);
  assert.ok(label.length > 0);
  for (const [, tx, ty] of label) assert.ok(Math.abs(tx - x) < 1 && Math.abs(ty - y) < 10);
  assert.equal(rec.texts.some(([t]) => t.startsWith('[E] ')), false, 'no prompt from afar');

  const glow = recorder();
  assert.equal(renderWorldRegionEmissivePass(glow.ctx, world, 0), true);
  assert.ok(glow.rects.some(([rx, ry, rw]) => rx === x - 40 && ry === y - 8 && rw === 80));

  // The native pen reads colours by itself: the edge of the glow has to be fully clear there too.
  assert.notDeepEqual(parsePenColor(`${ACT1_LAMP_AMBER_HEX}00`), parsePenColor(ACT1_LAMP_AMBER_HEX));
});

test("Montes's console stays as a landmark without a prompt", () => {
  const { world, x, y } = sectorWorld('bastion_b4_nucleo_monolito', 'bastion_b4_consola_montes');
  world.player.x = x;
  world.player.y = y;
  const rec = recorder();
  drawRegionNames(rec.ctx, world);
  assert.ok(rec.texts.some(([t]) => t === 'Consola de Montes'));
  assert.equal(rec.texts.some(([t]) => t.includes('[E] Consola')), false);
});
