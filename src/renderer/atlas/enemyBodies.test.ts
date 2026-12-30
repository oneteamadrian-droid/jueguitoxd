import assert from 'node:assert/strict';
import test from 'node:test';
import type { BossArchetypeId, EnemyArchetype, EnemyEntity } from '../../core/types';
import type { RisingCorpse } from '../../core/factionTypes';
import { MAREA_RANKS, type MareaRank } from '../../data/mareaRanks';
import { isDangerHue, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { CENTINELA_FIGURE, centinelaLookKey, type CentinelaPhase } from '../figures/centinelaBody';
import { POSE_TIMING, type FigurePose } from '../figures/figurePose';
import { levantadoLookKey, wrapLevantadoFigure } from '../figures/levantadoOverlay';
import { MAREA_SOLDIER_FIGURES, mareaLookKey, type MareaSoldierLook } from '../figures/mareaSoldiers';
import { AEGIS_LANCER_BARE } from '../figures/noiseSoldiers';
import * as INFECTED_PROPS from '../figures/props/infectedProps';
import { RISEN_REYES_FIGURE } from '../figures/reyesFigure';
import { drawNamedCorpsePulseOverlay, drawRisingCorpse, isNamedRisingCorpse } from '../layers/corpseRisingLayer';
import { beginActorFrame, clearActorAtlas, getActorAtlasStats } from './actorAtlas';
import { facingAngle } from './bakedBody';
import { hasPaintedBossFigure, resolveEnemyFigure } from './enemyBodies';
import { drawFigure, FIGURE_CELL, PART_CELL, type Figure, type FigureDraw } from './figureBodies';

const ELITE_RADIUS = 1.28;
const SIX_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'];

function makeEnemy(archetype: EnemyArchetype, patch?: Partial<EnemyEntity>): EnemyEntity {
  const e = createEnemy(1, archetype, { x: 400, y: 300 }, 1, new SeededRng(`TEST:${archetype}`), { noHpBloat: true });
  return Object.assign(e, patch);
}

/** Records drawing geometry and fill colours for pose-distinctness and threat-hue checks. */
function recordPaint(paint: (ctx: CanvasRenderingContext2D) => void): { ops: string; fills: Set<string>; curveCount: number; ellipseCount: number } {
  const ops: string[] = [];
  const fills = new Set<string>();
  let fill = '';
  let curveCount = 0;
  let ellipseCount = 0;
  const gradient = { addColorStop: (_at: number, color: string) => void fills.add(color) };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => {
      if (prop === 'measureText') return () => ({ width: 32 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return (...args: unknown[]) => {
        if (prop === 'fill') fills.add(fill);
        if (prop === 'quadraticCurveTo') curveCount += 1;
        if (prop === 'ellipse') ellipseCount += 1;
        if (prop === 'arcTo' || prop === 'quadraticCurveTo' || prop === 'rotate' || prop === 'translate') {
          ops.push(args.map((v) => (typeof v === 'number' ? v.toFixed(1) : '')).join());
        }
      };
    },
    set: (_t, prop, value) => {
      if (prop === 'fillStyle' && typeof value === 'string') fill = value;
      return true;
    },
  });
  paint(ctx);
  return { ops: ops.join('|'), fills, curveCount, ellipseCount };
}

type Matrix = readonly [number, number, number, number, number, number];

/** Computes exact painted bounds around the bake origin to guarantee zero bake-cell clipping. */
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
  const move = (x: number, y: number): void => {
    add(x, y);
    pen = [x, y];
  };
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
    translate: (x, y) => {
      mul([1, 0, 0, 1, x, y]);
      home ??= [state.m[4], state.m[5]];
    },
    scale: (x, y) => mul([x, 0, 0, y, 0, 0]),
    rotate: (r) => mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
    transform: (a, b, c, d, e, f) => mul([a, b, c, d, e, f]),
    beginPath: () => void (path = []),
    moveTo: move, lineTo: move, arcTo: move, quadraticCurveTo: curve, bezierCurveTo: curve,
    arc: (x, y, r) => ellipse(x, y, r, r),
    ellipse, rect, roundRect: rect,
    fillRect: (x, y, w, h) => {
      const kept = path; path = []; rect(x, y, w, h); commit(false); path = kept;
    },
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

function makeDraw<K>(figure: Figure<K>, look: K, lookKey: string, radius = figure.radius, facing = 0, pose: FigurePose = 'idle', clock = 0): FigureDraw<K> {
  return { figure, look, lookKey, actor: {}, state: { pose, clock }, facing, radius, x: 0, y: 0, scaleX: 1, scaleY: 1, flash: 0 };
}

test('all four living Marea ranks resolve to painted mareaSoldiers figures with distinct lookKeys', () => {
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const rank of MAREA_RANKS) {
    const e = makeEnemy('feinter', { faction: 'marea', mareaRank: rank });
    const fig = resolveEnemyFigure(e, 0);
    assert.ok(fig !== null, `${rank} must resolve to a painted figure`);
    assert.equal(fig.id, `marea_${rank}`, `${rank} must not route to hollow noiseSoldiers`);
    assert.ok(fig.lookKey.includes(rank), `lookKey ${fig.lookKey} must encode rank ${rank}`);
    ids.add(fig.id);
    keys.add(fig.lookKey);
  }
  assert.equal(ids.size, 4);
  assert.equal(keys.size, 4);

  // Distinct lookKeys for dynamic living Marea visual states
  const anudadoShielded = resolveEnemyFigure(makeEnemy('aegis_lancer', { faction: 'marea', mareaRank: 'anudado' }), 0);
  const anudadoBare = resolveEnemyFigure(makeEnemy('aegis_lancer', { faction: 'marea', mareaRank: 'anudado', shieldDropped: true }), 0);
  assert.ok(anudadoShielded && anudadoBare);
  assert.notEqual(anudadoShielded.lookKey, anudadoBare.lookKey);

  const mudoSteady = resolveEnemyFigure(makeEnemy('lancer', { faction: 'marea', mareaRank: 'mudo' }), 0);
  const mudoHush = resolveEnemyFigure(
    makeEnemy('lancer', { faction: 'marea', mareaRank: 'mudo', mareaMorale: { phase: 'steady', hesitationTimer: 0, mudoSilenceTimer: 0.25 } }),
    0,
  );
  assert.ok(mudoSteady && mudoHush);
  assert.notEqual(mudoSteady.lookKey, mudoHush.lookKey);

  // Living Marea soldiers held in the Act 1 truce scene also paint as living Sahri
  const truceSoldier = makeEnemy('feinter', {
    faction: 'marea',
    truceHold: { faceX: 300, faceY: 300, gesture: 'none', unarmed: false, fade: 1 },
  });
  const truceFig = resolveEnemyFigure(truceSoldier, 0);
  assert.ok(truceFig !== null && truceFig.id.startsWith('marea_'));
});

