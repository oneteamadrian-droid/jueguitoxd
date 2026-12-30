import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { BossPhase, EnemyArchetype, EnemyEntity } from '../../core/types';
import { ARENA_BOSS_CATALOG, ARENA_BOSS_MAP } from '../../data/arenaBosses';
import { BOSS_CATALOG } from '../../data/bosses';
import { getCampaignActById } from '../../data/campaignActs';
import { isDangerHue, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../../entities/Enemy';
import { beginActorFrame, clearActorAtlas, getActorAtlasStats } from '../atlas/actorAtlas';
import { facingAngle } from '../atlas/bakedBody';
import { hasPaintedBossFigure, hasPaintedFigure, resolveEnemyFigure } from '../atlas/enemyBodies';
import { drawFigure, FIGURE_CELL, PART_CELL, type Figure, type FigureDraw } from '../atlas/figureBodies';
import { ACT3_RIFT_WEAVER_FIGURE } from './act3CastBodies';
import {
  ABYSS_ARCHITECT_FIGURE,
  abyssArchitectLookKey,
  drawMargaSolerFigure,
  MARGA_SOLER_FIGURE,
  margaSolerLookKey,
  MITHRIX_COLOSSUS_FIGURE,
  mithrixColossusLookKey,
  RIFT_WEAVER_BOSS_FIGURE,
  riftWeaverBossLookKey,
  type MargaSolerLook,
} from './act5CastBodies';
import {
  ASHEN_TYRANT_FIGURE,
  ashenTyrantLookKey,
  BLIGHT_MATRIARCH_FIGURE,
  blightMatriarchLookKey,
  BREACH_FOREMAN_FIGURE,
  breachForemanLookKey,
  OBSIDIAN_PENDULUM_FIGURE,
  obsidianPendulumLookKey,
} from './sideBossBodies';
import { POSE_TIMING, type FigurePose } from './figurePose';

const SIX_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'];

function makeEnemy(archetype: EnemyArchetype, patch?: Partial<EnemyEntity>): EnemyEntity {
  const e = createEnemy(1, archetype, { x: 420, y: 300 }, 5, new SeededRng(`ACT5:${archetype}`), { noHpBloat: true });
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

test('zero hardcoded hex colors in act5CastBodies.ts and sideBossBodies.ts', () => {
  const act5Src = readFileSync('src/renderer/figures/act5CastBodies.ts', 'utf8');
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(act5Src), false, 'act5CastBodies.ts must contain zero hardcoded hex colors');
  const sideSrc = readFileSync('src/renderer/figures/sideBossBodies.ts', 'utf8');
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(sideSrc), false, 'sideBossBodies.ts must contain zero hardcoded hex colors');
});

