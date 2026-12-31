/**
 * Procedural world, scene & narrative WebAudio cues:
 * - Echo Names (plate, waver, etch, rest exhale, revive snap)
 * - Rising corpses & Levantado knocks / joined voices / cut
 * - Lamps, room machines, interludes, stalker footsteps, Reyes's notebook & El Descenso
 */
import type { DescentCueKind } from '../../data/descent';
import type { RoomMachineKind } from '../../data/roomMachines';
import { SeededRng } from '../SeededRng';
import { playFilteredSfx, playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

// =========================================================================
// ECHO NAMES
// =========================================================================

const echoAudioRng = new SeededRng('echo-names-audio-fx');

export const ECHO_WAVER_MUSIC_DUCK_GAIN = 0.24;
export const ECHO_WAVER_AMBIENT_DUCK_GAIN = 0.3;
export const ECHO_REST_SILENCE_SEC = 1.35;
export const ECHO_REST_SILENCE_BED_GAIN = 0.015;

/** Small metallic clink of a stamped dog-tag / name plate. */
export function playEchoPlatePickupSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.014, 0.032, 4600, 'highpass', 1.4);
  playTone(bus, 2180, 0.09, 'triangle', 0.042, 2120);
  playTone(bus, 3470, 0.135, 'sine', 0.028, 3410, true);
}

/** Quiet fragile signal drop as a named echo begins to waver. */
export function playEchoWaverOnsetSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 520, 0.24, 'triangle', 0.032, 960, 240, 'bandpass', 2.4);
  playNoiseBurst(bus, 0.18, 0.016, 1850, 'bandpass', 2.8);
}

/** Advancing scraping grain synced to each newly etched letter (`progress` in 0..1). */
export function playEchoEtchStrokeSfx(bus: AudioBusContext, progress: number): void {
  const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  playNoiseBurst(bus, 0.068, 0.042 + p * 0.014, 1550 + p * 1050, 'bandpass', 4.8);
  playTone(bus, 640 + p * 340, 0.055, 'triangle', 0.022, 520 + p * 260);
}

/** Plays a falling filtered-noise breath layer (inverse of living radio's rising inhale). */
function playExhaleLayer(
  bus: AudioBusContext,
  durationSec: number,
  freqStartHz: number,
  freqEndHz: number,
  q: number,
  peakVolume: number,
): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(freqStartHz, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEndHz), now + durationSec);

  const gain = ctx.createGain();
  const peakAt = now + Math.min(0.09, durationSec * 0.16);
  gain.gain.setValueAtTime(0.0005, now);
  gain.gain.exponentialRampToValueAtTime(peakVolume, peakAt);
  gain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxGain);

  registerVoice?.(durationSec, () => src.stop());
  const maxOffset = Math.max(0, noiseBuffer.duration - durationSec - 0.05);
  src.start(now, echoAudioRng.next() * Math.min(0.4, maxOffset), durationSec);
}

/** A single exhalation (first and last) as a recognized echo rests. Zero impact, zero chime. */
export function playEchoRestExhaleSfx(bus: AudioBusContext): void {
  playExhaleLayer(bus, 0.62, 1260, 380, 1.35, 0.052);
  playExhaleLayer(bus, 0.56, 580, 240, 2.1, 0.026);
}

/** Harsh signal snapping back abruptly when a wavering echo times out and revives. */
export function playEchoReviveSnapSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 190, 0.075, 'sawtooth', 0.062, 3200, 960, 'bandpass', 2.0);
  playFilteredSfx(bus, 227, 0.065, 'square', 0.038, 3600, 1140, 'bandpass', 2.4);
  playNoiseBurst(bus, 0.095, 0.055, 2650, 'bandpass', 1.3);
  playTone(bus, 105, 0.085, 'sine', 0.075, 52);
}

// =========================================================================
// RISING CORPSES & LEVANTADOS
// =========================================================================

/** Time between the two knocks of a pair: the same gap the chest shows on screen. */
export const SECOND_KNOCK_MS = 65;

/** One knuckle on a chest plate, heard from the floor. */
export function playCorpseKnockSfx(bus: AudioBusContext): void {
  playTone(bus, 128, 0.045, 'sine', 0.06, 74);
  playNoiseBurst(bus, 0.012, 0.03, 940, 'bandpass', 2.6);
}

/** The same knock inside a standing body: lower, longer and with metal. */
export function playLevantadoKnockSfx(bus: AudioBusContext): void {
  playTone(bus, 78, 0.075, 'sine', 0.085, 44);
  playNoiseBurst(bus, 0.018, 0.036, 520, 'bandpass', 3.2);
}

/** Throats that try the same word a moment apart, without air: one more for each phase of the infection. */
export function playJoinedVoicesSfx(bus: AudioBusContext, voices: number): void {
  for (let i = 0; i < voices; i++) {
    const pitch = 92 + i * 17;
    setTimeout(() => {
      playFilteredSfx(bus, pitch, 0.42 + i * 0.07, 'sawtooth', 0.034, 620 - i * 60, 210, 'bandpass', 4.2);
      playFilteredSfx(bus, pitch * 1.06, 0.34, 'sawtooth', 0.02, 980, 380, 'bandpass', 6);
      playNoiseBurst(bus, 0.2, 0.014, 1500, 'bandpass', 1.1);
    }, 90 + i * 130);
  }
}

