/**
 * Procedural Web Audio cues for the 3-Tier Unified Telegraph System & High-Verb Enemy Counterplay:
 * - T1: rising crisp tick
 * - T2: low pulse + metallic lock-in 150ms before impact
 * - T3: rising cyan-purple harmonic channel hum
 * - Metallic shield clang (aegis_lancer frontal block / rotating_aegis plate block)
 * - Channel interrupt crystalline shatter + MP refund chime
 */
import type { TelegraphTier } from '../../core/enemyVerbTypes';
import { FEEL } from '../../data/feel';
import {
  jitterPitch,
  jitterVolume,
  playFilteredSfx,
  playImpactCrunch,
  playNoiseBurst,
  playTone,
  type AudioBusContext,
} from './audioUtils';

export function playUnifiedTelegraphTierSfx(
  bus: AudioBusContext,
  tier: TelegraphTier,
  lockIn = false,
): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);

  if (tier === 'T2') {
    if (lockIn) {
      // Crisp metallic lock-in 150ms before impact
      playTone(bus, 1320 * jitter, 0.08, 'triangle', jitterVolume(0.11), 1760 * jitter, true);
      playTone(bus, 2140 * jitter, 0.06, 'sine', jitterVolume(0.075), 1580 * jitter);
      playImpactCrunch(bus, 0.075, 2900);
      return;
    }
    // Deep crimson low pulse warning swell
    playFilteredSfx(bus, 118 * jitter, 0.34, 'sawtooth', jitterVolume(0.115), 980, 74, 'lowpass', 2.4, true);
    playTone(bus, 165 * jitter, 0.24, 'sine', jitterVolume(0.095), 98);
    return;
  }

  if (tier === 'T3') {
    // Rising harmonic cyan-purple channel hum
    playTone(bus, 310 * jitter, 0.42, 'sine', jitterVolume(0.075), 620 * jitter, true);
    playTone(bus, 465 * jitter, 0.42, 'triangle', jitterVolume(0.052), 930 * jitter, true);
    return;
  }

  // T1: rising crisp amber-red tick
  playTone(bus, 620 * jitter, 0.09, 'triangle', jitterVolume(0.07), 1180 * jitter);
  playNoiseBurst(bus, 0.03, jitterVolume(0.025), 3200, 'highpass', 1.8);
}

export function playShieldClangSfx(bus: AudioBusContext): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  playTone(bus, 880 * jitter, 0.11, 'square', jitterVolume(0.085), 520 * jitter);
  playTone(bus, 1740 * jitter, 0.15, 'triangle', jitterVolume(0.07), 1240 * jitter, true);
  playNoiseBurst(bus, 0.045, jitterVolume(0.05), 3600, 'bandpass', 3.4);
}

export function playChannelInterruptSfx(bus: AudioBusContext): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);
  playImpactCrunch(bus, 0.1, 2600);
  playTone(bus, 980 * jitter, 0.14, 'triangle', jitterVolume(0.1), 420 * jitter, true);
  playTone(bus, 1480 * jitter, 0.18, 'sine', jitterVolume(0.085), 1960 * jitter, true);
}