test('100% of BOSS_CATALOG (12), ARENA_BOSS_CATALOG (3), and non-boss ENEMY_CONFIGS have painted figures', () => {
  const act5 = getCampaignActById('act_5_throne');
  assert.equal(act5.bossId, 'abyss_architect');

  // 100% of BOSS_CATALOG (all 12 campaign & side bosses)
  assert.equal(BOSS_CATALOG.length, 12);
  const bossIds = new Set<string>();
  for (const cfg of BOSS_CATALOG) {
    assert.equal(hasPaintedBossFigure(cfg.id), true, `BOSS_CATALOG boss ${cfg.id} must have a painted figure`);
    const phaseKeys = new Set<string>();
    for (const phase of [1, 2, 3] as readonly BossPhase[]) {
      const entity = makeEnemy('boss', { isBoss: true, bossArchetype: cfg.id, bossPhase: phase });
      const fig = resolveEnemyFigure(entity, 0);
      assert.ok(fig !== null, `${cfg.id} phase ${phase} must resolve to a painted figure`);
      bossIds.add(fig.id);
      phaseKeys.add(fig.lookKey);
    }
    assert.equal(phaseKeys.size, 3, `${cfg.id} must expose 3 distinct phase lookKeys`);
  }
  assert.equal(bossIds.size, 12, 'every boss in BOSS_CATALOG must map to its own unique figure id');

  // 100% of ARENA_BOSS_CATALOG (all 3 dynamic arena bosses)
  assert.equal(ARENA_BOSS_CATALOG.length, 3);
  for (const arenaBoss of ARENA_BOSS_CATALOG) {
    assert.equal(hasPaintedBossFigure(arenaBoss.id), true, `ARENA_BOSS_CATALOG boss ${arenaBoss.id} must have a painted figure`);
    const entity = makeEnemy('boss', {
      isBoss: true,
      bossArchetype: 'abyss_architect',
      bossName: arenaBoss.name,
      bossPhase: 2,
    });
    const fig = resolveEnemyFigure(entity, 0);
    assert.ok(fig !== null, `arena boss ${arenaBoss.id} must resolve to a painted figure`);
    assert.notEqual(fig.id, ABYSS_ARCHITECT_FIGURE.id, `arena boss ${arenaBoss.id} override must take precedence`);
  }

  // Verify Act 5 & rift_weaver arena boss specific routing + non-boss rift_weaver stays Act 3 enemy
  const voss = resolveEnemyFigure(makeEnemy('boss', { isBoss: true, bossArchetype: 'abyss_architect', bossPhase: 2 }), 0);
  assert.ok(voss !== null && voss.id === ABYSS_ARCHITECT_FIGURE.id && voss.lookKey === abyssArchitectLookKey({ phase: 2 }));
  const bell = resolveEnemyFigure(makeEnemy('boss', { isBoss: true, bossArchetype: 'mithrix_colossus', bossPhase: 3 }), 0);
  assert.ok(bell !== null && bell.id === MITHRIX_COLOSSUS_FIGURE.id && bell.lookKey === mithrixColossusLookKey({ phase: 3 }));
  const weaverBoss = resolveEnemyFigure(
    makeEnemy('boss', { isBoss: true, bossArchetype: 'glass_sovereign', bossName: ARENA_BOSS_MAP.rift_weaver.name, bossPhase: 2 }),
    0,
  );
  assert.ok(weaverBoss !== null && weaverBoss.id === RIFT_WEAVER_BOSS_FIGURE.id && weaverBoss.lookKey === riftWeaverBossLookKey({ phase: 2 }));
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

test('all 4 Act 5 figures & 4 side bosses carry zero glow, zero threat hues, grounded Marga Soler shadow, and 6 distinct poses', () => {
  const cases: Array<{ label: string; glow: readonly string[]; paint: (pose: FigurePose) => { ops: string; fills: Set<string> } }> = [
    {
      label: 'abyss_architect',
      glow: ABYSS_ARCHITECT_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ABYSS_ARCHITECT_FIGURE, { phase: 2 }, abyssArchitectLookKey({ phase: 2 }), ABYSS_ARCHITECT_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'mithrix_colossus',
      glow: MITHRIX_COLOSSUS_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(MITHRIX_COLOSSUS_FIGURE, { phase: 2 }, mithrixColossusLookKey({ phase: 2 }), MITHRIX_COLOSSUS_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'rift_weaver_boss',
      glow: RIFT_WEAVER_BOSS_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(RIFT_WEAVER_BOSS_FIGURE, { phase: 2 }, riftWeaverBossLookKey({ phase: 2 }), RIFT_WEAVER_BOSS_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'marga_soler',
      glow: MARGA_SOLER_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(MARGA_SOLER_FIGURE, { braced: false, doorwayGuard: true }, margaSolerLookKey({ braced: false, doorwayGuard: true }), MARGA_SOLER_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'obsidian_pendulum',
      glow: OBSIDIAN_PENDULUM_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(OBSIDIAN_PENDULUM_FIGURE, { phase: 2 }, obsidianPendulumLookKey({ phase: 2 }), OBSIDIAN_PENDULUM_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'ashen_tyrant',
      glow: ASHEN_TYRANT_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(ASHEN_TYRANT_FIGURE, { phase: 2 }, ashenTyrantLookKey({ phase: 2 }), ASHEN_TYRANT_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'blight_matriarch',
      glow: BLIGHT_MATRIARCH_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(BLIGHT_MATRIARCH_FIGURE, { phase: 2 }, blightMatriarchLookKey({ phase: 2 }), BLIGHT_MATRIARCH_FIGURE.radius, 0.35, pose, 0.55))),
    },
    {
      label: 'breach_foreman',
      glow: BREACH_FOREMAN_FIGURE.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(BREACH_FOREMAN_FIGURE, { phase: 2 }, breachForemanLookKey({ phase: 2 }), BREACH_FOREMAN_FIGURE.radius, 0.35, pose, 0.55))),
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

  // Grounded Marga Soler helper emits contact shadow + deterministic geometry across braced / doorwayGuard
  const margaA = recordPaint((ctx) => drawMargaSolerFigure(ctx, 260, 220, 0.6, { braced: true, doorwayGuard: true }));
  const margaB = recordPaint((ctx) => drawMargaSolerFigure(ctx, 260, 220, 0.6, { braced: true, doorwayGuard: true }));
  const margaTable = recordPaint((ctx) => drawMargaSolerFigure(ctx, 260, 220, 0.6, { braced: false, doorwayGuard: false }));
  assert.equal(margaA.ops, margaB.ops, 'drawMargaSolerFigure must be strictly deterministic');
  assert.notEqual(margaA.ops, margaTable.ops, 'braced doorway Marga Soler must differ from poised table Marga Soler');
  assert.ok(margaA.ellipses >= 1, 'drawMargaSolerFigure must draw grounded contact shadow');
});

test('all Act 5 & side boss figures stay strictly inside their atlas cells with getActorAtlasStats().clipped === 0', () => {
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
    verifyBounds(ABYSS_ARCHITECT_FIGURE, { phase }, abyssArchitectLookKey({ phase }), ABYSS_ARCHITECT_FIGURE.radius);
    verifyBounds(MITHRIX_COLOSSUS_FIGURE, { phase }, mithrixColossusLookKey({ phase }), MITHRIX_COLOSSUS_FIGURE.radius);
    verifyBounds(RIFT_WEAVER_BOSS_FIGURE, { phase }, riftWeaverBossLookKey({ phase }), RIFT_WEAVER_BOSS_FIGURE.radius);
    verifyBounds(OBSIDIAN_PENDULUM_FIGURE, { phase }, obsidianPendulumLookKey({ phase }), OBSIDIAN_PENDULUM_FIGURE.radius);
    verifyBounds(ASHEN_TYRANT_FIGURE, { phase }, ashenTyrantLookKey({ phase }), ASHEN_TYRANT_FIGURE.radius);
    verifyBounds(BLIGHT_MATRIARCH_FIGURE, { phase }, blightMatriarchLookKey({ phase }), BLIGHT_MATRIARCH_FIGURE.radius);
    verifyBounds(BREACH_FOREMAN_FIGURE, { phase }, breachForemanLookKey({ phase }), BREACH_FOREMAN_FIGURE.radius);
  }
  verifyBounds(MARGA_SOLER_FIGURE, { braced: false, doorwayGuard: true }, margaSolerLookKey({ braced: false, doorwayGuard: true }), MARGA_SOLER_FIGURE.radius);
  verifyBounds(MARGA_SOLER_FIGURE, { braced: true, doorwayGuard: false }, margaSolerLookKey({ braced: true, doorwayGuard: false }), MARGA_SOLER_FIGURE.radius);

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
              data[i] = 152; data[i + 1] = 144; data[i + 2] = 132; data[i + 3] = 255;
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
      makeEnemy('boss', { isBoss: true, bossArchetype: 'abyss_architect', bossPhase: 2 }),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'mithrix_colossus', bossPhase: 2 }),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'glass_sovereign', bossName: ARENA_BOSS_MAP.rift_weaver.name, bossPhase: 2 }),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'obsidian_pendulum', bossPhase: 2 }),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'ashen_tyrant', bossPhase: 2 }),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'blight_matriarch', bossPhase: 2 }),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'breach_foreman', bossPhase: 2 }),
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
    drawMargaSolerFigure(drawCtx, 300, 260, 0.2, { braced: true, doorwayGuard: true });
    const stats = getActorAtlasStats();
    assert.ok(stats.bakes >= 8, 'atlas baked sheets for all Act 5 & side boss figures');
    assert.equal(stats.clipped, 0, 'getActorAtlasStats().clipped must remain 0');
  } finally {
    clearActorAtlas();
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
  }
});
