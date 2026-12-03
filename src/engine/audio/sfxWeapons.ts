import {
  playFilteredSfx,
  playNoiseBurst,
  playTone,
  type AudioBusContext,
} from './audioUtils';

// =========================================================================
// VARIED MULTI-LAYERED WEAPON FIRING & PLAYER ACTION SFX
// =========================================================================

export function playFlickShotSfx(bus: AudioBusContext, variant: number): void {
  // Cyclic 3-layer pulse rifle: mechanical bolt snap + kinetic core + crisp chamber hiss
  const jitter = 0.92 + Math.random() * 0.16;
  const baseFreq = (variant === 0 ? 640 : variant === 1 ? 580 : 695) * jitter;
  const wave: OscillatorType = variant === 1 ? 'sawtooth' : 'triangle';

  // Crisp kinetic transient
  playFilteredSfx(bus, baseFreq, 0.072, wave, 0.11, 2800 * jitter, 175 * jitter, 'lowpass', 2.2);
  // Mid-low mechanical punch
  playTone(bus, 225 * jitter, 0.055, 'sine', 0.085, 72 * jitter);
  // Breech/muzzle air crack
  playNoiseBurst(bus, 0.032, 0.042, 2400 + variant * 480, 'bandpass', 2.0);
}

export function playShotgunBlastSfx(bus: AudioBusContext): void {
  const jitter = 0.93 + Math.random() * 0.14;
  // Chest-thump sub punch
  playTone(bus, 135 * jitter, 0.21, 'sine', 0.17, 32);
  // Wide gritty scatter blast
  playFilteredSfx(bus, 210 * jitter, 0.16, 'sawtooth', 0.14, 1400, 48, 'lowpass', 1.8);
  playNoiseBurst(bus, 0.15, 0.14, 620 * jitter, 'bandpass', 0.8, true);
  playNoiseBurst(bus, 0.07, 0.08, 3200, 'highpass', 1.2);
  // Mechanical pump-action rack ("chk-chk") 115ms later!
  setTimeout(() => {
    playNoiseBurst(bus, 0.038, 0.045, 2900, 'bandpass', 3.4);
    playTone(bus, 460, 0.032, 'square', 0.025, 310);
  }, 115);
  setTimeout(() => {
    playNoiseBurst(bus, 0.042, 0.052, 3600, 'bandpass', 4.0);
    playTone(bus, 540, 0.036, 'triangle', 0.03, 720);
  }, 165);
}

export function playSniperShotSfx(bus: AudioBusContext): void {
  const jitter = 0.96 + Math.random() * 0.08;
  // Supersonic railgun whip crack + spatial echo tail
  playFilteredSfx(bus, 1920 * jitter, 0.12, 'sawtooth', 0.14, 4600, 140, 'lowpass', 2.6, true);
  // Deep heavy barrel thunder
  playTone(bus, 260 * jitter, 0.24, 'triangle', 0.14, 52, true);
  playNoiseBurst(bus, 0.095, 0.11, 1950, 'bandpass', 1.6, true);
  // High-voltage capacitor discharge ring
  setTimeout(() => {
    playTone(bus, 2400 * jitter, 0.14, 'sine', 0.035, 980, true);
  }, 35);
}

export function playPlasmaZapSfx(bus: AudioBusContext, variant: number): void {
  const jitter = 0.91 + Math.random() * 0.18;
  // Resonant sci-fi plasma warble (two sweeping voices)
  playFilteredSfx(
    bus,
    (1180 + variant * 95) * jitter,
    0.13,
    'sawtooth',
    0.095,
    3600,
    290 * jitter,
    'bandpass',
    4.5,
    true,
  );
  playTone(bus, 520 * jitter, 0.11, 'sine', 0.08, 1420 * jitter);
  playNoiseBurst(bus, 0.055, 0.05, 3800, 'highpass', 1.5);
}

