import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ODD_ENEMY_ARCHETYPES } from '../../data/oddEntities';
import { isDangerHue, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { facingAngle } from '../atlas/bakedBody';
import { drawFigure, FIGURE_CELL, PART_CELL, type Figure, type FigureDraw } from '../atlas/figureBodies';
import { remainsClothOf } from './remainsArt';
import { POSE_TIMING, type FigurePose } from './figurePose';
import {
  CAMILLERO,
  COMENSAL,
  oddLookKey,
  QUIETO,
  VERTIDO,
  ZURDO,
  type ComensalLook,
  type OddEnemyArchetype,
  type QuietoLook,
  type VertidoLook,
} from './oddBodies';

const ELITE_RADIUS = 1.28;
const SIX_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'];

function recordPaint(paint: (ctx: CanvasRenderingContext2D) => void): { ops: string; fills: Set<string> } {
  const ops: string[] = [];
  const fills = new Set<string>();
  let fill = '';
  const gradient = { addColorStop: (_at: number, color: string) => void fills.add(color) };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => {
      if (prop === 'measureText') return () => ({ width: 32 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (prop === 'createPattern') return () => null;
      if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return (...args: unknown[]) => {
        for (const arg of args) {
          if (typeof arg === 'number') assert.ok(Number.isFinite(arg), `non-finite arg in ${String(prop)}`);
        }
        if (prop === 'fill') fills.add(fill);
        if (prop === 'arcTo' || prop === 'quadraticCurveTo' || prop === 'rotate' || prop === 'translate' || prop === 'lineTo') {
          ops.push(`${String(prop)}:${args.map((v) => (typeof v === 'number' ? v.toFixed(1) : '')).join(',')}`);
        }
      };
    },
    set: (_t, prop, value) => {
      if (prop === 'fillStyle' && typeof value === 'string') fill = value;
      return true;
    },
  });
  paint(ctx);
  return { ops: ops.join('|'), fills };
}

type Matrix = readonly [number, number, number, number, number, number];

function boundsOf(paint: (ctx: CanvasRenderingContext2D) => void): { left: number; top: number; right: number; bottom: number } {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const state = { m: [1, 0, 0, 1, 0, 0] as Matrix, lineWidth: 1, op: 'source-over' };
  const stack: (typeof state)[] = [];
  let path: [number, number][] = [];
  let home: readonly [number, number] | null = null;
  let pen: readonly [number, number] = [0, 0];

  const mul = (b: Matrix): void => {
    const a = state.m;
    state.m = [
      a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
    ];
  };
  const add = (...pts: number[]): void => {
    const [a, b, c, d, e, f] = state.m;
    for (let i = 0; i < pts.length; i += 2) {
      path.push([a * pts[i] + c * pts[i + 1] + e, b * pts[i] + d * pts[i + 1] + f]);
    }
  };
  const move = (x: number, y: number): void => { add(x, y); pen = [x, y]; };
  const curve = (...controls: number[]): void => {
    const all = [...pen, ...controls];
    for (let s = 1; s <= 8; s++) {
      let pts = all;
      while (pts.length > 2) pts = pts.slice(0, -2).map((v, i) => v + ((pts[i + 2] - v) * s) / 8);
      add(pts[0], pts[1]);
    }
    pen = [all[all.length - 2], all[all.length - 1]];
  };
  const rect = (x: number, y: number, w: number, h: number): void => add(x, y, x + w, y, x, y + h, x + w, y + h);
  const ellipse = (x: number, y: number, rx: number, ry: number): void => rect(x - rx, y - ry, rx * 2, ry * 2);
  const commit = (padded: boolean): void => {
    if (state.op !== 'source-over') return;
    const [a, b, c, d] = state.m;
    const padX = padded ? (state.lineWidth / 2) * Math.hypot(a, c) : 0;
    const padY = padded ? (state.lineWidth / 2) * Math.hypot(b, d) : 0;
    for (const [x, y] of path) {
      box.left = Math.min(box.left, x - padX - (home?.[0] ?? 0));
      box.right = Math.max(box.right, x + padX - (home?.[0] ?? 0));
      box.top = Math.min(box.top, y - padY - (home?.[1] ?? 0));
      box.bottom = Math.max(box.bottom, y + padY - (home?.[1] ?? 0));
    }
  };
  const gradient = { addColorStop: () => undefined };
  const calls: Record<string, (...n: number[]) => unknown> = {
    save: () => void stack.push({ ...state }),
    restore: () => void Object.assign(state, stack.pop()),
    translate: (x, y) => { mul([1, 0, 0, 1, x, y]); home ??= [state.m[4], state.m[5]]; },
    scale: (x, y) => mul([x, 0, 0, y, 0, 0]),
    rotate: (r) => mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
    transform: (a, b, c, d, e, f) => mul([a, b, c, d, e, f]),
    beginPath: () => void (path = []),
    moveTo: move, lineTo: move, arcTo: move, quadraticCurveTo: curve, bezierCurveTo: curve,
    arc: (x, y, r) => ellipse(x, y, r, r),
    ellipse, rect, roundRect: rect,
    fillRect: (x, y, w, h) => { const kept = path; path = []; rect(x, y, w, h); commit(false); path = kept; },
    fill: () => commit(false),
    stroke: () => commit(true),
    getTransform: () => ({ a: state.m[0], b: state.m[1], c: state.m[2], d: state.m[3], e: state.m[4], f: state.m[5] }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  paint(new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => (prop === 'globalAlpha' ? 1 : calls[String(prop)] ?? (() => undefined)),
    set: (_t, prop, value) => {
      if (prop === 'lineWidth') state.lineWidth = Number(value);
      if (prop === 'globalCompositeOperation') state.op = String(value);
      return true;
    },
  }));
  return box;
}

function makeDraw<K>(
  figure: Figure<K>,
  look: K,
  lookKey: string,
  radius = figure.radius,
  facing = 0.35,
  pose: FigurePose = 'idle',
  clock = 0.55,
): FigureDraw<K> {
  return { figure, look, lookKey, actor: {}, state: { pose, clock }, facing, radius, x: 0, y: 0, scaleX: 1, scaleY: 1, flash: 0 };
}

test('zero hardcoded hex literals in oddBodies.ts and oddBodiesLate.ts', () => {
  for (const file of ['src/renderer/figures/oddBodies.ts', 'src/renderer/figures/oddBodiesLate.ts']) {
    const src = readFileSync(file, 'utf8');
    assert.equal(/#[0-9a-f]{3,8}\b/i.test(src), false, `${file} must contain zero hex literals`);
  }
});

test('all five odd figures have empty glow, valid heights, zero danger hues, and six distinct poses', () => {
  const cases: Array<{ label: string; figure: Figure<never>; paint: (pose: FigurePose) => { ops: string; fills: Set<string> } }> = [
    {
      label: 'camillero',
      figure: CAMILLERO as Figure<never>,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(CAMILLERO, null, oddLookKey('camillero', null), CAMILLERO.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'vertido:stage0',
      figure: VERTIDO as Figure<never>,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(VERTIDO, { stage: 0 }, oddLookKey('vertido', { stage: 0 }), VERTIDO.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'zurdo',
      figure: ZURDO as Figure<never>,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ZURDO, null, oddLookKey('zurdo', null), ZURDO.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'quieto:moving',
      figure: QUIETO as Figure<never>,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(QUIETO, { still: false }, oddLookKey('quieto', { still: false }), QUIETO.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'comensal:calm',
      figure: COMENSAL as Figure<never>,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(COMENSAL, { angry: false }, oddLookKey('comensal', { angry: false }), COMENSAL.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'comensal:angry',
      figure: COMENSAL as Figure<never>,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(COMENSAL, { angry: true }, oddLookKey('comensal', { angry: true }), COMENSAL.radius, 0.35, pose, 0.55))),
    },
  ];

  for (const entry of cases) {
    assert.deepEqual(entry.figure.glow, [], `${entry.label} must have empty glow`);
    assert.ok(entry.figure.height >= 46 && entry.figure.height <= 66, `${entry.label} height ${entry.figure.height} out of 46..66`);
    const seen = new Map<string, FigurePose>();
    for (const pose of SIX_POSES) {
      const { ops, fills } = entry.paint(pose);
      assert.ok(ops.length > 0, `${entry.label}/${pose} painted nothing`);
      assert.equal(seen.get(ops), undefined, `${entry.label}: pose ${pose} duplicates ${seen.get(ops)}`);
      seen.set(ops, pose);
      for (const color of fills) {
        if (!/^#[0-9a-f]{6}$/i.test(color)) continue;
        assert.ok(color !== PLAYER_THREAT_HEX && !isDangerHue(color), `${entry.label} (${pose}) uses danger hue ${color}`);
      }
    }
  }
});

test('distinct looks and frozen statue/scarecrow invariants', () => {
  // Look keys are strictly distinct across all archetypes & look states
  const keys = [
    oddLookKey('camillero', null),
    oddLookKey('vertido', { stage: 0 }),
    oddLookKey('vertido', { stage: 1 }),
    oddLookKey('vertido', { stage: 2 }),
    oddLookKey('zurdo', null),
    oddLookKey('quieto', { still: true }),
    oddLookKey('quieto', { still: false }),
    oddLookKey('comensal', { angry: false }),
    oddLookKey('comensal', { angry: true }),
  ];
  assert.equal(new Set(keys).size, keys.length, 'all oddLookKey variants must be unique');

  // Vertido: stages 0, 1, 2 draw distinctly; stage 2 is completely motionless between idle and move, and shatters on fall
  const v0 = recordPaint((ctx) => drawFigure(ctx, makeDraw(VERTIDO, { stage: 0 }, oddLookKey('vertido', { stage: 0 }), VERTIDO.radius, 0.35, 'move', 0.4)));
  const v1 = recordPaint((ctx) => drawFigure(ctx, makeDraw(VERTIDO, { stage: 1 }, oddLookKey('vertido', { stage: 1 }), VERTIDO.radius, 0.35, 'move', 0.4)));
  const v2Idle = recordPaint((ctx) => drawFigure(ctx, makeDraw(VERTIDO, { stage: 2 }, oddLookKey('vertido', { stage: 2 }), VERTIDO.radius, 0.35, 'idle', 0.1)));
  const v2Move = recordPaint((ctx) => drawFigure(ctx, makeDraw(VERTIDO, { stage: 2 }, oddLookKey('vertido', { stage: 2 }), VERTIDO.radius, 0.35, 'move', 0.4)));
  const v2Fall = recordPaint((ctx) => drawFigure(ctx, makeDraw(VERTIDO, { stage: 2 }, oddLookKey('vertido', { stage: 2 }), VERTIDO.radius, 0.35, 'fall', 0.6)));
  assert.equal(new Set([v0.ops, v1.ops, v2Move.ops]).size, 3, 'Vertido stages 0, 1, 2 must look distinct');
  assert.equal(v2Idle.ops, v2Move.ops, 'Vertido stage 2 statue must not move between idle and move');
  assert.notEqual(v2Idle.ops, v2Fall.ops, 'Vertido stage 2 statue must break apart on fall');

  // Quieto: still vs moving differ, and still=true has zero breathing/movement between idle and move
  const qStillA = recordPaint((ctx) => drawFigure(ctx, makeDraw(QUIETO, { still: true }, oddLookKey('quieto', { still: true }), QUIETO.radius, 0.35, 'idle', 0.1)));
  const qStillB = recordPaint((ctx) => drawFigure(ctx, makeDraw(QUIETO, { still: true }, oddLookKey('quieto', { still: true }), QUIETO.radius, 0.35, 'move', 0.45)));
  const qMove = recordPaint((ctx) => drawFigure(ctx, makeDraw(QUIETO, { still: false }, oddLookKey('quieto', { still: false }), QUIETO.radius, 0.35, 'move', 0.45)));
  assert.equal(qStillA.ops, qStillB.ops, 'Quieto with still=true must stay frozen with no breathing');
  assert.notEqual(qStillA.ops, qMove.ops, 'Quieto moving must crack open and differ from still');

  // Comensal: calm vs angry differ
  const cCalm = recordPaint((ctx) => drawFigure(ctx, makeDraw(COMENSAL, { angry: false }, oddLookKey('comensal', { angry: false }), COMENSAL.radius, 0.35, 'move', 0.4)));
  const cAngry = recordPaint((ctx) => drawFigure(ctx, makeDraw(COMENSAL, { angry: true }, oddLookKey('comensal', { angry: true }), COMENSAL.radius, 0.35, 'move', 0.4)));
  assert.notEqual(cCalm.ops, cAngry.ops, 'Comensal calm and angry looks must differ');
});

test('all five odd figures stay strictly inside their atlas cells across poses, facings, looks, and elite scale', () => {
  const verifyBounds = <K>(figure: Figure<K>, look: K, lookKey: string, radius: number): void => {
    const bodyCell = figure.cell ?? FIGURE_CELL;
    for (const pose of Object.keys(POSE_TIMING) as FigurePose[]) {
      const { frames, loopSec } = POSE_TIMING[pose];
      for (let f = 0; f < frames; f++) {
        const clock = (f * (loopSec || 1)) / frames;
        for (const facing of [0, Math.PI, -Math.PI / 2, Math.PI / 3]) {
          const box = boundsOf((ctx) => drawFigure(ctx, makeDraw({ ...figure, parts: undefined }, look, lookKey, radius, facing, pose, clock)));
          if (box.left === Infinity) continue;
          assert.ok(
            box.left > 1 - bodyCell.originX && box.right < bodyCell.width - bodyCell.originX - 1,
            `${figure.id} (${lookKey}) ${pose} f=${f} facing=${facing.toFixed(2)} X=[${box.left.toFixed(1)}, ${box.right.toFixed(1)}] exceeds cell`,
          );
          assert.ok(
            box.top > 1 - bodyCell.originY && box.bottom < bodyCell.height - bodyCell.originY - 1,
            `${figure.id} (${lookKey}) ${pose} f=${f} facing=${facing.toFixed(2)} Y=[${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}] exceeds cell`,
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
              `${figure.id}/${part.id} ${pose} f=${f} facing=${i} X=[${box.left.toFixed(1)}, ${box.right.toFixed(1)}] exceeds part cell`,
            );
            assert.ok(
              box.top > 1 - partCell.originY && box.bottom < partCell.height - partCell.originY - 1,
              `${figure.id}/${part.id} ${pose} f=${f} facing=${i} Y=[${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}] exceeds part cell`,
            );
          }
        }
      }
    }
  };

  for (const mult of [1, ELITE_RADIUS]) {
    verifyBounds(CAMILLERO, null, oddLookKey('camillero', null), CAMILLERO.radius * mult);
    for (const stage of [0, 1, 2] as const) {
      const look: VertidoLook = { stage };
      verifyBounds(VERTIDO, look, oddLookKey('vertido', look), VERTIDO.radius * mult);
    }
    verifyBounds(ZURDO, null, oddLookKey('zurdo', null), ZURDO.radius * mult);
    for (const still of [true, false]) {
      const look: QuietoLook = { still };
      verifyBounds(QUIETO, look, oddLookKey('quieto', look), QUIETO.radius * mult);
    }
    for (const angry of [false, true]) {
      const look: ComensalLook = { angry };
      verifyBounds(COMENSAL, look, oddLookKey('comensal', look), COMENSAL.radius * mult);
    }
  }
});

test('odd enemy data catalog and remains cloth mapping match the Entrega 2 contract', () => {
  const byId = new Map(ODD_ENEMY_ARCHETYPES.map((d) => [d.id, d]));
  assert.equal(ODD_ENEMY_ARCHETYPES.length, 5);
  assert.deepEqual(
    ['camillero', 'vertido', 'zurdo', 'quieto', 'comensal'].map((id) => remainsClothOf(id as OddEnemyArchetype)),
    ['sahri', 'foundry', 'citadel', 'noise', 'pact'],
  );
  assert.equal(byId.get('camillero')?.baseHp, 150);
  assert.equal(byId.get('vertido')?.baseHp, 190);
  assert.equal(byId.get('zurdo')?.baseHp, 120);
  assert.equal(byId.get('quieto')?.baseHp, 140);
  assert.equal(byId.get('comensal')?.baseHp, 125);
});
