import assert from 'node:assert/strict';
import test from 'node:test';
import { beginStageExpedition } from '../../core/expedition/stageRoomPersistence';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { EventBus } from '../../engine/EventBus';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { beginActorFrame, clearActorAtlas, getActorAtlasStats, type ActorSheet } from './actorAtlas';
import { clearActorQueue, drawQueuedActorEmission, queueBakedActor } from './actorFrameQueue';
import { facingAngle, resolveBakeScale, selectFacing, selectFrame } from './bakedBody';
import { buildBodyChannels, findPaintedBox } from './bakeChannels';
import { resolveEnemyFigure } from './enemyBodies';
import { SheetCache } from './sheetCache';
import { warmRoomFigures } from './warmFigures';

test('the cache stays under its cap and drops what was used longest ago', () => {
  const released: string[] = [];
  const cache = new SheetCache<string>(100, (v) => released.push(v));
  cache.set('a', 'A', 40);
  cache.set('b', 'B', 40);
  assert.equal(cache.get('a'), 'A');
  cache.set('c', 'C', 40);
  assert.deepEqual(released, ['B']);
  assert.equal(cache.bytes, 80);
  cache.set('a', 'A2', 10);
  assert.equal(cache.bytes, 50);
  cache.clear();
  assert.equal(cache.bytes + cache.size, 0);
});

test('frames loop with the clock and facings snap to the nearest picture', () => {
  assert.deepEqual([0, 0.24, 0.26, 0.99, 1, -0.01].map((t) => selectFrame(t, 1, 4)), [0, 0, 1, 3, 0, 3]);
  assert.equal(selectFrame(Number.NaN, 1, 4), 0);
  assert.equal(selectFrame(5, 1, 1), 0);
  for (const angle of [-3.1, -0.2, 0, 1.4, 6.2, 40]) {
    const index = selectFacing(angle, 16);
    assert.ok(index >= 0 && index < 16);
    const off = angle - facingAngle(index, 16);
    assert.ok(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= Math.PI / 16 + 1e-9);
  }
});

test('the bake resolution is rounded up, capped at 3 and steady under small zoom pulses', () => {
  assert.deepEqual([0.83, 1.32, 2.1, 2.64, 9].map(resolveBakeScale), [1, 2, 2, 3, 3]);
});

test('normals lean outwards from the body, glow colours reach emission and ink stays out of the flash', () => {
  const size = 32;
  const rgba = new Uint8ClampedArray(size * size * 4);
  const fill = (x0: number, y0: number, x1: number, y1: number, rgb: readonly number[]): void => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) rgba.set([...rgb, 255], (y * size + x) * 4);
  };
  fill(4, 4, 28, 28, [120, 120, 140]);
  fill(4, 4, 28, 6, [6, 6, 9]);
  fill(14, 14, 18, 18, [239, 68, 68]);
  const box = findPaintedBox(rgba, size, size);
  assert.deepEqual(box, { x: 2, y: 2, width: 28, height: 28 });
  assert.ok(box);
  const c = buildBodyChannels(rgba, size, box, 2, ['#ef4444']);
  const px = (data: Uint8ClampedArray, x: number, y: number): number[] => [...data.subarray((y * c.width + x) * 4, (y * c.width + x) * 4 + 4)];
  const mid = c.height >> 1;
  assert.ok(px(c.normal, 1, mid)[0] < 110, 'left edge looks left');
  assert.ok(px(c.normal, c.width - 2, mid)[0] > 145, 'right edge looks right');
  assert.equal(px(c.normal, 0, 0)[3], 0);
  assert.deepEqual(px(c.emission, mid, mid), [239, 68, 68, 255]);
  assert.equal(px(c.emission, 3, mid)[3], 0);
  assert.equal(px(c.flash, mid, 1)[3], 0, 'ink line');
  assert.equal(px(c.flash, 4, mid)[3], 255);
});

test('nothing painted means nothing to keep', () => {
  assert.equal(findPaintedBox(new Uint8ClampedArray(16), 2, 2), null);
});

