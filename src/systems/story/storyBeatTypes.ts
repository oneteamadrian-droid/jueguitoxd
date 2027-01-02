/** Contracts of the story scenes placed in the connected acts. Each act writes a list; `storyBeatDriver` plays it. */
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import type { StoryFactId } from '../../core/narrative/storyFacts';
import type { Vec2 } from '../../core/types';
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import type { World } from '../../core/World';
import type { LeadMatter } from '../../data/guestLines';
import type { StoryLine } from './storyLinePlayer';

export type StoryFigureId = 'nadir' | 'anhel' | 'goran_leal' | 'marga';

export interface StoryBeatContext {
  readonly world: World;
  readonly memory: NarrativeMemory;
  readonly sectorId: string;
  /** Every encounter of this sector is over. */
  readonly sectorCalm: boolean;
  readonly has: (fact: StoryFactId) => boolean;
  readonly cleared: (zoneId: string) => boolean;
}

/** Scenes put their lines in the act state; whatever is returned here is shown after them. */
export type StoryRun = (world: World) => readonly StoryLine[] | void;

export interface StoryChoice {
  readonly id: string;
  readonly label: string;
  /** Text that explains why it cannot be chosen yet, or `null` when it can. */
  readonly locked?: (ctx: StoryBeatContext) => string | null;
  readonly hidden?: (ctx: StoryBeatContext) => boolean;
  /** Seconds [E] has to be held. Left out, the usual ones. */
  readonly holdSec?: number;
  readonly run: StoryRun;
  /** Scene of `data/stages/` that shows what it does. */
  readonly stage?: StageKeyOf;
  /** The words of its scene, when they are not the ones it writes. What is left over is heard afterwards. */
  readonly told?: (written: readonly StoryLine[]) => { readonly seen: readonly StoryLine[]; readonly heard: readonly StoryLine[] };
}

/** The scene, when it depends on what was done. */
export type StageKeyOf = string | ((world: World) => string | null);

export interface StoryAnchor {
  /** Beside this LDtk node, never on top of it. */
  readonly nodeId?: string;
  /** Fraction of the sector when there is no node. */
  readonly fx?: number;
  readonly fy?: number;
  /** What goes there is as big as a table: it looks for floor of its size. */
  readonly wide?: boolean;
  /** With `exact`: it lies on the floor, so its words go right over it. */
  readonly flat?: boolean;
  /** Where it has to be in the plan of this outing. */
  readonly spot?: (sector: WorldSectorIR) => Vec2;
  /** Something that already stands there in this outing: the mark goes on it and nowhere else. */
  readonly exact?: (sector: WorldSectorIR, world: World) => Vec2 | null;
}

export interface StoryBeat {
  readonly id: string;
  /** Left out for a scene that can happen in any sector of the act. */
  readonly sectorId?: string;
  readonly done: (ctx: StoryBeatContext) => boolean;
  readonly ready?: (ctx: StoryBeatContext) => boolean;
  readonly at?: StoryAnchor;
  readonly figure?: StoryFigureId;
  /** Scene of `data/stages/` that `auto` or `collect` starts. Its people wait there while the beat is open. */
  readonly stage?: StageKeyOf;
  /** Who waits while it is open, when what follows is a decision. */
  readonly waits?: string;
  /** What the question of its scene does. The lines it writes follow the answer. */
  readonly answer?: (world: World, knocked: boolean) => void;
  /** Said once, when the player first sees the mark. */
  readonly opening?: readonly StoryLine[];
  /** Happens by itself as soon as it is ready. */
  readonly auto?: StoryRun;
  /** Stand beside it. */
  readonly collect?: { readonly label: string; readonly run: StoryRun };
  /** Hold Interact beside one of them. */
  readonly choices?: readonly StoryChoice[];
  /** Tap Interact twice beside it while it is ready. */
  readonly knock?: { readonly label: string; readonly run: StoryRun };
  /**
   * Who of a squad answers it. Left out, what offers two answers or is answered with knocks is for Tres, and a work with
   * only one way of doing it is for whoever is there. What it says to a guest is in `data/guestLines.ts`.
   */
  readonly answeredBy?: StoryAnswerer;
}

export type StoryAnswerer = 'anyone' | Extract<LeadMatter, 'answer' | 'road'>;

export interface ActStoryScript {
  readonly actId: string;
  readonly isRegion: (regionId: string) => boolean;
  /** Creates the act state on the first tick and gives back the lines its scenes wrote. */
  readonly emittedLines: (world: World) => readonly StoryLine[];
  /** Map nodes that a scene replaces: they are not drawn and [E] on them opens nothing generic. */
  readonly ownedNodeIds?: readonly string[];
  readonly beats: readonly StoryBeat[];
  readonly onTick?: (ctx: StoryBeatContext, dt: number) => void;
}

export interface StoryMarker {
  readonly beatId: string;
  readonly choiceId: string | null;
  readonly kind: 'collect' | 'hold' | 'knock';
  readonly label: string;
  readonly locked: boolean;
  readonly figure: StoryFigureId | null;
  /** It is on a thing of the room, and its name goes over it. */
  readonly standsOn: boolean;
  /** Longer than the usual hold. */
  readonly holdSec?: number;
  readonly x: number;
  readonly y: number;
  readonly answeredBy: StoryAnswerer;
  progress: number;
  near: boolean;
}
