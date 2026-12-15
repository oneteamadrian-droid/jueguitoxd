import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateHitstopTrigger, evaluateTraumaShake, FEEL } from '../data/feel';
import { AUDIO_BUS_PRIORITY, computeDeterministicPitchFactor, dbToGain, evaluateMixerBusGains, MIXER_POLICY, VoicePoolLimiter } from './audio/audioMixer';

test('hitstop ICD/intensity/co-op safety, trauma PC/mobile caps, and 4-bus mixer rules', () => {
  assert.equal(evaluateHitstopTrigger('standard', 1, 1, false).accepted, false);
  assert.equal(evaluateHitstopTrigger('perfect_parry', 1, 0.12, false).accepted, false);
  const coopParry = evaluateHitstopTrigger('perfect_parry', 0.5, FEEL.hitstop.globalIcdSec, true);
  assert.deepEqual(coopParry, { accepted: true, durationSec: 0.0375, freezeSim: false, freezeNet: false, freezeLocalPresentation: true });
  assert.ok(!evaluateHitstopTrigger('boss_death', 0, 1, false).accepted && evaluateHitstopTrigger('boss_phase', 1, 1, false).durationSec === 0.11);
  const pc = evaluateTraumaShake(1, 1, false, 0.25);
  const mob = evaluateTraumaShake(1, 1, true, 0.25);
  assert.ok(pc.magnitudePx === 10 && mob.magnitudePx === 6 && Math.abs(pc.nextTrauma - 0.3) < 1e-6);
  assert.ok(Math.abs(evaluateTraumaShake(0.5, 1, false, 0).magnitudePx - 2.5) < 1e-6);
  const mix = evaluateMixerBusGains({ lowHp: true, dangerTier: 'T3', musicDuckRemainingMs: 250 });
  assert.ok(AUDIO_BUS_PRIORITY.danger === 1 && mix.danger === 1 && mix.musicLpfHz === MIXER_POLICY.lowHpMusicLpfHz);
  assert.ok(Math.abs(mix.ambient - dbToGain(-5)) < 1e-6 && Math.abs(mix.music - dbToGain(-6)) < 1e-6);
  const pool = new VoicePoolLimiter(4);
  const stolen = Array.from({ length: 6 }, () => pool.acquire('shots', 100, 400).stolenId);
  assert.ok(pool.activeCount('shots', 100) <= 4 && stolen[4] === 1 && computeDeterministicPitchFactor(7) >= 0.94 && computeDeterministicPitchFactor(7) <= 1.06);
});