test('iron_warden, sigil_oracle, crucible_architect, and Act 5 bosses resolve to painted figures', () => {
  assert.equal(hasPaintedBossFigure('iron_warden'), true);
  assert.equal(hasPaintedBossFigure('sigil_oracle'), true);
  assert.equal(hasPaintedBossFigure('crucible_architect'), true);
  const phaseKeys = new Set<string>();
  for (const phase of [1, 2, 3] as const) {
    const boss = makeEnemy('boss', { isBoss: true, bossArchetype: 'iron_warden', bossPhase: phase });
    const fig = resolveEnemyFigure(boss, 0);
    assert.ok(fig !== null, `iron_warden phase ${phase} must resolve to painted Centinela`);
    assert.equal(fig.id, CENTINELA_FIGURE.id);
    assert.equal(fig.lookKey, centinelaLookKey({ phase }));
    phaseKeys.add(fig.lookKey);
  }
  assert.equal(phaseKeys.size, 3);

  const act5Bosses: readonly BossArchetypeId[] = ['abyss_architect', 'mithrix_colossus'];
  for (const bossArchetype of act5Bosses) {
    assert.equal(hasPaintedBossFigure(bossArchetype), true);
    const boss = makeEnemy('boss', { isBoss: true, bossArchetype });
    assert.ok(resolveEnemyFigure(boss, 0) !== null, `${bossArchetype} must resolve to a painted Act 5 figure`);
  }
  assert.equal(hasPaintedBossFigure(undefined), false);
  assert.equal(resolveEnemyFigure(makeEnemy('boss', { isBoss: true, bossArchetype: undefined }), 0), null);
});

