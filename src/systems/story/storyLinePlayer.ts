/**
 * Story subtitles: one line at a time, with who says it. Lines wait for each other and for a boss that is talking.
 * They travel through `world.encounter.bossTaunt`, so co-op guests already receive them.
 */
import type { World } from '../../core/World';
import { isVoiceId, RADIO_VOICE_MAP } from '../../data/radioVoices';
import { isStagedSceneOn } from '../../core/narrative/sceneDirector';
import { ACT1_LAMP_AMBER_HEX, UI_ROLE_HEX } from '../../data/visualPalette';

export interface StoryLine {
  readonly speaker: string;
  readonly text: string;
  readonly pauseAfterSec?: number;
}

export interface StoryVoiceHud {
  /** Empty for the narrator. */
  readonly name: string;
  readonly color: string;
  readonly text: string;
}

const MIN_LINE_SEC = 2.2;
const SEC_PER_CHAR = 0.06;

/** Everyone who talks in the scenes. A speaker that is not here is shown without a name. */
const SPEAKER_NAMES: Readonly<Record<string, string>> = {
  ada: 'Ada Rivas', anhel: 'Hermano Anhel', net: 'Una voz de la red', centinela: 'Montes', ciro_vela: 'Ciro Vela', coro: 'El coro',
  echo: 'El primer eco', ilsa: 'Ilsa', ishune: 'Ishune', kael: 'Comandante Kael', korvus: 'Korvus', leal: 'Goran Leal',
  lia: 'Lía', mara: 'Médica Mara', marga: 'Marga Soler', montes: 'Montes', nadir: 'Nadir', nera: 'Nera',
  olmedo: 'Berta Olmedo', orin: 'Orin', orrem_dal: 'Orrem Dal', osvaldo: 'Osvaldo', enfermero: 'Enfermero',
  seren: 'Seren', sovereign: 'Soberano de Vidrio', teo: 'Teo', vex: 'Vex', veyra: 'Veyra', voss: 'Ilyan Voss',
  yhara: 'Yhara Dal', weapon: 'El arma', voss_tape: 'La cinta de Voss', gate_woman: 'Una mujer del fondo', watch_soldier: 'Un soldado', ally: 'Una voz conocida', voz_sahri: 'Voz sahri', brun: 'Brun',
};

export const speakerName = (speaker: string): string =>
  SPEAKER_NAMES[speaker.toLowerCase()] ?? (isVoiceId(speaker) ? RADIO_VOICE_MAP[speaker].name : '');

interface PlayerState {
  queue: StoryLine[];
  current: StoryLine | null;
  remainingSec: number;
  /** Last line with a known speaker, whoever put it on screen. */
  voice: { text: string; speaker: string } | null;
}

const states = new WeakMap<World, PlayerState>();

function stateOf(world: World): PlayerState {
  let st = states.get(world);
  if (!st) states.set(world, (st = { queue: [], current: null, remainingSec: 0, voice: null }));
  return st;
}

export function storyLineDurationSec(line: StoryLine): number {
  return Math.max(MIN_LINE_SEC, line.text.length * SEC_PER_CHAR, line.pauseAfterSec ?? 0);
}

/** A scene that repeats its last line to answer it does not show that line twice. */
export function queueStoryLines(world: World, lines: readonly StoryLine[]): void {
  const st = stateOf(world);
  for (const line of lines) {
    const last = st.queue.length > 0 ? st.queue[st.queue.length - 1] : st.current ?? st.voice;
    if (line.text && line.text !== last?.text) st.queue.push(line);
  }
}

/** An order in the middle of a fight does not wait for what was left to say. */
export function interruptStoryLines(world: World, lines: readonly StoryLine[]): void {
  const st = stateOf(world);
  st.queue = [];
  st.remainingSec = 0;
  queueStoryLines(world, lines);
}

/** A scene that is being seen counts: whatever waits for the words to end waits for it too. */
export function isStoryTalking(world: World): boolean {
  if (isStagedSceneOn(world)) return true;
  const st = states.get(world);
  return Boolean(st && (st.current || st.queue.length > 0));
}

export function clearStoryLines(world: World): void {
  states.delete(world);
}

/** For systems that put their own line on screen (bosses and their endings): remembers who said it. */
export function noteStoryVoice(world: World, speaker: string, text: string): void {
  stateOf(world).voice = { speaker, text };
}

/** Who says what is on screen now, when it is known. */
export function getStorySpeaker(world: World): string | null {
  const voice = states.get(world)?.voice;
  return voice && world.encounter.bossTauntTimer > 0 && voice.text === world.encounter.bossTaunt ? voice.speaker : null;
}

function show(world: World, st: PlayerState): void {
  if (!st.current) return;
  world.encounter.bossTaunt = st.current.text;
  world.encounter.bossTauntTimer = Math.max(0.1, st.remainingSec);
}

export function updateStoryLinePlayer(world: World, dt: number): void {
  const st = states.get(world);
  if (!st || dt <= 0 || (!st.current && st.queue.length === 0) || isStagedSceneOn(world)) return;
  const enc = world.encounter;
  const other = enc.bossTauntTimer > 0 && enc.bossTaunt !== '' && enc.bossTaunt !== st.current?.text;
  if (other) return; // A boss is talking: the scene holds its line and says it afterwards.
  if (st.current) {
    st.remainingSec -= dt;
    if (st.remainingSec > 0) {
      show(world, st);
      return;
    }
    st.current = null;
    enc.bossTaunt = '';
    enc.bossTauntTimer = 0;
  }
  const next = st.queue.shift();
  if (!next) return;
  st.current = next;
  st.remainingSec = storyLineDurationSec(next);
  st.voice = { speaker: next.speaker, text: next.text };
  show(world, st);
}

/** What the subtitle shows now, with or without a boss alive. */
export function buildStoryVoiceHud(world: World, boss: { readonly name: string; readonly sigilColor: string } | null): StoryVoiceHud | null {
  const { bossTaunt: text, bossTauntTimer } = world.encounter;
  if (!text || bossTauntTimer <= 0) return null;
  const voice = states.get(world)?.voice;
  if (voice?.text === text) {
    const name = speakerName(voice.speaker);
    return { name, color: name ? ACT1_LAMP_AMBER_HEX : UI_ROLE_HEX, text };
  }
  return { name: boss?.name ?? '', color: boss?.sigilColor ?? UI_ROLE_HEX, text };
}
