import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioEngine } from '../../engine/AudioEngine';
import { EventBus } from '../../engine/EventBus';
import type { PlaceSound } from '../../engine/audio/sfxPlaces';
import { enterCityHubInWorld } from '../hub/cityHubSimulation';
import { getCityHubState } from '../hub/cityHubState';
import { startScene } from '../narrative/sceneDirector';
import type { StoryFactId } from '../narrative/storyFacts';
import { createEmptyRpgProfile } from '../rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from '../rpg/rpgPersistence';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../save/worldSaveStore';
import type { GameEvents } from '../types';
import { World } from '../World';
import { BASTION_REGION_ID } from '../../systems/frontStateSystem';
import { enterWorldRegion, getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { planRoomLife } from '../../renderer/layers/roomLifeLayer';
import {
  AMARRA_PLACE_EMITTERS,
  PLACE_FULL_VOLUME_PX,
  placeDistanceGain,
  stepPlaceSounds,
  type PlaceAudioTarget,
} from './controllerPlaceSounds';

interface RecordedPlaceCall {
  readonly sound: PlaceSound;
  readonly worldX: number;
  readonly gain: number;
  readonly seed: number | undefined;
  readonly atSec: number;
}

function withFreshMemory(fn: () => void, facts: readonly StoryFactId[] = []): void {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100));
  updateNarrativeMemory({ facts: [...facts] });
  try {
    fn();
  } finally {
    resetWorldSaveV2CacheForTest(null);
    resetRpgProfileCacheForTest(createEmptyRpgProfile());
  }
}

function makeHubWorld(seed = 'AMARRA-PLACES'): World {
  const world = new World(new EventBus<GameEvents>(2), seed);
  enterCityHubInWorld(world, seed);
  return world;
}

function makeRecorder(): { audio: PlaceAudioTarget; calls: RecordedPlaceCall[]; setNow: (t: number) => void } {
  const calls: RecordedPlaceCall[] = [];
  let now = 0;
  return {
    calls,
    setNow(t: number) { now = t; },
    audio: {
      playPlace(sound, worldX, gain = 1, seed) {
        calls.push({ sound, worldX, gain, seed, atSec: now });
      },
    },
  };
}

test('distance falloff is full under 90 px, monotonically decreasing, and zero at reach', () => {
  assert.equal(placeDistanceGain(0, 480), 1);
  assert.equal(placeDistanceGain(PLACE_FULL_VOLUME_PX, 480), 1);
  assert.equal(placeDistanceGain(480, 480), 0);
  assert.equal(placeDistanceGain(620, 480), 0);

  const near = placeDistanceGain(160, 480);
  const mid = placeDistanceGain(280, 480);
  const far = placeDistanceGain(400, 480);
  assert.ok(near < 1 && near > mid && mid > far && far > 0);

  for (const em of AMARRA_PLACE_EMITTERS) {
    assert.ok(em.reach >= 320 && em.reach <= 620, `${em.sound} reach ${em.reach} must be in [320, 620]`);
  }
});

