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
  ACT3_ARC_WEAVER_FIGURE,
  ACT3_CHRONO_BULWARK_FIGURE,
  ACT3_CITADEL_FIGURES,
  ACT3_RIFT_WEAVER_FIGURE,
  act3EnemyLookKey,
  ANHEL_FIGURE,
  anhelLookKey,
  drawAnhelFigure,
  type Act3CitadelArchetype,
  type AnhelLook,
} from './act3CastBodies';
import { POSE_TIMING, type FigurePose } from './figurePose';
import { boundsOf, makeDraw, makeStubCanvas, recordPaint } from './testing/figureProbe';

const ELITE_RADIUS = 1.28;
const SIX_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'];
const ACT3_ENEMIES: readonly Act3CitadelArchetype[] = ['rift_weaver', 'arc_weaver', 'chrono_bulwark'];

function makeEnemy(archetype: EnemyArchetype, patch?: Partial<EnemyEntity>): EnemyEntity {
  const e = createEnemy(1, archetype, { x: 420, y: 300 }, 3, new SeededRng(`ACT3:${archetype}`), { noHpBloat: true });
  return Object.assign(e, patch);
}

test('zero hardcoded hex colors in act3CastBodies.ts', () => {
  const src = readFileSync('src/renderer/figures/act3CastBodies.ts', 'utf8');
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(src), false, 'act3CastBodies.ts must contain zero hardcoded hex colors');
});

test('enemyBodies routes Act 3 citadel enemies and Anhel with distinct lookKeys', () => {
  const allLookKeys = new Set<string>();

  for (const arch of ACT3_ENEMIES) {
    assert.equal(hasPaintedFigure(arch), true);
    const calm = resolveEnemyFigure(makeEnemy(arch, { attackState: 'idle' }), 0);
    const charged = resolveEnemyFigure(
      makeEnemy(arch, arch === 'chrono_bulwark' ? { attackState: 'idle', verbState: { channelTimer: 0.9, channelDuration: 1.3 } } : { attackState: 'windup' }),
      0,
    );
    assert.ok(calm !== null && charged !== null);
    assert.equal(calm.id, ACT3_CITADEL_FIGURES[arch].id);
    assert.equal(calm.lookKey, act3EnemyLookKey({ archetype: arch, charged: false }));
    assert.equal(charged.lookKey, act3EnemyLookKey({ archetype: arch, charged: true }));
    allLookKeys.add(calm.lookKey);
    allLookKeys.add(charged.lookKey);
  }

  // Anhel distinct visual states
  const anhelLooks: readonly AnhelLook[] = [
    { lanternLit: false, seated: false },
    { lanternLit: true, seated: false },
    { lanternLit: false, seated: true },
    { lanternLit: true, seated: true },
  ];
  for (const look of anhelLooks) allLookKeys.add(anhelLookKey(look));
  assert.equal(allLookKeys.size, 6 + 4, 'all 10 Act 3 soldier & NPC figure lookKeys must be strictly distinct');
});

test('all 4 Act 3 cast & citadel figures carry zero glow in fills, zero threat hues, grounded Anhel shadow, and 6 distinct poses', () => {
  const cases: Array<{ label: string; glow: readonly string[]; paint: (pose: FigurePose) => { ops: string; fills: Set<string> } }> = [
    {
      label: 'anhel',
      glow: ANHEL_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ANHEL_FIGURE, { lanternLit: true, seated: false }, anhelLookKey({ lanternLit: true, seated: false }), ANHEL_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'rift_weaver',
      glow: ACT3_RIFT_WEAVER_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ACT3_RIFT_WEAVER_FIGURE, { archetype: 'rift_weaver', charged: true }, act3EnemyLookKey({ archetype: 'rift_weaver', charged: true }), ACT3_RIFT_WEAVER_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'arc_weaver',
      glow: ACT3_ARC_WEAVER_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ACT3_ARC_WEAVER_FIGURE, { archetype: 'arc_weaver', charged: true }, act3EnemyLookKey({ archetype: 'arc_weaver', charged: true }), ACT3_ARC_WEAVER_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'chrono_bulwark',
      glow: ACT3_CHRONO_BULWARK_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ACT3_CHRONO_BULWARK_FIGURE, { archetype: 'chrono_bulwark', charged: true }, act3EnemyLookKey({ archetype: 'chrono_bulwark', charged: true }), ACT3_CHRONO_BULWARK_FIGURE.radius, 0.35, pose, 0.55))),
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

  // Grounded Anhel helper emits contact shadow + deterministic body geometry across seated & standing
  const anhelA = recordPaint((ctx) => drawAnhelFigure(ctx, 260, 220, 0.6, { lanternLit: true, seated: true }));
  const anhelB = recordPaint((ctx) => drawAnhelFigure(ctx, 260, 220, 0.6, { lanternLit: true, seated: true }));
  const anhelUnlit = recordPaint((ctx) => drawAnhelFigure(ctx, 260, 220, 0.6, { lanternLit: false, seated: false }));
  assert.equal(anhelA.ops, anhelB.ops, 'drawAnhelFigure must be strictly deterministic');
  assert.notEqual(anhelA.ops, anhelUnlit.ops, 'seated lit Anhel must differ from standing unlit Anhel');
  assert.ok(anhelA.ellipses >= 1, 'drawAnhelFigure must draw grounded contact shadow');
});

test('all 4 Act 3 cast & citadel figures stay strictly inside their atlas cells with getActorAtlasStats().clipped === 0', () => {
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

  verifyBounds(ANHEL_FIGURE, { lanternLit: true, seated: false }, anhelLookKey({ lanternLit: true, seated: false }), ANHEL_FIGURE.radius);
  verifyBounds(ANHEL_FIGURE, { lanternLit: false, seated: true }, anhelLookKey({ lanternLit: false, seated: true }), ANHEL_FIGURE.radius);
  for (const arch of ACT3_ENEMIES) {
    const fig = ACT3_CITADEL_FIGURES[arch];
    verifyBounds(fig, { archetype: arch, charged: true }, act3EnemyLookKey({ archetype: arch, charged: true }), fig.radius);
    verifyBounds(fig, { archetype: arch, charged: true }, act3EnemyLookKey({ archetype: arch, charged: true }), fig.radius * ELITE_RADIUS);
  }

  const prevDoc = (globalThis as { document?: unknown }).document;
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => makeStubCanvas([182, 196, 190]) },
  });

  try {
    clearActorAtlas();
    const drawCtx = makeStubCanvas([182, 196, 190]).getContext('2d')!;
    const entities: EnemyEntity[] = [
      makeEnemy('rift_weaver', { attackState: 'windup' }),
      makeEnemy('arc_weaver', { attackState: 'windup' }),
      makeEnemy('chrono_bulwark', { attackState: 'idle', verbState: { channelTimer: 0.8, channelDuration: 1.3 } }),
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
    drawAnhelFigure(drawCtx, 300, 260, 0.2, { lanternLit: true, seated: true });
    const stats = getActorAtlasStats();
    assert.ok(stats.bakes >= 4, 'atlas baked sheets for all 4 Act 3 cast & citadel figures');
    assert.equal(stats.clipped, 0, 'getActorAtlasStats().clipped must remain 0');
  } finally {
    clearActorAtlas();
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
  }
});
