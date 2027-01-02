/**
 * The radio in the hand of Tres (`docs/design/ENTREGA_RADIO.md`): holding [T] raises it, the needle is where the player
 * looks, and each voice breathes, speaks and waits on its own time. It belongs to whoever holds it and never travels:
 * a guest turns their own. The only thing it decides, on the host, is that somebody was heard or answered.
 */
import type { World } from '../core/World';
import { ACT1_LAMP_AMBER_HEX } from '../data/visualPalette';
import { BREATH_RULES as BREATH, DIAL_RULES as DIAL } from '../data/radioVoiceRules';
import { isLivingVoice, RADIO_TEXTS, type RadioVoice, type VoiceId } from '../data/radioVoices';
import { SeededRng } from '../engine/SeededRng';
import { isDescentRadioDead } from './descentState';
import { airOf, answerVoice, fightsLeft, getVoiceSignals, hearVoice, isLate, isOnAir, planVoiceSpot, voiceActOf, wayTo, type VoiceSignal } from './radioVoices';
import { getActiveRiftPressure } from './riftPressureRuntime';
import type { StoryVoiceHud } from './story/storyLinePlayer';
import { normalizeAngleDiff } from './weapons/weaponBallistics';
import { getActiveWorldRegion } from './worldRegionRuntime';

/** What has to sound. `clarity` goes from 0 to 1. */
export type DialCue =
  | { readonly kind: 'raise' | 'lower' }
  | { readonly kind: 'breath'; readonly voice: RadioVoice; readonly sec: number; readonly clarity: number; readonly copied: boolean }
  | { readonly kind: 'syllable'; readonly voice: RadioVoice; readonly clarity: number }
  | { readonly kind: 'knock' | 'scratch'; readonly clarity: number };

export interface DialInput {
  readonly held: boolean;
  /** Nothing else owns the key now. A press that started in a scene is of the scene until it is let go. */
  readonly free: boolean;
  readonly aim: number;
  /** The player wants to be somewhere else: the radio goes down until the next press. */
  readonly dash: boolean;
  /** Somebody is already speaking to Tres: the dial waits. */
  readonly busy: boolean;
  /** Two knocks to whoever is waiting for them. True if somebody was: that press does not raise the radio. */
  readonly knock: () => boolean;
}

type Step = 'greet' | 'breath' | 'line' | 'gap';

interface DialState {
  /** Outing of what is remembered below. */
  air: string | null;
  isPressed: boolean;
  heldSec: number;
  /** 0 to 1: what is seen of the ring. */
  raised: number;
  isUp: boolean;
  isRefused: boolean;
  aim: number;
  tunedId: VoiceId | null;
  clarity: number;
  step: Step;
  stepSec: number;
  stepLength: number;
  text: string;
  /** When each knock of the text sounds. */
  knocks: readonly number[];
  /** Clarity added up over the line on air. */
  claritySum: number;
  nextSyllable: number;
  lastBreath: number;
  readonly understood: Map<VoiceId, Set<string>>;
  readonly greeted: Set<VoiceId>;
  /** Whoever two knocks would go to, and for how long. */
  answerId: VoiceId | null;
  answerSec: number;
  reply: { readonly voice: RadioVoice; readonly text: string; wait: number; left: number } | null;
  readonly trace: Float32Array;
  head: number;
  traceClock: number;
  readonly rng: SeededRng;
}

/** What the canvas draws. */
export interface DialView {
  readonly raised: number;
  readonly aim: number;
  readonly clarity: number;
  readonly trace: Float32Array;
  readonly head: number;
}

const dials = new WeakMap<World, DialState>();

function dialOf(world: World): DialState {
  let d = dials.get(world);
  if (!d) {
    d = {
      air: null, isPressed: false, heldSec: 0, raised: 0, isUp: false, isRefused: false, aim: 0, tunedId: null, clarity: 0,
      step: 'breath', stepSec: 0, stepLength: 0, text: '', knocks: [], claritySum: 0, nextSyllable: 0, lastBreath: 0,
      understood: new Map(), greeted: new Set(), answerId: null, answerSec: 0, reply: null,
      trace: new Float32Array(DIAL.traceSize), head: 0, traceClock: 0, rng: new SeededRng('dial'),
    };
    dials.set(world, d);
  }
  return d;
}

