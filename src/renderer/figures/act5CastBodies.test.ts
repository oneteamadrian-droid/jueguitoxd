import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { EnemyArchetype, EnemyEntity } from '../../core/types';
import { isDangerHue, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../../entities/Enemy';
import { beginActorFrame, clearActorAtlas, getActorAtlasStats } from '../atlas/actorAtlas';
import { facingAngle } from '../atlas/bakedBody';
import { hasPaintedFigure, resolveEnemyFigure } from '../atlas/enemyBodies';
import { drawFigure, FIGURE_CELL, PART_CELL, type Figure } from '../atlas/figureBodies';
import { ACT3_RIFT_WEAVER_FIGURE } from './act3CastBodies';
import {
  drawMargaSolerFigure,
  MARGA_SOLER_FIGURE,
  margaSolerLookKey,
  type MargaSolerLook,
} from './act5CastBodies';
import { POSE_TIMING, type FigurePose } from './figurePose';
import { boundsOf, makeDraw, makeStubCanvas, recordPaint } from './testing/figureProbe';

const SIX_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'];

function makeEnemy(archetype: EnemyArchetype, patch?: Partial<EnemyEntity>): EnemyEntity {
  const e = createEnemy(1, archetype, { x: 420, y: 300 }, 5, new SeededRng(`ACT5:${archetype}`), { noHpBloat: true });
  return Object.assign(e, patch);
}

test('zero hardcoded hex colors in act5CastBodies.ts', () => {
  const act5Src = readFileSync('src/renderer/figures/act5CastBodies.ts', 'utf8');
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(act5Src), false, 'act5CastBodies.ts must contain zero hardcoded hex colors');
});

test('non-boss ENEMY_CONFIGS stay painted and Marga Soler NPC exposes 4 distinct lookKeys', () => {
  // Regular rift_weaver enemy stays Act 3 enemy figure
  const weaverMob = resolveEnemyFigure(makeEnemy('rift_weaver', { isBoss: false }), 0);
  assert.ok(weaverMob !== null && weaverMob.id === ACT3_RIFT_WEAVER_FIGURE.id, 'regular rift_weaver enemy must stay ACT3_RIFT_WEAVER_FIGURE');

  // 100% of non-boss enemy archetypes
  for (const arch of Object.keys(ENEMY_CONFIGS) as EnemyArchetype[]) {
    if (arch === 'boss') continue;
    assert.equal(hasPaintedFigure(arch), true, `${arch} must have a painted figure`);
  }

  // Distinct Marga Soler lookKeys
  const margaLooks: readonly MargaSolerLook[] = [
    { braced: false, doorwayGuard: false },
    { braced: false, doorwayGuard: true },
    { braced: true, doorwayGuard: false },
    { braced: true, doorwayGuard: true },
  ];
  assert.equal(new Set(margaLooks.map(margaSolerLookKey)).size, 4);
});

