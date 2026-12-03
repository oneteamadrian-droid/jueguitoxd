import type { WeaponId } from '../../core/types';
import { FEEL } from '../../data/feel';
import {
  jitterPitch,
  jitterVolume,
  playFilteredSfx,
  playNoiseBurst,
  playTone,
  type AudioBusContext,
} from './audioUtils';

/**
 * Procedural Web Audio signatures for the expanded 32-weapon arsenal
 * with organic pitch & volume variation driven by FEEL.
 */
export function playExoticWeaponShotSfx(bus: AudioBusContext, weapon: WeaponId): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  const tight = jitterPitch(FEEL.audio.pitchJitterTight);

  if (weapon === 'railgun' || weapon === 'brimstone_eye') {
    playFilteredSfx(bus, 2150 * tight, 0.16, 'sawtooth', jitterVolume(0.15), 5200, 110, 'lowpass', 2.8, true);
    playTone(bus, 180 * tight, 0.28, 'triangle', jitterVolume(0.16), 44, true);
    playNoiseBurst(bus, 0.12, jitterVolume(0.12), 2100 * tight, 'bandpass', 1.8, true);
    return;
  }

  if (weapon === 'sawblade' || weapon === 'chakram' || weapon === 'void_harvester') {
    playFilteredSfx(bus, 1140 * jitter, 0.12, 'triangle', jitterVolume(0.1), 3200, 740 * jitter, 'bandpass', 4.2, true);
    playNoiseBurst(bus, 0.06, jitterVolume(0.05), 3400 * jitter, 'highpass', 1.8);
    return;
  }

  if (weapon === 'flamethrower') {
    playNoiseBurst(bus, 0.09, jitterVolume(0.075), 760 * jitter, 'bandpass', 1.1);
    playTone(bus, 165 * jitter, 0.08, 'sawtooth', jitterVolume(0.045), 95 * jitter);
    return;
  }

  if (weapon === 'cryo_bow') {
    playTone(bus, 580 * jitter, 0.09, 'triangle', jitterVolume(0.1), 1320 * jitter, true);
    playNoiseBurst(bus, 0.045, jitterVolume(0.05), 2900 * jitter, 'bandpass', 2.6);
    return;
  }

  if (weapon === 'acid_lobber' || weapon === 'clockwork_bomb') {
    playTone(bus, 220 * tight, 0.16, 'sine', jitterVolume(0.13), 78);
    playFilteredSfx(bus, 410 * jitter, 0.12, 'triangle', jitterVolume(0.07), 1200, 180, 'lowpass', 1.6);
    return;
  }

  if (weapon === 'tesla_staff' || weapon === 'voltaic_katana') {
    playFilteredSfx(bus, 1460 * jitter, 0.11, 'sawtooth', jitterVolume(0.1), 3800, 420 * jitter, 'bandpass', 4.5, true);
    playTone(bus, 780 * jitter, 0.08, 'square', jitterVolume(0.05), 1650 * jitter);
    return;
  }

  if (weapon === 'beam_laser' || weapon === 'prism_matrix') {
    playFilteredSfx(bus, 920 * tight, 0.055, 'sawtooth', jitterVolume(0.042), 2600, 860 * tight, 'bandpass', 3.5);
    return;
  }

  if (weapon === 'singularity') {
    playTone(bus, 125 * tight, 0.34, 'sine', jitterVolume(0.16), 38, true);
    playFilteredSfx(bus, 360 * tight, 0.28, 'triangle', jitterVolume(0.11), 900, 110, 'lowpass', 3.2, true);
    return;
  }

  if (weapon === 'turret_pod' || weapon === 'hive_launcher') {
    playTone(bus, 440 * jitter, 0.09, 'square', jitterVolume(0.08), 880 * jitter);
    playNoiseBurst(bus, 0.05, jitterVolume(0.05), 2200 * jitter, 'bandpass', 2.4);
    return;
  }

  if (weapon === 'blood_siphon' || weapon === 'sacrificial_chalice') {
    playTone(bus, 260 * jitter, 0.13, 'sawtooth', jitterVolume(0.1), 90 * jitter);
    playFilteredSfx(bus, 620 * jitter, 0.09, 'triangle', jitterVolume(0.07), 1900, 210, 'lowpass', 2.0);
    return;
  }

  if (
    weapon === 'reaper_scythe' ||
    weapon === 'rust_cleaver' ||
    weapon === 'furnace_hammer' ||
    weapon === 'cryo_halberd' ||
    weapon === 'plague_claws' ||
    weapon === 'astral_lance' ||
    weapon === 'abyssal_whip'
  ) {
    playNoiseBurst(bus, 0.095, jitterVolume(0.095), 1950 * jitter, 'bandpass', 2.4);
    playFilteredSfx(bus, 520 * jitter, 0.11, 'triangle', jitterVolume(0.095), 2400, 165 * jitter, 'lowpass', 2.0, true);
    return;
  }

  // gauss_repeater & fallback
  playFilteredSfx(bus, 780 * jitter, 0.06, 'triangle', jitterVolume(0.095), 3000, 240, 'lowpass', 2.2);
  playNoiseBurst(bus, 0.025, jitterVolume(0.04), 2600 * jitter, 'bandpass', 2.0);
}
