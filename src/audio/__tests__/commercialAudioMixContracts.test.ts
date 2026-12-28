import assert from 'node:assert/strict';
import test from 'node:test';
import { AdaptiveMusicLayers, resolveAdaptiveMusicTier } from '../adaptiveMusicLayers';
import {
  AMBIENCE_PROFILE_IDS,
  renderAmbienceTextureChannel,
  resolveAmbienceProfile,
} from '../ambienceProfiles';
import {
  CommercialAudioMixBus,
  resolveImpactDuckEnvelope,
  setLowHpMixTension,
  triggerImpactDuck,
} from '../audioMixBus';
import { BiomeAmbienceEngine } from '../biomeAmbienceEngine';
import {
  computeStereoPan,
  drainFoleyCues,
  enqueueFoleyCue,
  FoleyRateLimiter,
} from '../combatFoleyAndSpatial';
import { AudioEngine } from '../../engine/AudioEngine';
import type { AudioBusContext } from '../../engine/audio/audioUtils';
import { computeTargetMusicGain } from '../../engine/audio/musicProfiles';
import { RADIO_VOICE_PROFILES } from '../../engine/audio/radioVoiceProfiles';
import { RADIO_SPEAKER_IDS } from '../../data/radioCommsCatalog';

test('computeStereoPan clamps to [-0.85, 0.85] and handles zero/NaN viewports', () => {
  assert.equal(computeStereoPan(1000, 0, 100), 0.85);
  assert.equal(computeStereoPan(-1000, 0, 100), -0.85);
  assert.equal(computeStereoPan(0, 0, 100), 0);
  assert.equal(computeStereoPan(25, 0, 100), 0.5);
  assert.equal(computeStereoPan(5, 0, 0), 0);
  assert.equal(computeStereoPan(Number.NaN, 0, 100), 0);
  assert.equal(computeStereoPan(5, 0, Number.NaN), 0);
});

test('resolveAdaptiveMusicTier maps Hub, cleared, combat, boss, low-HP, and pressure', () => {
  assert.equal(resolveAdaptiveMusicTier({ inHub: true, hostiles: 5, bossActive: false, localHp: 6 }), 'exploration');
  assert.equal(resolveAdaptiveMusicTier({ inHub: false, hostiles: 0, bossActive: false, localHp: 2 }), 'exploration');
  assert.equal(resolveAdaptiveMusicTier({ inHub: false, hostiles: 3, bossActive: false, localHp: 4 }), 'combat');
  assert.equal(resolveAdaptiveMusicTier({ inHub: false, hostiles: 1, bossActive: true, localHp: 6 }), 'climax');
  assert.equal(resolveAdaptiveMusicTier({ inHub: false, hostiles: 3, bossActive: false, localHp: 2 }), 'climax');
  assert.equal(resolveAdaptiveMusicTier({ inHub: false, hostiles: 2, bossActive: false, localHp: 6, riftPressure: 5 }), 'climax');
});

test('all 6 ambience profiles yield finite parameters and bounded procedural textures', () => {
  assert.equal(resolveAmbienceProfile('unknown_id').id, 'hub');
  for (const id of AMBIENCE_PROFILE_IDS) {
    const p = resolveAmbienceProfile(id);
    assert.equal(p.id, id);
    assert.ok(p.stereoWidth >= 0 && p.stereoWidth <= 1);
    for (const [k, v] of Object.entries(p)) {
      if (typeof v === 'number') assert.ok(Number.isFinite(v) && v >= 0, `${id}.${k} invalid: ${v}`);
    }
    const buf = new Float32Array(2000);
    renderAmbienceTextureChannel(buf, 8000, p, 0);
    let nonZero = false;
    for (let i = 0; i < buf.length; i++) {
      assert.ok(Number.isFinite(buf[i]) && Math.abs(buf[i]) <= 1);
      if (Math.abs(buf[i]) > 1e-4) nonZero = true;
    }
    assert.ok(nonZero, `${id} texture buffer must be non-silent`);
  }
});

