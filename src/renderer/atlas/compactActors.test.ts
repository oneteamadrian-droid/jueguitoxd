import assert from 'node:assert/strict';
import test from 'node:test';
import { PLAYER_SLOT_PRESETS } from '../../core/config';
import type { EnemyArchetype, EnemyEntity } from '../../core/types';
import { ACTOR_VISUAL_SCALE } from '../../data/actorScale';
import type { RpgClassId } from '../../data/classes';
import { WEAPON_LIST } from '../../data/weapons';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../../entities/Enemy';
import { personLook } from '../figures/allyFigures';
import { ALLY_FIGURES, ECHO_FIGURES } from '../figures/allyRoster';
import { BRUN, STOREROOM } from '../figures/brunFigure';
import { POSE_TIMING, type FigurePose } from '../figures/figurePose';
import { heroFigure } from '../figures/heroFigure';
import type { HeroLook } from '../figures/heroGear';
import { LIA_FIGURE, PORTAVOZ, REPETIDOR_NAME, REPETIDOR_NOISE } from '../figures/nameFigures';
import { NOISE_FIGURES, STALKER_FIGURE } from '../figures/noiseRoster';
import { YHARA_FIGURE } from '../figures/yharaFigure';
import { facingAngle } from './bakedBody';
import { compactActorY, FOOT_RATIO } from './compactActor';
import { drawEnemyBody, enemyTopPx, liveVolume } from './enemyBodies';
import { drawFigure, FIGURE_CELL, figureTopPx, PART_CELL, type Figure, type FigureDraw } from './figureBodies';
import * as AMARRA_PROPS from '../figures/props/amarraProps';
import * as ARENA_PROPS from '../figures/props/arenaProps';
import * as CAMP_PROPS from '../figures/props/campProps';
import { COVERS } from '../figures/props/coverProps';
import { GATE } from '../figures/props/gateProps';
import { MAST } from '../figures/props/hubProps';
import { LAMPS } from '../figures/props/lampProps';
import { COVER_REMAINS, LITTER } from '../figures/props/litterProps';
import { MINER_FIGURE } from '../figures/minerFigure';
import { HAT_FIGURE, NERA_FIGURE, STAGE_THINGS } from '../figures/stageFigures';
import * as INTERLUDE_PROPS from '../figures/props/interludeProps';
import * as MACHINE_PROPS from '../figures/props/machineProps';
import type { PropLook } from '../figures/props/propKit';
import { TRAPS } from '../figures/props/trapProps';
import { WALL_DECOR } from '../figures/props/wallProps';
import * as YARD_PROPS from '../figures/props/yardProps';

const PAGE = { width: 400, height: 400 };
const SPARE = {
  canvas: { ...PAGE },
  drawImage: () => undefined,
  putImageData: () => undefined,
  createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
};
const COPIER = { createElement: () => ({ getContext: () => SPARE }) };

type Matrix = readonly [number, number, number, number, number, number];

/** Everything painted, as a box around the first group of the drawing. Corners count as if they were not rounded, and
 * a band that slips sideways as if the whole body did. */
function boundsOf(paint: (ctx: CanvasRenderingContext2D) => void, origin: 'group' | 'canvas' = 'group'): { left: number; top: number; right: number; bottom: number } {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const state = { m: [1, 0, 0, 1, 0, 0] as Matrix, lineWidth: 1, op: 'source-over' };
  const stack: (typeof state)[] = [];
  let path: [number, number][] = [];
  let slip = 0;
  let home: readonly [number, number] | null = origin === 'canvas' ? [0, 0] : null;
  const mul = (b: Matrix): void => {
    const a = state.m;
    state.m = [
      a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
    ];
  };
  const add = (...pts: number[]): void => {
    const [a, b, c, d, e, f] = state.m;
    for (let i = 0; i < pts.length; i += 2) path.push([a * pts[i] + c * pts[i + 1] + e, b * pts[i] + d * pts[i + 1] + f]);
  };
  let pen: readonly [number, number] = [0, 0];
  const move = (x: number, y: number): void => {
    add(x, y);
    pen = [x, y];
  };
  /** Points along a Bezier curve of any degree that starts at the pen. */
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
  const once = (add1: () => void): void => {
    const kept = path;
    path = [];
    add1();
    commit(false);
    path = kept;
  };
  const gradient = { addColorStop: () => undefined };
  const calls: Record<string, (...n: number[]) => unknown> = {
    save: () => void stack.push({ ...state }),
    restore: () => {
      Object.assign(state, stack.pop());
      if (stack.length === 0) Reflect.deleteProperty(globalThis, 'document');
    },
    translate: (x, y) => {
      mul([1, 0, 0, 1, x, y]);
      home ??= [state.m[4], state.m[5]];
    },
    scale: (x, y) => mul([x, 0, 0, y, 0, 0]),
    rotate: (r) => mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
    beginPath: () => void (path = []),
    moveTo: move, lineTo: move, arcTo: move, quadraticCurveTo: curve, bezierCurveTo: curve,
    arc: (x, y, r) => ellipse(x, y, r, r),
    ellipse, rect, roundRect: rect,
    fillRect: (x, y, w, h) => once(() => rect(x, y, w, h)),
    strokeRect: (x, y, w, h) => once(() => rect(x, y, w, h)),
    fill: () => commit(false),
    stroke: () => commit(true),
    setTransform: (...n) => void (state.m = n as unknown as Matrix),
    getTransform: () => ({ a: state.m[0], b: state.m[1], c: state.m[2], d: state.m[3], e: state.m[4], f: state.m[5] }),
    drawImage: (...n) => {
      if (n.length < 9) return;
      slip = Math.max(slip, Math.abs(n[5]));
    },
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => gradient, createRadialGradient: () => gradient,
  };
  paint(new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => (prop === 'globalAlpha' ? 1 : prop === 'canvas' ? PAGE : calls[String(prop)] ?? (() => undefined)),
    set: (_t, prop, value) => {
      // From here on it is the figure that paints: the slip copies the picture first, and that needs a canvas.
      if (prop === 'lineJoin') Object.defineProperty(globalThis, 'document', { configurable: true, value: COPIER });
      if (prop === 'lineWidth') state.lineWidth = Number(value);
      if (prop === 'globalCompositeOperation') state.op = String(value);
      return true;
    },
  }));
  return { ...box, left: box.left - slip, right: box.right + slip };
}

