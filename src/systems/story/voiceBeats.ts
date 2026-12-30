/**
 * What can be done on getting to whoever called on the radio (`../radioVoices.ts`): get them out, stay with them, find
 * their set still on, or say to one of the dead the thing that only they remember.
 */
import type { World } from '../../core/World';
import { addRegionMark, hasRegionMark } from '../../core/worldRegion/regionMarks';
import { LIVING_VOICES, RADIO_TEXTS, RADIO_VOICES, type LivingVoice, type RadioVoice } from '../../data/radioVoices';
import { getRouteRoom } from '../../data/routeRooms';
import { restedRoomMark } from '../infectionState';
import { endVoice, getSignalHere, isLate, isMemoryKnown, isVoiceRoomCalm, planVoiceSpot, readMark, voiceEndMark, type VoiceSignal } from '../radioVoices';
import { raiseRiftPressure } from '../riftPressure';
import { getActiveWorldRegion } from '../worldRegionRuntime';
import { hasCure, spendCure } from './cures';
import type { StoryAnchor, StoryBeat, StoryBeatContext } from './storyBeatTypes';
import { isStoryTalking, type StoryLine } from './storyLinePlayer';

const QUOTE = /^«(.*)»$/;

/** What is said between quotes is said by them; the rest is what is seen. */
export function voiceLines(voice: RadioVoice, lines: readonly string[]): readonly StoryLine[] {
  return lines.map((line) => {
    const said = line.match(QUOTE);
    return said ? { speaker: voice.id, text: said[1] } : { speaker: 'narrator', text: line };
  });
}

/** The signal of this voice, if it is the one of this room and the room is quiet. */
function here(ctx: StoryBeatContext, voice: RadioVoice): VoiceSignal | null {
  const s = getSignalHere(ctx.world);
  const active = s?.voice.id === voice.id ? getActiveWorldRegion(ctx.world) : null;
  return active && isVoiceRoomCalm(ctx.world, active.sector, active.state) ? s : null;
}

/** The radio stands there for everybody: the scene goes on it. */
const AT_RADIO: StoryAnchor = { exact: planVoiceSpot };

const calling = (ctx: StoryBeatContext, v: LivingVoice): boolean => {
  const s = here(ctx, v);
  return s !== null && s.role === 'living' && s.end === null;
};

const rescues = LIVING_VOICES.map((v): StoryBeat => ({
  id: `voz:${v.id}`, at: AT_RADIO, done: (ctx) => !calling(ctx, v),
  opening: voiceLines(v, [v.id === 'olalla' ? v.near : `«${v.near}»`]),
  choices: [
    {
      id: `${v.id}:sacar`, label: v.save.label,
      locked: ({ world }) => (v.needs === 'cure' && !hasCure(world) ? RADIO_TEXTS.noCure : null),
      run: (world) => {
        if (v.needs === 'cure') spendCure(world);
        endVoice(world, v.id, 'saved');
        world.bus.emit('radioFreed', { x: world.player.x });
        return voiceLines(v, v.save.lines);
      },
    },
    {
      id: `${v.id}:quedarse`, label: RADIO_TEXTS.stay,
      hidden: ({ world }) => v.needs !== 'cure' || hasCure(world),
      run: (world) => {
        endVoice(world, v.id, 'kept');
        return voiceLines(v, v.kept);
      },
    },
  ],
}));

const lates = LIVING_VOICES.map((v): StoryBeat => ({
  id: `voz:${v.id}:tarde`, at: AT_RADIO,
  done: (ctx) => {
    const s = here(ctx, v);
    return !s || !isLate(s) || hasRegionMark(ctx.world.runtime.worldRegion, readMark(v.id));
  },
  collect: { label: v.late.label, run: (world) => { addRegionMark(world.runtime.worldRegion, readMark(v.id)); return voiceLines(v, v.late.lines); } },
}));

function layToRest(world: World, v: RadioVoice): void {
  const active = getActiveWorldRegion(world)!;
  endVoice(world, v.id, 'rested');
  for (const g of active.sector.gates) if (!getRouteRoom(g.targetSectorId)) addRegionMark(active.state, restedRoomMark(g.targetSectorId));
  addRegionMark(active.state, restedRoomMark(active.sector.id));
  world.bus.emit('radioRested', { x: world.player.x });
}

/** Any of them can end up among the dead. */
const rests = RADIO_VOICES.map((v): StoryBeat => ({
  id: `voz:${v.id}:nombre`, at: AT_RADIO,
  done: (ctx) => { const s = here(ctx, v); return !s || s.role !== 'dead' || s.end !== 'sprung'; },
  ready: (ctx) => !isStoryTalking(ctx.world),
  opening: [{ speaker: 'narrator', text: RADIO_TEXTS.deadRadio }],
  choices: v.memory.options.map((label, i) => ({
    id: `${v.id}:m${i}`, label: `${v.name.split(' ')[0]}: ${label.charAt(0).toLowerCase()}${label.slice(1)}`,
    locked: () => (isMemoryKnown(v) ? null : RADIO_TEXTS.neverMet),
    run: (world) => {
      if (i === v.memory.own) {
        layToRest(world, v);
        return voiceLines(v, v.memory.rest);
      }
      addRegionMark(world.runtime.worldRegion, voiceEndMark(v.id, 'wrong'));
      raiseRiftPressure(world);
      return voiceLines(v, RADIO_TEXTS.wrong);
    },
  })),
}));

export const VOICE_BEATS: readonly StoryBeat[] = [...rescues, ...lates, ...rests];