test('Amarra emitters respect distance falloff, doused forge, tier-0 rain, and the 2-per-second cap', () => {
  withFreshMemory(() => {
    const world = makeHubWorld('CAP-TEST');
    const hub = getCityHubState(world)!;
    hub.evolutionTier = 0;
    // Place local player next to the forge so hammer, bellows, rigging, radio and rain are in reach.
    const me = world.getLocalPlayer();
    me.x = 280;
    me.y = 365;

    const rec = makeRecorder();
    let t = 0;
    for (let step = 0; step < 3000; step++) {
      t += 0.05;
      rec.setNow(t);
      stepPlaceSounds(world, rec.audio, 0.05, true, false);
    }

    assert.ok(rec.calls.length >= 10, `expected hub place sounds, got ${rec.calls.length}`);
    assert.ok(rec.calls.some((c) => c.sound === 'hammer'), 'forge hammer should sound when not doused');
    assert.ok(rec.calls.some((c) => c.sound === 'rain_on_hull'), 'rain should sound at evolutionTier 0');

    // Verify sliding 1-second cap: never more than 2 sounds in any [t, t + 1) window.
    for (let i = 0; i < rec.calls.length; i++) {
      let inWindow = 0;
      for (let j = i; j < rec.calls.length; j++) {
        if (rec.calls[j].atSec - rec.calls[i].atSec < 0.9999) inWindow++;
        else break;
      }
      assert.ok(inWindow <= 2, `found ${inWindow} place sounds within 1 s around t=${rec.calls[i].atSec.toFixed(2)}`);
    }

    // Distant infirmary cough/broom (> 850 px away) must not sound from the forge.
    assert.equal(rec.calls.some((c) => c.sound === 'cough' || c.sound === 'broom'), false);
  });

  // Doused furnace silences hammer & bellows; evolutionTier > 0 silences rain.
  withFreshMemory(() => {
    const world = makeHubWorld('DOUSED-DRY');
    const hub = getCityHubState(world)!;
    hub.evolutionTier = 2;
    const me = world.getLocalPlayer();
    me.x = 265;
    me.y = 365;

    const rec = makeRecorder();
    for (let i = 0; i < 2000; i++) stepPlaceSounds(world, rec.audio, 0.05, true, false);
    assert.equal(rec.calls.some((c) => c.sound === 'hammer' || c.sound === 'bellows'), false);
    assert.equal(rec.calls.some((c) => c.sound === 'rain_on_hull'), false);
  }, ['act2.forge.doused']);
});

test('while the visitor is abroad, only hull and rigging sound in Amarra', () => {
  withFreshMemory(() => {
    const world = makeHubWorld('VISITOR-SILENCE');
    const hub = getCityHubState(world)!;
    hub.evolutionTier = 0;
    hub.visitor = { phase: 'walking', x: 900, y: 240, timer: 1, leg: 1, hp: 190, hitFlash: 0 };
    // Stand in the upper plaza within reach of forge, radio, masts, north wall hull and rain.
    const me = world.getLocalPlayer();
    me.x = 560;
    me.y = 280;

    const rec = makeRecorder();
    for (let i = 0; i < 4000; i++) stepPlaceSounds(world, rec.audio, 0.05, true, false);

    assert.ok(rec.calls.length > 0, 'hull/rigging should still sound while visitor walks');
    for (const c of rec.calls) {
      assert.ok(
        c.sound === 'hull' || c.sound === 'rigging',
        `unexpected "${c.sound}" while visitor is abroad`,
      );
    }
    assert.ok(rec.calls.some((c) => c.sound === 'hull'), 'hull groan should still sound');
    assert.ok(rec.calls.some((c) => c.sound === 'rigging'), 'mast rigging should still sound');
  });
});

test('blocking scene skips all place sounds in Amarra and rooms', () => {
  withFreshMemory(() => {
    const world = makeHubWorld('SCENE-SKIP');
    const started = startScene(world, 'maras_table_opening', {
      playBreath: () => undefined,
      playVoice: () => undefined,
      playKnock: () => undefined,
    });
    assert.equal(started, true);
    const rec = makeRecorder();
    for (let i = 0; i < 1200; i++) stepPlaceSounds(world, rec.audio, 0.05, true, false);
    assert.equal(rec.calls.length, 0);
  });
});

