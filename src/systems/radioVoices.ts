/**
 * The people on the air of an outing (`docs/design/ENTREGA_RADIO.md`): who calls and from which room, how long the living
 * hold on, and what happens on getting there. Host and solo decide. Everything that happened is a mark of the outing
 * (`regionMarks.ts`), which already goes in the save and in the co-op snapshot, so a guest knows the same without one
 * more field. What lasts longer than the outing is in the ledger (`voiceLedger.ts`). Pure headless TypeScript.
 */
import { EMPTY_VOICE_LEDGER, type VoiceEntry, type VoiceLedger } from '../core/narrative/voiceLedger';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyArchetype, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { addRegionMark } from '../core/worldRegion/regionMarks';
import type { SectorGateEntityIR, WorldRegionIR, WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { DEAD_VOICES, isVoiceId, LIVING_VOICES, RADIO_TEXTS, RADIO_VOICE_MAP, type RadioVoice, type VoiceId } from '../data/radioVoices';
import { VOICE_FREE_ROOMS, VOICE_REGIONS, VOICE_RULES as RULES } from '../data/radioVoiceRules';
import { isDescentRoom } from '../data/descent';
import { getRouteRoom } from '../data/routeRooms';
import { SeededRng } from '../engine/SeededRng';
import { planBossTrace } from './bossTrace';
import { raiseFromTheFloor } from './corpseRising';
import { restedRoomMark } from './infectionState';
import { centreOf, cellOf, isShotNear, reachFrom } from './regionPaths';
import { raiseRiftPressure } from './riftPressure';
import { toldThings } from './roomTrail';
import { placeStoryMarker } from './story/storyMarkerPlacement';
import { queueStoryLines } from './story/storyLinePlayer';
import { getActiveWorldRegion, isRegionGateUnlocked } from './worldRegionRuntime';
import { planWounded } from './woundedSystem';

/** `living`: waits. `dead`: calls. `late`: somebody who was heard in another outing and did not last. */
export type VoiceRole = 'living' | 'dead' | 'late';
/** How it ended in this outing. `sprung`: the trap went off. `beaten`: and nobody is left of it, so the radio can be answered. */
export type VoiceEnd = 'saved' | 'kept' | 'late' | 'sprung' | 'beaten' | 'silenced' | 'rested' | 'wrong';

export interface VoiceSignal {
  readonly voice: RadioVoice;
  readonly role: VoiceRole;
  readonly sectorId: string;
  /** Somebody heard a whole line. */
  readonly heard: boolean;
  readonly answered: boolean;
  readonly end: VoiceEnd | null;
  /** Fights elsewhere cleared when it was first heard, and how many more it lasts. */
  readonly since: number;
  readonly lasts: number;
}

/** With the number of the outing. */
const PLAN_MARK = 'voz:plan:';
const ENDS: readonly VoiceEnd[] = ['rested', 'wrong', 'silenced', 'beaten', 'sprung', 'saved', 'kept', 'late'];
const ROLE_OF_MARK: Readonly<Record<string, VoiceRole>> = { viva: 'living', eco: 'dead', tarde: 'late' };
const MARK_OF_ROLE: Readonly<Record<VoiceRole, string>> = { living: 'viva', dead: 'eco', late: 'tarde' };
const NONE: readonly VoiceSignal[] = [];
const FLOOR: readonly EnemyArchetype[] = ['swarmer', 'zigzag', 'swarmer', 'feinter'];

export const voiceEndMark = (id: VoiceId, end: VoiceEnd): string => `voz:${id}:${end}`;
export const readMark = (id: VoiceId): string => `voz:${id}:leida`;

export const getVoiceLedger = (): VoiceLedger => getNarrativeMemory().voices ?? EMPTY_VOICE_LEDGER;
function writeVoice(id: VoiceId, entry: VoiceEntry): void {
  const ledger = getVoiceLedger();
  updateNarrativeMemory({ voices: { ...ledger, people: { ...ledger.people, [id]: entry } } });
}

/** The act whose voices are on the air here, or null: only in the campaign, and never between acts. */
export function voiceActOf(world: World): 1 | 2 | 3 | 4 | 5 | null {
  const state = world.runtime.worldRegion;
  if (!state?.layoutSeed || (world.netRole !== 'client' && !getWorldCampaignContext(world).inCampaignExpedition)) return null;
  return VOICE_REGIONS[state.regionId] ?? null;
}

// ---------------------------------------------------------------- read

const parsed = new WeakMap<readonly string[], { readonly size: number; readonly signals: readonly VoiceSignal[] }>();

/** What the marks say. Kept until another one is written. */
export function readVoiceSignals(marks: readonly string[] | undefined): readonly VoiceSignal[] {
  if (!marks) return NONE;
  const known = parsed.get(marks);
  if (known?.size === marks.length) return known.signals;
  const signals: VoiceSignal[] = [];
  for (const m of marks) {
    const [tag, id, role, sectorId] = m.split(':');
    if (tag !== 'voz' || !isVoiceId(id) || !ROLE_OF_MARK[role] || !sectorId) continue;
    const heard = marks.find((x) => x.startsWith(`voz:${id}:oida:`))?.split(':');
    signals.push({
      voice: RADIO_VOICE_MAP[id], role: ROLE_OF_MARK[role], sectorId, heard: heard !== undefined,
      answered: marks.includes(`voz:${id}:contestada`),
      end: ENDS.find((e) => marks.includes(voiceEndMark(id, e))) ?? null,
      since: Number(heard?.[3] ?? 0) || 0, lasts: Number(heard?.[4] ?? 0) || 0,
    });
  }
  parsed.set(marks, { size: marks.length, signals });
  return signals;
}

export const getVoiceSignals = (world: World): readonly VoiceSignal[] => readVoiceSignals(world.runtime.worldRegion?.marks);

/** Still calls, or at least leaves the carrier open. */
export const isOnAir = (s: VoiceSignal): boolean => s.end === null || s.end === 'late';

/** Dead from the start, or somebody who did not last. */
export const isLate = (s: VoiceSignal): boolean => s.role === 'late' || s.end === 'late';

export function getSignalHere(world: World): VoiceSignal | null {
  const sectorId = world.runtime.worldRegion?.activeSectorId;
  return getVoiceSignals(world).find((s) => s.sectorId === sectorId) ?? null;
}

/** Which outing the voices on the air belong to, or null with nobody chosen yet. */
export const airOf = (world: World): string | null => world.runtime.worldRegion?.marks?.find((m) => m.startsWith(PLAN_MARK)) ?? null;

/** Fights already won outside the room of this voice. */
function fightsElsewhere(region: WorldRegionIR, state: WorldRegionRuntimeState, sectorId: string): number {
  const own = region.sectorById[sectorId]?.encounterZones ?? [];
  return state.clearedZoneIds.filter((id) => !own.some((z) => z.zoneId === id)).length;
}

/** Fights left to somebody who was heard. Null for anybody else. */
export function fightsLeft(world: World, s: VoiceSignal): number | null {
  const active = getActiveWorldRegion(world);
  if (!active || s.role !== 'living' || !s.heard || s.end) return null;
  return s.lasts + (s.answered ? RULES.answerFights : 0) - fightsSpent(active.region, active.state, s);
}
const fightsSpent = (region: WorldRegionIR, state: WorldRegionRuntimeState, s: VoiceSignal): number => Math.max(0, fightsElsewhere(region, state, s.sectorId) - s.since);
const heardMark = (id: VoiceId, since: number, lasts: number): string => `voz:${id}:oida:${since}:${lasts}`;

// ---------------------------------------------------------------- where

const ACT_REGION_IDS = Object.keys(VOICE_REGIONS);
const spots = new WeakMap<WorldSectorIR, Vec2 | null>();

/** Where somebody lies in a room. Pure: the same on every machine. */
export function planVoiceSpot(sector: WorldSectorIR): Vec2 | null {
  const known = spots.get(sector);
  if (known !== undefined) return known;
  const wounded = sector.layoutKey ? planWounded(sector, sector.layoutKey) : null;
  const regionId = ACT_REGION_IDS.find((id) => getWorldRegionById(id)?.sectorById[sector.id]);
  const trace = regionId ? planBossTrace(regionId, sector) : null;
  const rng = new SeededRng(`${sector.layoutKey ?? 'mapa'}:voz:${sector.id}`);
  const taken = [...toldThings(sector), ...(wounded ? [wounded] : []), ...(trace ? [trace] : []), ...sector.lights];
  const spot = placeStoryMarker(sector, { fx: 0.3 + rng.next() * 0.4, fy: 0.35 + rng.next() * 0.35, wide: true }, taken);
  spots.set(sector, spot);
  return spot;
}

export interface WayToVoice {
  /** First door, or null in the same room. */
  readonly gate: SectorGateEntityIR | null;
  /** Rooms gone through, with the last one. */
  readonly rooms: readonly string[];
}

/** Shortest way through the doors that are open to you now. */
export function wayTo(region: WorldRegionIR, state: WorldRegionRuntimeState, from: string, to: string): WayToVoice | null {
  const queue: { readonly id: string; readonly gate: SectorGateEntityIR | null; readonly rooms: readonly string[] }[] = [{ id: from, gate: null, rooms: [] }];
  const seen = new Set([from]);
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    if (at.id === to) return { gate: at.gate, rooms: at.rooms };
    for (const g of region.sectorById[at.id]?.gates ?? []) {
      if (seen.has(g.targetSectorId) || !isRegionGateUnlocked(state, g.lockKey)) continue;
      seen.add(g.targetSectorId);
      queue.push({ id: g.targetSectorId, gate: at.gate ?? g, rooms: [...at.rooms, g.targetSectorId] });
    }
  }
  return null;
}

