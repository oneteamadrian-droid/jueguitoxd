/**
 * «Los nueve» is where Anhel can be lost (`data/breakingPoints.ts`). When nobody relieved the eight, somebody has to say
 * their names, and he does it from the hole of the sergeant with the lantern up. He says them only while he stands; the
 * dead of the crater go to the light. Host/solo decides and a guest sees him, the dead and the lantern that is left.
 * Nothing of it is saved: a loaded run starts it again. Pure headless TypeScript.
 */
import { crowdFor } from '../core/config';
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { isStagedSceneOn } from '../core/narrative/sceneDirector';
import { stageFloorSpot, stagePlaceOf } from '../core/narrative/stagedScenes';
import { hasStoryFact, type StoryFactId } from '../core/narrative/storyFacts';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyArchetype, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { addRegionMark } from '../core/worldRegion/regionMarks';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { LOS_NUEVE_SOLDIER_IDS, LOS_NUEVE_SOLDIERS } from '../data/act4Scenes';
import { ANHEL_LINES as LINES, ANHEL_STAND as RULES, DEAD_AT_REST_MARK, LANTERN_OUT_MARK } from '../data/breakingPoints';
import { FALSE_VOICE_ROOM } from '../data/deposito';
import { ROW_MIDDLE } from '../data/stages/act4Stages';
import { SeededRng } from '../engine/SeededRng';
import type { Floor } from './allyWalk';
import { isBreakingPointOver, isCompanionLost, loseCompanion, saveCompanion } from './companionFate';
import { companionLine, getCompanion } from './companions';
import type { CompanionEntity, CompanionRunState } from './companionTypes';
import { raiseFromTheFloor } from './corpseRising';
import { isFalseVoicePending } from './falseVoice';
import { openLine, setLineProp } from './lineSoldiers';
import { refillPlayerMedkits } from './medkitSystem';
import { canStand, cellOf, centreOf, reachFrom } from './regionPaths';
import { interruptStoryLines, isStoryTalking, queueStoryLines, storyLineDurationSec, type StoryLine } from './story/storyLinePlayer';
import { findWalkableSectorPosition } from './worldRegionCollision';

const WHO_RISES: readonly EnemyArchetype[] = ['feinter', 'lancer', 'zigzag', 'feinter', 'harrier'];
const NODE_ID = 'cenizas_l4_los_nueve';
const LANTERN_PROP = 'farol';

const his = (text: string): StoryLine => ({ speaker: 'anhel', text });
const told = (text: string): StoryLine => ({ speaker: 'narrator', text });

// ---------------------------------------------------------------- who he trusts

const RESTED: readonly StoryFactId[] = ['act1.lia.rested', 'act2.rian.rested', 'act2.olmedo.rested', 'act3.nera.rested', 'act4.ada.rested'];

/** How many more you would have to have let go for him to believe that the names can be said without light. */
export function missingForHisTrust(memory: Pick<NarrativeMemory, 'facts' | 'restedNames'>): number {
  const rested = memory.restedNames.length + RESTED.filter((fact) => hasStoryFact(memory, fact)).length;
  return Math.max(0, RULES.trustRested - rested);
}

// ---------------------------------------------------------------- where and when

/** The hole of the sergeant: in the middle of the row if it stands there, or where the row was. */
function holeOf(world: World, { sector, state }: Floor): Vec2 {
  const row = stagePlaceOf(world, 'nine_open');
  const inRow = row && stageFloorSpot(world, row, { x: ROW_MIDDLE, y: 0 });
  if (inRow && canStand(world, sector, state, inRow.x, inRow.y)) return inRow;
  const node = sector.interactables.find((n) => n.nodeId === NODE_ID) ?? { x: sector.widthPx / 2, y: sector.heightPx / 2 };
  return findWalkableSectorPosition(sector, state, node.x, node.y + 40);
}

const isAnyAlive = (world: World): boolean => world.enemies.some((e) => !e.dying && e.hp > 0);

/** Somebody has to say them, he is with you and the crater has gone quiet. */
function isDue(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): boolean {
  const memory = getNarrativeMemory();
  if (!hasStoryFact(memory, 'act4.watch.enlisted') && !hasStoryFact(memory, 'act4.watch.deceived')) return false;
  return !isBreakingPointOver(memory, 'anhel') && getCompanion(world, 'anhel')?.wound.state === 'active' &&
    state.activeEncounterZoneId === null && sector.encounterZones.every((z) => state.clearedZoneIds.includes(z.zoneId)) &&
    !isAnyAlive(world) && world.runtime.risingCorpses.length === 0 && !isStoryTalking(world) && !world.allPlayersDown() &&
    !isFalseVoicePending(world, sector, state);
}