test('drawQueuedActorEmission multiplies caller alpha by entry.opacity and skips zero-opacity entries', () => {
  clearActorQueue();
  const sheet: ActorSheet = {
    canvas: {} as HTMLCanvasElement,
    width: 40,
    height: 40,
    left: -20,
    top: -20,
    worldWidth: 20,
    worldHeight: 20,
    glows: true,
    side: 'enemy',
  };
  const place = { x: 100, y: 120, scaleX: 1, scaleY: 1, clock: 0, facing: 0 };
  queueBakedActor({ id: 1 }, sheet, place, 0, 0.4);
  queueBakedActor({ id: 2 }, sheet, place, 0, 0);

  const drawnAlphas: number[] = [];
  const ctx = {
    globalAlpha: 0.9,
    drawImage: () => { drawnAlphas.push(ctx.globalAlpha); },
    save: () => undefined,
    restore: () => undefined,
    translate: () => undefined,
    scale: () => undefined,
    rotate: () => undefined,
  } as unknown as CanvasRenderingContext2D;

  drawQueuedActorEmission(ctx);
  assert.equal(drawnAlphas.length, 1, 'zero-opacity glowing actor is skipped');
  assert.ok(Math.abs(drawnAlphas[0] - 0.36) < 1e-6, `expected 0.9 * 0.4 = 0.36, got ${drawnAlphas[0]}`);
  assert.ok(Math.abs(ctx.globalAlpha - 0.9) < 1e-6, 'restores caller globalAlpha');
  clearActorQueue();
});

test('warmRoomFigures pre-warms AEGIS_LANCER_BARE in duel rooms so shield drop triggers zero mid-combat bakes', () => {
  const prevDoc = (globalThis as { document?: unknown }).document;
  const makeStubCanvas = (): HTMLCanvasElement => {
    const canvas = { width: 64, height: 64 } as HTMLCanvasElement;
    const gradient = { addColorStop: () => undefined };
    const ctx = new Proxy(
      {
        canvas,
        globalAlpha: 1,
        getImageData: (_x: number, _y: number, w: number, h: number) => {
          const data = new Uint8ClampedArray(w * h * 4);
          const x0 = Math.max(2, Math.floor(w * 0.25));
          const x1 = Math.min(w - 2, Math.ceil(w * 0.75));
          const y0 = Math.max(2, Math.floor(h * 0.25));
          const y1 = Math.min(h - 2, Math.ceil(h * 0.75));
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * w + x) * 4;
              data[i] = 140; data[i + 1] = 130; data[i + 2] = 120; data[i + 3] = 255;
            }
          }
          return { data, width: w, height: h };
        },
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
        getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
      } as Record<string, unknown>,
      {
        get: (target, prop) => (prop in target ? target[String(prop)] : () => undefined),
        set: (target, prop, value) => { target[String(prop)] = value; return true; },
      },
    );
    (canvas as unknown as { getContext: () => unknown }).getContext = () => ctx;
    return canvas;
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => makeStubCanvas() },
  });

  try {
    clearActorAtlas();
    const world = new World(new EventBus<GameEvents>(), 'DUEL-WARM-BARE');
    const graph = beginStageExpedition(world, 'act_1_bastion', 2);
    graph.nodes[graph.currentNodeId].encounterKind = 'duelo';
    world.enemies = [];
    world.room.isBossRoom = false;
    world.room.isBonusRoom = false;
    const aegis = createEnemy(world.allocId(), 'aegis_lancer', { x: 500, y: 360 }, 2, new SeededRng('duel-aegis'), { noHpBloat: true });
    world.enemies.push(aegis);

    let prevBakes = -1;
    for (let frame = 0; frame < 120; frame++) {
      beginActorFrame(2);
      warmRoomFigures(world);
      const now = getActorAtlasStats().bakes;
      if (now === prevBakes) break;
      prevBakes = now;
    }
    const bakesAfterWarm = getActorAtlasStats().bakes;
    assert.ok(bakesAfterWarm > 0, 'duel room warmed actor sheets');

    // Dropping the shield mid-duel must reuse the pre-warmed AEGIS_LANCER_BARE sheets with 0 new bakes
    aegis.shieldDropped = true;
    const bareFigure = resolveEnemyFigure(aegis, 0);
    assert.ok(bareFigure !== null);
    const drawCtx = makeStubCanvas().getContext('2d')!;
    for (const pose of ['move', 'charge', 'strike', 'idle'] as const) {
      for (const facing of [0.3, Math.PI - 0.3]) {
        beginActorFrame(2);
        bareFigure!.draw(drawCtx, {
          actor: aegis,
          state: { pose, clock: 0.01 },
          facing,
          radius: aegis.radius,
          x: aegis.x,
          y: aegis.y,
          scaleX: 1,
          scaleY: 1,
          flash: 0,
        });
      }
    }
    assert.equal(getActorAtlasStats().bakes, bakesAfterWarm, 'AEGIS_LANCER_BARE draws trigger zero synchronous mid-duel bakes');
  } finally {
    clearActorAtlas();
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
  }
});

test('loose pixels that a browser adds against tracking do not count as paint', () => {
  const size = 64;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let y = 20; y < 30; y++) for (let x = 24; x < 40; x++) rgba[(y * size + x) * 4 + 3] = 255;
  const clean = findPaintedBox(rgba, size, size);
  rgba[0] = 1;
  rgba[(size * size - 1) * 4 + 3] = 3;
  assert.deepEqual(findPaintedBox(rgba, size, size), clean);
});
