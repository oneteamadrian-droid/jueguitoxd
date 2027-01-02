/**
 * Everybody who rests because of the player, in one list: the plates, the people of the five acts and the ones of the
 * roads between them. La Cuenta reads it aloud (`docs/lore/ACTS.md`).
 */
import { ELEVEN_NAMES } from '../../data/interludeScenes';
import { LOS_NUEVE_SOLDIERS } from '../../data/act4Scenes';
import { ECHO_NAME_LIST } from '../../data/echoNames';
import { COUNT_NEEDS, SAHRI_NAMES } from '../../data/endings';
import type { NarrativeMemory } from './narrativeMemory';
import { hasStoryFact, type StoryFactId } from './storyFacts';

export interface PeaceName {
  readonly name: string;
  /** What is said to them, when somebody knows it. */
  readonly memory?: string;
}

const BY_FACT: readonly (readonly [StoryFactId, readonly PeaceName[]])[] = [
  ['act1.montes.relieved', [{ name: 'Montes', memory: 'Aquí el relevo.' }]],
  ['act2.rian.rested', [{ name: 'Rian Aldana', memory: 'La manta era de los dos.' }]],
  ['act2.olmedo.rested', [{ name: 'Berta Olmedo', memory: 'No estaba mal hecho.' }]],
  ['act3.nera.rested', [{ name: 'Nera' }]],
  ['act4.ada.rested', [{ name: 'Ada Rivas', memory: 'Iluminaste la carretera para mil ciento cuarenta.' }]],
  ['act4.watch.relieved', Object.values(LOS_NUEVE_SOLDIERS).map(({ name, trueMemory }) => ({ name, memory: trueMemory }))],
  ['inter.diques.named', ELEVEN_NAMES.map((name) => ({ name }))],
];

export type PeaceMemory = Pick<NarrativeMemory, 'facts' | 'restedNames'>;

/** In the order they were laid to rest within each kind, without repeats. */
export function listPeaceNames(memory: PeaceMemory): PeaceName[] {
  const out: PeaceName[] = ECHO_NAME_LIST
    .filter((e) => memory.restedNames.includes(e.id) || (e.id === 'lia_estevez' && hasStoryFact(memory, 'act1.lia.rested')))
    .map((e) => ({ name: e.name, memory: e.recognition }));
  for (const [fact, names] of BY_FACT) {
    if (hasStoryFact(memory, fact)) out.push(...names.filter((n) => !out.some((o) => o.name === n.name)));
  }
  return out;
}

/** What is still missing for the list to be read, or an empty list when nothing is. */
export function missingForTheCount(memory: Pick<NarrativeMemory, 'facts' | 'restedNames' | 'fallenAllies' | 'act1GateSacrificedAllyId'>): string[] {
  const has = (f: StoryFactId): boolean => hasStoryFact(memory, f);
  const lost = new Set(memory.fallenAllies);
  if (has('act1.gate.sacrificed') && memory.act1GateSacrificedAllyId) lost.add(memory.act1GateSacrificedAllyId);
  const missing: string[] = [];
  if (listPeaceNames(memory).length < COUNT_NEEDS.names) missing.push('names');
  if ([...lost].some((id) => !memory.restedNames.includes(id))) missing.push('fallen');
  if (!memory.restedNames.includes('lia_estevez') && !has('act1.lia.rested')) missing.push('lia');
  if (!has('act3.nera.rested') && !has('act2.rian.rested')) missing.push('nera_or_rian');
  if (!has('act4.ada.rested')) missing.push('ada');
  if (!has('act4.echo.believed')) missing.push('echo');
  if (!has('act3.mara.confessed')) missing.push('mara');
  if (has('act4.watch.enlisted') || has('act4.watch.deceived')) missing.push('watch');
  return missing;
}

/** The list as it is read, with the names of the other shore when the player came along it. */
export function listNamesToRead(memory: Pick<NarrativeMemory, 'facts' | 'restedNames' | 'activeRouteId'>): PeaceName[] {
  const names = listPeaceNames(memory);
  return memory.activeRouteId === 'la_orilla' ? [...names, ...SAHRI_NAMES.map((name) => ({ name }))] : names;
}