/** Cloth and strap parting. The next knock does not come. */
export function playCorpseCutSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.09, 0.05, 2300, 'bandpass', 1.6);
  playFilteredSfx(bus, 150, 0.11, 'triangle', 0.05, 900, 180, 'lowpass', 1.2);
}

// =========================================================================
// LAMPS, INTERLUDES, MACHINES, STALKER, NOTEBOOK & EL DESCENSO
// =========================================================================

export function playLampLeverSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.03, 0.05, 1500, 'bandpass', 3);
  playTone(bus, 190, 0.05, 'square', 0.03, 120);
}

export function playLampsDieSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 118, 2.0, 'sawtooth', 0.06, 600, 32, 'lowpass', 1.2);
}

export function playLampsReturnSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 46, 0.7, 'sawtooth', 0.05, 900, 120, 'lowpass', 1.2);
  playNoiseBurst(bus, 0.04, 0.04, 2600, 'bandpass', 2);
}

export function playSluiceDropSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.5, 0.11, 260, 'lowpass', 0.8);
  playTone(bus, 58, 0.9, 'sine', 0.13, 31);
  playNoiseBurst(bus, 0.08, 0.09, 1900, 'bandpass', 2.4);
}

/** Dry, close, with no room around it. */
export function playCalClapSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.035, 0.12, 1250, 'bandpass', 1.4);
  playNoiseBurst(bus, 0.06, 0.04, 480, 'lowpass', 0.9);
}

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

/** Procedural footstep of somebody walking in the dark. */
export function playStalkStepSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.05, 0.06, 420, 'lowpass', 1.1);
  playTone(bus, 82, 0.07, 'sine', 0.05, 54);
}

/** Paper and pencil, for the notebook of Sergeant Reyes. Nothing musical on any page. */
export function playPageTurnSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.11, 0.03, 2600, 'bandpass', 0.9);
  playNoiseBurst(bus, 0.05, 0.016, 5200, 'highpass', 1);
}

export function playPencilStrokeSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.09, 0.026, 3200, 'bandpass', 3.2);
}

const DESCENT_CUES: Readonly<Record<DescentCueKind, (bus: AudioBusContext) => void>> = {
  // The lever gives and the chain runs. The whole floor hears it.
  brake(bus) {
    playLampLeverSfx(bus);
    playNoiseBurst(bus, 1.1, 0.12, 1500, 'bandpass', 2.6, true);
    playTone(bus, 74, 1.2, 'sawtooth', 0.05, 38, true);
  },
  cage_called(bus) {
    playTone(bus, 660, 1.6, 'triangle', 0.11, 652, true);
    playTone(bus, 1322, 0.9, 'sine', 0.05, 1310, true);
    playNoiseBurst(bus, 2.4, 0.05, 240, 'lowpass', 1.4);
  },
  cage_here: playSluiceDropSfx,
  body(bus) {
    playTone(bus, 66, 0.22, 'sine', 0.13, 38);
    playNoiseBurst(bus, 0.16, 0.09, 330, 'lowpass', 1);
  },
  // A dry neck turning. It is the only warning.
  heard(bus) {
    playNoiseBurst(bus, 0.05, 0.075, 2300, 'bandpass', 5);
    playNoiseBurst(bus, 0.09, 0.05, 700, 'bandpass', 3);
  },
  knock: playCorpseKnockSfx,
  line_cut(bus) {
    playNoiseBurst(bus, 0.34, 0.09, 3100, 'bandpass', 0.9);
    playTone(bus, 1150, 0.09, 'square', 0.03, 180);
  },
  door(bus) {
    playNoiseBurst(bus, 1.5, 0.12, 170, 'lowpass', 0.9);
    playTone(bus, 46, 1.7, 'sine', 0.13, 27);
  },
};

export const playDescentCueSfx = (bus: AudioBusContext, kind: DescentCueKind): void => DESCENT_CUES[kind](bus);

/** In through the nose while he can, and through the mouth when he cannot. */
export function playOwnBreathSfx(bus: AudioBusContext, note: 'in' | 'out', breath: number): void {
  const hard = 0.022 + breath * 0.062;
  if (note === 'in') playNoiseBurst(bus, 0.62 - breath * 0.36, hard, 1500 + breath * 700, 'bandpass', 1.3);
  else playNoiseBurst(bus, 0.85 - breath * 0.45, hard * 1.15, 760 + breath * 380, 'bandpass', 0.9);
}

/** Somebody a long way inside the metal. It is never clear enough to be sure. */
export function playMetalWhisperSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.7, 0.045, 2700, 'bandpass', 6, true);
  playNoiseBurst(bus, 0.42, 0.035, 1350, 'bandpass', 8, true);
  playTone(bus, 212, 0.9, 'sine', 0.018, 188, true);
}