// ---------------------------------------------------------------- who

function pickLiving(act: number, ledger: VoiceLedger): RadioVoice | null {
  return LIVING_VOICES.find((v) => v.act === act && (ledger.people[v.id]?.fate ?? 'heard') === 'heard') ?? null;
}

/** Whoever the player lost longest ago calls before the voice of the act. */
function pickDead(act: number, ledger: VoiceLedger): RadioVoice | null {
  const back = LIVING_VOICES
    .filter((v) => ledger.people[v.id]?.fate === 'lost' && ledger.outings - (ledger.people[v.id]?.lostAt ?? 0) >= RULES.outingsToReturn)
    .sort((a, b) => (ledger.people[a.id]?.lostAt ?? 0) - (ledger.people[b.id]?.lostAt ?? 0));
  return back[0] ?? DEAD_VOICES.find((v) => v.act === act && ledger.people[v.id]?.fate !== 'rested') ?? null;
}

/** Who would be on the air in an act if somebody went there now: getting there takes its time too. */
export function whoCalls(act: number): { readonly living: RadioVoice | null; readonly dead: RadioVoice | null } {
  const { ledger, gone } = nextOuting(act);
  return { living: gone ? null : pickLiving(act, ledger), dead: pickDead(act, ledger) ?? gone };
}