test('Marga Soler NPC figure carries zero glow, zero threat hues, grounded shadow, and 6 distinct poses', () => {
  assert.deepEqual(MARGA_SOLER_FIGURE.glow, [], 'marga_soler must have zero glow fill colours');
  const seen = new Map<string, FigurePose>();
  for (const pose of SIX_POSES) {
    const { ops, fills } = recordPaint((ctx) => drawFigure(
      ctx,
      makeDraw(MARGA_SOLER_FIGURE, { braced: false, doorwayGuard: true }, margaSolerLookKey({ braced: false, doorwayGuard: true }), MARGA_SOLER_FIGURE.radius, 0.35, pose, 0.55),
    ));
    assert.equal(seen.get(ops), undefined, `marga_soler: pose ${pose} repeats ${seen.get(ops)}`);
    seen.set(ops, pose);
    for (const color of fills) {
      if (!/^#[0-9a-f]{6}$/i.test(color)) continue;
      assert.ok(color !== PLAYER_THREAT_HEX && !isDangerHue(color), `marga_soler (${pose}) fills with threat hue ${color}`);
    }
  }

  // Grounded Marga Soler helper emits contact shadow + deterministic geometry across braced / doorwayGuard
  const margaA = recordPaint((ctx) => drawMargaSolerFigure(ctx, 260, 220, 0.6, { braced: true, doorwayGuard: true }));
  const margaB = recordPaint((ctx) => drawMargaSolerFigure(ctx, 260, 220, 0.6, { braced: true, doorwayGuard: true }));
  const margaTable = recordPaint((ctx) => drawMargaSolerFigure(ctx, 260, 220, 0.6, { braced: false, doorwayGuard: false }));
  assert.equal(margaA.ops, margaB.ops, 'drawMargaSolerFigure must be strictly deterministic');
  assert.notEqual(margaA.ops, margaTable.ops, 'braced doorway Marga Soler must differ from poised table Marga Soler');
  assert.ok(margaA.ellipses >= 1, 'drawMargaSolerFigure must draw grounded contact shadow');
});

test('Marga Soler NPC figure stays strictly inside its atlas cells with getActorAtlasStats().clipped === 0', () => {
  const verifyBounds = <K>(figure: Figure<K>, look: K, lookKey: string, radius: number): void => {
    const bodyCell = figure.cell ?? FIGURE_CELL;
    for (const pose of Object.keys(POSE_TIMING) as FigurePose[]) {
      const { frames, loopSec } = POSE_TIMING[pose];
      for (let f = 0; f < frames; f++) {
        const clock = (f * (loopSec || 1)) / frames;
        for (const facing of [0, Math.PI, -Math.PI / 2]) {
          const box = boundsOf((ctx) => drawFigure(ctx, makeDraw({ ...figure, parts: undefined }, look, lookKey, radius, facing, pose, clock)));
          if (box.left === Infinity) continue;
          assert.ok(
            box.left > 1 - bodyCell.originX && box.right < bodyCell.width - bodyCell.originX - 1,
            `${figure.id} ${pose} ${f} X=[${box.left.toFixed(1)}, ${box.right.toFixed(1)}] exceeds cell`,
          );
          assert.ok(
            box.top > 1 - bodyCell.originY && box.bottom < bodyCell.height - bodyCell.originY - 1,
            `${figure.id} ${pose} ${f} Y=[${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}] exceeds cell`,
          );
        }
        if (pose === 'fall') continue;
        for (const part of figure.parts ?? []) {
          const partCell = part.cell ?? PART_CELL;
          for (let i = 0; i < part.facings; i++) {
            const alone: Figure<K> = { ...figure, body: () => undefined, parts: [{ ...part, behind: () => true }] };
            const box = boundsOf((ctx) => drawFigure(ctx, makeDraw(alone, look, lookKey, radius, facingAngle(i, part.facings), pose, clock)));
            if (box.left === Infinity) continue;
            assert.ok(
              box.left > 1 - partCell.originX && box.right < partCell.width - partCell.originX - 1,
              `${figure.id}/${part.id} ${pose} ${f} facing ${i} X=[${box.left.toFixed(1)}, ${box.right.toFixed(1)}] exceeds cell`,
            );
            assert.ok(
              box.top > 1 - partCell.originY && box.bottom < partCell.height - partCell.originY - 1,
              `${figure.id}/${part.id} ${pose} ${f} facing ${i} Y=[${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}] exceeds cell`,
            );
          }
        }
      }
    }
  };

  verifyBounds(MARGA_SOLER_FIGURE, { braced: false, doorwayGuard: true }, margaSolerLookKey({ braced: false, doorwayGuard: true }), MARGA_SOLER_FIGURE.radius);
  verifyBounds(MARGA_SOLER_FIGURE, { braced: true, doorwayGuard: false }, margaSolerLookKey({ braced: true, doorwayGuard: false }), MARGA_SOLER_FIGURE.radius);

  const prevDoc = (globalThis as { document?: unknown }).document;
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => makeStubCanvas([152, 144, 132]) },
  });

  try {
    clearActorAtlas();
    const drawCtx = makeStubCanvas([152, 144, 132]).getContext('2d')!;
    beginActorFrame(2);
    drawMargaSolerFigure(drawCtx, 300, 260, 0.2, { braced: true, doorwayGuard: true });
    const stats = getActorAtlasStats();
    assert.ok(stats.bakes >= 1, 'atlas baked sheets for Marga Soler NPC figure');
    assert.equal(stats.clipped, 0, 'getActorAtlasStats().clipped must remain 0');
  } finally {
    clearActorAtlas();
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
  }
});
