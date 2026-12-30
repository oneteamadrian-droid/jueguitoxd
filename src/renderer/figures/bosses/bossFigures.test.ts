import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { BossPhase } from '../../../core/types';
import { BOSS_BODIES, type BossBodyId } from '../../../data/bossParts';
import { facingAngle } from '../../atlas/bakedBody';
import { drawFigure, FIGURE_CELL, PART_CELL, type Figure } from '../../atlas/figureBodies';
import { POSE_TIMING, type FigurePose } from '../figurePose';
import { boundsOf, makeDraw, recordPaint } from '../testing/figureProbe';
import { bossLookKey, type BossLook } from './bossRig';
import { BOSS_FIGURES } from './bossRoster';

const BOSS_IDS = Object.keys(BOSS_FIGURES) as BossBodyId[];
const PHASES: readonly BossPhase[] = [1, 2, 3];
const BROKEN_MASKS = [0, 1, 2, 4, 7] as const;
const SINGLE_PIECE_MASKS = [1, 2, 4] as const;
/** idle, walk (`move`), windup (`charge`), strike, hurt, fall */
const BOSS_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'strike', 'hurt', 'kneel', 'fall'];
const BODY_FACINGS = [0, Math.PI, -Math.PI / 2, Math.PI / 2] as const;