test('rooms play rat, crow (wings + at most 1 call), moth, drip and dust, even in silent-music rooms', () => {
  withFreshMemory(() => {
    // 1. Wet indoor room (`bastion_s2_conducto_aceite`, face: ironwall): rats, drips, dust and moths.
    const world = new World(new EventBus<GameEvents>(2), 'ROOM-WET');
    enterWorldRegion(world, BASTION_REGION_ID, 'bastion_s2_conducto_aceite');
    const ctx = getActiveWorldRegion(world)!;
    const planned = planRoomLife(ctx.sector);
    assert.ok(planned.animals.length > 0 && planned.animals[0].kind === 'rat');
    assert.ok(planned.drips.length > 0);
    assert.ok(planned.dust.length > 0);

    const rec = makeRecorder();
    const me = world.getLocalPlayer();
    // Stand next to the first rat to startle it.
    me.x = planned.animals[0].x + 20;
    me.y = planned.animals[0].y;
    stepPlaceSounds(world, rec.audio, 0.05, false, true);
    assert.ok(rec.calls.some((c) => c.sound === 'rat'), 'rat should sound when it starts to run');

    // Move next to the first drip and step until a drop lands and ceiling dust falls.
    me.x = planned.drips[0].x;
    me.y = planned.drips[0].y;
    for (let i = 0; i < 800; i++) stepPlaceSounds(world, rec.audio, 0.05, false, true);
    assert.ok(rec.calls.some((c) => c.sound === 'drip'), 'drip should sound when a drop lands');
    assert.ok(rec.calls.some((c) => c.sound === 'dust'), 'dust should sound when ceiling dust falls');

    // Move under a lamp (< 120 px) so moths tick against glass.
    if (ctx.sector.lights.length > 0) {
      me.x = ctx.sector.lights[0].x + 30;
      me.y = ctx.sector.lights[0].y;
      for (let i = 0; i < 200; i++) stepPlaceSounds(world, rec.audio, 0.05, false, true);
      assert.ok(rec.calls.some((c) => c.sound === 'moth'), 'moth should sound under 120 px from a lamp');
    }

    // 2. Open-air room (`bastion_s1_trinchera_norte`, face: corrugated): crows take off on shot, at most 1 call.
    const crowWorld = new World(new EventBus<GameEvents>(2), 'ROOM-CROWS');
    enterWorldRegion(crowWorld, BASTION_REGION_ID, 'bastion_s1_trinchera_norte');
    const crowCtx = getActiveWorldRegion(crowWorld)!;
    const crowPlan = planRoomLife(crowCtx.sector);
    assert.ok(crowPlan.animals.length > 0 && crowPlan.animals[0].kind === 'crow');
    const crowRec = makeRecorder();
    const p = crowWorld.getLocalPlayer();
    p.x = crowPlan.animals[0].x + 40;
    p.y = crowPlan.animals[0].y;
    // Startle all crows with an active projectile.
    const proj = crowWorld.projectiles.acquire();
    assert.ok(proj !== null);
    for (let i = 0; i < 40; i++) stepPlaceSounds(crowWorld, crowRec.audio, 0.05, false, true);
    assert.ok(crowRec.calls.some((c) => c.sound === 'crow_wings'), 'crows should sound wings on takeoff');
    assert.ok(
      crowRec.calls.filter((c) => c.sound === 'crow_call').length <= 1,
      'crow_call must sound at most once',
    );
  });

  // 3. Silent-music room (Act 1 antesala hush): place sounds still play.
  withFreshMemory(() => {
    const world = new World(new EventBus<GameEvents>(2), 'SILENT-ROOM');
    enterWorldRegion(world, BASTION_REGION_ID, 'bastion_b4_antesala_monolito');
    const ctx = getActiveWorldRegion(world)!;
    const planned = planRoomLife(ctx.sector);
    const rec = makeRecorder();
    const me = world.getLocalPlayer();
    if (planned.animals.length > 0) {
      me.x = planned.animals[0].x + 15;
      me.y = planned.animals[0].y;
    } else if (planned.dust.length > 0) {
      me.x = planned.dust[0].x;
      me.y = planned.dust[0].y;
    }
    for (let i = 0; i < 800; i++) stepPlaceSounds(world, rec.audio, 0.05, false, true);
    assert.ok(rec.calls.length > 0, 'place sounds must still sound in silent-music rooms');
    assert.ok(getNarrativeMemory().facts.length >= 0);
  });
});

test('headless AudioEngine without AudioContext never throws across hub and room steps', () => {
  withFreshMemory(() => {
    const engine = new AudioEngine();
    const world = makeHubWorld('HEADLESS-ENGINE');
    assert.doesNotThrow(() => {
      for (let i = 0; i < 400; i++) stepPlaceSounds(world, engine, 0.05, true, false);
    });
    enterWorldRegion(world, BASTION_REGION_ID, 'bastion_s2_conducto_aceite');
    assert.doesNotThrow(() => {
      for (let i = 0; i < 400; i++) stepPlaceSounds(world, engine, 0.05, false, true);
    });
  });
});
