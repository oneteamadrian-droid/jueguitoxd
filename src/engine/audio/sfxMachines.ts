/** Procedural sounds of the machines of the rooms. Each one says what it is before it does anything. */
import type { RoomMachineKind } from '../../data/roomMachines';
import { playSluiceDropSfx } from './sfxInterludes';
import { playLampLeverSfx } from './sfxLamps';
import { playFilteredSfx, playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

export function playRoomMachineSfx(bus: AudioBusContext, kind: RoomMachineKind, step: 'used' | 'acts'): void {
  if (step === 'used') {
    playLampLeverSfx(bus);
    // Chain running out; the pipe filling; the water behind the gate.
    if (kind === 'load') playFilteredSfx(bus, 210, 0.9, 'sawtooth', 0.05, 1500, 260, 'bandpass', 3);
    else if (kind === 'gas') playNoiseBurst(bus, 1.5, 0.05, 4200, 'highpass', 0.7);
    else if (kind === 'sluice') playNoiseBurst(bus, 1.1, 0.07, 190, 'lowpass', 0.8);
    return;
  }
  if (kind === 'load') {
    playSluiceDropSfx(bus);
    playNoiseBurst(bus, 0.7, 0.1, 640, 'lowpass', 0.8);
  } else if (kind === 'searchlight') {
    playTone(bus, 96, 0.7, 'square', 0.03, 104);
  } else if (kind === 'sluice') {
    playNoiseBurst(bus, 2.2, 0.12, 520, 'lowpass', 0.6);
    playTone(bus, 44, 1.8, 'sine', 0.1, 36);
  } else if (kind === 'caller') {
    playTone(bus, 392, 1.3, 'sine', 0.08, 388);
    playTone(bus, 1046, 0.7, 'sine', 0.03, 1040);
    playNoiseBurst(bus, 0.03, 0.06, 2300, 'bandpass', 3);
  }
}