test('risen Levantados route through original uniform + levantadoOverlay with Levantado lookKeys', () => {
  for (const rank of MAREA_RANKS) {
    const living = makeEnemy('feinter', { faction: 'marea', mareaRank: rank });
    const risen = makeEnemy('feinter', { faction: 'levantado', risenFromCorpseId: 77, mareaRank: rank });
    const livingFig = resolveEnemyFigure(living, 0);
    const risenFig = resolveEnemyFigure(risen, 0);
    assert.ok(livingFig && risenFig);
    assert.equal(risenFig.id, `marea_${rank}_levantado_marea`);
    assert.ok(risenFig.lookKey.startsWith('levantado:marea:'));
    assert.notEqual(risenFig.lookKey, livingFig.lookKey);
  }

  // Ordinary risen corpse without mareaRank still preserves Marea uniform via archetype mapping
  const risenNoRank = makeEnemy('lancer', { faction: 'levantado', risenFromCorpseId: 42 });
  const risenNoRankFig = resolveEnemyFigure(risenNoRank, 0);
  assert.ok(risenNoRankFig !== null);
  assert.ok(risenNoRankFig.lookKey.startsWith('levantado:marea:'));

  // Risen Sergeant Reyes preserves Pact uniform + Levantado overlay
  const risenReyes = makeEnemy('feinter', { faction: 'levantado', risenFromCorpseId: 9, risenAs: 'reyes' });
  const reyesFig = resolveEnemyFigure(risenReyes, 0);
  assert.ok(reyesFig !== null);
  assert.equal(reyesFig.id, 'reyes_risen_levantado_pacto');
  assert.equal(reyesFig.lookKey, levantadoLookKey('pacto', 'reyes', 'none'));

  // Neck-pulse gesture encodes cleanly in lookKey
  const teruNeck = makeEnemy('feinter', {
    faction: 'levantado',
    risenFromCorpseId: 12,
    truceHold: { faceX: 420, faceY: 300, gesture: 'neck', unarmed: true, fade: 1 },
  });
  const teruFig = resolveEnemyFigure(teruNeck, 0);
  assert.ok(teruFig !== null && teruFig.lookKey.includes('neck_pulse'));
});

test('all new figures carry zero glow in fills, zero threat hues, and six distinct poses', () => {
  const cases: Array<{ label: string; paint: (pose: FigurePose) => { ops: string; fills: Set<string> }; glow: readonly string[] }> = [];

  for (const rank of MAREA_RANKS) {
    const figure = MAREA_SOLDIER_FIGURES[rank];
    const look: MareaSoldierLook = { rank };
    cases.push({
      label: `marea_${rank}`,
      glow: figure.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(figure, look, mareaLookKey(look), figure.radius, 0.35, pose, 0.55))),
    });
  }

  for (const phase of [1, 2, 3] as readonly CentinelaPhase[]) {
    const look = { phase };
    cases.push({
      label: `centinela_p${phase}`,
      glow: CENTINELA_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(CENTINELA_FIGURE, look, centinelaLookKey(look), CENTINELA_FIGURE.radius, 0.35, pose, 0.55))),
    });
  }

  const wrappedMarea = wrapLevantadoFigure(MAREA_SOLDIER_FIGURES.orillero, 'marea');
  cases.push({
    label: 'levantado_marea_orillero',
    glow: wrappedMarea.glow,
    paint: (pose) => recordPaint((ctx) => drawFigure(
      ctx,
      makeDraw(wrappedMarea, { base: { rank: 'orillero' }, originFaction: 'marea', gesture: 'neck_pulse' }, 'levantado:marea:orillero', wrappedMarea.radius, 0.35, pose, 0.55),
    )),
  });

  const wrappedReyes = wrapLevantadoFigure(RISEN_REYES_FIGURE, 'pacto');
  cases.push({
    label: 'levantado_pacto_reyes',
    glow: wrappedReyes.glow,
    paint: (pose) => recordPaint((ctx) => drawFigure(
      ctx,
      makeDraw(wrappedReyes, { base: null, originFaction: 'pacto', gesture: 'none' }, 'levantado:pacto:reyes', wrappedReyes.radius, 0.35, pose, 0.55),
    )),
  });

  for (const entry of cases) {
    assert.deepEqual(entry.glow, [], `${entry.label} must not declare glow fill colours`);
    const seen = new Map<string, FigurePose>();
    for (const pose of SIX_POSES) {
      const { ops, fills } = entry.paint(pose);
      assert.equal(seen.get(ops), undefined, `${entry.label}: pose ${pose} repeats ${seen.get(ops)}`);
      seen.set(ops, pose);
      if (pose === 'idle') {
        for (const color of fills) {
          if (!/^#[0-9a-f]{6}$/i.test(color)) continue;
          assert.ok(color !== PLAYER_THREAT_HEX && !isDangerHue(color), `${entry.label} fills with threat hue ${color}`);
        }
      }
    }
  }
});

