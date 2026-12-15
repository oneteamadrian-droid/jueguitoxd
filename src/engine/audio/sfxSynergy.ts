import { playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

/**
 * Unmistakable multi-layered WebAudio stinger for Tier-6 Peak Moment ignition:
 * sub-bass kinetic thump + ascending fifth/octave harmonic fanfare + airy noise shimmer.
 */
export function playPeakMomentStingerSfx(bus: AudioBusContext, toneSeed = 0): void {
  const baseRoots = [220, 246.94, 261.63, 293.66, 329.63] as const;
  const root = baseRoots[Math.abs(toneSeed) % baseRoots.length];
  // Sub-bass kinetic anchor + shimmering air burst
  playTone(bus, root * 0.5, 0.34, 'sine', 0.16, root * 0.35, true);
  playNoiseBurst(bus, 0.18, 0.08, 2200, 'bandpass', 1.4);
  // Ascending harmonic triad + octave shimmer
  playTone(bus, root, 0.2, 'triangle', 0.12, root * 1.25, true);
  setTimeout(() => playTone(bus, root * 1.5, 0.24, 'triangle', 0.125, root * 1.5, true), 70);
  setTimeout(() => playTone(bus, root * 2, 0.36, 'sine', 0.135, root * 2.5, true), 140);
  setTimeout(() => playTone(bus, root * 3, 0.42, 'sine', 0.11, undefined, true), 210);
}

/** Crisp dual-tone crystalline resonance snap when a Cross-Fantasy Catalyst procs or unlocks. */
export function playCatalystProcSfx(bus: AudioBusContext): void {
  playTone(bus, 587.33, 0.12, 'triangle', 0.1, 880, true);
  setTimeout(() => playTone(bus, 1174.66, 0.2, 'sine', 0.105, 1318.5, true), 55);
}
