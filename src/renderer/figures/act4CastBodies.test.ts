import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { BossArchetypeId, BossPhase, EnemyArchetype, EnemyEntity } from '../../core/types';
import { ARENA_BOSS_MAP } from '../../data/arenaBosses';
import { getCampaignActById } from '../../data/campaignActs';
import { isDangerHue, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../../entities/Enemy';
import { beginActorFrame, clearActorAtlas, getActorAtlasStats } from '../atlas/actorAtlas';
import { facingAngle } from '../atlas/bakedBody';
import { hasPaintedBossFigure, hasPaintedFigure, resolveEnemyFigure } from '../atlas/enemyBodies';
import { drawFigure, FIGURE_CELL, PART_CELL, type Figure, type FigureDraw } from '../atlas/figureBodies';
import { AETHER_SOVEREIGN_FIGURE } from './act3CastBodies';
import {
  ACT4_AEGIS_WARDEN_FIGURE,
  ACT4_ASH_FIGURES,
  ACT4_HARRIER_FIGURE,
  act4EnemyLookKey,
  CINDER_SERAPH_FIGURE,
  cinderSeraphLookKey,
  drawGoranLealFigure,
  GORAN_LEAL_FIGURE,
  goranLealLookKey,
  NECROTIC_HIVE_FIGURE,
  necroticHiveLookKey,
  VOLTAIC_JUDGE_FIGURE,
  voltaicJudgeLookKey,
  type Act4AshArchetype,
  type GoranLealLook,
} from './act4CastBodies';
import { POSE_TIMING, type FigurePose } from './figurePose';

const ELITE_RADIUS = 1.28;
const SIX_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'];
const ACT4_ENEMIES: readonly Act4AshArchetype[] = ['harrier', 'aegis_warden'];

function makeEnemy(archetype: EnemyArchetype, patch?: Partial<EnemyEntity>): EnemyEntity {
  const e = createEnemy(1, archetype, { x: 420, y: 300 }, 4, new SeededRng(`ACT4:${archetype}`), { noHpBloat: true });
  return Object.assign(e, patch);
}

function recordPaint(paint: (ctx: CanvasRenderingContext2D) => void): { ops: string; fills: Set<string>; ellipses: number } {
  const ops: string[] = [];
  const fills = new Set<string>();
  let fill = '';
  let ellipses = 0;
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
        if (prop === 'ellipse') ellipses += 1;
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
  return { ops: ops.join('|'), fills, ellipses };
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

function makeDraw<K>(figure: Figure<K>, look: K, lookKey: string, radius = figure.radius, facing = 0, pose: FigurePose = 'idle', clock = 0): FigureDraw<K> {
  return { figure, look, lookKey, actor: {}, state: { pose, clock }, facing, radius, x: 0, y: 0, scaleX: 1, scaleY: 1, flash: 0 };
}

test('zero hardcoded hex colors in act4CastBodies.ts', () => {
  const src = readFileSync('src/renderer/figures/act4CastBodies.ts', 'utf8');
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(src), false, 'act4CastBodies.ts must contain zero hardcoded hex colors');
});

test('enemyBodies routes Act 4 bosses & legacy archetypes to act4CastBodies with distinct lookKeys while keeping Act 5 bosses null', () => {
  const act4 = getCampaignActById('act_4_ashes');
  assert.equal(act4.bossId, 'cinder_seraph');
  assert.equal(hasPaintedBossFigure(act4.bossId), true);
  assert.equal(hasPaintedBossFigure('necrotic_hive'), true);
  assert.equal(hasPaintedBossFigure('voltaic_judge'), true);
  // Act 1-3 bosses remain intact
  assert.equal(hasPaintedBossFigure('iron_warden'), true);
  assert.equal(hasPaintedBossFigure('sigil_oracle'), true);
  assert.equal(hasPaintedBossFigure('crucible_architect'), true);
  assert.equal(hasPaintedBossFigure('glass_sovereign'), true);
  assert.equal(hasPaintedBossFigure('aether_sovereign'), true);

  const allLookKeys = new Set<string>();

  for (const phase of [1, 2, 3] as readonly BossPhase[]) {
    const ada = makeEnemy('boss', { isBoss: true, bossArchetype: 'cinder_seraph', bossPhase: phase });
    const figAda = resolveEnemyFigure(ada, 0);
    assert.ok(figAda !== null && figAda.id === CINDER_SERAPH_FIGURE.id);
    assert.equal(figAda.lookKey, cinderSeraphLookKey({ phase }));
    allLookKeys.add(figAda.lookKey);

    const hive = makeEnemy('boss', { isBoss: true, bossArchetype: 'necrotic_hive', bossPhase: phase });
    const figHive = resolveEnemyFigure(hive, 0);
    assert.ok(figHive !== null && figHive.id === NECROTIC_HIVE_FIGURE.id);
    assert.equal(figHive.lookKey, necroticHiveLookKey({ phase }));
    allLookKeys.add(figHive.lookKey);

    const judge = makeEnemy('boss', { isBoss: true, bossArchetype: 'voltaic_judge', bossPhase: phase });
    const figJudge = resolveEnemyFigure(judge, 0);
    assert.ok(figJudge !== null && figJudge.id === VOLTAIC_JUDGE_FIGURE.id);
    assert.equal(figJudge.lookKey, voltaicJudgeLookKey({ phase }));
    allLookKeys.add(figJudge.lookKey);

    // Aether Sovereign arena boss override still takes precedence over voltaic_judge
    const aether = makeEnemy('boss', {
      isBoss: true,
      bossArchetype: 'voltaic_judge',
      bossName: ARENA_BOSS_MAP.aether_sovereign.name,
      bossPhase: phase,
    });
    const figAether = resolveEnemyFigure(aether, 0);
    assert.ok(figAether !== null && figAether.id === AETHER_SOVEREIGN_FIGURE.id);
  }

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

  // Every non-boss enemy archetype in ENEMY_CONFIGS is now painted
  for (const arch of Object.keys(ENEMY_CONFIGS) as EnemyArchetype[]) {
    if (arch === 'boss') continue;
    assert.equal(hasPaintedFigure(arch), true, `${arch} must now have a painted figure`);
  }

  // Goran Leal distinct visual states
  const lealLooks: readonly GoranLealLook[] = [
    { braced: false, collarUp: false },
    { braced: false, collarUp: true },
    { braced: true, collarUp: false },
    { braced: true, collarUp: true },
  ];
  for (const look of lealLooks) allLookKeys.add(goranLealLookKey(look));
  assert.equal(allLookKeys.size, 3 + 3 + 3 + 4 + 4, 'all 17 Act 4 figure lookKeys must be strictly distinct');

  // Act 5 bosses & unpainted arena boss remain null cleanly for PR 10
  const unpaintedBosses: readonly BossArchetypeId[] = ['abyss_architect', 'mithrix_colossus'];
  for (const bossArchetype of unpaintedBosses) {
    assert.equal(hasPaintedBossFigure(bossArchetype), false);
    assert.equal(resolveEnemyFigure(makeEnemy('boss', { isBoss: true, bossArchetype }), 0), null);
  }
  assert.equal(hasPaintedBossFigure('rift_weaver'), false);
});

test('all 6 Act 4 figures carry zero glow in fills, zero threat hues, grounded Goran Leal shadow, and 6 distinct poses', () => {
  const cases: Array<{ label: string; glow: readonly string[]; paint: (pose: FigurePose) => { ops: string; fills: Set<string> } }> = [
    {
      label: 'cinder_seraph',
      glow: CINDER_SERAPH_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(CINDER_SERAPH_FIGURE, { phase: 2 }, cinderSeraphLookKey({ phase: 2 }), CINDER_SERAPH_FIGURE.radius, 0.35, pose, 0.55))),
    },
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
    {
      label: 'necrotic_hive',
      glow: NECROTIC_HIVE_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(NECROTIC_HIVE_FIGURE, { phase: 2 }, necroticHiveLookKey({ phase: 2 }), NECROTIC_HIVE_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'voltaic_judge',
      glow: VOLTAIC_JUDGE_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(VOLTAIC_JUDGE_FIGURE, { phase: 2 }, voltaicJudgeLookKey({ phase: 2 }), VOLTAIC_JUDGE_FIGURE.radius, 0.35, pose, 0.55))),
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

test('all 6 Act 4 figures stay strictly inside their atlas cells with getActorAtlasStats().clipped === 0', () => {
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

  for (const phase of [1, 2, 3] as readonly BossPhase[]) {
    verifyBounds(CINDER_SERAPH_FIGURE, { phase }, cinderSeraphLookKey({ phase }), CINDER_SERAPH_FIGURE.radius);
    verifyBounds(NECROTIC_HIVE_FIGURE, { phase }, necroticHiveLookKey({ phase }), NECROTIC_HIVE_FIGURE.radius);
    verifyBounds(VOLTAIC_JUDGE_FIGURE, { phase }, voltaicJudgeLookKey({ phase }), VOLTAIC_JUDGE_FIGURE.radius);
  }
  verifyBounds(GORAN_LEAL_FIGURE, { braced: false, collarUp: true }, goranLealLookKey({ braced: false, collarUp: true }), GORAN_LEAL_FIGURE.radius);
  verifyBounds(GORAN_LEAL_FIGURE, { braced: true, collarUp: false }, goranLealLookKey({ braced: true, collarUp: false }), GORAN_LEAL_FIGURE.radius);
  for (const arch of ACT4_ENEMIES) {
    const fig = ACT4_ASH_FIGURES[arch];
    verifyBounds(fig, { archetype: arch, charged: true }, act4EnemyLookKey({ archetype: arch, charged: true }), fig.radius);
    verifyBounds(fig, { archetype: arch, charged: true }, act4EnemyLookKey({ archetype: arch, charged: true }), fig.radius * ELITE_RADIUS);
  }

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
              data[i] = 148; data[i + 1] = 128; data[i + 2] = 114; data[i + 3] = 255;
            }
          }
          return { data, width: w, height: h };
        },
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
        createPattern: () => null,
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
      makeEnemy('boss', { isBoss: true, bossArchetype: 'cinder_seraph', bossPhase: 2 }),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'necrotic_hive', bossPhase: 2 }),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'voltaic_judge', bossPhase: 3 }),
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
    assert.ok(stats.bakes >= 6, 'atlas baked sheets for all 6 Act 4 cast & boss figures');
    assert.equal(stats.clipped, 0, 'getActorAtlasStats().clipped must remain 0');
  } finally {
    clearActorAtlas();
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
  }
});