/** In his place with the lantern up, and with something still to be decided. */
export const isAnhelStanding = (world: World): boolean => world.runtime.companions?.stand?.phase === 'names';

/** At his feet: what you can say to him does not go over his face. */
export const whereAnhelStands = (world: World): Vec2 | null => {
  const s = world.runtime.companions?.stand;
  return s ? { x: s.x, y: s.y + 46 } : null;
};

// ---------------------------------------------------------------- the dead of the crater

/** On floor they can walk from, far from him and not on top of anybody. */
function placesAround(world: World, { sector, state }: Floor, him: Vec2): Vec2[] {
  const reach = reachFrom(sector, state, cellOf(sector, him));
  const out: Vec2[] = [];
  for (let i = 0; i < reach.px.length; i++) {
    if (!Number.isFinite(reach.px[i])) continue;
    const at = centreOf(sector, i);
    const far = Math.hypot(at.x - him.x, at.y - him.y);
    if (far < RULES.riseFromPx || far > RULES.riseToPx || !canStand(world, sector, state, at.x, at.y)) continue;
    if (world.livingPlayers().some((p) => Math.hypot(p.x - at.x, p.y - at.y) < RULES.playerGapPx)) continue;
    out.push(at);
  }
  return out;
}

function raiseGroup(world: World, floor: Floor, st: NonNullable<CompanionRunState['stand']>): void {
  const room = crowdFor(RULES.maxAlive, world.playerCount) - world.livingEnemyCount();
  const count = Math.min(room, crowdFor(RULES.group, world.playerCount));
  if (count <= 0) return;
  const places = placesAround(world, floor, st);
  if (places.length === 0) return;
  const rng = new SeededRng(`${world.seed}:anhel:${st.raised}`);
  for (let i = 0; i < count; i++) {
    const at = places[rng.int(0, places.length - 1)];
    raiseFromTheFloor(world, WHO_RISES[(st.raised + i) % WHO_RISES.length], at);
  }
  st.raised += count;
}

// ---------------------------------------------------------------- the eight names

function nameAt(world: World, index: number): { readonly line: StoryLine; readonly sec: number } {
  const id = LOS_NUEVE_SOLDIER_IDS[index];
  const { name, trueMemory } = LOS_NUEVE_SOLDIERS[id];
  if (!world.runtime.act4Story?.collectedMemories.includes(id)) return { line: his(LINES.unknown(LINES.number[index], name)), sec: RULES.unknownSec };
  const line = his(LINES.known(LINES.number[index], name, trueMemory));
  return { line, sec: Math.max(RULES.knownSec, storyLineDurationSec(line)) };
}

function letGo(st: CompanionRunState): void {
  st.stand = null;
  for (const c of st.field) if (c.id === 'anhel') Object.assign(c, { stands: false, post: null });
}

/** He says the last name of his list, and the lantern stays where he was. */
function goOut(world: World, sector: WorldSectorIR, st: CompanionRunState, at: Vec2): void {
  letGo(st);
  loseCompanion(world, 'anhel');
  leaveLantern(world, sector, at);
  emitCombatPresentationFx(world, { type: 'lantern_out', x: at.x, y: at.y, radius: RULES.riseFromPx });
  interruptStoryLines(world, [his(LINES.last), told(LINES.out)]);
}

const leaveLantern = (world: World, sector: WorldSectorIR, at: Vec2): void =>
  void setLineProp(openLine(world, sector.id), { id: LANTERN_PROP, kind: 'lantern', x: at.x, y: at.y, amount: 0 });

/** `world.player` has let enough of them go for him to believe it. */
export function askAnhelToDim(world: World): void {
  const st = world.runtime.companions;
  if (!st || !isAnhelStanding(world) || missingForHisTrust(getNarrativeMemory()) > 0) return;
  addRegionMark(world.runtime.worldRegion, LANTERN_OUT_MARK);
  const him = st.field.find((c) => c.id === 'anhel');
  if (him) him.lit = false;
  letGo(st);
  saveCompanion(world, 'anhel');
  interruptStoryLines(world, [his(LINES.dimmed)]);
}

