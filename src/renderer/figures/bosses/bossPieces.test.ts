import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BOSS_BODIES, type BossBodyId } from '../../../data/bossParts';
import { FIGURE_HEX } from '../../../data/visualPalette';
import { Pen } from '../figureKit';
import { boundsOf, recordPaint } from '../testing/figureProbe';
import { BOSS_PIECE_BOX, paintBossPiece } from './bossPieces';
import { bossPen } from './bossRig';

const BOSS_IDS = Object.keys(BOSS_BODIES) as BossBodyId[];
const PIECE_SOURCES = [
  'src/renderer/figures/bosses/bossPieces.ts',
  'src/renderer/figures/bosses/bossPiecesCrowd.ts',
  'src/renderer/figures/bosses/bossPiecesHost.ts',
] as const;

function drawPiece(ctx: CanvasRenderingContext2D, boss: BossBodyId, index: number): void {
  const pen = new Pen(ctx, bossPen(FIGURE_HEX.noiseSteel));
  pen.figure(() => paintBossPiece(pen, boss, index));
}

test('zero hex color literals in boss piece source files', () => {
  for (const file of PIECE_SOURCES) {
    const src = readFileSync(file, 'utf8');
    const match = src.match(/#[0-9a-f]{3,8}\b/i);
    assert.equal(match, null, `${file} contains hardcoded hex color literal ${match?.[0] ?? ''}`);
  }
});

test('all 48 boss pieces produce non-empty, distinct recorded drawings', () => {
  assert.equal(BOSS_IDS.length, 16, `expected 16 bosses in BOSS_BODIES, found ${BOSS_IDS.length}`);
  const seen = new Map<string, string>();
  let total = 0;

  for (const boss of BOSS_IDS) {
    for (let index = 0; index < 3; index++) {
      total += 1;
      const label = `${boss}[${index}] (${BOSS_BODIES[boss].parts[index].name})`;
      const { ops } = recordPaint((ctx) => drawPiece(ctx, boss, index));
      assert.ok(ops.length > 0, `${label}: recorded drawing is empty`);
      const prev = seen.get(ops);
      assert.equal(prev, undefined, `${label} produced identical drawing to ${prev}`);
      seen.set(ops, label);
    }
  }

  assert.equal(total, 48);
  assert.equal(seen.size, 48);
});

test('all 48 boss pieces paint strictly inside the 96 px box', () => {
  const half = BOSS_PIECE_BOX / 2;

  for (const boss of BOSS_IDS) {
    for (let index = 0; index < 3; index++) {
      const label = `${boss}[${index}] (${BOSS_BODIES[boss].parts[index].name})`;
      const box = boundsOf((ctx) => drawPiece(ctx, boss, index));
      assert.notEqual(box.left, Infinity, `${label}: nothing painted`);
      assert.ok(
        box.left >= -half && box.right <= half,
        `${label}: X=[${box.left.toFixed(1)}, ${box.right.toFixed(1)}] exceeds [-${half}, ${half}]`,
      );
      assert.ok(
        box.top >= -half && box.bottom <= half,
        `${label}: Y=[${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}] exceeds [-${half}, ${half}]`,
      );
    }
  }
});