export function playRocketLaunchSfx(bus: AudioBusContext): void {
  const jitter = 0.94 + Math.random() * 0.12;
  // Heavy pneumatic tube launch thump
  playTone(bus, 175 * jitter, 0.2, 'sine', 0.15, 48);
  playFilteredSfx(bus, 240 * jitter, 0.24, 'sawtooth', 0.11, 950, 95, 'lowpass', 1.6);
  // Igniting rocket exhaust whoosh
  playNoiseBurst(bus, 0.24, 0.095, 780, 'bandpass', 1.4, true);
  setTimeout(() => {
    playNoiseBurst(bus, 0.16, 0.06, 1450, 'bandpass', 1.8);
  }, 65);
}

export function playMeleeSlashSfx(bus: AudioBusContext, hitCount: number, deflected = 0): void {
  const jitter = 0.92 + Math.random() * 0.16;
  // Sweeping energy-steel blade whoosh
  playNoiseBurst(bus, 0.095, 0.09, 2100 * jitter, 'bandpass', 2.4);
  playFilteredSfx(bus, 470 * jitter, 0.1, 'triangle', 0.095, 2200, 155 * jitter);
  if (hitCount > 0) {
    // Heavy tactical cleave thud + metallic spark
    playTone(bus, 165 * jitter, 0.09, 'sine', 0.12, 65);
    playTone(bus, 680 * jitter, 0.08, 'triangle', 0.09, 980);
  }
  if (deflected > 0) {
    // Crisp resonant Halo/sword parry chime with space echo!
    playTone(bus, 1318.5, 0.16, 'sine', 0.11, 1760, true);
    playTone(bus, 1975.5, 0.18, 'triangle', 0.075, 2349, true);
  }
}

export function playAbilityPulseSfx(bus: AudioBusContext): void {
  playTone(bus, 145, 0.34, 'sine', 0.18, 42, true);
  playFilteredSfx(bus, 480, 0.28, 'sawtooth', 0.12, 2600, 1280, 'bandpass', 3.0, true);
  playNoiseBurst(bus, 0.2, 0.09, 1200, 'bandpass', 1.2, true);
}

export function playWeaponSwitchSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.03, 0.035, 3200, 'bandpass', 3.0);
  playTone(bus, 460, 0.06, 'triangle', 0.065, 760);
}

export function playLowManaSfx(bus: AudioBusContext): void {
  playTone(bus, 170, 0.09, 'square', 0.05, 120);
}

export function playTrackTickSfx(bus: AudioBusContext, combo: number): void {
  const pitch = Math.min(920, 350 + combo * 42);
  playTone(bus, pitch, 0.04, 'sine', 0.032, pitch * 1.08);
}

export function playHitSfx(bus: AudioBusContext, combo: number, isReflexCrit: boolean): void {
  const jitter = 0.96 + Math.random() * 0.08;
  const pitch = Math.min(1020, (410 + combo * 30) * jitter);
  if (isReflexCrit) {
    playTone(bus, pitch * 1.22, 0.12, 'triangle', 0.14, pitch * 1.8, true);
    setTimeout(() => playTone(bus, pitch * 1.7, 0.1, 'sine', 0.09, pitch * 2.15, true), 35);
  } else {
    playTone(bus, pitch, 0.075, 'triangle', 0.092, pitch * 1.24);
    playNoiseBurst(bus, 0.025, 0.03, 2400, 'bandpass', 2.0);
  }
}

export function playDashSfx(bus: AudioBusContext): void {
  const jitter = 0.94 + Math.random() * 0.12;
  // Thruster whoosh + sub pulse
  playNoiseBurst(bus, 0.11, 0.065, 1650 * jitter, 'bandpass', 2.0);
  playTone(bus, 185 * jitter, 0.11, 'sine', 0.08, 490 * jitter);
}

export function playPlayerHurtSfx(bus: AudioBusContext): void {
  playTone(bus, 142, 0.24, 'sawtooth', 0.15, 48);
  playNoiseBurst(bus, 0.14, 0.09, 820, 'lowpass', 1.2);
}
