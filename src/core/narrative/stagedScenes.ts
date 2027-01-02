/**
 * Puts a scene of `data/stages/` in the room: whether it can be seen now, where it fits and which steps it has with the
 * words the story hands over. The director plays it. Host and solo only; a guest receives the picture.
 */
import type { StoryFactId, Vec2 } from '../types';
import type { SceneDef, SceneStep, StagePlace } from '../../data/scenes';
import { RADIO_SPEAKERS, type RadioSpeakerId } from '../../data/radioCommsCatalog';
import { STAGES } from '../../data/stages';
import type { StageDef, StageLineRef, StageStep } from '../../data/stages/stageTypes';
import { queueStoryLines, speakerName, storyLineDurationSec, type StoryLine } from '../../systems/story/storyLinePlayer';
import { getRegionSolids } from '../../systems/regionSolids';
import { isOpenFloor } from '../../systems/story/storyMarkerPlacement';
import { planRoomMachine } from '../../systems/roomMachinePlan';
import { planRoutePiece, planTrailSpot } from '../../systems/roomTrail';
import { planVoiceSpot } from '../../systems/radioVoices';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import type { World } from '../World';
import type { WorldSectorIR } from '../worldRegion/worldRegionTypes';
import { breakActiveScene, getStageNow, isSceneActive } from './sceneDirector';
import { firstShotOf, shotStatesOf, stageFrameAt, type StageFrame } from './stageFrame';
import { recordStoryFact } from './storyFacts';

export interface StageRequest {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly flip?: 1 | -1;
  readonly lines: readonly StoryLine[];
  /** What the answer does. Gives back the words that follow it. */
  readonly answer?: (knocked: boolean) => readonly StoryLine[];
  /** Once it is over, seen whole, skipped or broken. */
  readonly after?: () => void;
}

type StageHost = (def: SceneDef) => boolean;
const hosts = new WeakMap<World, StageHost>();
const afters = new WeakMap<World, () => void>();
const rooms = new WeakMap<World, string>();
const roomOf = (world: World): string => world.runtime.worldRegion?.activeSectorId ?? '';

/** The controller, which has the sound and the phase of the game. Without one, the words go to the subtitles. */
export function setStageHost(world: World, host: StageHost): void {
  hosts.set(world, host);
}

/** A framing lets go of whoever walks this far from it. */
export const STAGE_REACH_PX = 430;
const ASK_HOLD_MS = 900;

/** Nobody is about to be hurt: no scene gives a truce in the middle of a fight, nor starts one. */
export function isStagePeaceful(world: World): boolean {
  if (world.enemies.some((e) => !e.dying)) return false;
  if (world.runtime.risingCorpses.length > 0) return false;
  if (world.players.some((p) => p.hp <= 0 || p.downed)) return false;
  let shots = false;
  world.projectiles.forEachActive((p) => { if (p.owner === 'enemy') shots = true; });
  return !shots && world.mortarTelegraphs.length === 0;
}

/** Somewhere near the mark, in the numbers of the scene. Null when it is not floor. */
export function stageFloorSpot(world: World, at: StagePlace, p: Vec2): Vec2 | null {
  const sector = getActiveWorldRegion(world)?.sector;
  const to = { x: at.x + p.x * at.flip, y: at.y + p.y };
  return !sector || isOpenFloor(sector, to.x, to.y) ? to : null;
}

/** Nobody lies on top of an altar. */
const BESIDE_PX = 64;
const ROOM_PX = 20;
/** And nobody grows out of a wall. */
const ELBOW_PX = 30;
/** Nor in front of a door. */
const DOOR_PX = 56;
const isNear = (x: number, y: number, left: number, top: number, w: number, h: number, by: number): boolean => x > left - by && x < left + w + by && y > top - by && y < top + h + by;

/** What swings over a yard covers whoever is behind it. */
const HANGS_PX = 120;
const MACHINE_PX = 110;
interface Taken extends Vec2 { readonly r: number }
const takenIn = new WeakMap<WorldSectorIR, readonly Taken[]>();

/** Whatever has its own place in the room, drawn by somebody else. */
function thingsOf(world: World, sector: WorldSectorIR): readonly Taken[] {
  let all = takenIn.get(sector);
  if (!all) {
    const { regionId } = world.runtime.worldRegion!;
    const machine = planRoomMachine(regionId, sector);
    const at = (p: Vec2 | null, r: number): Taken[] => (p ? [{ x: p.x, y: p.y, r }] : []);
    all = [
      ...sector.interactables.map((n) => ({ x: n.x, y: n.y, r: BESIDE_PX })),
      ...at(machine?.lever ?? null, BESIDE_PX), ...at(machine?.at ?? null, BESIDE_PX), ...at(machine && { x: machine.at.x, y: machine.at.y - HANGS_PX }, MACHINE_PX),
      ...at(planTrailSpot(regionId, sector), BESIDE_PX), ...at(planRoutePiece(sector), BESIDE_PX), ...at(planVoiceSpot(sector), BESIDE_PX),
    ];
    takenIn.set(sector, all);
  }
  return all;
}

