/**
 * The song of Amarra: one slow waltz of sixteen bars, as somebody would play it on a deck. Refuges, the Hub and the
 * title share it. From act to act it loses notes and breath; after the last one it comes back whole, and slower.
 */
import { playMusicTone, type AudioBusContext } from './audioUtils';

/** [eighth of the song, semitones over D, eighths it lasts] */
type Note = readonly [number, number, number];

export const SONG_STEPS = 96;
const BAR = 6;
const D4 = 293.66;
const hz = (semitones: number): number => D4 * 2 ** (semitones / 12);

const MELODY: readonly Note[] = [
  [0, 0, 2], [2, 7, 2], [4, 5, 1], [5, 3, 1], [6, 2, 3], [9, 3, 1], [10, 5, 2], [12, 7, 4], [16, 12, 2], [18, 10, 5],
  [24, 9, 2], [26, 7, 2], [28, 5, 2], [30, 7, 2], [32, 5, 1], [33, 3, 1], [34, 2, 2], [36, 3, 3], [39, 2, 1], [40, 0, 2], [42, -2, 5],
  [48, 0, 2], [50, 7, 2], [52, 5, 1], [53, 3, 1], [54, 2, 3], [57, 3, 1], [58, 5, 2], [60, 7, 4], [64, 12, 2], [66, 14, 2], [68, 12, 2], [70, 10, 2],
  [72, 9, 3], [75, 7, 3], [78, 5, 2], [80, 3, 2], [82, 2, 2], [84, 0, 7],
];

/** Root, third and fifth of each bar, in semitones over D. */
const MINOR = [0, 3, 7] as const;
const MAJOR = [0, 4, 7] as const;
const CHORDS: readonly (readonly [number, readonly [number, number, number]])[] = [
  [0, MINOR], [-2, MAJOR], [0, MINOR], [-2, MAJOR], [-7, MAJOR], [-5, MINOR], [3, MAJOR], [-2, MAJOR],
  [0, MINOR], [-2, MAJOR], [0, MINOR], [-2, MAJOR], [-7, MAJOR], [-5, MINOR], [0, MINOR], [0, MINOR],
];

export interface HomeTheme {
  /** An eighth of the waltz. */
  readonly stepMs: number;
  /** Who carries the tune: strings, the bellows of an accordion, a glass or a voice with its mouth shut. */
  readonly lead: 'string' | 'reed' | 'glass' | 'hum';
  /** Notes of the tune that nobody plays any more, by their place in it. */
  readonly lost: (index: number) => boolean;
  /** How many of the three strings of each chord still sound. */
  readonly strings: 1 | 2 | 3;
  readonly breath: boolean;
  readonly transpose: number;
  readonly cutoffHz: number;
  readonly level: number;
}

const none = (): boolean => false;

/** By acts already finished, 0 to 4. */
export const HOME_THEMES: readonly HomeTheme[] = [
  { stepMs: 262, lead: 'string', lost: none, strings: 3, breath: true, transpose: 0, cutoffHz: 1500, level: 1 },
  { stepMs: 284, lead: 'reed', lost: (i) => i % 9 === 7, strings: 3, breath: true, transpose: -2, cutoffHz: 980, level: 0.95 },
  { stepMs: 306, lead: 'glass', lost: (i) => i % 5 === 3, strings: 2, breath: false, transpose: 0, cutoffHz: 1900, level: 0.9 },
  { stepMs: 330, lead: 'string', lost: (i) => i % 3 === 1, strings: 1, breath: false, transpose: -4, cutoffHz: 760, level: 0.85 },
  { stepMs: 322, lead: 'hum', lost: none, strings: 3, breath: true, transpose: -5, cutoffHz: 1100, level: 1 },
];

/** What the radio on Mara's table picks up: the tune alone, thin and far, with holes in it. */
export const TITLE_THEME: HomeTheme = {
  stepMs: 340, lead: 'reed', lost: (i) => i % 7 === 5, strings: 1, breath: false, transpose: -2, cutoffHz: 1250, level: 0.8,
};

export const homeThemeFor = (actsDone: number): HomeTheme => HOME_THEMES[Math.max(0, Math.min(HOME_THEMES.length - 1, Math.floor(actsDone) || 0))];

/** A note with its own attack, for whatever does not get plucked. */
function sustain(bus: AudioBusContext, type: OscillatorType, freq: number, sec: number, volume: number, cutoffHz: number, sway: number): void {
  const { ctx, musicGain, delaySend } = bus;
  if (!ctx || !musicGain || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const end = now + sec;
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoffHz;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.14, sec * 0.3));
  gain.gain.setValueAtTime(volume, Math.max(now + 0.15, end - sec * 0.35));
  gain.gain.linearRampToValueAtTime(0.0001, end);
  filter.connect(gain);
  gain.connect(musicGain);
  if (delaySend) gain.connect(delaySend);
  for (const detune of [-sway, sway]) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq * 2 ** (detune / 1200);
    osc.connect(filter);
    osc.start(now);
    osc.stop(end + 0.02);
  }
}

function playLead(bus: AudioBusContext, theme: HomeTheme, semitones: number, eighths: number): void {
  const freq = hz(semitones + theme.transpose);
  const sec = (eighths * theme.stepMs) / 1000;
  const v = theme.level;
  if (theme.lead === 'string') {
    playMusicTone(bus, freq, Math.max(0.9, sec * 1.3), 'triangle', 0.07 * v, undefined, theme.cutoffHz * 1.4, true);
    playMusicTone(bus, freq * 2, 0.35, 'sine', 0.014 * v, undefined, 2600, false);
  } else if (theme.lead === 'glass') {
    playMusicTone(bus, freq * 2, Math.max(1.2, sec * 1.6), 'sine', 0.042 * v, undefined, 3200, true);
    playMusicTone(bus, freq * 5.4, 0.25, 'sine', 0.006 * v, undefined, 5200, true);
  } else if (theme.lead === 'reed') sustain(bus, 'sawtooth', freq, sec * 0.96, 0.026 * v, theme.cutoffHz, 6);
  else sustain(bus, 'triangle', freq * 0.5, sec * 0.98, 0.06 * v, 520, 3);
}

/** One eighth of the song. `step` grows without end: the song starts again by itself. */
export function playHomeStep(bus: AudioBusContext, theme: HomeTheme, step: number): void {
  const at = step % SONG_STEPS;
  const inBar = at % BAR;
  const index = MELODY.findIndex((note) => note[0] === at);
  if (index >= 0 && !theme.lost(index)) playLead(bus, theme, MELODY[index][1], MELODY[index][2]);
  if (inBar % 2 !== 0) return;

  const [root, kind] = CHORDS[Math.floor(at / BAR)];
  const beat = inBar / 2;
  const base = root + theme.transpose - 12;
  if (beat === 0) {
    playMusicTone(bus, hz(base - 12), 1.1, 'triangle', 0.062 * theme.level, undefined, 420, false);
    // The bellows open under every other bar.
    if (theme.breath && at % (BAR * 2) === 0) sustain(bus, 'sawtooth', hz(base + kind[2]), (BAR * 1.9 * theme.stepMs) / 1000, 0.009 * theme.level, 620, 8);
  } else if (beat < theme.strings || theme.strings === 3) {
    playMusicTone(bus, hz(base + kind[beat]), 0.6, 'triangle', 0.026 * theme.level, undefined, theme.cutoffHz * 0.8, true);
    if (theme.strings === 3) playMusicTone(bus, hz(base + kind[0] + 12), 0.45, 'triangle', 0.014 * theme.level, undefined, theme.cutoffHz * 0.8, true);
  }
}