/** The radio only goes up where there is somebody to look for. */
export const canRaiseRadio = (world: World): boolean => voiceActOf(world) !== null;
export const isRadioUp = (world: World): boolean => dials.get(world)?.isUp ?? false;
export function getDialView(world: World): DialView | null {
  const d = dials.get(world);
  return d && d.raised > 0 ? d : null;
}

export interface DialSignal {
  readonly signal: VoiceSignal;
  readonly bearing: number;
  /** As clear as it gets from here. */
  readonly best: number;
}

/** Where on the dial each voice is: its spot in this room, or the first door towards it. */
export function readDialSignals(world: World): readonly DialSignal[] {
  const active = getActiveWorldRegion(world);
  if (!active || isDescentRadioDead(world) || world.runtime.ending) return [];
  const { region, state } = active;
  const me = world.getLocalPlayer();
  const doors = new Map<string, number>();
  const out: DialSignal[] = [];
  for (const signal of getVoiceSignals(world)) {
    if (!isOnAir(signal)) continue;
    const way = wayTo(region, state, state.activeSectorId, signal.sectorId);
    if (!way) continue;
    const at = way.gate
      ? { x: way.gate.x + way.gate.width * 0.5, y: way.gate.y + way.gate.height * 0.5 }
      : planVoiceSpot(region.sectorById[signal.sectorId]);
    if (!at) continue;
    out.push({
      signal, bearing: Math.atan2(at.y - me.y, at.x - me.x),
      best: DIAL.clearByRooms[Math.min(way.rooms.length, DIAL.clearByRooms.length - 1)],
    });
    if (way.gate) doors.set(way.gate.id, (doors.get(way.gate.id) ?? 0) + 1);
  }
  const shared = [...doors.values()].some((n) => n > 1);
  return shared ? out.map((s, i) => ({ ...s, bearing: s.bearing + (i % 2 === 0 ? -1 : 1) * DIAL.sameDoorRad })) : out;
}

/** 1 pointing at it, 0 with nothing but noise. */
export function alignment(aim: number, bearing: number): number {
  const off = Math.abs(normalizeAngleDiff(aim, bearing));
  return Math.max(0, Math.min(1, (DIAL.alignLostRad - off) / (DIAL.alignLostRad - DIAL.alignFullRad)));
}

/** The dead learn to breathe from Pressure 3, and by Act 3 all of them know: always the same breath. */
export function breathOf(world: World, s: VoiceSignal, last: number, rng: SeededRng): number {
  if (isLate(s)) return 0;
  if (s.role === 'dead') return getActiveRiftPressure(world) >= BREATH.copyPressure || (voiceActOf(world) ?? 1) >= BREATH.copyAct ? BREATH.copiedSec : 0;
  const [low, high] = BREATH[s.voice.breath];
  const next = low + rng.next() * (high - low);
  // Never the same twice: too close to the one before moves away from it.
  const apart = (high - low) * 0.22;
  if (Math.abs(next - last) >= apart) return next;
  return last + apart <= high ? last + apart : last - apart;
}

function lineOf(world: World, d: DialState, s: VoiceSignal): string {
  const { voice } = s;
  if (isLate(s)) return RADIO_TEXTS.openCarrier;
  const known = d.understood.get(voice.id);
  if (s.role === 'dead' || !isLivingVoice(voice)) return voice.last[(known?.size ?? 0) % voice.last.length];
  if (fightsLeft(world, s) === 0) return known?.has(voice.fading) ? RADIO_TEXTS.breathing : voice.fading;
  return voice.calls.find((c) => !known?.has(c)) ?? RADIO_TEXTS.breathing;
}