/** Whoever was heard before and is still waiting gets worse with each outing. Gives back who does not last. */
function nextOuting(act: number): { readonly ledger: VoiceLedger; readonly gone: RadioVoice | null } {
  const before = getVoiceLedger();
  const outings = before.outings + 1;
  const people = { ...before.people };
  let gone: RadioVoice | null = null;
  for (const v of LIVING_VOICES) {
    const entry = people[v.id];
    if (entry?.fate !== 'heard') continue;
    const missed = (entry.missed ?? 0) + 1;
    if (missed < RULES.outingsLost) {
      people[v.id] = { fate: 'heard', missed };
      continue;
    }
    people[v.id] = { fate: 'lost', lostAt: outings };
    if (v.act === act) gone ??= v;
  }
  return { ledger: { ...before, outings, people }, gone };
}

/** Chooses the voices of the outing and writes them down, once. Before the outing is saved: coming back to it is not another one. */
export function openTheAir(world: World): void {
  const act = world.netRole === 'client' ? null : voiceActOf(world);
  const active = act ? getActiveWorldRegion(world) : null;
  if (!act || !active || airOf(world)) return;
  const { region, state } = active;
  const { ledger, gone } = nextOuting(act);
  updateNarrativeMemory({ voices: ledger });
  addRegionMark(state, `${PLAN_MARK}${ledger.outings}`);
  const rng = new SeededRng(`${state.layoutSeed}:voces:${ledger.outings}`);
  const rooms = region.sectors.filter((s) =>
    s.id !== region.entrySectorId && s.encounterZones.length > 0 && !VOICE_FREE_ROOMS.has(s.id) && !s.id.startsWith('ruta') && !isDescentRoom(s.id) &&
    wayTo(region, state, state.activeSectorId, s.id) !== null && planVoiceSpot(s) !== null);
  const wanted: (readonly [RadioVoice | null, VoiceRole])[] = [gone ? [gone, 'late'] : [pickLiving(act, ledger), 'living'], [pickDead(act, ledger), 'dead']];
  for (const [voice, role] of wanted) {
    if (!voice || rooms.length === 0) continue;
    const [room] = rooms.splice(rng.int(0, rooms.length - 1), 1);
    addRegionMark(state, `voz:${voice.id}:${MARK_OF_ROLE[role]}:${room.id}`);
  }
}