test('zero hardcoded hex color literals in src/renderer/figures/bosses source files', () => {
  const dir = 'src/renderer/figures/bosses';
  const sourceFiles = readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .sort();
  assert.ok(sourceFiles.length >= 6, `expected at least 6 boss source files in ${dir}, found ${sourceFiles.length}`);
  for (const file of sourceFiles) {
    const full = path.join(dir, file);
    const src = readFileSync(full, 'utf8');
    const match = src.match(/#[0-9a-f]{3,8}\b/i);
    assert.equal(match, null, `${full} contains hardcoded hex color literal ${match?.[0] ?? ''}`);
  }
});

test('all 16 boss figures match BOSS_BODIES.size, have empty glow, and distinct lookKeys across phases and broken masks', () => {
  assert.equal(BOSS_IDS.length, 16, `expected 16 boss figures, found ${BOSS_IDS.length}`);
  assert.deepEqual([...BOSS_IDS].sort(), Object.keys(BOSS_BODIES).sort(), 'BOSS_FIGURES keys must match BOSS_BODIES keys');

  const globalKeys = new Set<string>();
  for (const id of BOSS_IDS) {
    const figure = BOSS_FIGURES[id];
    assert.equal(
      BOSS_BODIES[id].size,
      figure.size,
      `${id}: BOSS_BODIES[${id}].size (${BOSS_BODIES[id].size}) !== figure.size (${figure.size})`,
    );
    assert.deepEqual(figure.glow, [], `${id}: figure.glow must be empty`);

    const bossKeys = new Set<string>();
    for (const phase of PHASES) {
      for (const broken of BROKEN_MASKS) {
        const look: BossLook = { phase, broken };
        const key = bossLookKey(id, look);
        assert.equal(bossKeys.has(key), false, `${id} phase=${phase} mask=${broken}: duplicate lookKey "${key}"`);
        bossKeys.add(key);
        assert.equal(globalKeys.has(key), false, `${id} phase=${phase} mask=${broken}: global lookKey collision "${key}"`);
        globalKeys.add(key);
        for (const part of figure.parts ?? []) {
          if (part.glow) {
            assert.deepEqual(part.glow(look), [], `${id}/${part.id} phase=${phase} mask=${broken}: part glow must be empty`);
          }
        }
      }
    }
    assert.equal(bossKeys.size, PHASES.length * BROKEN_MASKS.length, `${id}: expected 15 distinct lookKeys`);
  }
  assert.equal(globalKeys.size, BOSS_IDS.length * PHASES.length * BROKEN_MASKS.length);
});

test('all 16 boss figures produce distinct drawings across idle, walk, windup, strike, hurt, fall for each phase and broken mask', () => {
  for (const id of BOSS_IDS) {
    const figure = BOSS_FIGURES[id];
    for (const phase of PHASES) {
      for (const broken of BROKEN_MASKS) {
        const look: BossLook = { phase, broken };
        const key = bossLookKey(id, look);
        const seen = new Map<string, FigurePose>();
        for (const pose of BOSS_POSES) {
          const { ops } = recordPaint((ctx) => drawFigure(ctx, makeDraw(figure, look, key, figure.radius, 0.35, pose, 0.55)));
          assert.ok(ops.length > 0, `${id} phase=${phase} mask=${broken} pose=${pose}: recorded drawing is empty`);
          const prev = seen.get(ops);
          assert.equal(
            prev,
            undefined,
            `${id} phase=${phase} mask=${broken}: pose "${pose}" produced identical drawing to "${prev}"`,
          );
          seen.set(ops, pose);
        }
      }
    }
  }
});

test('breaking any single piece (mask 1, 2, 4) changes the recorded drawing for every boss and phase', () => {
  for (const id of BOSS_IDS) {
    const figure = BOSS_FIGURES[id];
    for (const phase of PHASES) {
      const intactLook: BossLook = { phase, broken: 0 };
      const intactKey = bossLookKey(id, intactLook);
      const intact = recordPaint((ctx) => drawFigure(ctx, makeDraw(figure, intactLook, intactKey, figure.radius, 0.35, 'idle', 0.55)));

      for (const mask of SINGLE_PIECE_MASKS) {
        const brokenLook: BossLook = { phase, broken: mask };
        const brokenKey = bossLookKey(id, brokenLook);
        const broken = recordPaint((ctx) => drawFigure(ctx, makeDraw(figure, brokenLook, brokenKey, figure.radius, 0.35, 'idle', 0.55)));
        assert.notEqual(
          broken.ops,
          intact.ops,
          `${id} phase=${phase} mask=${mask}: breaking piece changed nothing in recorded drawing`,
        );
      }

      const allBrokenLook: BossLook = { phase, broken: 7 };
      const allBrokenKey = bossLookKey(id, allBrokenLook);
      const allBroken = recordPaint((ctx) => drawFigure(ctx, makeDraw(figure, allBrokenLook, allBrokenKey, figure.radius, 0.35, 'idle', 0.55)));
      assert.notEqual(
        allBroken.ops,
        intact.ops,
        `${id} phase=${phase} mask=7: breaking all pieces changed nothing in recorded drawing`,
      );
    }
  }
});

test('all 16 boss figures paint strictly inside their body and part cells across phases, broken masks, poses, and facings', () => {
  const partPoses: readonly FigurePose[] = ['idle', 'charge', 'strike'];

  for (const id of BOSS_IDS) {
    const figure = BOSS_FIGURES[id];
    const bodyCell = figure.cell ?? FIGURE_CELL;
    const minX = 1 - bodyCell.originX;
    const maxX = bodyCell.width - bodyCell.originX - 1;
    const minY = 1 - bodyCell.originY;
    const maxY = bodyCell.height - bodyCell.originY - 1;

    for (const phase of PHASES) {
      for (const broken of BROKEN_MASKS) {
        const look: BossLook = { phase, broken };
        const key = bossLookKey(id, look);

        for (const pose of BOSS_POSES) {
          const { frames, loopSec } = POSE_TIMING[pose];
          for (let f = 0; f < frames; f++) {
            const clock = (f * (loopSec || 1)) / frames;
            for (const facing of BODY_FACINGS) {
              const box = boundsOf((ctx) => drawFigure(ctx, makeDraw({ ...figure, parts: undefined }, look, key, figure.radius, facing, pose, clock)));
              if (box.left === Infinity) continue;
              assert.ok(
                box.left > minX && box.right < maxX,
                `${id} body phase=${phase} mask=${broken} pose=${pose} f=${f} facing=${facing.toFixed(2)} X=[${box.left.toFixed(1)}, ${box.right.toFixed(1)}] exceeds cell (${minX}, ${maxX})`,
              );
              assert.ok(
                box.top > minY && box.bottom < maxY,
                `${id} body phase=${phase} mask=${broken} pose=${pose} f=${f} facing=${facing.toFixed(2)} Y=[${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}] exceeds cell (${minY}, ${maxY})`,
              );
            }
          }
        }

        for (const part of figure.parts ?? []) {
          const partCell = part.cell ?? PART_CELL;
          const pMinX = 1 - partCell.originX;
          const pMaxX = partCell.width - partCell.originX - 1;
          const pMinY = 1 - partCell.originY;
          const pMaxY = partCell.height - partCell.originY - 1;
          const alone: Figure<BossLook> = { ...figure, body: () => undefined, parts: [{ ...part, behind: () => true }] };

          for (const pose of partPoses) {
            const { frames, loopSec } = POSE_TIMING[pose];
            const frameCount = pose === 'idle' ? 1 : frames;
            for (let f = 0; f < frameCount; f++) {
              const clock = (f * (loopSec || 1)) / frameCount;
              for (let i = 0; i < part.facings; i++) {
                const facing = facingAngle(i, part.facings);
                const box = boundsOf((ctx) => drawFigure(ctx, makeDraw(alone, look, key, figure.radius, facing, pose, clock)));
                if (box.left === Infinity) continue;
                assert.ok(
                  box.left > pMinX && box.right < pMaxX,
                  `${id}/${part.id} phase=${phase} mask=${broken} pose=${pose} f=${f} facing=${i} X=[${box.left.toFixed(1)}, ${box.right.toFixed(1)}] exceeds cell (${pMinX}, ${pMaxX})`,
                );
                assert.ok(
                  box.top > pMinY && box.bottom < pMaxY,
                  `${id}/${part.id} phase=${phase} mask=${broken} pose=${pose} f=${f} facing=${i} Y=[${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}] exceeds cell (${pMinY}, ${pMaxY})`,
                );
              }
            }
          }
        }
      }
    }
  }
});
