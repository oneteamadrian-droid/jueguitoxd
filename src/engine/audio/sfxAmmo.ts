import type { AmmoKind } from '../../data/weaponImpactTable';
import { playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

/** Each calibre is told apart by ear: a handful of small brass, one thick shell, a heavy round canister. */
export function playAmmoPickupSfx(bus: AudioBusContext, calibre: AmmoKind): void {
  if (calibre === 'light') {
    playTone(bus, 2100, 0.03, 'triangle', 0.05, 1750);
    setTimeout(() => playTone(bus, 2480, 0.035, 'triangle', 0.045, 1980), 34);
  } else if (calibre === 'heavy') {
    playNoiseBurst(bus, 0.03, 0.06, 1500, 'bandpass', 2.6);
    playTone(bus, 760, 0.07, 'triangle', 0.075, 430);
  } else {
    playNoiseBurst(bus, 0.05, 0.06, 620, 'lowpass', 1.2);
    playTone(bus, 210, 0.12, 'sine', 0.1, 118);
  }
}

/** The hammer falls on nothing: one short, dry click. */
export function playAmmoDryClickSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.018, 0.085, 2700, 'bandpass', 5.5);
  playTone(bus, 1320, 0.022, 'square', 0.05, 720);
}
