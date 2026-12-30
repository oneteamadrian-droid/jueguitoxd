import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { EnemyArchetype, EnemyEntity } from '../../core/types';
import { isDangerHue, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { beginActorFrame, clearActorAtlas, getActorAtlasStats } from '../atlas/actorAtlas';
import { facingAngle } from '../atlas/bakedBody';
import { hasPaintedFigure, resolveEnemyFigure } from '../atlas/enemyBodies';
import { drawFigure, FIGURE_CELL, PART_CELL, type Figure } from '../atlas/figureBodies';
import {
  ACT2_BLINKER_FIGURE,
  ACT2_CENSOR_FIGURE,
  ACT2_FOUNDRY_FIGURES,
  ACT2_MORTAR_FIGURE,
  act2EnemyLookKey,
  drawNadirFigure,
  NADIR_FIGURE,
  nadirLookKey,
  type Act2FoundryArchetype,
  type NadirLook,
} from './act2CastBodies';
import { POSE_TIMING, type FigurePose } from './figurePose';
import { boundsOf, makeDraw, makeStubCanvas, recordPaint } from './testing/figureProbe';

const ELITE_RADIUS = 1.28;
const SIX_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'];
const ACT2_ENEMIES: readonly Act2FoundryArchetype[] = ['mortar', 'blinker', 'censor'];

function makeEnemy(archetype: EnemyArchetype, patch?: Partial<EnemyEntity>): EnemyEntity {
  const e = createEnemy(1, archetype, { x: 420, y: 300 }, 2, new SeededRng(`ACT2:${archetype}`), { noHpBloat: true });
  return Object.assign(e, patch);
}

test('zero hardcoded hex colors in act2CastBodies.ts', () => {
  const src = readFileSync('src/renderer/figures/act2CastBodies.ts', 'utf8');
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(src), false, 'act2CastBodies.ts must contain zero hardcoded hex colors');
});

test('enemyBodies routes Act 2 foundry enemies and Nadir with distinct lookKeys', () => {
  const allLookKeys = new Set<string>();

  for (const arch of ACT2_ENEMIES) {
    assert.equal(hasPaintedFigure(arch), true);
    const cold = resolveEnemyFigure(makeEnemy(arch, { attackState: 'idle' }), 0);
    const hot = resolveEnemyFigure(makeEnemy(arch, { attackState: 'windup' }), 0);
    assert.ok(cold !== null && hot !== null);
    assert.equal(cold.id, ACT2_FOUNDRY_FIGURES[arch].id);
    assert.equal(cold.lookKey, act2EnemyLookKey({ archetype: arch, heated: false }));
    assert.equal(hot.lookKey, act2EnemyLookKey({ archetype: arch, heated: true }));
    allLookKeys.add(cold.lookKey);
    allLookKeys.add(hot.lookKey);
  }

  // Nadir distinct visual states
  const nadirLooks: readonly NadirLook[] = [
    { braced: false, rangefinderUp: false },
    { braced: false, rangefinderUp: true },
    { braced: true, rangefinderUp: false },
    { braced: true, rangefinderUp: true },
  ];
  for (const look of nadirLooks) allLookKeys.add(nadirLookKey(look));
  assert.equal(allLookKeys.size, 6 + 4, 'all 10 Act 2 soldier & NPC figure lookKeys must be strictly distinct');
});

