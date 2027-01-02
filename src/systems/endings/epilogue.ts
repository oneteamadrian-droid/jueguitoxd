/** Which plates come after an ending, and the clock that turns them. */
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import { listPeaceNames } from '../../core/narrative/peaceLedger';
import { hasStoryFact } from '../../core/narrative/storyFacts';
import type { World } from '../../core/World';
import { PLATE_SCENES, PLATES, isPlateId, type PlateId } from '../../data/epilogue';
import { queueStoryLines } from '../story/storyLinePlayer';
import { isSquadLost, type EndingMemory } from './endingRules';
import type { EndingState } from './endingState';

type EpilogueEnding = Pick<EndingState, 'id' | 'variant'>;

/** `doorDead`: who stayed outside in La Última Guardia. Their plate is the one of whoever has no rest. */
export function composePlates(memory: EndingMemory, ending: EpilogueEnding, doorDead: readonly string[] = []): PlateId[] {
  const has = (f: Parameters<typeof hasStoryFact>[1]): boolean => hasStoryFact(memory, f);
  const out: PlateId[] = [];
  if (ending.id === 'relief') out.push(ending.variant === 0 ? 'relief_sugar' : 'relief_night');
  if (ending.id === 'count') out.push('count_wall');

  if (doorDead.includes('ilsa')) out.push('ilsa_unrested');
  else if (!isSquadLost(memory, 'ilsa')) out.push('ilsa_alive');
  else out.push(memory.restedNames.includes('ilsa') ? 'ilsa_rested' : 'ilsa_unrested');
  if (!isSquadLost(memory, 'teo')) {
    if (!doorDead.includes('teo')) out.push('teo_alive');
  } else if (memory.restedNames.includes('teo')) out.push('teo_rested');
  if (has('act2.nadir.joined') && !doorDead.includes('nadir')) out.push('nadir');
  else if (memory.fallenAllies.includes('nadir')) out.push('nadir_lost');
  if (has('act3.anhel.joined') && !doorDead.includes('anhel')) out.push('anhel');
  else if (memory.fallenAllies.includes('anhel')) out.push('anhel_lost');
  if (has('act3.nera.rested')) out.push('orin_rested');
  else if (has('act3.nera.delivered')) out.push('orin_delivered');
  out.push(has('act4.watch.relieved') ? 'kael_dry' : 'kael_rain');
  out.push(has('act2.forge.burning') ? 'korvus_marks' : 'korvus_spoon');
  if (has('act3.seren.told')) out.push('vex_contract');
  else if (has('act3.seren.shielded')) out.push('seren_gone');
  out.push(has('act5.ishune.freed') ? 'veyra_cups' : 'veyra_cord');
  if (has('act4.watch.deceived')) out.push('nine');
  out.push(ending.id === 'silence' ? 'amarra_dark' : has('act2.forge.doused') ? 'amarra_oil' : 'amarra_lamps');
  out.push(ending.id === 'relief' ? 'mara_seven' : 'mara_six');
  return out;
}

export const currentPlate = (st: EndingState): PlateId | null => {
  const id = st.plates[st.plate];
  return id !== undefined && isPlateId(id) ? id : null;
};

/** Nobody turns two plates by holding the key. */
const MIN_PLATE_SEC = 1.6;
const SUGAR_HOLD_SEC = 1.6;
const SUGAR_AFTER_SEC = 6.5;
const WORD_SEC = 9;

export function beginEpilogue(world: World, st: EndingState, memory: EndingMemory, doorDead: readonly string[]): void {
  Object.assign(st, { plates: composePlates(memory, st, doorDead), plate: 0, clock: 0, hold: 0, target: -1, word: '', cast: [], dark: 1 });
  st.mem.turn = 0;
  openPlate(world, st);
}

function openPlate(world: World, st: EndingState): void {
  st.clock = 0;
  st.hold = 0;
  st.target = -1;
  const id = currentPlate(st);
  if (id === 'relief_sugar') {
    st.target = 0;
    queueStoryLines(world, [PLATE_SCENES.sugar.who]);
  }
  if (id === 'count_wall') queueStoryLines(world, [PLATE_SCENES.wall.ask]);
}

/** Names that can be said before the wall. The words of each one come with it. */
export const listWallNames = (memory: Pick<NarrativeMemory, 'facts' | 'restedNames'>): { name: string; memory: string }[] =>
  listPeaceNames(memory).filter((n) => n.memory).map((n) => ({ name: n.name, memory: n.memory! }));

/** The only word that Tres says in the whole game. Host and solo. */
export function sayWallName(st: EndingState, name: string, memory: Pick<NarrativeMemory, 'facts' | 'restedNames'>): boolean {
  if (currentPlate(st) !== 'count_wall' || st.word || st.clock < MIN_PLATE_SEC) return false;
  if (!listWallNames(memory).some((n) => n.name === name)) return false;
  st.word = name;
  st.clock = 0;
  return true;
}

export const askNextPlate = (st: EndingState): void => void (st.mem.turn = 1);

/** Returns true after the last one. */
export function tickEpilogue(world: World, st: EndingState, held: boolean, dt: number): boolean {
  const id = currentPlate(st);
  if (!id) return true;
  const turned = st.mem.turn === 1 && st.clock > MIN_PLATE_SEC;
  st.mem.turn = 0;
  let over = turned || st.clock > PLATES[id].sec;
  if (id === 'relief_sugar') {
    over = false;
    if (st.target === 0) {
      st.hold = held && st.clock > 2 ? st.hold + dt / SUGAR_HOLD_SEC : Math.max(0, st.hold - dt);
      if (st.hold >= 1 || st.clock > PLATES[id].sec) {
        st.target = 1;
        st.hold = 1;
        st.clock = 0;
        queueStoryLines(world, [PLATE_SCENES.sugar.good]);
      }
    } else over = st.clock > SUGAR_AFTER_SEC;
  }
  if (id === 'count_wall') {
    over = Boolean(st.word) && st.clock > WORD_SEC;
    if (!st.word && st.clock > PLATES[id].sec) {
      // The list was read: if nobody chooses, it is the first who was laid to rest.
      over = st.mem.nobody === 1;
      st.mem.nobody = 1;
    }
  }
  if (!over) return false;
  st.plate += 1;
  if (st.plate >= st.plates.length) return true;
  openPlate(world, st);
  return false;
}