test('impact duck envelopes, Foley rate limiting, and headless audio no-ops', () => {
  const med = resolveImpactDuckEnvelope('medium');
  const hvy = resolveImpactDuckEnvelope('heavy');
  assert.equal(med.depthDb, -5);
  assert.equal(hvy.depthDb, -9);
  assert.equal(med.attackSec, 0.012);
  assert.equal(hvy.attackSec, 0.012);
  assert.ok(med.recoverSec >= 0.09 && med.recoverSec <= 0.14);
  assert.ok(hvy.recoverSec >= 0.09 && hvy.recoverSec <= 0.14);

  const limiter = new FoleyRateLimiter(45);
  assert.equal(limiter.tryAcquire('casing', 0), true);
  assert.equal(limiter.tryAcquire('casing', 30), false);
  assert.equal(limiter.tryAcquire('wall_hit', 30), true);
  assert.equal(limiter.tryAcquire('casing', 50), true);

  const mixBus = new CommercialAudioMixBus();
  mixBus.triggerImpactDuck('heavy');
  mixBus.setLowHpMixTension(true);
  triggerImpactDuck('heavy');
  setLowHpMixTension(true);

  const ambience = new BiomeAmbienceEngine();
  ambience.update({ active: true, muted: false, profile: 'void', intensity: 0.8 });
  ambience.suspend();
  ambience.dispose();
  assert.equal(ambience.liveVoiceCount, 0);

  const stubBus: AudioBusContext = {
    ctx: null, sfxGain: null, musicGain: null, delaySend: null,
    noiseBuffer: null, muted: false, musicMuted: false,
  };
  const layers = new AdaptiveMusicLayers(stubBus);
  layers.setTier('climax');
  layers.scheduleStep(0, { scale: [110, 123, 130, 146, 164], bassPattern: [0], arpPattern: [0], padIndices: [0, 2, 4], bassWave: 'sawtooth', leadWave: 'triangle', stepMs: 120, filterBase: 640 }, 2);

  const engine = new AudioEngine();
  engine.updateAudioScene({
    dtSec: 0.016, active: true, inHub: false, biome: 'tech',
    hostiles: 2, bossActive: false, localHp: 2, riftPressure: 1,
    listenerX: 0, listenerWorldWidth: 1000,
  });
  engine.atWorldX(10, () => engine.playExplosion('rocket'));
  engine.triggerImpactDuck('heavy');
  engine.playTelegraphLockTick();

  drainFoleyCues(() => {});
  enqueueFoleyCue('casing', 12, 0);
  assert.ok(drainFoleyCues(() => {}) >= 1);
});

test('a written scene keeps the full music volume, obeys the mute and is a no-op without an audio context', () => {
  assert.equal(computeTargetMusicGain('scene', false, false), 0.8);
  assert.equal(computeTargetMusicGain('scene', false, true), 0.0001);

  const engine = new AudioEngine();
  engine.playSahriBreath(10, 0, 0);
  engine.playSahriBreath(-10, 1, 3);
  engine.playTruceDrum('low');
  engine.playTruceDrum('stick');
  engine.playYharaNote(220, 1.4, 0.08);

  // Radio voices and squelches stay balanced below combat danger SFX and remain headless no-op safe.
  for (const speaker of RADIO_SPEAKER_IDS) {
    const p = RADIO_VOICE_PROFILES[speaker];
    assert.ok(p.voiceGain > 0 && p.voiceGain < 0.08, `${speaker} voiceGain must stay below combat danger SFX`);
    assert.ok(p.squelchGain > 0 && p.squelchGain < 0.06, `${speaker} squelchGain must stay below combat danger SFX`);
    engine.playRadioBreath(speaker);
    engine.playRadioComm(speaker);
  }
  engine.playRadioComm('echo', 'brun');
  engine.stopRadioAudio();
});