test('all 4 Act 2 cast & foundry figures carry zero glow in fills, zero threat hues, grounded Nadir shadow, and 6 distinct poses', () => {
  const cases: Array<{ label: string; glow: readonly string[]; paint: (pose: FigurePose) => { ops: string; fills: Set<string> } }> = [
    {
      label: 'nadir',
      glow: NADIR_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(NADIR_FIGURE, { braced: true, rangefinderUp: true }, nadirLookKey({ braced: true, rangefinderUp: true }), NADIR_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'mortar',
      glow: ACT2_MORTAR_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ACT2_MORTAR_FIGURE, { archetype: 'mortar', heated: true }, act2EnemyLookKey({ archetype: 'mortar', heated: true }), ACT2_MORTAR_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'blinker',
      glow: ACT2_BLINKER_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ACT2_BLINKER_FIGURE, { archetype: 'blinker', heated: true }, act2EnemyLookKey({ archetype: 'blinker', heated: true }), ACT2_BLINKER_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'censor',
      glow: ACT2_CENSOR_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ACT2_CENSOR_FIGURE, { archetype: 'censor', heated: true }, act2EnemyLookKey({ archetype: 'censor', heated: true }), ACT2_CENSOR_FIGURE.radius, 0.35, pose, 0.55))),
    },
  ];

  for (const entry of cases) {
    assert.deepEqual(entry.glow, [], `${entry.label} must have zero glow fill colours`);
    const seen = new Map<string, FigurePose>();
    for (const pose of SIX_POSES) {
      const { ops, fills } = entry.paint(pose);
      assert.equal(seen.get(ops), undefined, `${entry.label}: pose ${pose} repeats ${seen.get(ops)}`);
      seen.set(ops, pose);
      for (const color of fills) {
        if (!/^#[0-9a-f]{6}$/i.test(color)) continue;
        assert.ok(color !== PLAYER_THREAT_HEX && !isDangerHue(color), `${entry.label} (${pose}) fills with threat hue ${color}`);
      }
    }
  }

  // Grounded Nadir helper emits contact shadow + deterministic body geometry
  const nadirA = recordPaint((ctx) => drawNadirFigure(ctx, 260, 220, 0.6, { braced: true, rangefinderUp: true }));
  const nadirB = recordPaint((ctx) => drawNadirFigure(ctx, 260, 220, 0.6, { braced: true, rangefinderUp: true }));
  assert.equal(nadirA.ops, nadirB.ops, 'drawNadirFigure must be strictly deterministic');
  assert.ok(nadirA.ellipses >= 1, 'drawNadirFigure must draw grounded contact shadow');
});

test('all 4 Act 2 cast & foundry figures stay strictly inside their atlas cells with getActorAtlasStats().clipped === 0', () => {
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

  verifyBounds(NADIR_FIGURE, { braced: false, rangefinderUp: true }, nadirLookKey({ braced: false, rangefinderUp: true }), NADIR_FIGURE.radius);
  verifyBounds(NADIR_FIGURE, { braced: true, rangefinderUp: false }, nadirLookKey({ braced: true, rangefinderUp: false }), NADIR_FIGURE.radius);
  for (const arch of ACT2_ENEMIES) {
    const fig = ACT2_FOUNDRY_FIGURES[arch];
    verifyBounds(fig, { archetype: arch, heated: true }, act2EnemyLookKey({ archetype: arch, heated: true }), fig.radius);
    verifyBounds(fig, { archetype: arch, heated: true }, act2EnemyLookKey({ archetype: arch, heated: true }), fig.radius * ELITE_RADIUS);
  }

  const prevDoc = (globalThis as { document?: unknown }).document;
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => makeStubCanvas([135, 122, 112]) },
  });

  try {
    clearActorAtlas();
    const drawCtx = makeStubCanvas([135, 122, 112]).getContext('2d')!;
    const entities: EnemyEntity[] = [
      makeEnemy('mortar', { attackState: 'windup' }),
      makeEnemy('blinker', { attackState: 'windup' }),
      makeEnemy('censor', { attackState: 'idle' }),
    ];
    for (const e of entities) {
      const fig = resolveEnemyFigure(e, 0);
      assert.ok(fig !== null);
      beginActorFrame(2);
      fig.draw(drawCtx, {
        actor: e,
        state: { pose: 'idle', clock: 0.2 },
        facing: 0.3,
        radius: e.radius,
        x: e.x,
        y: e.y,
        scaleX: 1,
        scaleY: 1,
        flash: 0,
      });
    }
    beginActorFrame(2);
    drawNadirFigure(drawCtx, 300, 260, 0.2, { braced: true, rangefinderUp: true });
    const stats = getActorAtlasStats();
    assert.ok(stats.bakes >= 4, 'atlas baked sheets for all 4 Act 2 cast & foundry figures');
    assert.equal(stats.clipped, 0, 'getActorAtlasStats().clipped must remain 0');
  } finally {
    clearActorAtlas();
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
  }
});
