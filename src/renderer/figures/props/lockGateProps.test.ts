import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  buildHudCityHubSnapshot,
  CITY_HUB_STATION_MAP,
  createCityHubState,
  setCityHubState,
} from '../../../core/hub/cityHubState';
import { createEmptyRpgProfile } from '../../../core/rpg/rpgCharacter';
import type { GameEvents } from '../../../core/types';
import { World } from '../../../core/World';
import { CAMPAIGN_ACTS } from '../../../data/campaignActs';
import { ACT1_LAMP_AMBER_HEX, getPalette, PROP_GLOW_HEX } from '../../../data/visualPalette';
import { EventBus } from '../../../engine/EventBus';
import { drawHubStation25D, drawHubStationHalo, stepLockGateOpen } from '../../depth/cityHubStations25D';
import { hubLightsFor } from '../../depth/hubFurnaceLight';
import { Pen } from '../figureKit';
import { motionOf } from '../figurePose';
import {
  LOCK_GATE,
  LOCK_GATE_FAR_PX,
  LOCK_GATE_NEAR_PX,
  LOCK_GATE_OPEN_STEPS,
  lockGateTargetOpen,
  quantiseLockGateStep,
} from './lockGateProps';

function makeMockCtx(texts: string[], strokes: { count: number }): CanvasRenderingContext2D {
  const grad = { addColorStop: () => undefined };
  return new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => {
      if (prop === 'measureText') return () => ({ width: 32 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => grad;
      if (prop === 'createPattern') return () => null;
      if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return (...args: unknown[]) => {
        for (const a of args) {
          if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite arg in ${String(prop)}`);
        }
        if (prop === 'fillText' && typeof args[0] === 'string') texts.push(args[0]);
        if (prop === 'stroke') strokes.count += 1;
      };
    },
    set: () => true,
  });
}

test('lock gate target smoothstep, 0.6 s transition and 8-step quantisation', () => {
  assert.equal(lockGateTargetOpen(LOCK_GATE_FAR_PX), 0);
  assert.equal(lockGateTargetOpen(240), 0);
  assert.equal(lockGateTargetOpen(LOCK_GATE_NEAR_PX), 1);
  assert.equal(lockGateTargetOpen(50), 1);
  const mid = lockGateTargetOpen(155);
  assert.ok(Math.abs(mid - 0.5) < 1e-6);
  assert.ok(lockGateTargetOpen(140) > mid && mid > lockGateTargetOpen(170));

  const steps = new Set<number>();
  for (let i = 0; i <= 100; i++) steps.add(quantiseLockGateStep(i / 100));
  assert.equal(steps.size, LOCK_GATE_OPEN_STEPS);
  assert.equal(quantiseLockGateStep(0), 0);
  assert.equal(quantiseLockGateStep(1), LOCK_GATE_OPEN_STEPS - 1);

  const hub = createCityHubState(createEmptyRpgProfile());
  // Start far away, then move inside 120 px and step over 0.6 s
  assert.equal(stepLockGateOpen(hub, 300, 1.0, false), 0);
  const halfway = stepLockGateOpen(hub, 100, 1.3, false);
  assert.ok(halfway > 0.45 && halfway < 0.55, `expected ~0.5 after 0.3s, got ${halfway}`);
  const full = stepLockGateOpen(hub, 100, 1.65, false);
  assert.equal(full, 1);
  // Walk away: closes smoothly over 0.6 s
  const closing = stepLockGateOpen(hub, 300, 1.95, false);
  assert.ok(closing > 0.45 && closing < 0.55, `expected ~0.5 while closing, got ${closing}`);
  assert.equal(stepLockGateOpen(hub, 300, 2.3, false), 0);
  // Reduced motion snaps immediately
  assert.equal(stepLockGateOpen(hub, 100, 2.35, true), 1);
});

test('LOCK_GATE prop paints cleanly across all 8 steps and all 5 act base skies', () => {
  const m = motionOf('idle', 0);
  for (const act of CAMPAIGN_ACTS) {
    const skyHex = getPalette(act.biomeId).world;
    for (let step = 0; step < LOCK_GATE_OPEN_STEPS; step++) {
      const texts: string[] = [];
      const strokes = { count: 0 };
      const ctx = makeMockCtx(texts, strokes);
      const pen = new Pen(ctx, LOCK_GATE.pen);
      pen.figure(() => LOCK_GATE.body(pen, m, { open: step / (LOCK_GATE_OPEN_STEPS - 1), skyHex }, false));
      assert.ok(strokes.count > 10);
      assert.equal(texts.length, 0);
    }
  }
});

test('expedition_portal station metadata, amber first light, brine rekindle and snapshot hint', () => {
  const portal = CITY_HUB_STATION_MAP.expedition_portal;
  assert.equal(portal.name, 'La esclusa');
  assert.equal(portal.shortLabel, 'ESCLUSA');
  assert.equal(portal.actionHint, 'Salir a la guerra');

  const world = new World(new EventBus<GameEvents>(3), 'LOCK-META');
  const hub = setCityHubState(world, createCityHubState(world.rpgProfile));
  assert.equal(hub.lights[0].color, ACT1_LAMP_AMBER_HEX);
  assert.ok(hub.lights[0].radius < 200);
  assert.equal(hubLightsFor(hub, 'rekindled')[0].color, PROP_GLOW_HEX.brine);

  hub.nearStationBySlot[0] = 'expedition_portal';
  const snap = buildHudCityHubSnapshot(world);
  assert.equal(snap?.nearStation?.name, 'La esclusa');
  assert.equal(snap?.nearStation?.actionHint, 'Salir hacia el Acto I: Bastión Quebrado');
});

test('no fixed station signs, no Act plate, no trophy labels, and dummy numbers only while dps > 0', () => {
  const st = CITY_HUB_STATION_MAP.expedition_portal;
  const farTexts: string[] = [];
  const farStrokes = { count: 0 };
  drawHubStationHalo(makeMockCtx(farTexts, farStrokes), st, PROP_GLOW_HEX.flame, false, 1.0);
  assert.equal(farStrokes.count, 0);
  assert.equal(farTexts.length, 0);

  const nearTexts: string[] = [];
  const nearStrokes = { count: 0 };
  drawHubStationHalo(makeMockCtx(nearTexts, nearStrokes), st, PROP_GLOW_HEX.flame, true, 1.0);
  assert.equal(nearStrokes.count, 1);
  assert.equal(nearTexts.length, 0);

  const hub = createCityHubState(createEmptyRpgProfile());
  hub.dummy.mode = 'boss';
  hub.dummy.peakHit = 120;
  hub.dummy.dps = 0;

  const idleTexts: string[] = [];
  const idleCtx = makeMockCtx(idleTexts, { count: 0 });
  for (const station of hub.stations) {
    drawHubStation25D(idleCtx, hub, station, station.id === 'expedition_portal', 2, 1, 1.5, { x: st.x, y: st.y + 80 });
  }
  assert.equal(idleTexts.length, 0, `expected zero station/Act/idle-dummy text, got ${idleTexts.join(', ')}`);

  hub.dummy.dps = 85;
  const hitTexts: string[] = [];
  drawHubStation25D(
    makeMockCtx(hitTexts, { count: 0 }),
    hub,
    CITY_HUB_STATION_MAP.training_dummy,
    false,
    0,
    0,
    1.6,
    null,
  );
  assert.equal(hitTexts.some((t) => t.includes('DPS 85')), true, 'must draw dummy numbers while dps > 0');

  const depthSrc = readFileSync('src/renderer/depth/cityHubDepth25D.ts', 'utf8');
  assert.equal(depthSrc.includes('drawAmarraGrade'), true);
  assert.equal(depthSrc.includes('drawAmarraWeather'), true);
  assert.equal(depthSrc.includes('def.glyph'), false);
  assert.equal(depthSrc.includes('trophy.replace'), false);
  assert.equal(depthSrc.includes('act.accentColor'), false);
});