const close = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} is not ${b}`);

function place<K>(figure: Figure<K>, look: K, radius = figure.radius, facing = 0, pose: FigurePose = 'idle', clock = 0): FigureDraw<K> {
  return { figure, look, lookKey: '', actor: {}, state: { pose, clock }, facing, radius, x: 0, y: 0, scaleX: 1, scaleY: 1, flash: 0 };
}

/** A post from the floor to its height, with a part held in front. */
const POST: Figure<null> = {
  id: 'post', height: 60, radius: 15, pen: { rim: '#ffffff', ink: '#000000' }, glow: [],
  body: (pen) => {
    pen.ctx.fillRect(-10, -60, 20, 60);
  },
};
const HELD: Figure<null> = {
  ...POST,
  body: () => undefined,
  parts: [{ id: 'held', facings: 1, at: () => [20, -30], behind: () => false, paint: (pen) => pen.ctx.fillRect(-1, -1, 2, 2) }],
};

test('every actor that is not a boss shares one scale: 0.7 wide and 0.66 tall', () => {
  assert.deepEqual(ACTOR_VISUAL_SCALE, { width: 0.7, height: 0.66 });
});

test('a figure shrinks towards its feet, and its size and radius still multiply', () => {
  for (const [size, radius] of [[1, 15], [0.9, 15], [1, 24]] as const) {
    const box = boundsOf((ctx) => drawFigure(ctx, place({ ...POST, size }, null, radius)), 'canvas');
    const drawn = (radius / POST.radius) * size;
    close(box.bottom, radius * FOOT_RATIO, 'feet');
    close(box.bottom - box.top, 60 * drawn * 0.66, 'height');
    close(box.right - box.left, 20 * drawn * 0.7, 'width');
  }
  const prop = boundsOf((ctx) => drawFigure(ctx, place({ ...POST, kind: 'prop' }, null)), 'canvas');
  close(prop.bottom - prop.top, 60, 'a prop keeps its height');
});

test('parts, bars and plates follow the new height', () => {
  const held = boundsOf((ctx) => drawFigure(ctx, place(HELD, null)), 'canvas');
  close((held.left + held.right) / 2, 20 * 0.7, 'part across');
  close((held.top + held.bottom) / 2, 15 * FOOT_RATIO - 30 * 0.66, 'part up');
  const body = boundsOf((ctx) => drawFigure(ctx, place(POST, null, 24)), 'canvas');
  close(figureTopPx(POST, 24), -body.top, 'top of the head');
});

function enemyOf(archetype: EnemyArchetype, isBoss = false): EnemyEntity {
  const e = createEnemy(1, archetype, { x: 0, y: 0 }, 1, new SeededRng(1));
  e.isBoss = isBoss;
  return e;
}

/** Scales asked for before anything is painted. */
function drawLive(e: EnemyEntity): string[] {
  const scales: string[] = [];
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => (...args: number[]) => {
      if (prop === 'scale') scales.push(args.join());
      if (prop === 'measureText') return { width: 0 };
      return { addColorStop: () => undefined };
    },
    set: () => true,
  });
  drawEnemyBody(ctx, e, ENEMY_CONFIGS[e.archetype].color, 1, 0, { x: 0, y: 0, scaleX: 1, scaleY: 1, clock: 0 }, false);
  return scales;
}

test('live fallback bodies are compacted and untyped live bosses are left alone', () => {
  const shared = `${ACTOR_VISUAL_SCALE.width},${ACTOR_VISUAL_SCALE.height}`;
  const plain = enemyOf('boss', false);
  plain.bossArchetype = undefined;
  const boss = enemyOf('boss', true);
  boss.bossArchetype = undefined;
  assert.equal(drawLive(plain)[0], shared);
  assert.ok(!drawLive(boss).includes(shared));

  const foot = plain.radius * FOOT_RATIO;
  close(compactActorY(foot, foot), foot, 'the feet do not move');
  close(enemyTopPx(plain), -compactActorY(-plain.radius, foot), 'bar of a live body');
  assert.ok(enemyTopPx(plain) < plain.radius);
  assert.equal(enemyTopPx(boss), boss.radius);
  assert.ok(liveVolume(plain).halfWidth < boss.radius * 1.5);
  close(liveVolume(boss).halfWidth, boss.radius * 1.65, 'volume of a boss');
});

const HERO_LOOK: HeroLook = { appearance: PLAYER_SLOT_PRESETS[0], classId: 'iron_vanguard', weapon: 'sniper', dashing: false };

const CLASS_IDS: readonly RpgClassId[] = ['iron_vanguard', 'sigil_acolyte', 'abyss_stalker', 'plague_alchemist', 'chrono_warden'];

/** How much larger the radius of an elite is in `Enemy.ts`. */
const ELITE_RADIUS = 1.28;

/** Shows `visit` every picture that the atlas bakes for a figure. */
function check<K>(figure: Figure<K>, look: K, radius: number, visit: (id: string, cell: { width: number; height: number; originX: number; originY: number }, d: FigureDraw<K>) => void): void {
  for (const pose of Object.keys(POSE_TIMING) as FigurePose[]) {
    const { frames, loopSec } = POSE_TIMING[pose];
    for (let f = 0; f < frames; f++) {
      const clock = (f * (loopSec || 1)) / frames;
      for (const facing of [0, Math.PI, -Math.PI / 2]) {
        visit(`${figure.id} ${pose} ${f}`, figure.cell ?? FIGURE_CELL, place({ ...figure, parts: undefined }, look, radius, facing, pose, clock));
      }
      if (pose === 'fall') continue;
      for (const part of figure.parts ?? []) {
        for (let i = 0; i < part.facings; i++) {
          const alone = { ...figure, body: () => undefined, parts: [part] };
          const d = place(alone, look, radius, facingAngle(i, part.facings), pose, clock);
          visit(`${figure.id}/${part.id} ${pose} ${f} facing ${i}`, part.cell ?? PART_CELL, d);
        }
      }
    }
  }
}

test('no picture of any figure reaches the edge of its bake cell, so nothing is clipped', () => {
  let pictures = 0;
  const visit = <K>(id: string, cell: { width: number; height: number; originX: number; originY: number }, d: FigureDraw<K>): void => {
    // A part is baked around its own anchor, and its group is the second one of the stack.
    const box = boundsOf((ctx) => {
      if (!d.figure.parts) drawFigure(ctx, d);
      else drawPartAlone(ctx, d);
    });
    if (box.left === Infinity) return;
    pictures += 1;
    assert.ok(box.left > 1 - cell.originX && box.right < cell.width - cell.originX - 1, `${id} is ${box.left} to ${box.right} wide`);
    assert.ok(box.top > 1 - cell.originY && box.bottom < cell.height - cell.originY - 1, `${id} is ${box.top} to ${box.bottom} tall`);
  };
  const all = <K>(figure: Figure<K>, look: K, radius = figure.radius): void => check(figure, look, radius, visit);
  for (const { id: weapon } of WEAPON_LIST) all(heroFigure({ ...HERO_LOOK, weapon }), { ...HERO_LOOK, weapon });
  for (const classId of CLASS_IDS) all(heroFigure({ ...HERO_LOOK, classId }), { ...HERO_LOOK, classId });
  for (const home of [true, false]) all(BRUN, { home });
  for (const state of ['closed', 'lived', 'empty'] as const) all(STOREROOM, { state });
  all(ALLY_FIGURES.ilsa, personLook('ilsa', false));
  all(ALLY_FIGURES.teo, personLook('teo', false));
  all(ECHO_FIGURES.ilsa, personLook('ilsa', true));
  all(ECHO_FIGURES.teo, personLook('teo', true));
  for (const [kneeling, armed] of [[false, false], [false, true], [true, false]] as const) all(YHARA_FIGURE, { kneeling, armed });
  all(LIA_FIGURE, null);
  all(REPETIDOR_NAME, { name: 'lia_estevez' });
  all(REPETIDOR_NOISE, { name: null });
  for (const mode of ['open', 'slip', 'lure'] as const) all(PORTAVOZ, { mode });
  for (const size of [1, ELITE_RADIUS]) {
    all(STALKER_FIGURE, { faded: false }, STALKER_FIGURE.radius * size);
    for (const figure of Object.values(NOISE_FIGURES)) all(figure, null, figure.radius * size);
  }
  // The objects of the maps. Each file exports only figures.
  for (const file of [CAMP_PROPS, MACHINE_PROPS]) {
    for (const figure of Object.values(file) as Figure<PropLook>[]) for (const used of [false, true]) all(figure, { used });
  }
  for (const thrown of [false, true]) all(MACHINE_PROPS.LEVER, { thrown });
  for (const variant of [0, 1, 2, 3]) all(MINER_FIGURE, { variant });
  for (const on of [false, true]) {
    all(INTERLUDE_PROPS.NAMELESS_STONE, { named: on });
    all(INTERLUDE_PROPS.SHIRT_LINE, { used: on });
    all(INTERLUDE_PROPS.WINCH, { used: on });
    all(INTERLUDE_PROPS.LISTENER, { filled: on });
    all(INTERLUDE_PROPS.SLUICE, { shut: on, dents: on ? 3 : 0 });
    for (const state of ['cold', 'embers', 'burning'] as const) all(INTERLUDE_PROPS.PYRE, { state, covered: on });
  }
  for (const figure of [...Object.values(STAGE_THINGS), HAT_FIGURE, NERA_FIGURE]) for (const step of [0, 1, 2, 3, 4]) for (const variant of [0, 1, 2]) all(figure, { step, variant, used: step < 2 });
  all(INTERLUDE_PROPS.MUSIC_STAND, null);
  for (const side of ['n', 's', 'w', 'e'] as const) for (const shut of [false, true]) all(GATE, { side, shut });
  const { COVER_STACK, ...yard } = YARD_PROPS;
  for (const figure of Object.values(yard)) all(figure, null);
  for (const variant of [0, 1, 2]) for (const cracked of [false, true]) all(COVER_STACK, { variant, cracked });
  for (const place of Object.keys(COVERS) as (keyof typeof COVERS)[]) {
    for (const variant of [0, 1, 2]) for (const cracked of [false, true]) all(COVERS[place], { variant, cracked });
    for (const lamp of Object.values(LAMPS[place])) all(lamp, { used: false });
    all(ARENA_PROPS.SUPPORT_REMAINS, { place });
    for (const on of [false, true]) {
      all(ARENA_PROPS.SUPPORT, { place, worn: on ? 2 : 0 });
      all(ARENA_PROPS.CHARGE, { place, ready: on });
      all(ARENA_PROPS.BARRICADE, { place, wide: on });
    }
  }
  for (const heading of ['n', 's', 'w', 'e'] as const) for (const ready of [false, true]) all(ARENA_PROPS.CONDUIT, { heading, ready });
  for (const figure of [...Object.values(LITTER), ...Object.values(COVER_REMAINS), ...Object.values(WALL_DECOR)]) all(figure, null);
  for (const figure of Object.values(TRAPS)) for (const phase of ['rest', 'warn', 'live'] as const) all(figure, { phase });
  // Amarra
  all(MAST, { used: false });
  all(AMARRA_PROPS.NOTICE_BOARD, { taken: 4, due: true });
  all(AMARRA_PROPS.NAME_WALL, { slots: 'rk-rk-rk' });
  for (const figure of [AMARRA_PROPS.CHART_TABLE, AMARRA_PROPS.LOCKERS, AMARRA_PROPS.TROPHY]) all(figure, null);
  for (const mode of ['normal', 'armored', 'boss'] as const) all(AMARRA_PROPS.DUMMY, { mode });
  for (const warm of [false, true]) all(AMARRA_PROPS.COT, { warm });
  for (const washing of ['fresh', 'left'] as const) all(AMARRA_PROPS.SHIP_HOUSE, { lit: true, washing });
  assert.ok(pictures > 1000, `${pictures} pictures`);
  assert.equal(BRUN.kind, 'friendly');
  assert.equal(STOREROOM.kind, 'prop');
});

/** Skips the empty body, so the first group is the one of the part. */
function drawPartAlone<K>(ctx: CanvasRenderingContext2D, d: FigureDraw<K>): void {
  const part = d.figure.parts?.[0];
  if (!part) return;
  drawFigure(ctx, { ...d, figure: { ...d.figure, parts: [{ ...part, behind: () => true }] } });
}
