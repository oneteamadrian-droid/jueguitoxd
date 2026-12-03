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

export { playExoticWeaponShotSfx } from './sfxWeaponsExotic';

// =========================================================================
// VARIED MULTI-LAYERED WEAPON FIRING & PLAYER ACTION SFX
// =========================================================================

export function playFlickShotSfx(bus: AudioBusContext, variant: number): void {
  // Cyclic 3-layer pulse rifle: mechanical bolt snap + kinetic core + crisp chamber hiss
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  const baseFreq = (variant === 0 ? 640 : variant === 1 ? 580 : 695) * jitter;
  const wave: OscillatorType = variant === 1 ? 'sawtooth' : 'triangle';

  // Crisp kinetic transient
  playFilteredSfx(bus, baseFreq, 0.072, wave, jitterVolume(0.11), 2800 * jitter, 175 * jitter, 'lowpass', 2.2);
  // Mid-low mechanical punch
  playTone(bus, 225 * jitter, 0.055, 'sine', jitterVolume(0.085), 72 * jitter);
  // Breech/muzzle air crack
  playNoiseBurst(bus, 0.032, jitterVolume(0.042), (2400 + variant * 480) * jitter, 'bandpass', 2.0);
}

export function playShotgunBlastSfx(bus: AudioBusContext): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  // Chest-thump sub punch
  playTone(bus, 135 * jitter, 0.21, 'sine', jitterVolume(0.17), 32);
  // Wide gritty scatter blast
  playFilteredSfx(bus, 210 * jitter, 0.16, 'sawtooth', jitterVolume(0.14), 1400, 48, 'lowpass', 1.8);
  playNoiseBurst(bus, 0.15, jitterVolume(0.14), 620 * jitter, 'bandpass', 0.8, true);
  playNoiseBurst(bus, 0.07, jitterVolume(0.08), 3200 * jitter, 'highpass', 1.2);
  // Mechanical pump-action rack ("chk-chk") 115ms later!
  setTimeout(() => {
    playNoiseBurst(bus, 0.038, jitterVolume(0.045), 2900, 'bandpass', 3.4);
    playTone(bus, 460 * jitter, 0.032, 'square', jitterVolume(0.025), 310);
  }, 115);
  setTimeout(() => {
    playNoiseBurst(bus, 0.042, jitterVolume(0.052), 3600, 'bandpass', 4.0);
    playTone(bus, 540 * jitter, 0.036, 'triangle', jitterVolume(0.03), 720);
  }, 165);
}

export function playSniperShotSfx(bus: AudioBusContext): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);
  // Supersonic railgun whip crack + spatial echo tail
  playFilteredSfx(bus, 1920 * jitter, 0.12, 'sawtooth', jitterVolume(0.14), 4600, 140, 'lowpass', 2.6, true);
  // Deep heavy barrel thunder
  playTone(bus, 260 * jitter, 0.24, 'triangle', jitterVolume(0.14), 52, true);
  playNoiseBurst(bus, 0.095, jitterVolume(0.11), 1950 * jitter, 'bandpass', 1.6, true);
  // High-voltage capacitor discharge ring
  setTimeout(() => {
    playTone(bus, 2400 * jitter, 0.14, 'sine', jitterVolume(0.035), 980, true);
  }, 35);
}

export function playPlasmaZapSfx(bus: AudioBusContext, variant: number): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterWide);
  // Resonant sci-fi plasma warble (two sweeping voices)
  playFilteredSfx(
    bus,
    (1180 + variant * 95) * jitter,
    0.13,
    'sawtooth',
    jitterVolume(0.095),
    3600,
    290 * jitter,
    'bandpass',
    4.5,
    true,
  );
  playTone(bus, 520 * jitter, 0.11, 'sine', jitterVolume(0.08), 1420 * jitter);
  playNoiseBurst(bus, 0.055, jitterVolume(0.05), 3800 * jitter, 'highpass', 1.5);
}

export function playRocketLaunchSfx(bus: AudioBusContext): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);
  // Heavy pneumatic tube launch thump
  playTone(bus, 175 * jitter, 0.2, 'sine', jitterVolume(0.15), 48);
  playFilteredSfx(bus, 240 * jitter, 0.24, 'sawtooth', jitterVolume(0.11), 950, 95, 'lowpass', 1.6);
  // Igniting rocket exhaust whoosh
  playNoiseBurst(bus, 0.24, jitterVolume(0.095), 780 * jitter, 'bandpass', 1.4, true);
  setTimeout(() => {
    playNoiseBurst(bus, 0.16, jitterVolume(0.06), 1450, 'bandpass', 1.8);
  }, 65);
}