test('all new painted figures fit strictly inside their atlas cells with clipped === 0', () => {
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

  for (const rank of MAREA_RANKS) {
    const fig = MAREA_SOLDIER_FIGURES[rank];
    const look: MareaSoldierLook = { rank };
    verifyBounds(fig, look, mareaLookKey(look), fig.radius);
    verifyBounds(fig, look, mareaLookKey(look), fig.radius * ELITE_RADIUS);
    const lev = wrapLevantadoFigure(fig, 'marea');
    verifyBounds(lev, { base: look, originFaction: 'marea', gesture: 'neck_pulse' }, levantadoLookKey('marea', mareaLookKey(look), 'neck_pulse'), fig.radius * ELITE_RADIUS);
  }
  const levReyes = wrapLevantadoFigure(RISEN_REYES_FIGURE, 'pacto');
  verifyBounds(levReyes, { base: null, originFaction: 'pacto', gesture: 'neck_pulse' }, levantadoLookKey('pacto', 'reyes', 'neck_pulse'), levReyes.radius);
  for (const phase of [2, 3, 4] as const) {
    const soldier = wrapLevantadoFigure(AEGIS_LANCER_BARE, 'pacto', phase);
    const joined = AEGIS_LANCER_BARE.radius * (phase === 4 ? 1.27 : 1.09);
    verifyBounds(soldier, { base: null, originFaction: 'pacto', gesture: 'none', phase }, levantadoLookKey('pacto', 'aegis', 'none', phase), joined * ELITE_RADIUS);
  }
  for (const figure of Object.values(INFECTED_PROPS)) {
    for (const variant of [0, 1, 2]) verifyBounds(figure, { covered: variant === 1, variant }, `${variant}`, figure.radius);
  }
  for (const phase of [1, 2, 3] as readonly CentinelaPhase[]) {
    verifyBounds(CENTINELA_FIGURE, { phase }, centinelaLookKey({ phase }), CENTINELA_FIGURE.radius);
  }

  // Also run through the real actorAtlas bake pipeline to assert getActorAtlasStats().clipped === 0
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
          const x0 = Math.max(4, Math.floor(w * 0.25));
          const x1 = Math.min(w - 4, Math.ceil(w * 0.75));
          const y0 = Math.max(4, Math.floor(h * 0.25));
          const y1 = Math.min(h - 4, Math.ceil(h * 0.75));
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * w + x) * 4;
              data[i] = 135; data[i + 1] = 138; data[i + 2] = 142; data[i + 3] = 255;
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
    const drawCtx = makeStubCanvas().getContext('2d')!;
    const entities: EnemyEntity[] = [
      ...MAREA_RANKS.map((rank) => makeEnemy('feinter', { faction: 'marea', mareaRank: rank })),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'iron_warden', bossPhase: 2 }),
      makeEnemy('feinter', { faction: 'levantado', risenFromCorpseId: 5, mareaRank: 'anudado' }),
      makeEnemy('feinter', { faction: 'levantado', risenFromCorpseId: 6, risenAs: 'reyes' }),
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
    const stats = getActorAtlasStats();
    assert.ok(stats.bakes > 0, 'atlas baked sheets for Marea, Centinela, and Levantados');
    assert.equal(stats.clipped, 0, 'getActorAtlasStats().clipped must remain 0');
  } finally {
    clearActorAtlas();
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
  }
});

test('corpseRisingLayer renders hand-to-neck pulse gesture on ALL rising corpses and double-beat ring on Reyes/Names', () => {
  const ordinary: RisingCorpse = {
    id: 101,
    archetype: 'feinter',
    x: 200,
    y: 180,
    angle: 0.2,
    radius: 19,
    isElite: false,
    elapsed: 2.0,
    maxHp: 120,
    baseSpeed: 200,
  };
  const reyesCorpse: RisingCorpse = { ...ordinary, id: 102, risenAs: 'reyes' };
  const namedCorpse = { ...ordinary, id: 103, nameId: 'lia_estevez' };

  assert.equal(isNamedRisingCorpse(ordinary), false);
  assert.equal(isNamedRisingCorpse(reyesCorpse), true);
  assert.equal(isNamedRisingCorpse(namedCorpse), true);
  assert.equal(isNamedRisingCorpse(ordinary, { isRecognizedName: true }), true);

  const ordDraw = recordPaint((ctx) => drawRisingCorpse(ctx, ordinary));
  const reyesDraw = recordPaint((ctx) => drawRisingCorpse(ctx, reyesCorpse));
  const namedDraw = recordPaint((ctx) => drawRisingCorpse(ctx, namedCorpse));
  const overlayDraw = recordPaint((ctx) => drawNamedCorpsePulseOverlay(ctx, 200, 180, 14, 2.0, 0.2, true));

  // Hand-to-neck curved arm draws on ALL rising corpses (quadraticCurveTo > 0)
  assert.ok(ordDraw.curveCount >= 1, 'ordinary rising corpse renders hand-to-neck pulse gesture');
  assert.ok(reyesDraw.curveCount >= 1, 'Reyes rising corpse renders hand-to-neck pulse gesture');
  assert.ok(overlayDraw.curveCount >= 1, 'fallen Reyes overlay renders hand-to-neck pulse gesture');

  // Named corpses / Reyes draw the extra understated concentric double-beat ring (2 additional ellipses)
  assert.equal(reyesDraw.ellipseCount, ordDraw.ellipseCount + 2, 'Reyes adds understated double-beat concentric rings');
  assert.equal(namedDraw.ellipseCount, ordDraw.ellipseCount + 2, 'recognized Name adds understated double-beat concentric rings');
  assert.equal(overlayDraw.ellipseCount, 2, 'Reyes pulse overlay draws both concentric double-beat rings');
});