// ---------------------------------------------------------------- on the air

/** A whole line was understood. From here on, whoever is alive does not wait forever. */
export function hearVoice(world: World, id: VoiceId): boolean {
  const active = getActiveWorldRegion(world);
  const s = getVoiceSignals(world).find((x) => x.voice.id === id);
  if (world.netRole === 'client' || !active || !s || s.heard || !isOnAir(s)) return false;
  const { region, state } = active;
  const way = wayTo(region, state, state.activeSectorId, s.sectorId);
  const between = [state.activeSectorId, ...(way?.rooms ?? [])].filter((room) => room !== s.sectorId);
  const fights = between.flatMap((room) => region.sectorById[room]?.encounterZones ?? []).filter((z) => !state.clearedZoneIds.includes(z.zoneId)).length;
  addRegionMark(state, heardMark(id, fightsElsewhere(region, state, s.sectorId), fights + RULES.spareFights));
  if (s.role === 'living') writeVoice(id, { fate: 'heard', ...(getVoiceLedger().people[id]?.missed ? { missed: getVoiceLedger().people[id]?.missed } : {}) });
  return true;
}

/** Two knocks to a voice. The living hold on longer; the dead learn that somebody is there. Once each. */
export function answerVoice(world: World, id: VoiceId): boolean {
  const s = getVoiceSignals(world).find((x) => x.voice.id === id);
  if (world.netRole === 'client' || !s || !s.heard || s.answered || !isOnAir(s) || isLate(s)) return false;
  addRegionMark(world.runtime.worldRegion, `voz:${id}:contestada`);
  if (s.role === 'dead') raiseRiftPressure(world);
  return true;
}

export function endVoice(world: World, id: VoiceId, end: VoiceEnd): void {
  addRegionMark(world.runtime.worldRegion, voiceEndMark(id, end));
  if (end === 'saved') writeVoice(id, { fate: 'saved' });
  else if (end === 'kept' || end === 'rested') writeVoice(id, { fate: 'rested' });
  else if (end === 'late') writeVoice(id, { fate: 'lost', lostAt: getVoiceLedger().outings });
}

/** The memory of the dead has to be known: somebody told it in Amarra, or they said it themselves on the air. */
export function isMemoryKnown(voice: RadioVoice): boolean {
  return voice.kind === 'living' || getVoiceLedger().told.includes(voice.id);
}

// ---------------------------------------------------------------- in the room

/** Every fight of the room is over and nobody is left standing. */
export function isVoiceRoomCalm(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): boolean {
  return state.activeEncounterZoneId === null && sector.encounterZones.every((z) => state.clearedZoneIds.includes(z.zoneId)) && !world.enemies.some((e) => !e.dying);
}

/** Room where the floor is up now. Neither walking out nor coming back to a saved outing beats it: it gets up again. */
const risenIn = new WeakMap<WorldRegionRuntimeState, string>();