/** Everything that is up goes to him, and nothing gets up again in this war. */
export function leaveAnhelWithThem(world: World): void {
  const st = world.runtime.companions;
  if (!st?.stand || !isAnhelStanding(world)) return;
  Object.assign(st.stand, { phase: 'farewell', clock: 0 });
  addRegionMark(world.runtime.worldRegion, DEAD_AT_REST_MARK);
  for (const p of world.livingPlayers()) refillPlayerMedkits(world, p, RULES.gift, 'compuerta_gift');
  interruptStoryLines(world, [his(LINES.left)]);
}

// ---------------------------------------------------------------- each step

function begin(world: World, floor: Floor, st: CompanionRunState): void {
  const hole = holeOf(world, floor);
  st.stand = { sectorId: floor.sector.id, phase: 'walk', clock: 0, index: 0, groupIn: 1.6, raised: 0, isCut: false, x: hole.x, y: hole.y };
  queueStoryLines(world, [his(LINES.starts)]);
}

function tickWalk(world: World, st: CompanionRunState, him: CompanionEntity): void {
  const stand = st.stand!;
  him.post = { x: stand.x, y: stand.y };
  if (Math.hypot(him.x - stand.x, him.y - stand.y) > 12 && stand.clock < RULES.walkMaxSec) return;
  Object.assign(him, { x: stand.x, y: stand.y, stands: true });
  Object.assign(stand, { phase: 'names', clock: 0, isCut: true });
  interruptStoryLines(world, [told(LINES.place)]);
  stand.clock = -storyLineDurationSec(told(LINES.place));
}

function tickNames(world: World, floor: Floor, st: CompanionRunState, him: CompanionEntity, dt: number): void {
  const stand = st.stand!;
  if (stand.clock >= 0 && (stand.groupIn -= dt) <= 0) {
    stand.groupIn = RULES.groupEverySec;
    raiseGroup(world, floor, stand);
  }
  // With the light up nobody who gets up goes on with what they were doing.
  for (const e of world.enemies) if (e.levantadoLoop) e.levantadoLoop.interrupted = true;
  if (him.wound.state !== 'active') {
    // On his knees he says nothing, and afterwards he goes on with the name he was saying.
    if (!stand.isCut) interruptStoryLines(world, [companionLine('anhel', 'wounded')]);
    stand.isCut = true;
    return;
  }
  stand.clock += dt;
  if (stand.clock < 0) return;
  const { line, sec } = nameAt(world, stand.index);
  if (stand.isCut) {
    stand.isCut = false;
    interruptStoryLines(world, [line]);
    return;
  }
  if (stand.clock < sec) return;
  stand.index += 1;
  Object.assign(stand, { clock: 0, isCut: true });
  if (stand.index < LOS_NUEVE_SOLDIER_IDS.length) return;
  letGo(st);
  saveCompanion(world, 'anhel');
  interruptStoryLines(world, [his(LINES.done)]);
}

export function tickAnhelStand(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  const st = world.runtime.companions;
  if (world.netRole === 'client' || dt <= 0 || sector.id !== FALSE_VOICE_ROOM) return;
  const floor: Floor = { sector, state };
  if (isCompanionLost(getNarrativeMemory(), 'anhel') && !st?.stand && !world.runtime.line?.props.some((p) => p.id === LANTERN_PROP)) leaveLantern(world, sector, holeOf(world, floor));
  if (!st || isStagedSceneOn(world)) return;
  const stand = st.stand;
  if (!stand) {
    st.standIn = isDue(world, sector, state) ? (st.standIn ?? 0) + dt : 0;
    if (st.standIn >= RULES.calmSec) begin(world, floor, st);
    return;
  }
  // The squad is down: it did not happen.
  if (world.allPlayersDown()) return;
  const him = st.field.find((c) => c.id === 'anhel');
  if (!him) {
    goOut(world, sector, st, stand);
    return;
  }
  if (stand.phase === 'names') {
    tickNames(world, floor, st, him, dt);
    return;
  }
  stand.clock += dt;
  if (stand.phase === 'walk') {
    tickWalk(world, st, him);
    return;
  }
  for (const e of world.enemies) if (e.levantadoLoop) e.levantadoLoop.interrupted = true;
  if (stand.clock < RULES.farewellSec) return;
  for (const e of world.enemies) if (e.faction === 'levantado' && !e.dying) emitCombatPresentationFx(world, { type: 'levantado_fall', x: e.x, y: e.y, radius: e.radius });
  world.enemies = world.enemies.filter((e) => e.faction !== 'levantado');
  world.runtime.risingCorpses = [];
  goOut(world, sector, st, stand);
}
