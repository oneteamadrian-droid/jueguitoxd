import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCityHubState, setCityHubState } from '../../core/hub/cityHubState';
import { createDefaultNarrativeMemory } from '../../core/narrative/narrativeMemory';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ACT1_LAMP_AMBER_HEX, isDangerHue, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { EventBus } from '../../engine/EventBus';
import {
  deriveAmarraVisualPropsFromMemory,
  drawAmarraLivingProps,
  type AmarraVisualProps,
} from '../depth/amarraPropsLayer';
import { drawCityHubWorld25D } from '../depth/cityHubDepth25D';
import { drawHubResidentFigure, HUB_RESIDENT_IDS, isHubResidentId } from './hubResidents';

interface RecordedDraw {
  readonly ops: string[];
  readonly fills: string[];
  readonly rectCount: number;
  readonly texts: string[];
}

function record2D(paint: (ctx: CanvasRenderingContext2D) => void): RecordedDraw {
  const ops: string[] = [];
  const fills: string[] = [];
  const texts: string[] = [];
  let fill = '';
  let rectCount = 0;
  const gradient = { addColorStop: (_at: number, color: string) => void fills.push(color) };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, prop) => {
      if (prop === 'measureText') return () => ({ width: 42 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (prop === 'createPattern') return () => null;
      if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return (...args: unknown[]) => {
        for (const arg of args) {
          if (typeof arg === 'number') assert.ok(Number.isFinite(arg), `non-finite arg in ${String(prop)}`);
        }
        if (prop === 'fill') fills.push(fill);
        if (prop === 'fillRect') {
          rectCount += 1;
          fills.push(fill);
        }
        if (prop === 'fillText' && typeof args[0] === 'string') texts.push(args[0]);
        if (
          prop === 'fillRect' ||
          prop === 'strokeRect' ||
          prop === 'arc' ||
          prop === 'ellipse' ||
          prop === 'arcTo' ||
          prop === 'quadraticCurveTo' ||
          prop === 'rotate' ||
          prop === 'translate'
        ) {
          ops.push(`${String(prop)}(${args.map((v) => (typeof v === 'number' ? v.toFixed(1) : '')).join(',')})`);
        }
      };
    },
    set: (_target, prop, value) => {
      if (prop === 'fillStyle' && typeof value === 'string') fill = value;
      return true;
    },
  });
  paint(ctx);
  return { ops, fills, rectCount, texts };
}