/** Spots of the cast that would be inside a wall or on a thing of the room, seen from one side or the other. */
export function crowdedSpots(world: World, def: StageDef, at: { readonly x: number; readonly y: number }, flip: 1 | -1): number {
  const sector = getActiveWorldRegion(world)?.sector;
  if (!sector) return 0;
  let count = 0;
  const solids = getRegionSolids(world);
  const things = thingsOf(world, sector);
  const spots = [...shotStatesOf(def).values()].flatMap((s) => [...s.cast.values()]);
  if (def.tres) spots.push({ x: def.tres[0], y: def.tres[1], face: 0, pose: 'idle', seen: 1, act: 0 });
  for (const s of spots) {
    if (s.seen <= 0) continue;
    const x = at.x + s.x * flip;
    const y = at.y + s.y;
    if (!isOpenFloor(sector, x, y)) count += 2;
    else if (
      !isOpenFloor(sector, x - ELBOW_PX, y) || !isOpenFloor(sector, x + ELBOW_PX, y) ||
      things.some((t) => Math.hypot(t.x - x, t.y - y) < t.r) || solids.some((o) => isNear(x, y, o.x, o.y, o.w, o.h, ROOM_PX)) ||
      sector.gates.some((g) => isNear(x, y, g.x, g.y, g.width, g.height, DOOR_PX))
    ) count++;
  }
  return count;
}

export function roomierSide(world: World, def: StageDef, at: { readonly x: number; readonly y: number }): 1 | -1 {
  return crowdedSpots(world, def, at, 1) <= crowdedSpots(world, def, at, -1) ? 1 : -1;
}

function pick(lines: readonly StoryLine[], ref: StageLineRef): readonly StoryLine[] {
  if (ref === 'all') return lines;
  if (ref === 'middle') return lines.slice(1, -1);
  const one = ref === 'last' ? lines[lines.length - 1] : lines[ref];
  return one ? [one] : [];
}

const radioIdOf = (speaker: string): RadioSpeakerId | null => (speaker in RADIO_SPEAKERS ? (speaker as RadioSpeakerId) : null);

/** The steps of the director. What the narrator tells is on the floor, so he keeps quiet. */
export function buildStageSteps(def: StageDef, script: readonly StageStep[], told: readonly StoryLine[], answer?: StageRequest['answer']): SceneStep[] {
  const lines = def.narrated ? told : told.filter((l) => l.speaker !== 'narrator');
  const out: SceneStep[] = [];
  for (const step of script) {
    const cues = { shot: step.shot };
    if ('wait' in step) out.push({ ...cues, kind: 'silence', durationMs: step.wait * 1000 });
    else if ('ask' in step) {
      out.push({
        ...cues, kind: 'knock_wait', id: 'stage_ask', promptLabel: step.ask, reminderAtMs: Infinity, timeoutMs: step.sec * 1000, postKnockHoldMs: ASK_HOLD_MS,
        branch: (knocked) => buildStageSteps(def, knocked ? step.yes : step.no, answer?.(knocked) ?? []),
      });
    } else {
      pick(lines, step.say).forEach((line, i) => out.push({
        ...(i === 0 ? cues : {}), kind: 'said', id: `said_${out.length}_${line.text.length}`, who: line.speaker, name: def.names?.[line.speaker] ?? speakerName(line.speaker),
        speaker: def.byRadio?.includes(line.speaker) ? radioIdOf(line.speaker) : null, text: line.text,
        durationMs: (storyLineDurationSec(line) + (step.hold ?? 0)) * 1000,
      }));
    }
  }
  return out;
}

/** False when it cannot be seen now: whoever asked says the words as always. */
export function requestStage(world: World, req: StageRequest): boolean {
  const def = STAGES[req.key];
  const host = hosts.get(world);
  if (!def || !host || world.netRole === 'client' || !isStagePeaceful(world)) return false;
  afters.delete(world);
  const stage: StagePlace = { key: req.key, x: req.x, y: req.y, flip: req.flip ?? roomierSide(world, def, req) };
  const started = host({
    id: 'stage', mode: def.kind, stageMode: def.kind, soloOnly: false, blocksGameplay: def.kind === 'cinematic', holdsRadio: true,
    steps: buildStageSteps(def, def.script, req.lines, req.answer), stage,
  });
  if (started && req.after) afters.set(world, req.after);
  if (started) rooms.set(world, roomOf(world));
  return started;
}