function begin(world: World, d: DialState, s: VoiceSignal, step: Step, cues: DialCue[]): void {
  d.step = step;
  d.stepSec = 0;
  if (step === 'greet') {
    d.greeted.add(s.voice.id);
    d.stepLength = 1.6;
    d.text = RADIO_TEXTS.knocksFirst;
    d.knocks = knocksIn(d.text);
  } else if (step === 'breath') {
    const sec = breathOf(world, s, d.lastBreath, d.rng);
    d.lastBreath = sec;
    // Where nobody breathes there is the same wait, flat.
    d.stepLength = sec || BREATH.copiedSec;
    if (sec > 0) cues.push({ kind: 'breath', voice: s.voice, sec, clarity: d.clarity, copied: s.role === 'dead' });
  } else if (step === 'line') {
    d.stepLength = BREATH.lineSec;
    d.text = lineOf(world, d, s);
    d.claritySum = 0;
    d.nextSyllable = 0;
    d.knocks = knocksIn(d.text);
  } else {
    d.stepLength = BREATH.gapSec;
  }
}

const isSpoken = (text: string): boolean => !text.startsWith('(');
const talkSec = (text: string): number => Math.min(BREATH.lineSec - 0.35, 0.6 + text.length * 0.045);

const HOW_MANY: Readonly<Record<string, number>> = { Un: 1, Dos: 2, Tres: 3 };
/** Whoever cannot speak is written as what is heard, and that is what sounds: with one knock there is no second. */
export function knocksIn(text: string): readonly number[] {
  const count = HOW_MANY[text.match(/^\((Un|Dos|Tres) golpes?\./)?.[1] ?? ''] ?? 0;
  const times = Array.from({ length: count }, (_, i) => i * DIAL.knockGapSec);
  return text.includes('Uno más') ? [...times, DIAL.strayKnockSec] : times;
}
const isScratch = (text: string): boolean => text.startsWith('(Una uña');

/** What sounds between two moments of a line that nobody says. */
function rap(d: DialState, text: string, knocks: readonly number[], from: number, to: number, clarity: number, cues: DialCue[]): void {
  for (const at of knocks) if (at >= from && at < to) cues.push({ kind: 'knock', clarity });
  if (!isScratch(text) || to > DIAL.scratchSec) return;
  d.nextSyllable -= to - from;
  if (d.nextSyllable > 0) return;
  d.nextSyllable = 0.16 + d.rng.next() * 0.2;
  cues.push({ kind: 'scratch', clarity });
}

function speak(d: DialState, voice: RadioVoice, dt: number, cues: DialCue[]): void {
  if (!isSpoken(d.text) || voice.pitchHz === 0 || d.stepSec > talkSec(d.text)) return;
  d.nextSyllable -= dt;
  if (d.nextSyllable > 0) return;
  d.nextSyllable = 0.13 + d.rng.next() * 0.12;
  cues.push({ kind: 'syllable', voice, clarity: d.clarity });
}

function tune(world: World, d: DialState, dt: number, cues: DialCue[]): void {
  let best: { readonly s: DialSignal; readonly clarity: number } | null = null;
  for (const s of readDialSignals(world)) {
    // Once on a voice, the other has to be clearly better.
    const clarity = alignment(d.aim, s.bearing) * s.best;
    const weight = clarity + (s.signal.voice.id === d.tunedId ? 0.08 : 0);
    if (clarity > 0 && (!best || weight > best.clarity)) best = { s, clarity: weight };
  }
  const signal = best?.s.signal ?? null;
  const target = best ? alignment(d.aim, best.s.bearing) * best.s.best : 0;
  d.clarity += (target - d.clarity) * Math.min(1, dt * 9);
  if (!signal) {
    d.tunedId = null;
    d.text = '';
    return;
  }
  if (signal.voice.id !== d.tunedId) {
    d.tunedId = signal.voice.id;
    d.text = '';
    // The noise has to open before there is anything to hear.
    begin(world, d, signal, 'gap', cues);
    d.stepLength = 0.35;
  }
  const { voice } = signal;
  if (signal.role === 'dead' && voiceActOf(world) === 3 && !d.greeted.has(voice.id) && d.clarity >= DIAL.hearClarity) begin(world, d, signal, 'greet', cues);
  if (d.step === 'line' || d.step === 'greet') rap(d, d.text, d.knocks, d.stepSec, d.stepSec + dt, d.clarity, cues);
  d.stepSec += dt;
  if (d.step === 'line') {
    d.claritySum += d.clarity * dt;
    speak(d, voice, dt, cues);
  }
  if (d.stepSec < d.stepLength) return;
  if (d.step === 'greet') {
    d.text = '';
    begin(world, d, signal, 'gap', cues);
  } else if (d.step === 'breath') begin(world, d, signal, 'line', cues);
  else if (d.step === 'gap') begin(world, d, signal, 'breath', cues);
  else {
    if (d.claritySum / d.stepLength >= DIAL.hearClarity) {
      if (!isLate(signal)) {
        const known = d.understood.get(voice.id) ?? new Set<string>();
        // The dead count how many times they said it.
        known.add(signal.role === 'dead' ? `${known.size}` : d.text);
        d.understood.set(voice.id, known);
        d.answerId = voice.id;
        hearVoice(world, voice.id);
      }
    }
    d.text = '';
    begin(world, d, signal, 'gap', cues);
  }
}

/** How much the trace moves now: noise, a breath that swells, or somebody speaking. */
function amplitude(d: DialState): number {
  const noise = (d.rng.next() - 0.5) * 0.7 * (1 - d.clarity);
  if (!d.tunedId) return noise;
  const t = d.stepLength > 0 ? d.stepSec / d.stepLength : 0;
  let voice = 0;
  if (d.step === 'breath' && d.lastBreath > 0) voice = d.lastBreath > BREATH.human[1] ? Math.abs(Math.sin(t * Math.PI * 2)) : Math.sin(Math.min(1, t) * Math.PI);
  else if (d.step !== 'line' && d.step !== 'greet') voice = 0;
  else if (d.knocks.some((at) => d.stepSec >= at && d.stepSec < at + 0.07)) voice = 1;
  else if (isScratch(d.text) && d.stepSec < DIAL.scratchSec) voice = d.rng.next() * 0.34;
  else if (isSpoken(d.text) && d.stepSec < talkSec(d.text)) voice = 0.18 + d.rng.next() * 0.4;
  return noise + voice * d.clarity;
}

function writeTrace(d: DialState, dt: number): void {
  d.traceClock += dt * DIAL.traceHz;
  while (d.traceClock >= 1) {
    d.traceClock -= 1;
    d.head = (d.head + 1) % d.trace.length;
    d.trace[d.head] = amplitude(d);
  }
}

function lower(d: DialState, cues: DialCue[]): void {
  if (!d.isUp) return;
  d.isUp = false;
  d.answerSec = d.answerId ? DIAL.answerSec : 0;
  d.tunedId = null;
  d.text = '';
  cues.push({ kind: 'lower' });
}

function tickReply(d: DialState, dt: number, cues: DialCue[]): void {
  const r = d.reply;
  if (!r) return;
  if (r.wait > 0) {
    const before = r.wait;
    r.wait -= dt;
    // The living take air first.
    if (before > 0.6 && r.wait <= 0.6) cues.push({ kind: 'breath', voice: r.voice, sec: 0.5, clarity: 0.9, copied: false });
    return;
  }
  const said = BREATH.lineSec - r.left;
  rap(d, r.text, knocksIn(r.text), said, said + dt, 0.9, cues);
  r.left -= dt;
  if (r.left <= 0) d.reply = null;
  else if (isSpoken(r.text) && r.voice.pitchHz > 0 && BREATH.lineSec - r.left < talkSec(r.text)) {
    d.nextSyllable -= dt;
    if (d.nextSyllable <= 0) {
      d.nextSyllable = 0.13 + d.rng.next() * 0.12;
      cues.push({ kind: 'syllable', voice: r.voice, clarity: 0.9 });
    }
  }
}

/** One fixed step. `tapped`: [T] was let go before the radio went up. */
export function stepRadioDial(world: World, input: DialInput, dt: number): { readonly tapped: boolean; readonly cues: readonly DialCue[] } {
  const d = dialOf(world);
  const cues: DialCue[] = [];
  let tapped = false;
  const air = airOf(world);
  if (d.air !== air) {
    // Another outing: whoever calls starts again, and Tres has not heard anybody yet.
    d.air = air;
    d.understood.clear();
    d.greeted.clear();
    d.answerId = null;
    d.reply = null;
  }
  const isPress = input.held && !d.isPressed;
  d.isPressed = input.held;
  if (isPress && (!input.free || input.knock())) d.isRefused = true;
  const canHold = input.held && input.free && canRaiseRadio(world) && world.getLocalPlayer().hp > 0;
  if (!canHold) {
    tapped = !input.held && d.heldSec > 0 && !d.isUp && !d.isRefused && d.heldSec < DIAL.holdSec;
    d.heldSec = 0;
    if (!input.held) d.isRefused = false;
    lower(d, cues);
  } else {
    d.heldSec += dt;
    if (input.dash && d.isUp) {
      d.isRefused = true;
      lower(d, cues);
    } else if (!d.isUp && !d.isRefused && d.heldSec >= DIAL.holdSec) {
      d.isUp = true;
      d.answerId = null;
      d.reply = null;
      cues.push({ kind: 'raise' });
    }
  }
  d.aim = input.aim;
  if (d.isUp) {
    d.raised = Math.min(1, d.raised + dt / DIAL.raiseSec);
    if (input.busy) {
      d.clarity = Math.max(0, d.clarity - dt * 6);
      d.tunedId = null;
      d.text = '';
    } else tune(world, d, dt, cues);
    writeTrace(d, dt);
  } else {
    d.raised = Math.max(0, d.raised - dt / DIAL.fadeSec);
    d.clarity = Math.max(0, d.clarity - dt * 4);
    d.answerSec = Math.max(0, d.answerSec - dt);
    if (d.answerSec === 0) d.answerId = null;
    tickReply(d, dt, cues);
  }
  return { tapped, cues };
}

/** Two knocks to whoever was just heard. False when there is nobody to answer. */
export function knockToVoice(world: World): boolean {
  const d = dials.get(world);
  const id = d?.answerId;
  const s = id ? getVoiceSignals(world).find((x) => x.voice.id === id) : undefined;
  if (!d || !s || !answerVoice(world, s.voice.id)) return false;
  d.answerId = null;
  d.answerSec = 0;
  // Whoever is alive has to hear it first. The dead already had the answer.
  d.reply = s.role === 'living' && isLivingVoice(s.voice)
    ? { voice: s.voice, text: s.voice.answer, wait: DIAL.replySec, left: BREATH.lineSec }
    : { voice: s.voice, text: s.voice.last[1], wait: 0, left: BREATH.lineSec };
  return true;
}

/** Letters lost to the noise. The same ones while the needle does not move. */
export function throughNoise(text: string, clarity: number): string {
  const step = Math.round(clarity * 8) / 8;
  const lost = Math.max(0, Math.min(0.92, (0.62 - step) / 0.5));
  if (lost === 0) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const luck = ((i * 73 + text.length * 31) % 97) / 97;
    out += /[\p{L}\p{N}]/u.test(c) && luck < lost ? '·' : c;
  }
  return out;
}

/** The words on air, for the same place as every other voice. */
export function buildDialVoiceHud(world: World): StoryVoiceHud | null {
  const d = dials.get(world);
  if (!d) return null;
  const color = ACT1_LAMP_AMBER_HEX;
  if (!d.isUp) return d.reply && d.reply.wait <= 0 ? { name: d.reply.voice.callsign, color, text: d.reply.text } : null;
  if (!d.text || !d.tunedId || d.clarity < 0.12) return null;
  const s = getVoiceSignals(world).find((x) => x.voice.id === d.tunedId);
  if (!s) return null;
  const text = throughNoise(d.text, d.clarity);
  return { name: isSpoken(d.text) ? (s.heard ? s.voice.callsign : RADIO_TEXTS.unnamed) : '', color, text };
}

/** How much the empty channel hisses, from 0 to 1. */
export const dialStatic = (world: World): number => {
  const d = dials.get(world);
  return d ? d.raised * (1 - d.clarity * 0.82) : 0;
};