/** The floor around the radio gets up. */
function springTrap(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, s: VoiceSignal, at: Vec2): void {
  if (s.end === null) queueStoryLines(world, [{ speaker: 'narrator', text: RADIO_TEXTS.trap }]);
  endVoice(world, s.voice.id, 'sprung');
  risenIn.set(state, sector.id);
  world.bus.emit('radioTrap', { x: at.x });
  const act = VOICE_REGIONS[state.regionId] ?? 1;
  const count = RULES.trapCount[act - 1] + (s.answered ? 1 : 0) + world.playerCount - 1;
  const { px } = reachFrom(sector, state, cellOf(sector, at));
  const cells: Vec2[] = [];
  px.forEach((way, i) => {
    const p = centreOf(sector, i);
    const near = Math.min(...world.livingPlayers().map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
    if (way <= RULES.trapFarthestPx * 1.4 && Math.hypot(p.x - at.x, p.y - at.y) <= RULES.trapFarthestPx && near >= RULES.trapNearestPx) cells.push(p);
  });
  for (let i = 0; i < count && cells.length > 0; i++) {
    raiseFromTheFloor(world, FLOOR[i % FLOOR.length], cells.splice(world.rngs.ai.int(0, cells.length - 1), 1)[0]);
  }
}

function tickDeadRadio(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, s: VoiceSignal, dt: number): void {
  const at = planVoiceSpot(sector);
  if (!at || !isVoiceRoomCalm(world, sector, state)) return;
  if (risenIn.get(state) === sector.id) {
    endVoice(world, s.voice.id, 'beaten');
    risenIn.delete(state);
  } else if (s.end === null && isShotNear(world, at, RULES.radioHitPx, dt)) {
    endVoice(world, s.voice.id, 'silenced');
    world.bus.emit('radioSetBroken', { x: at.x });
    queueStoryLines(world, [{ speaker: 'narrator', text: RADIO_TEXTS.silenced }]);
  } else if (world.playersInCircle(at.x, at.y, RULES.trapPx).length > 0) springTrap(world, sector, state, s, at);
}

/** Host/solo tick, once per step. */
export function tickRadioVoices(world: World, dt: number): void {
  const active = world.netRole === 'client' || dt <= 0 || !voiceActOf(world) ? null : getActiveWorldRegion(world);
  if (!active) return;
  const { sector, state } = active;
  openTheAir(world);
  if (risenIn.has(state) && risenIn.get(state) !== sector.id) risenIn.delete(state);
  for (const s of getVoiceSignals(world)) {
    if (s.role === 'living' && (fightsLeft(world, s) ?? 1) < 0) endVoice(world, s.voice.id, 'late');
    else if (s.role === 'dead' && (s.end === null || s.end === 'sprung') && s.sectorId === sector.id) tickDeadRadio(world, sector, state, s, dt);
  }
}

/** At rest: nobody makes a sound in that room nor in the ones next to it. The dead ends of a route keep their own. */
export function quietAround(state: WorldRegionRuntimeState, sector: WorldSectorIR): void {
  for (const g of sector.gates) if (!getRouteRoom(g.targetSectorId)) addRegionMark(state, restedRoomMark(g.targetSectorId));
  addRegionMark(state, restedRoomMark(sector.id));
}

/** Walking back into the same rooms finds the same people on the air, with the fights they had left. */
export function carryVoiceMarks(from: WorldRegionRuntimeState | null | undefined, to: WorldRegionRuntimeState): void {
  if (!from?.marks || from === to || from.regionId !== to.regionId || from.layoutSeed !== to.layoutSeed) return;
  const region = getWorldRegionById(from.regionId);
  const signals = readVoiceSignals(from.marks);
  for (const m of from.marks) if (m.startsWith('voz:') && m.split(':')[2] !== 'oida') addRegionMark(to, m);
  for (const s of signals) {
    // The rooms are full again: what was already spent is counted off.
    if (region && s.heard) addRegionMark(to, heardMark(s.voice.id, 0, s.lasts - fightsSpent(region, from, s)));
    const sector = region?.sectorById[s.sectorId];
    if (sector && s.end === 'rested') quietAround(to, sector);
  }
}
