import { playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

/**
 * WebAudio stinger for Tier-6 Peak Moment ignition, calibrated below critical danger alerts
 * (heavy 2-HP telegraphs & player hurt SFX) and further ducked at <= 2 HP.
 */
export function playPeakMomentStingerSfx(bus: AudioBusContext, toneSeed = 0, lowHp = false): void {
  const baseRoots = [220, 246.94, 261.63, 293.66, 329.63] as const;
  const root = baseRoots[Math.abs(toneSeed) % baseRoots.length];
  const scale = lowHp ? 0.58 : 0.78;
  // Sub-bass kinetic anchor + shimmering air burst
  playTone(bus, root * 0.5, 0.3, 'sine', 0.11 * scale, root * 0.35, true);
  playNoiseBurst(bus, 0.15, 0.055 * scale, 2200, 'bandpass', 1.4);
  // Ascending harmonic triad + octave shimmer
  playTone(bus, root, 0.18, 'triangle', 0.09 * scale, root * 1.25, true);
  setTimeout(() => playTone(bus, root * 1.5, 0.22, 'triangle', 0.095 * scale, root * 1.5, true), 70);
  setTimeout(() => playTone(bus, root * 2, 0.32, 'sine', 0.1 * scale, root * 2.5, true), 140);
  setTimeout(() => playTone(bus, root * 3, 0.36, 'sine', 0.08 * scale, undefined, true), 210);
}

/** Crisp dual-tone crystalline resonance snap when a Cross-Fantasy Catalyst procs or unlocks. */
export function playCatalystProcSfx(bus: AudioBusContext, lowHp = false): void {
  const scale = lowHp ? 0.58 : 0.8;
  playTone(bus, 587.33, 0.11, 'triangle', 0.082 * scale, 880, true);
  setTimeout(() => playTone(bus, 1174.66, 0.18, 'sine', 0.085 * scale, 1318.5, true), 55);
}

/**
 * Unmistakable hollow metallic dry-click SFX when `sacrificial_chalice` reaches its 4th blast at 1 HP
 * (signals dry mode: 0 HP consumed, crimson Nova suppressed until HP recovers to >= 2).
 */
export function playChaliceDryClickSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.032, 0.09, 3100, 'bandpass', 4.5);
  playTone(bus, 940, 0.045, 'square', 0.075, 410);
  setTimeout(() => {
    playNoiseBurst(bus, 0.028, 0.075, 2400, 'bandpass', 5.0);
    playTone(bus, 620, 0.055, 'triangle', 0.07, 260);
  }, 48);
}