test('every resident in HUB_RESIDENT_IDS paints cleanly on a mock 2D context without threat hues', () => {
  assert.equal(HUB_RESIDENT_IDS.length, 12);
  for (const id of HUB_RESIDENT_IDS) {
    assert.equal(isHubResidentId(id), true);
    const quiet = record2D((ctx) => drawHubResidentFigure(ctx, id, 320, 240, 0.75, { facing: 0, near: false }));
    const nearLeft = record2D((ctx) =>
      drawHubResidentFigure(ctx, id, 320, 240, 1.15, { facing: Math.PI, near: true, label: id }),
    );
    assert.ok(quiet.ops.length > 20, `${id} should emit grounded painted geometry`);
    assert.ok(nearLeft.ops.length > quiet.ops.length, `${id} near state should add grounded proximity ring`);
    assert.ok(nearLeft.texts.includes(id), `${id} should emit requested caption`);
    for (const color of quiet.fills) {
      if (!/^#[0-9a-f]{6}$/i.test(color)) continue;
      assert.notEqual(color.toLowerCase(), PLAYER_THREAT_HEX.toLowerCase(), `${id} must not use threat hex`);
      assert.equal(isDangerHue(color), false, `${id} fill ${color} must stay outside danger hue`);
    }
  }
});

test('zero hardcoded hex colors in hubResidents.ts and amarraPropsLayer.ts, and zero emoji medallions in cityHubDepth25D.ts', () => {
  const hexRegex = /#[0-9a-f]{3,8}\b/i;
  const residentsSrc = readFileSync('src/renderer/figures/hubResidents.ts', 'utf8');
  const propsSrc = readFileSync('src/renderer/depth/amarraPropsLayer.ts', 'utf8');
  const hubSrc = readFileSync('src/renderer/depth/cityHubDepth25D.ts', 'utf8');

  assert.equal(hexRegex.test(residentsSrc), false, 'hubResidents.ts must contain zero hardcoded hex colors');
  assert.equal(hexRegex.test(propsSrc), false, 'amarraPropsLayer.ts must contain zero hardcoded hex colors');
  assert.equal(hubSrc.includes('npc.glyph'), false, 'cityHubDepth25D.ts must contain zero emoji-medallion rendering (npc.glyph)');
  assert.equal(hubSrc.includes('drawHubResidentFigure'), true, 'cityHubDepth25D.ts must draw Hub NPCs via drawHubResidentFigure');
  assert.equal(hubSrc.includes('drawAmarraLivingProps'), true, 'cityHubDepth25D.ts must call drawAmarraLivingProps');
});

test('amarraPropsLayer draws 6 vs 7 beds deterministically, including Bed 7 ally tag glint and all living states', () => {
  const base6: AmarraVisualProps = {
    postCentinela: false,
    bedCount: 6,
    bed7HasAllyTag: false,
    brunState: 'absent',
    quarterState: 'default',
    reyesNotebookVisible: false,
    kidsHelmetJoyActive: false,
    ilsaSquareState: 'absent',
  };
  const bed6A = record2D((ctx) => drawAmarraLivingProps(ctx, base6, 1.25));
  const bed6B = record2D((ctx) => drawAmarraLivingProps(ctx, base6, 1.25));
  assert.deepEqual(bed6A.ops, bed6B.ops, '6-bed render must be strictly deterministic');

  const bed7Plain = record2D((ctx) => drawAmarraLivingProps(ctx, { ...base6, bedCount: 7, bed7HasAllyTag: false }, 1.25));
  const bed7Tagged = record2D((ctx) =>
    drawAmarraLivingProps(ctx, { ...base6, bedCount: 7, bed7HasAllyTag: true, bed7SacrificedAllyId: 'ilsa' }, 1.25),
  );
  // Each hospital cot draws 6 fillRects (frame, 2 posts, mattress, pillow, blanket); Bed 7 adds those + warm indent
  assert.equal(bed7Plain.rectCount - bed6A.rectCount, 6, 'Bed 7 must add exactly one complete hospital cot');
  assert.ok(bed7Tagged.rectCount > bed7Plain.rectCount, 'Bed 7 ally dog tag must add metallic tag & glint rects');
  assert.ok(bed7Plain.fills.includes(ACT1_LAMP_AMBER_HEX), 'Bed 7 warm indent must emit subtle warm tint');

  const desk = record2D((ctx) => drawAmarraLivingProps(ctx, { ...base6, brunState: 'desk' }, 1.25));
  const crate = record2D((ctx) => drawAmarraLivingProps(ctx, { ...base6, brunState: 'sealed_crate' }, 1.25));
  assert.ok(desk.rectCount > bed6A.rectCount && crate.rectCount > bed6A.rectCount);
  assert.notDeepEqual(desk.ops, crate.ops, 'Brun desk and sealed crate must render distinct silhouettes');

  const lit = record2D((ctx) => drawAmarraLivingProps(ctx, { ...base6, quarterState: 'lit_laundry' }, 1.0));
  const untouchedA = record2D((ctx) => drawAmarraLivingProps(ctx, { ...base6, quarterState: 'untouched_laundry' }, 1.0));
  const untouchedB = record2D((ctx) => drawAmarraLivingProps(ctx, { ...base6, quarterState: 'untouched_laundry' }, 2.3));
  assert.ok(lit.fills.includes(ACT1_LAMP_AMBER_HEX), 'lit_laundry must illuminate warm roof windows');
  assert.equal(untouchedA.fills.includes(ACT1_LAMP_AMBER_HEX), false, 'untouched_laundry must keep roofs dim');
  assert.notDeepEqual(lit.ops, untouchedA.ops);
  assert.equal(untouchedA.rectCount, untouchedB.rectCount);

  const fullLiving = record2D((ctx) =>
    drawAmarraLivingProps(
      ctx,
      {
        postCentinela: true,
        bellShouldRingNow: true,
        bellSwayTimer: 0.8,
        bedCount: 7,
        bed7HasAllyTag: true,
        bed7SacrificedAllyId: 'teo',
        quarterState: 'lit_laundry',
        brunState: 'desk',
        ilsaSquareState: 'postman_letter',
        candelaGreets: true,
        reyesNotebookVisible: true,
        kidsHelmetJoyActive: true,
        ilsaCheats: true,
        playerX: 675,
        playerY: 590,
      },
      1.8,
    ),
  );
  assert.ok(fullLiving.ops.length > bed6A.ops.length + 100);
});

test('deriveAmarraVisualPropsFromMemory and full drawCityHubWorld25D run cleanly headless', () => {
  const mem = {
    ...createDefaultNarrativeMemory(),
    facts: ['act1.boss.defeated', 'act1.gate.sacrificed', 'act1.brun.saved', 'act1.reyes.fallen'],
    act1GateSacrificedAllyId: 'ilsa' as const,
  };
  const derived = deriveAmarraVisualPropsFromMemory(mem, { x: 660, y: 445 });
  assert.equal(derived.bedCount, 7);
  assert.equal(derived.bed7HasAllyTag, true);
  assert.equal(derived.brunState, 'desk');
  assert.equal(derived.quarterState, 'lit_laundry');
  assert.equal(derived.reyesNotebookVisible, true);
  assert.equal(derived.ilsaSquareState, 'mila_asking');

  const world = new World(new EventBus<GameEvents>(3), 'AMARRA-LIVING-HUB');
  setCityHubState(world, createCityHubState(world.rpgProfile));
  const hubDraw = record2D((ctx) => drawCityHubWorld25D(ctx, world, 1, 1.5, derived));
  assert.ok(hubDraw.ops.length > 200);
  // Ensure none of the legacy emoji glyphs from hubNpcs.ts are rendered as NPC medallions
  for (const emoji of ['⚒', '📜', '🧭', '🛡']) {
    assert.equal(hubDraw.texts.includes(emoji), false, `NPC emoji medallion ${emoji} must not be drawn`);
  }
});
