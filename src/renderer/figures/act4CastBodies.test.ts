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
import {
  ACT4_AEGIS_WARDEN_FIGURE,
  ACT4_ASH_FIGURES,
  ACT4_HARRIER_FIGURE,
  act4EnemyLookKey,
  drawGoranLealFigure,
  GORAN_LEAL_FIGURE,
  goranLealLookKey,
  type Act4AshArchetype,
  type GoranLealLook,
} from './act4CastBodies';
import { POSE_TIMING, type FigurePose } from './figurePose';
import { boundsOf, makeDraw, makeStubCanvas, recordPaint } from './testing/figureProbe';

const ELITE_RADIUS = 1.28;
const SIX_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'];
const ACT4_ENEMIES: readonly Act4AshArchetype[] = ['harrier', 'aegis_warden'];

function makeEnemy(archetype: EnemyArchetype, patch?: Partial<EnemyEntity>): EnemyEntity {
  const e = createEnemy(1, archetype, { x: 420, y: 300 }, 4, new SeededRng(`ACT4:${archetype}`), { noHpBloat: true });
  return Object.assign(e, patch);
}

test('zero hardcoded hex colors in act4CastBodies.ts', () => {
  const src = readFileSync('src/renderer/figures/act4CastBodies.ts', 'utf8');
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(src), false, 'act4CastBodies.ts must contain zero hardcoded hex colors');
});

test('enemyBodies routes Act 4 ash enemies & Goran Leal with distinct lookKeys', () => {
  const allLookKeys = new Set<string>();

  for (const arch of ACT4_ENEMIES) {
    assert.equal(hasPaintedFigure(arch), true);
    const calm = resolveEnemyFigure(makeEnemy(arch, { attackState: 'idle' }), 0);
    const charged = resolveEnemyFigure(makeEnemy(arch, { attackState: 'windup' }), 0);
    assert.ok(calm !== null && charged !== null);
    assert.equal(calm.id, ACT4_ASH_FIGURES[arch].id);
    assert.equal(calm.lookKey, act4EnemyLookKey({ archetype: arch, charged: false }));
    assert.equal(charged.lookKey, act4EnemyLookKey({ archetype: arch, charged: true }));
    allLookKeys.add(calm.lookKey);
    allLookKeys.add(charged.lookKey);
  }

  // Every non-boss enemy archetype in ENEMY_CONFIGS is painted
  for (const arch of Object.keys(ENEMY_CONFIGS) as EnemyArchetype[]) {
    if (arch === 'boss') continue;
    assert.equal(hasPaintedFigure(arch), true, `${arch} must have a painted figure`);
  }

  // Goran Leal distinct visual states
  const lealLooks: readonly GoranLealLook[] = [
    { braced: false, collarUp: false },
    { braced: false, collarUp: true },
    { braced: true, collarUp: false },
    { braced: true, collarUp: true },
  ];
  for (const look of lealLooks) allLookKeys.add(goranLealLookKey(look));
  assert.equal(allLookKeys.size, 4 + 4, 'all 8 Act 4 soldier & NPC figure lookKeys must be strictly distinct');
});

test('all 3 Act 4 cast & ash figures carry zero glow in fills, zero threat hues, grounded Goran Leal shadow, and 6 distinct poses', () => {
  const cases: Array<{ label: string; glow: readonly string[]; paint: (pose: FigurePose) => { ops: string; fills: Set<string> } }> = [
    {
      label: 'goran_leal',
      glow: GORAN_LEAL_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(GORAN_LEAL_FIGURE, { braced: false, collarUp: true }, goranLealLookKey({ braced: false, collarUp: true }), GORAN_LEAL_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'harrier',
      glow: ACT4_HARRIER_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ACT4_HARRIER_FIGURE, { archetype: 'harrier', charged: true }, act4EnemyLookKey({ archetype: 'harrier', charged: true }), ACT4_HARRIER_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'aegis_warden',
      glow: ACT4_AEGIS_WARDEN_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ACT4_AEGIS_WARDEN_FIGURE, { archetype: 'aegis_warden', charged: true }, act4EnemyLookKey({ archetype: 'aegis_warden', charged: true }), ACT4_AEGIS_WARDEN_FIGURE.radius, 0.35, pose, 0.55))),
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

  // Grounded Goran Leal helper emits contact shadow + deterministic geometry across collarUp/braced
  const lealA = recordPaint((ctx) => drawGoranLealFigure(ctx, 260, 220, 0.6, { braced: true, collarUp: true }));
  const lealB = recordPaint((ctx) => drawGoranLealFigure(ctx, 260, 220, 0.6, { braced: true, collarUp: true }));
  const lealOpen = recordPaint((ctx) => drawGoranLealFigure(ctx, 260, 220, 0.6, { braced: false, collarUp: false }));
  assert.equal(lealA.ops, lealB.ops, 'drawGoranLealFigure must be strictly deterministic');
  assert.notEqual(lealA.ops, lealOpen.ops, 'braced hooded Goran Leal must differ from weary open-collar Goran Leal');
  assert.ok(lealA.ellipses >= 1, 'drawGoranLealFigure must draw grounded contact shadow');
});

test('all 3 Act 4 cast & ash figures stay strictly inside their atlas cells with getActorAtlasStats().clipped === 0', () => {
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

  verifyBounds(GORAN_LEAL_FIGURE, { braced: false, collarUp: true }, goranLealLookKey({ braced: false, collarUp: true }), GORAN_LEAL_FIGURE.radius);
  verifyBounds(GORAN_LEAL_FIGURE, { braced: true, collarUp: false }, goranLealLookKey({ braced: true, collarUp: false }), GORAN_LEAL_FIGURE.radius);
  for (const arch of ACT4_ENEMIES) {
    const fig = ACT4_ASH_FIGURES[arch];
    verifyBounds(fig, { archetype: arch, charged: true }, act4EnemyLookKey({ archetype: arch, charged: true }), fig.radius);
    verifyBounds(fig, { archetype: arch, charged: true }, act4EnemyLookKey({ archetype: arch, charged: true }), fig.radius * ELITE_RADIUS);
  }

  const prevDoc = (globalThis as { document?: unknown }).document;
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => makeStubCanvas([148, 128, 114]) },
  });

  try {
    clearActorAtlas();
    const drawCtx = makeStubCanvas([148, 128, 114]).getContext('2d')!;
    const entities: EnemyEntity[] = [
      makeEnemy('harrier', { attackState: 'windup' }),
      makeEnemy('aegis_warden', { attackState: 'windup' }),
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
    drawGoranLealFigure(drawCtx, 300, 260, 0.2, { braced: true, collarUp: true });
    const stats = getActorAtlasStats();
    assert.ok(stats.bakes >= 3, 'atlas baked sheets for all 3 Act 4 cast & ash figures');
    assert.equal(stats.clipped, 0, 'getActorAtlasStats().clipped must remain 0');
  } finally {
    clearActorAtlas();
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
  }
});