/** A fight that is ending: the last body falls first. */
const OFFER_SEC = 2.5;
const offers = new WeakMap<World, { readonly req: StageRequest; readonly unseen: () => void; readonly room: string; left: number }>();

/** The end of a boss. It is seen as soon as the room is quiet, and if that does not come in time it is heard. */
export function offerStage(world: World, req: StageRequest, unseen: () => void): void {
  if (!hosts.has(world) || world.netRole === 'client') unseen();
  else if (!requestStage(world, req)) offers.set(world, { req, unseen, room: roomOf(world), left: OFFER_SEC });
}

// ------------------------------------------------------------------ the places, before and after

/** People who wait for a scene, or who were left there by one: they are seen and do nothing. */
export interface StagePlaceNow extends StagePlace {
  readonly shot: string;
}
const places = new WeakMap<World, Map<string, StagePlaceNow>>();
/** Where the last scene left those who go on with you. */
const leftAt = new WeakMap<World, Map<string, Vec2>>();

export const clearStagePlaces = (world: World): void => void places.delete(world);
/** Scenes of one place share it, whichever of them asks. */
export const stagePlaceOf = (world: World, key: string): StagePlaceNow | null => places.get(world)?.get(STAGES[key].place) ?? null;

export function keepWaiting(world: World, at: StagePlace, shot = firstShotOf(STAGES[at.key])): void {
  let all = places.get(world);
  if (!all) places.set(world, (all = new Map()));
  all.set(STAGES[at.key].place, { key: at.key, x: at.x, y: at.y, flip: at.flip, shot });
}

function noteSpots(world: World, key: string, cast: StageFrame['cast']): Map<string, Vec2> {
  const spots = new Map(cast.filter((c) => c.seen > 0.5).map((c) => [STAGES[key].roles[c.id].as as string, { x: c.x, y: c.y }]));
  leftAt.set(world, spots);
  return spots;
}

/** Its words were heard and not seen: it is left as the scene would have left it. */
export function leaveStagePlace(world: World, key: string): void {
  const at = stagePlaceOf(world, key);
  if (!at) return;
  const def = STAGES[key];
  noteSpots(world, at.key, placeFrame(world, stageFrameAt(STAGES[at.key], { from: null, to: at.shot, sec: 0, leaving: null }, at.flip), at).cast);
  if (def.rest) keepWaiting(world, { ...at, key }, def.rest);
  else places.get(world)?.delete(def.place);
}

/** What they waited for went another way. */
export const dropStagePlace = (world: World, key: string): void => void places.get(world)?.delete(STAGES[key].place);

/** How many of those who wait there would be under this spot. */
export function waitingAround(world: World, key: string, p: Vec2): number {
  const at = stagePlaceOf(world, key);
  if (!at) return 0;
  const cast = shotStatesOf(STAGES[at.key]).get(at.shot)?.cast;
  return [...(cast?.values() ?? [])].filter((c) => c.seen > 0 && Math.hypot(at.x + c.x * at.flip - p.x, at.y + c.y - p.y) < BESIDE_PX).length;
}

/** All but the one that is being played, which the director shows. */
export function getStagePlaces(world: World): readonly StagePlaceNow[] {
  const now = getStageNow(world);
  const all = [...(places.get(world)?.values() ?? [])];
  return now ? all.filter((p) => STAGES[p.key].place !== STAGES[now.key].place) : all;
}

const playing = (world: World): ReturnType<typeof getStageNow> => {
  const now = getStageNow(world);
  return now && now.leaving === null ? now : null;
};

/** Somebody with a part in what is going on, or waiting for it, is not also walking beside you. */
export function isOnStage(world: World, who: string): boolean {
  const has = (key: string): boolean => Object.values(STAGES[key].roles).some((r) => r.as === who);
  const now = playing(world);
  return Boolean(now && has(now.key)) || [...(places.get(world)?.values() ?? [])].some((p) => has(p.key));
}

/** Where a scene has just left somebody, once. */
export function takeStageSpot(world: World, who: string): Vec2 | null {
  const at = leftAt.get(world)?.get(who) ?? null;
  leftAt.get(world)?.delete(who);
  return at;
}

