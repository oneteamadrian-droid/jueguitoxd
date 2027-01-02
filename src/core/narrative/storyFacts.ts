/**
 * Story fact ledger: what the player did, kept in `NarrativeMemory.facts` for later content to react to.
 * Facts are written by the solo/host simulation only; a co-op guest never writes its own save.
 */
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../save/worldSaveStore';
import type { World } from '../World';
import type { NarrativeMemory } from './narrativeMemory';

export const STORY_FACT_IDS = [
  'intro.seen',
  'act1.rollcall.heard',
  'act1.gate.preserved',
  'act1.gate.sacrificed',
  'act1.boss.defeated',
  'echo.answered',
  'act1.gate.batteries',
  'act1.ilsa.letter.read',
  'act1.lia.rested',
  'act1.lia.finished',
  'act1.brun.saved',
  'act1.brun.lure',
  'act1.truce.teru_shot',
  'act1.truce.watched',
  'act1.truce.broken',
  'act1.reyes.fallen',
  'act1.reyes.report.corrected',
  'marea.surrender.shot',
  'marea.lamps.relit',
  'story.act1.teo_joke_heard',
  'story.act1.teo_note_kept',
  'story.act1.closed_eyes',
  'story.act1.shared_water',
  'story.act1.shot_wounded_sahri',
  'act1.montes.known',
  'act1.montes.relieved',
  'act1.montes.finished',
  'act2.nadir.joined',
  'act2.yield.found',
  'act2.joke.found',
  'act2.rian.rested',
  'act2.rian.finished',
  'act2.descent.done',
  'act2.forge.burning',
  'act2.forge.doused',
  'act2.forge.rekindled',
  'act2.olmedo.rested',
  'act2.olmedo.finished',
  'act2.echo.fed',
  'act2.queue.kept',
  'act2.queue.broken',
  'act3.anhel.joined',
  'act3.echo.revealed',
  'act3.mara.confessed',
  'act3.veyra.parley',
  'act3.seren.told',
  'act3.seren.shielded',
  'act3.nera.delivered',
  'act3.nera.rested',
  'act3.nera.severed',
  'act3.debt.paid',
  'act3.debt.broken',
  'act4.echo.believed',
  'act4.echo.ignored',
  'act4.leal.spared',
  'act4.kael.confessed',
  'act4.kael.shared',
  'act4.kael.unheard',
  'act4.watch.relieved',
  'act4.watch.enlisted',
  'act4.watch.deceived',
  'act4.nadir.relieved',
  'act4.anhel.heard',
  'act4.ada.rested',
  'act4.ada.finished',
  'act5.ishune.freed',
  'act5.tape.found',
  'follower.seen',
  'follower.shot',
  'inter.diques.done',
  'inter.diques.named',
  'inter.diques.blank',
  'inter.cal.done',
  'inter.cal.fausta',
  'inter.cal.eladio',
  'inter.cal.nobody',
  'inter.pozo.done',
  'inter.pozo.shot',
  'inter.pozo.returned',
  'inter.pozo.kept',
  'amarra.visitor.came',
  'amarra.visitor.rested',
  'amarra.visitor.finished',
  'end.table.taken',
  'end.silence.chosen',
  'end.relief.echo_wakes',
  'end.relief.echo_stays',
  'end.lastwatch.held',
  'end.count.finished',
] as const;
export type StoryFactId = (typeof STORY_FACT_IDS)[number];

/** Facts that contradict each other: recording one erases the rest of its group. */
const EXCLUSIVE_FACT_GROUPS: readonly (readonly StoryFactId[])[] = [
  ['act1.gate.preserved', 'act1.gate.sacrificed', 'act1.gate.batteries'],
  ['act1.lia.rested', 'act1.lia.finished'],
  ['act1.brun.saved', 'act1.brun.lure'],
  ['act1.truce.teru_shot', 'act1.truce.watched', 'act1.truce.broken'],
  ['act1.montes.relieved', 'act1.montes.finished'],
  ['act2.forge.burning', 'act2.forge.doused', 'act2.forge.rekindled'],
  ['act2.rian.rested', 'act2.rian.finished'],
  ['act2.olmedo.rested', 'act2.olmedo.finished'],
  ['act3.nera.delivered', 'act3.nera.rested', 'act3.nera.severed'],
  ['act3.seren.told', 'act3.seren.shielded'],
  ['act2.queue.kept', 'act2.queue.broken'],
  ['act3.debt.paid', 'act3.debt.broken'],
  ['act4.echo.believed', 'act4.echo.ignored'],
  ['act4.watch.relieved', 'act4.watch.enlisted', 'act4.watch.deceived'],
  ['act4.ada.rested', 'act4.ada.finished'],
  ['inter.diques.named', 'inter.diques.blank'],
  ['inter.cal.fausta', 'inter.cal.eladio', 'inter.cal.nobody'],
  ['inter.pozo.returned', 'inter.pozo.kept'],
  ['amarra.visitor.rested', 'amarra.visitor.finished'],
  ['end.table.taken', 'end.silence.chosen', 'end.relief.echo_wakes', 'end.relief.echo_stays', 'end.lastwatch.held', 'end.count.finished'],
];

type FactLedger = Pick<NarrativeMemory, 'facts'>;

export function hasStoryFact(memory: FactLedger, id: StoryFactId): boolean {
  return memory.facts.includes(id);
}

/** True when every required fact is recorded and no forbidden one is. */
export function matchesStoryFacts(
  memory: FactLedger,
  requires: readonly StoryFactId[] = [],
  forbids: readonly StoryFactId[] = [],
): boolean {
  return requires.every((id) => hasStoryFact(memory, id)) && !forbids.some((id) => hasStoryFact(memory, id));
}

export function recordStoryFact(
  world: Pick<World, 'netRole'>,
  id: StoryFactId,
  storage?: RunSaveStorageLike | null,
): void {
  if (world.netRole === 'client') return;
  const memory = getNarrativeMemory(storage);
  if (hasStoryFact(memory, id)) return;
  const replaced: readonly string[] = EXCLUSIVE_FACT_GROUPS.find((group) => group.includes(id)) ?? [];
  updateNarrativeMemory({ facts: [...memory.facts.filter((f) => !replaced.includes(f)), id] }, storage);
}

/** What is said of somebody who is missing changes the day they are laid to rest. */
export function doesRestAllow(line: { readonly requiresAllyLost?: string; readonly requiresAllyRested?: string; readonly untilTheyRest?: true }, restedNames: readonly string[] = []): boolean {
  if (line.requiresAllyRested && !restedNames.includes(line.requiresAllyRested)) return false;
  return !(line.untilTheyRest && line.requiresAllyLost && restedNames.includes(line.requiresAllyLost));
}
