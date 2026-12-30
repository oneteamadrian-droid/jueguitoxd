/** Invariants for the 24 narrative still props: ids, glow budget, palette hygiene and cell bounds. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { HOME_SCENES, LISTENING_SCENES } from '../../../data/routeRoomScenes';
import { PROP_GLOW_HEX } from '../../../data/visualPalette';
import { drawFigure, type Figure } from '../../atlas/figureBodies';
import { boundsOf, makeDraw, recordPaint } from '../testing/figureProbe';
import { ROUTE_PROPS } from './routeRoomProps';
import { BEARER, LAMPLIGHTER, TEACHER, VIOLIN } from './trailScenesRest';

const HERE = dirname(fileURLToPath(import.meta.url));
const TRAIL_FIGURES: readonly Figure<unknown>[] = [...LAMPLIGHTER, ...TEACHER, ...BEARER, ...VIOLIN];
const ROOM_FIGURES: readonly Figure<unknown>[] = Object.values(ROUTE_PROPS);
const ALL_FIGURES: readonly Figure<unknown>[] = [...TRAIL_FIGURES, ...ROOM_FIGURES];

const LIT_LANTERN_IDS = new Set([LAMPLIGHTER[2].id, LAMPLIGHTER[3].id]);
const GLOW_COLORS = new Set<string>(Object.values(PROP_GLOW_HEX).map((c) => c.toLowerCase()));

describe('story props (trailScenesRest and routeRoomProps)', () => {
  it('covers all 16 trail scenes and all 8 route rooms with unique ids', () => {
    assert.equal(LAMPLIGHTER.length, 4);
    assert.equal(TEACHER.length, 4);
    assert.equal(BEARER.length, 4);
    assert.equal(VIOLIN.length, 4);
    assert.equal(ALL_FIGURES.length, 24);

    const expectedSectors = [...HOME_SCENES, ...LISTENING_SCENES].map((s) => s.sectorId).sort();
    assert.deepEqual(Object.keys(ROUTE_PROPS).sort(), expectedSectors);

    const ids = new Set<string>();
    for (const fig of TRAIL_FIGURES) {
      assert.match(fig.id, /^prop_trail_/);
      assert.ok(!ids.has(fig.id), `duplicate id ${fig.id}`);
      ids.add(fig.id);
    }
    for (const fig of ROOM_FIGURES) {
      assert.match(fig.id, /^prop_route_/);
      assert.ok(!ids.has(fig.id), `duplicate id ${fig.id}`);
      ids.add(fig.id);
    }
  });

  it('gives glow only to the two lit lanterns of the lamplighter', () => {
    const expectedGlow = [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.flameCore];
    for (const fig of ALL_FIGURES) {
      if (LIT_LANTERN_IDS.has(fig.id)) {
        assert.deepEqual([...fig.glow], expectedGlow, `${fig.id} must glow as a lit lantern`);
      } else {
        assert.deepEqual([...fig.glow], [], `${fig.id} must not glow`);
      }
    }
  });

  it('contains no raw hex colour literals in either source file', () => {
    const hexPattern = /#[0-9a-f]{3,8}\b/i;
    for (const name of ['trailScenesRest.ts', 'routeRoomProps.ts']) {
      const source = readFileSync(join(HERE, name), 'utf8');
      assert.equal(hexPattern.test(source), false, `hex literal found in ${name}`);
    }
  });

  it('paints every figure cleanly inside its atlas cell without leaking glow hues', () => {
    for (const fig of ALL_FIGURES) {
      const cell = fig.cell;
      assert.ok(cell, `${fig.id} must define its cell`);
      const minX = -cell.originX;
      const maxX = cell.width - cell.originX;
      const minY = -cell.originY;
      const maxY = cell.height - cell.originY;

      for (const facing of [0, Math.PI]) {
        const rec = recordPaint((ctx) => drawFigure(ctx, makeDraw(fig, undefined, '', fig.radius, facing)));
        assert.ok(rec.ops.length > 0, `${fig.id} drew no geometry`);
        assert.ok(rec.fills.size > 0, `${fig.id} drew no fills`);

        if (!LIT_LANTERN_IDS.has(fig.id)) {
          for (const fill of rec.fills) {
            assert.equal(GLOW_COLORS.has(fill.toLowerCase()), false, `${fig.id} painted glow colour ${fill}`);
          }
        }

        const b = boundsOf((ctx) => drawFigure(ctx, makeDraw(fig, undefined, '', fig.radius, facing)));
        assert.ok(b.left >= minX, `${fig.id} (facing=${facing}) clipped left: ${b.left.toFixed(1)} < ${minX}`);
        assert.ok(b.right <= maxX, `${fig.id} (facing=${facing}) clipped right: ${b.right.toFixed(1)} > ${maxX}`);
        assert.ok(b.top >= minY, `${fig.id} (facing=${facing}) clipped top: ${b.top.toFixed(1)} < ${minY}`);
        assert.ok(b.bottom <= maxY, `${fig.id} (facing=${facing}) clipped bottom: ${b.bottom.toFixed(1)} > ${maxY}`);
      }
    }
  });
});
