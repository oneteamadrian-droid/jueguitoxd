/** Who is alive, who can be offered what, and who sits where. Pure: it only reads the memory of the game. */
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import { missingForTheCount } from '../../core/narrative/peaceLedger';
import { hasStoryFact } from '../../core/narrative/storyFacts';
import type { Vec2 } from '../../core/types';
import type { EndingId } from '../../data/endings';
import type { EndingPersonId } from './endingState';

export type EndingMemory = Pick<NarrativeMemory, 'facts' | 'fallenAllies' | 'restedNames' | 'act1GateSacrificedAllyId' | 'activeRouteId'>;

/** Who can hold a post, in the order in which they offer to stay behind. */
export const DOOR_ORDER = ['nadir', 'leal', 'anhel', 'ilsa', 'teo'] as const satisfies readonly EndingPersonId[];
export type DoorGuardId = (typeof DOOR_ORDER)[number];

export function isSquadLost(memory: EndingMemory, id: 'ilsa' | 'teo'): boolean {
  return memory.fallenAllies.includes(id) || (hasStoryFact(memory, 'act1.gate.sacrificed') && memory.act1GateSacrificedAllyId === id);
}

export function listDoorGuards(memory: EndingMemory): DoorGuardId[] {
  const alive: Record<DoorGuardId, boolean> = {
    ilsa: !isSquadLost(memory, 'ilsa'), teo: !isSquadLost(memory, 'teo'), nadir: hasStoryFact(memory, 'act2.nadir.joined'),
    anhel: hasStoryFact(memory, 'act3.anhel.joined'), leal: hasStoryFact(memory, 'act4.leal.spared'),
  };
  return DOOR_ORDER.filter((id) => alive[id]);
}

/** The two that are always there, and the ones the player earned. */
export function listOpenEndings(memory: EndingMemory): EndingId[] {
  const open: EndingId[] = ['table', 'silence'];
  if (hasStoryFact(memory, 'act4.echo.believed')) open.push('relief');
  if (listDoorGuards(memory).length >= 2 && hasStoryFact(memory, 'act2.forge.rekindled')) open.push('lastwatch');
  if (missingForTheCount(memory).length === 0) open.push('count');
  return open;
}

/** Who reads with you at the table of La Cuenta. Brun holds the paper and always knows how to read. */
export function listReaders(memory: EndingMemory): EndingPersonId[] {
  return ['brun', ...listDoorGuards(memory).reverse(), ...(memory.activeRouteId === 'la_orilla' ? ['yhara' as const] : [])];
}

/** Everybody you ever wanted to see at one table. Ilsa and Teo are always there, dead or alive: that is what is wrong with it. */
export function listDiners(memory: EndingMemory): EndingPersonId[] {
  const has = (f: Parameters<typeof hasStoryFact>[1]): boolean => hasStoryFact(memory, f);
  const out: EndingPersonId[] = ['ilsa', 'teo'];
  if (memory.activeRouteId === 'la_linea') out.push('kael', 'reyes');
  if (memory.activeRouteId === 'la_orilla') out.push('yhara', 'sahri', 'sahri');
  if (memory.activeRouteId === 'el_umbral') out.push('mara', 'name', 'name');
  if (has('act1.lia.finished') || has('act1.lia.rested')) out.push('lia');
  if (has('act2.nadir.joined') || memory.fallenAllies.includes('nadir')) out.push('nadir');
  if (has('act3.anhel.joined') || memory.fallenAllies.includes('anhel')) out.push('anhel');
  if (has('act4.leal.spared')) out.push('leal');
  if (has('act1.brun.saved')) out.push('brun');
  while (out.length < 8) out.push('name');
  return out.slice(0, 13);
}

/** Seats around the long table: the far side is seen from the front, the near side from the back. */
export function tableSeat(i: number): Vec2 & { readonly facing: number } {
  const far = i % 2 === 0;
  const col = Math.floor(i / 2);
  // From the middle outwards, so that a small table does not look empty at one end.
  const x = 960 + (col % 2 === 0 ? 1 : -1) * (Math.floor((col + 1) / 2) * 68 + (far ? 0 : 34));
  return { x, y: far ? 562 : 738, facing: far ? Math.PI / 2 : -Math.PI / 2 };
}