export function playMeleeSlashSfx(bus: AudioBusContext, hitCount: number, deflected = 0): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  // Sweeping energy-steel blade whoosh
  playNoiseBurst(bus, 0.095, jitterVolume(0.09), 2100 * jitter, 'bandpass', 2.4);
  playFilteredSfx(bus, 470 * jitter, 0.1, 'triangle', jitterVolume(0.095), 2200, 155 * jitter);
  if (hitCount > 0) {
    // Heavy tactical cleave thud + metallic spark
    playTone(bus, 165 * jitter, 0.09, 'sine', jitterVolume(0.12), 65);
    playTone(bus, 680 * jitter, 0.08, 'triangle', jitterVolume(0.09), 980);
    playImpactCrunch(bus, FEEL.audio.confirmCrunchGain, 1750);
  }
  if (deflected > 0) {
    // Crisp resonant sword parry chime + tactile metallic confirm transient
    playTone(bus, 1318.5 * jitterPitch(0.02), 0.16, 'sine', jitterVolume(0.11), 1760, true);
    playTone(bus, 1975.5 * jitterPitch(0.02), 0.18, 'triangle', jitterVolume(0.075), 2349, true);
    playImpactCrunch(bus, FEEL.audio.parryConfirmGain, 2600);
  }
}

export function playAbilityPulseSfx(bus: AudioBusContext): void {
  playTone(bus, 145, 0.34, 'sine', jitterVolume(0.18), 42, true);
  playFilteredSfx(bus, 480, 0.28, 'sawtooth', jitterVolume(0.12), 2600, 1280, 'bandpass', 3.0, true);
  playNoiseBurst(bus, 0.2, jitterVolume(0.09), 1200, 'bandpass', 1.2, true);
}

export function playWeaponSwitchSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.03, jitterVolume(0.035), 3200, 'bandpass', 3.0);
  playTone(bus, 460 * jitterPitch(FEEL.audio.pitchJitterTight), 0.06, 'triangle', jitterVolume(0.065), 760);
}

export function playLowManaSfx(bus: AudioBusContext): void {
  playTone(bus, 170 * jitterPitch(FEEL.audio.pitchJitterTight), 0.09, 'square', jitterVolume(0.05), 120);
}

export function playTrackTickSfx(bus: AudioBusContext, combo: number): void {
  const pitch = Math.min(920, 350 + combo * 42) * jitterPitch(0.025);
  playTone(bus, pitch, 0.04, 'sine', jitterVolume(0.032), pitch * 1.08);
}

export function playHitSfx(bus: AudioBusContext, combo: number, isReflexCrit: boolean): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);
  const pitch = Math.min(1020, (410 + combo * 30) * jitter);
  if (isReflexCrit) {
    playTone(bus, pitch * 1.22, 0.12, 'triangle', jitterVolume(0.14), pitch * 1.8, true);
    playImpactCrunch(bus, FEEL.audio.critConfirmGain, 2250);
    setTimeout(() => playTone(bus, pitch * 1.7, 0.1, 'sine', jitterVolume(0.09), pitch * 2.15, true), 35);
  } else {
    playTone(bus, pitch, 0.075, 'triangle', jitterVolume(0.092), pitch * 1.24);
    playNoiseBurst(bus, 0.025, jitterVolume(0.032), 2400 * jitter, 'bandpass', 2.0);
  }
}

export function playDashSfx(bus: AudioBusContext): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterMedium);
  // Thruster whoosh + sub pulse
  playNoiseBurst(bus, 0.11, jitterVolume(0.065), 1650 * jitter, 'bandpass', 2.0);
  playTone(bus, 185 * jitter, 0.11, 'sine', jitterVolume(0.08), 490 * jitter);
}

export function playPlayerHurtSfx(bus: AudioBusContext): void {
  const jitter = jitterPitch(FEEL.audio.pitchJitterTight);
  playTone(bus, 142 * jitter, 0.24, 'sawtooth', jitterVolume(0.15), 48);
  playNoiseBurst(bus, 0.14, jitterVolume(0.09), 820 * jitter, 'lowpass', 1.2);
}
