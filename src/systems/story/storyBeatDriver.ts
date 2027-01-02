/**
 * Plays the story scenes of Acts 2 to 5 inside their connected maps: puts the marks on the floor, listens to the
 * player and shows every line. Host and solo only. What a scene does lives in each act's story system; what is saved
 * is its facts and the act state, so nothing here needs to be stored. A guest sees the marks and the people as the
 * host has them (`narrativeNetSync.ts`), and their [E] is held on the host.
 */
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { hasStoryFact } from '../../core/narrative/storyFacts';
import {
  clearStagePlaces, crowdedSpots, dropStagePlace, getStagePlaces, keepWaiting, leaveStagePlace, requestStage, roomierSide, stagePlaceOf, waitingAround, type StagePlaceNow,
} from '../../core/narrative/stagedScenes';
import { STAGES } from '../../data/stages';
import { getWorldCampaignContext } from '../../core/rpg/campaignAndContracts';
import type { PlayerEntity, Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { isEndingHandNeeded } from '../endings/endingRunner';
import { getSignalHere, planVoiceSpot } from '../radioVoices';
import { getActiveWorldRegion } from '../worldRegionRuntime';
import { planRoutePiece, planTrailSpot } from '../roomTrail';
import { ACT2_STORY_SCRIPT } from './act2StoryBeats';
import { ACT3_STORY_SCRIPT } from './act3StoryBeats';
import { ACT4_STORY_SCRIPT } from './act4StoryBeats';
import { ACT5_STORY_SCRIPT } from './act5StoryBeats';
import { INTERLUDE_SCRIPTS } from './interludeBeats';
import type { ActStoryScript, StageKeyOf, StoryAnswerer, StoryBeat, StoryBeatContext, StoryChoice, StoryFigureId, StoryMarker, StoryRun } from './storyBeatTypes';
import { ROOM_BEATS } from './roomBeats';
import { isStoryTalking, queueStoryLines, type StoryLine, updateStoryLinePlayer } from './storyLinePlayer';
import { placeStoryMarker } from './storyMarkerPlacement';

export const STORY_COLLECT_REACH = 70;
export const STORY_COLLECT_SEC = 0.6;
export const STORY_HOLD_REACH = 80;
export const STORY_HOLD_SEC = 1.5;
export const STORY_KNOCK_GAP_SEC = 1.2;

/** Read when needed: these modules load in a circle with the region runtime. */
const scripts = (): readonly ActStoryScript[] => [ACT2_STORY_SCRIPT, ACT3_STORY_SCRIPT, ACT4_STORY_SCRIPT, ACT5_STORY_SCRIPT, ...INTERLUDE_SCRIPTS, ACT1_ROOMS];
/** Act 1 tells its story with its own systems: here it only has what belongs to its rooms. */
const ACT1_ROOMS: ActStoryScript = { actId: 'act_1_bastion', isRegion: (id) => id === 'bastionAct1', emittedLines: () => NO_LINES, beats: [] };
const NO_LINES: readonly StoryLine[] = [];
const NO_MARKERS: readonly StoryMarker[] = [];
const NO_PLACES: readonly StagePlaceNow[] = [];

interface DriverState {
  lines: readonly StoryLine[] | null;
  seenLines: number;
  sectorId: string;
  signature: string;
  markers: StoryMarker[];
  spots: Map<string, Vec2>;
  /** Who is holding [E] beside a mark, now and in the step before. */
  held: Set<number>;
  wasHeld: Set<number>;
  knockSec: number;
  opened: Set<string>;
  /** Whoever was at the mark stays until the scene has been said. */
  figure: StoryFigurePlacement | null;
}

export interface StoryFigurePlacement extends Vec2 {
  readonly id: StoryFigureId;
}

const drivers = new WeakMap<World, DriverState>();

/** Guest only: what the host has on the floor. */
export interface SharedStoryFloor {
  readonly markers: readonly StoryMarker[];
  readonly figures: readonly StoryFigurePlacement[];
  /** Places of the scenes that wait or are over, with their people. */
  readonly places?: readonly StagePlaceNow[];
}
const shared = new WeakMap<World, SharedStoryFloor>();

export function mirrorStoryFloor(world: World, floor: SharedStoryFloor | null): void {
  if (floor) shared.set(world, floor);
  else shared.delete(world);
}

function activeScript(world: World): ActStoryScript | null {
  const regionId = world.runtime.worldRegion?.regionId;
  if (!regionId || world.netRole === 'client') return null;
  const ctx = getWorldCampaignContext(world);
  if (!ctx.inCampaignExpedition) return null;
  return scripts().find((s) => s.actId === ctx.actId && s.isRegion(regionId)) ?? null;
}

function buildContext(world: World): StoryBeatContext | null {
  const active = getActiveWorldRegion(world);
  if (!active) return null;
  const { sector, state } = active;
  const memory = getNarrativeMemory();
  const cleared = (zoneId: string): boolean => state.clearedZoneIds.includes(zoneId);
  return {
    world, memory, sectorId: sector.id, cleared,
    sectorCalm: state.activeEncounterZoneId === null && sector.encounterZones.every((z) => cleared(z.zoneId)),
    has: (fact) => hasStoryFact(memory, fact),
  };
}

export const answererOf = (beat: StoryBeat): StoryAnswerer =>
  beat.answeredBy ?? (beat.knock || (beat.choices?.length ?? 0) > 1 ? 'answer' : 'anyone');

export const mayAnswerStory = (world: World, m: StoryMarker, slot: number): boolean => m.answeredBy === 'anyone' || slot === world.localSlot;

const visibleChoices = (beat: StoryBeat, ctx: StoryBeatContext): readonly StoryChoice[] =>
  (beat.choices ?? []).filter((c) => !c.hidden?.(ctx));

/** Rebuilt only when what is on offer changes: a mark never moves while the player walks to it. */
function refreshMarkers(d: DriverState, ctx: StoryBeatContext, open: readonly StoryBeat[], owned: readonly string[] | undefined): void {
  let signature = ctx.sectorId;
  for (const b of open) {
    signature += `|${b.id}`;
    for (const c of visibleChoices(b, ctx)) signature += `,${c.id}${c.locked?.(ctx) ?? ''}`;
  }
  if (signature === d.signature) return;
  d.signature = signature;
  if (d.sectorId !== ctx.sectorId) {
    d.spots.clear();
    d.figure = null;
    clearStagePlaces(ctx.world);
  }
  d.sectorId = ctx.sectorId;
  const sector = getActiveWorldRegion(ctx.world)!.sector;
  const wanted: Array<Omit<StoryMarker, 'x' | 'y'> & { readonly beat: StoryBeat }> = [];
  for (const beat of open) {
    const base = { beat, beatId: beat.id, figure: beat.figure ?? null, standsOn: Boolean(beat.at?.exact) && !beat.at?.flat, locked: false, progress: 0, near: false, answeredBy: answererOf(beat) };
    if (beat.collect) wanted.push({ ...base, choiceId: null, kind: 'collect', label: beat.collect.label, answeredBy: 'anyone' });
    if (beat.knock) wanted.push({ ...base, choiceId: null, kind: 'knock', label: beat.knock.label });
    for (const c of visibleChoices(beat, ctx)) {
      const why = c.locked?.(ctx) ?? null;
      wanted.push({ ...base, choiceId: c.id, kind: 'hold', holdSec: c.holdSec, label: why ? `${c.label} · ${why}` : c.label, locked: why !== null });
    }
  }
  const keyOf = (m: { beatId: string; choiceId: string | null }): string => `${m.beatId}:${m.choiceId ?? ''}`;
  const keys = new Set(wanted.map(keyOf));
  for (const key of d.spots.keys()) if (!keys.has(key)) d.spots.delete(key);
  // The scene of a trail and whoever calls on the radio stand there for everybody: nothing else is put on top of them.
  const trail = planTrailSpot(ctx.world.runtime.worldRegion!.regionId, sector) ?? planRoutePiece(sector);
  const caller = getSignalHere(ctx.world) ? planVoiceSpot(sector) : null;
  const standing = [trail, caller].filter((p) => p !== null);
  d.markers = [];
  for (const { beat, ...m } of wanted) {
    const thing = beat.at?.exact?.(sector, ctx.world);
    // Of several answers about one thing, the first goes on it and the rest around.
    const beside = thing ? { fx: thing.x / sector.widthPx, fy: thing.y / sector.heightPx } : beat.at;
    const spot = d.spots.get(keyOf(m)) ?? (thing && ![...d.spots.values()].some((t) => t.x === thing.x && t.y === thing.y) ? thing : null) ??
      placeStoryMarker(sector, beside, [...standing, ...d.spots.values()], owned, crowdOf(ctx.world, waitingOf(ctx.world, beat)));
    if (!spot) continue;
    d.spots.set(keyOf(m), spot);
    d.markers.push({ ...m, x: spot.x, y: spot.y });
    const waits = waitingOf(ctx.world, beat);
    if (waits && !stagePlaceOf(ctx.world, waits)) keepWaiting(ctx.world, { key: waits, x: spot.x, y: spot.y, flip: roomierSide(ctx.world, STAGES[waits], spot) });
  }
}

const stageKey = (world: World, stage: StageKeyOf | undefined): string | null => (typeof stage === 'function' ? stage(world) : stage ?? null);
const waitingOf = (world: World, beat: StoryBeat): string | null => beat.waits ?? (beat.collect ? stageKey(world, beat.stage) : null);
const crowdOf = (world: World, key: string | null): ((p: Vec2) => number) | undefined => {
  const def = key ? STAGES[key] : undefined;
  return def && ((p) => stagePlaceOf(world, key!) ? waitingAround(world, key!, p) : Math.min(crowdedSpots(world, def, p, 1), crowdedSpots(world, def, p, -1)));
};

function takeNewLines(world: World, script: ActStoryScript, d: DriverState): readonly StoryLine[] {
  const lines = script.emittedLines(world);
  if (lines !== d.lines) {
    // A resumed run brings its old lines back: they were already heard.
    d.lines = lines;
    d.seenLines = lines.length;
  }
  const fresh = lines.slice(d.seenLines);
  d.seenLines = lines.length;
  return fresh;
}

/** What it writes is seen in the room when it has a scene and the room is quiet. If not, it is heard. */
function play(world: World, script: ActStoryScript, d: DriverState, { run, stage, answer, told, waits, at }: Omit<Answer, 'by'>): void {
  const extra = run(world);
  const lines = takeNewLines(world, script, d);
  const key = lines.length > 0 ? stageKey(world, stage) : null;
  const words = key && told ? told(lines) : { seen: lines, heard: [] };
  const waiting = key ? stagePlaceOf(world, key) : null;
  const seen = key !== null && requestStage(world, {
    key, lines: words.seen, x: (waiting ?? at).x, y: (waiting ?? at).y, flip: waiting?.flip,
    answer: answer && ((knocked) => {
      answer(world, knocked);
      return takeNewLines(world, script, d);
    }),
  });
  if (!seen) {
    queueStoryLines(world, lines);
    if (key) leaveStagePlace(world, key);
    else if (waits && lines.length > 0) dropStagePlace(world, waits);
  } else queueStoryLines(world, words.heard);
  if (extra) queueStoryLines(world, extra);
}

/** What is done, and by whom: a scene that asks who is there finds them in `world.player`. */
interface Answer {
  readonly run: StoryRun;
  readonly by: PlayerEntity;
  readonly at: Vec2;
  readonly stage?: StageKeyOf;
  readonly answer?: StoryBeat['answer'];
  readonly told?: StoryChoice['told'];
  readonly waits?: string;
}

function tickMarker(world: World, d: DriverState, m: StoryMarker, beat: StoryBeat, dt: number): Answer | null {
  const there = world.playersInCircle(m.x, m.y, m.kind === 'collect' ? STORY_COLLECT_REACH : STORY_HOLD_REACH);
  m.near = there.length > 0;
  if (m.kind === 'collect') {
    m.progress = m.near ? m.progress + dt / STORY_COLLECT_SEC : 0;
    return m.progress >= 1 ? { run: beat.collect!.run, by: there[0], at: m, stage: beat.stage, answer: beat.answer } : null;
  }
  const hand = there.find((p) => d.held.has(p.slot) && mayAnswerStory(world, m, p.slot));
  if (m.kind === 'knock') {
    m.progress = d.knockSec > 0 ? 0.5 : 0;
    if (!hand || d.wasHeld.has(hand.slot)) return null;
    if (d.knockSec > 0) return { run: beat.knock!.run, by: hand, at: m };
    d.knockSec = STORY_KNOCK_GAP_SEC;
    return null;
  }
  if (!hand || m.locked) {
    m.progress = 0;
    return null;
  }
  const choice = beat.choices!.find((c) => c.id === m.choiceId)!;
  m.progress += dt / (choice.holdSec ?? STORY_HOLD_SEC);
  return m.progress >= 1 ? { run: choice.run, by: hand, at: m, stage: choice.stage, told: choice.told, waits: beat.waits } : null;
}

export function updateStoryBeats(world: World, dt: number): void {
  if (dt <= 0) return;
  const script = activeScript(world);
  const ctx = script && buildContext(world);
  if (!script || !ctx) {
    if (world.netRole !== 'client' && drivers.has(world)) {
      drivers.delete(world);
      clearStagePlaces(world);
    }
    updateStoryLinePlayer(world, dt);
    return;
  }
  let d = drivers.get(world);
  if (!d) {
    d = { lines: null, seenLines: 0, sectorId: '', signature: '', markers: [], spots: new Map(), held: new Set(), wasHeld: new Set(), knockSec: 0, opened: new Set(), figure: null };
    drivers.set(world, d);
  }
  queueStoryLines(world, takeNewLines(world, script, d));
  if (d.figure && !isStoryTalking(world)) d.figure = null;
  script.onTick?.(ctx, dt);

  const open = [...script.beats, ...ROOM_BEATS].filter((b) => (!b.sectorId || b.sectorId === ctx.sectorId) && !b.done(ctx) && (b.ready?.(ctx) ?? true));
  const auto = open.find((b) => b.auto);
  if (auto) play(world, script, d, { run: auto.auto!, stage: auto.stage, answer: auto.answer, at: auto.at?.exact?.(getActiveWorldRegion(world)!.sector, world) ?? placeStoryMarker(getActiveWorldRegion(world)!.sector, auto.at, [], script.ownedNodeIds, crowdOf(world, stageKey(world, auto.stage))) ?? world.player });
  refreshMarkers(d, ctx, open.filter((b) => !b.auto), script.ownedNodeIds);
  for (const b of open) {
    if (!b.opening || d.opened.has(b.id)) continue;
    d.opened.add(b.id);
    queueStoryLines(world, b.opening);
  }

  d.knockSec = Math.max(0, d.knockSec - dt);
  for (const m of d.markers) {
    const answer = tickMarker(world, d, m, open.find((b) => b.id === m.beatId)!, dt);
    if (!answer) continue;
    if (m.figure) d.figure = { id: m.figure, x: m.x, y: m.y };
    d.knockSec = 0;
    d.signature = '';
    d.markers = [];
    const at = d;
    world.withPlayer(answer.by, () => play(world, script, at, answer));
    break;
  }
  [d.held, d.wasHeld] = [d.wasHeld, d.held];
  d.held.clear();
  updateStoryLinePlayer(world, dt);
}

export function getStoryMarkers(world: World): readonly StoryMarker[] {
  return world.netRole === 'client' ? (shared.get(world)?.markers ?? NO_MARKERS) : (drivers.get(world)?.markers ?? NO_MARKERS);
}

/** One person per scene, beside the first of its answers. */
export function getStoryFigures(world: World): readonly StoryFigurePlacement[] {
  if (world.netRole === 'client') return shared.get(world)?.figures ?? [];
  const d = drivers.get(world);
  if (!d) return [];
  const out: StoryFigurePlacement[] = d.figure ? [d.figure] : [];
  for (const m of d.markers) if (m.figure && !out.some((f) => f.id === m.figure)) out.push({ id: m.figure, x: m.x, y: m.y });
  // Whoever already walks with you is not also standing there.
  const walking = world.runtime.companions?.field;
  return walking?.length ? out.filter((f) => !walking.some((c) => c.id === f.id)) : out;
}

/** The people of the scenes that wait or are over. */
export const getStoryPlaces = (world: World): readonly StagePlaceNow[] =>
  world.netRole === 'client' ? (shared.get(world)?.places ?? NO_PLACES) : getStagePlaces(world);

/** Nodes whose place in the act now belongs to a scene. */
export function isStoryOwnedNode(world: World, nodeId: string): boolean {
  return activeScript(world)?.ownedNodeIds?.includes(nodeId) ?? false;
}

/** While a mark that needs [E] is in reach, [E] is for it: it does not swing the blade or open a node. */
export function getStoryMarkInReach(world: World, at: Vec2): StoryMarker | null {
  if (world.runtime.ending) return null;
  return getStoryMarkers(world).find((m) => m.kind !== 'collect' && !m.locked && Math.hypot(at.x - m.x, at.y - m.y) <= STORY_HOLD_REACH) ?? null;
}

export const isStoryInteractInReach = (world: World, at: Vec2): boolean => isEndingHandNeeded(world, at) || getStoryMarkInReach(world, at) !== null;

export function trackStoryInteractInput(world: World, player: PlayerEntity, interactHeld: boolean): boolean {
  const d = drivers.get(world);
  if (!d || !isStoryInteractInReach(world, player)) return false;
  if (interactHeld) d.held.add(player.slot);
  return true;
}