/** The director calls it when the scene is over, however it ended. */
export function finishStage(world: World, at: StagePlace): void {
  const { key } = at;
  const def = STAGES[key];
  const spots = noteSpots(world, key, getStageFrame(world)?.cast ?? []);
  for (const c of world.runtime.companions?.field ?? []) {
    const spot = spots.get(c.id);
    if (spot) Object.assign(c, { x: spot.x, y: spot.y, prevX: spot.x, prevY: spot.y });
  }
  if (def.rest) keepWaiting(world, at, def.rest);
  else places.get(world)?.delete(def.place);
  const fact: StoryFactId | undefined = def.fact;
  if (fact) recordStoryFact(world, fact);
  const after = afters.get(world);
  afters.delete(world);
  after?.();
}

/** A framing goes on while nobody fights and Tres stays near. If not, the rest is heard and not seen. */
export function watchStage(world: World, dt: number): void {
  const offer = offers.get(world);
  if (offer) {
    offer.left = offer.room === roomOf(world) ? offer.left - dt : 0;
    const seen = offer.left > 0 && requestStage(world, offer.req);
    if (seen || offer.left <= 0) offers.delete(world);
    if (!seen && offer.left <= 0) offer.unseen();
  }
  const now = getStageNow(world);
  if (!now || now.leaving !== null || !isSceneActive(world) || STAGES[now.key].kind !== 'framing') return;
  const near = world.livingPlayers().some((p) => Math.hypot(p.x - now.x, p.y - now.y) <= STAGE_REACH_PX);
  if (near && isStagePeaceful(world) && roomOf(world) === rooms.get(world)) return;
  queueStoryLines(world, breakActiveScene(world));
}

// ------------------------------------------------------------------ the picture, for whoever draws or lights the room

let still = false;
const frames = new WeakMap<World, { readonly key: string; readonly to: string; readonly sec: number; readonly leaving: number | null; readonly still: boolean; readonly frame: StageFrame }>();

/** One camera and nobody crossing it. */
export function setStageStill(reduceMotion: boolean): void {
  still = reduceMotion;
}

/** The picture of this instant, in the numbers of the room. Worked out once, however many ask. */
export function getStageFrame(world: World): (StageFrame & { readonly key: string }) | null {
  const now = getStageNow(world);
  if (!now) return null;
  const old = frames.get(world);
  if (old && old.key === now.key && old.to === now.to && old.sec === now.sec && old.leaving === now.leaving && old.still === still) return { ...old.frame, key: now.key };
  const frame = placeFrame(world, stageFrameAt(STAGES[now.key], now, now.flip, still), now);
  frames.set(world, { key: now.key, to: now.to, sec: now.sec, leaving: now.leaving, still, frame });
  return { ...frame, key: now.key };
}

/** In a framing you go on playing, so the camera never leaves you out of it. */
const FRAMING_PULL = 0.55;
/** From here to its reach it lets go of whoever walks away, little by little. */
const PULL_FADE_PX = 130;

/** Where the camera of this machine looks, how much, and how many times closer. Null without a scene. */
export function getStageCamera(world: World): { readonly targetX: number; readonly targetY: number; readonly weight: number; readonly zoom: number } | null {
  const frame = getStageFrame(world);
  const now = getStageNow(world);
  if (!frame || !now) return null;
  const me = world.getLocalPlayer();
  const pull = STAGES[now.key].kind === 'cinematic' ? 1 : FRAMING_PULL * Math.max(0, Math.min(1, (STAGE_REACH_PX - Math.hypot(me.x - now.x, me.y - now.y)) / PULL_FADE_PX));
  const weight = frame.weight * pull;
  return { targetX: frame.camera.x, targetY: frame.camera.y, weight, zoom: 1 + (frame.camera.zoom - 1) * frame.weight * Math.min(1, pull * 2) };
}

/** Nobody stands inside a wall: whoever would, is as near as the floor allows. */
export function placeFrame(world: World, f: StageFrame, at: { readonly x: number; readonly y: number }): StageFrame {
  const sector = getActiveWorldRegion(world)?.sector;
  const fit = (x: number, y: number): { x: number; y: number } => {
    for (let k = 1; sector && k > 0; k -= 0.1) if (isOpenFloor(sector, at.x + x * k, at.y + y * k)) return { x: at.x + x * k, y: at.y + y * k };
    return { x: at.x + x, y: at.y + y };
  };
  return {
    ...f, camera: { ...f.camera, x: at.x + f.camera.x, y: at.y + f.camera.y },
    lights: f.lights.map((l) => ({ ...l, x: at.x + l.x, y: at.y + l.y })), cast: f.cast.map((c) => ({ ...c, ...fit(c.x, c.y) })),
  };
}

/** How much of the light of the room the scene has taken. */
export const getStageDark = (world: World): number => getStageFrame(world)?.dark ?? 0;
