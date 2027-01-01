/**
 * Runs the climax a room got in this outing (`climaxPlan.ts`): a boss that is not the one of the act, people who come in
 * through the doors, a crowd nobody can kill, or a room with nobody. The dark room, the duel and the wounded reuse what
 * Act 1 and the wounded already do. Host/solo decides. Pure headless TypeScript.
 */
import { crowdFor } from '../core/config';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import type { EnemyArchetype, EnemyEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import type { EncounterZoneEntityIR, SectorGateEntityIR, WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { ARENA_BOSS_MAP } from '../data/arenaBosses';
import { getBossConfig } from '../data/bosses';
import { isDescentRoom } from '../data/descent';
import { dressInterludeRoom, hasLitSquare, LIT_SQUARE_WAVES } from './interludeRules';
import { CLIMAX_LINES, CLIMAX_RULES as RULES, FIXED_CLIMAXES, MID_BOSS_HP_SHARE, MID_BOSS_STORY, type MidBossId, type RoomClimaxKind } from '../data/roomClimax';
import { createEnemy } from '../entities/Enemy';
import { ACT_SQUADS_BY_REGION } from '../data/actSquads';
import { tickBossTrace } from './bossTrace';
import { findPlannedClimax, isArenaBossId, type PlannedClimax } from './climaxPlan';
import { raiseFromTheFloor } from './corpseRising';
import { DEPOSITO_ZONE } from '../data/deposito';
import { closeDeposito, isDepositoPending, startDeposito } from './depositoBattle';
import { spawnDuelists } from './duelRoom';
import { ENCOUNTER_COMPOSITION_MAP } from './encounterDirector';
import { spawnArenaBoss } from './enemyAI/arenaBossAI';
import { assignRoomMareaRanks } from './mareaMorale';
import { spawnRegionBoss } from './regionActBoss';
import { spawnStalkers } from './stalkRoom';
import { queueStoryLines } from './story/storyLinePlayer';
import { findWalkableSectorPosition } from './worldRegionCollision';

interface ClimaxRuntime {
  readonly zoneId: string;
  readonly kind: RoomClimaxKind;
  clock: number;
  /** Seconds to the next group. */
  nextIn: number;
  /** People who have not come in yet, by group. */
  waves: number[];
  knocks: number;
  /** Who comes through the doors of a siege. */
  readonly pool: readonly EnemyArchetype[];
}

const runtimes = new WeakMap<World, ClimaxRuntime>();
/** What runs in the crowd: people, not machines. */
const CROWD: readonly EnemyArchetype[] = ['swarmer', 'zigzag', 'swarmer', 'feinter'];

const say = (world: World, text: string, speaker = 'narrator'): void => queueStoryLines(world, [{ speaker, text }]);
const isAlone = (world: World): boolean => world.netRole === 'solo' && world.players.length <= 1;

/** The climax of a zone while playing the campaign; anywhere else rooms fight as they always did. */
export function getZoneClimax(world: World, state: WorldRegionRuntimeState, zoneId: string): PlannedClimax | null {
  return getWorldCampaignContext(world).inCampaignExpedition ? findPlannedClimax(state.regionId, state.layoutSeed, zoneId) : null;
}

/** The mid-act boss fought in this zone, or null. */
export function getZoneMidBoss(world: World, state: WorldRegionRuntimeState | null | undefined, zoneId: string | null | undefined): MidBossId | null {
  const c = state && zoneId ? getZoneClimax(world, state, zoneId) : null;
  return c?.kind === 'boss' ? c.boss ?? null : null;
}

export const midBossName = (id: MidBossId): string => (isArenaBossId(id) ? ARENA_BOSS_MAP[id].name : getBossConfig(id).name);

/** A room that is dark or a duel has to be so before anybody walks in. */
export function dressClimaxRoom(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  dressInterludeRoom(world, sector.id, state);
  if (isDescentRoom(sector.id)) world.room.lightKind = 'penumbra';
  for (const z of sector.encounterZones) {
    if (state.clearedZoneIds.includes(z.zoneId)) continue;
    const kind = getZoneClimax(world, state, z.zoneId)?.kind;
    if (kind === 'boss') {
      if (world.room.lightKind === 'oscura') world.room.lightKind = 'penumbra';
      if (state.activeEncounterZoneId === z.zoneId) world.room.isBossRoom = true;
    }
    if (!isAlone(world)) continue;
    if (kind === 'stalk') world.room.lightKind = 'oscura';
    if (kind === 'duel') world.room.isDuel = true;
  }
}

// ---------------------------------------------------------------- start

function doorPoints(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, clearance: number): Vec2[] {
  const points = sector.gates.map((g) => {
    const x = g.x + g.width / 2;
    const y = g.y + g.height / 2;
    const inX = x + Math.sign(sector.widthPx / 2 - x) * (g.width < g.height ? sector.tileSize : 0);
    const inY = y + Math.sign(sector.heightPx / 2 - y) * (g.width < g.height ? 0 : sector.tileSize);
    return findWalkableSectorPosition(sector, state, inX, inY);
  });
  const players = world.livingPlayers();
  return points.filter((p) => players.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= clearance));
}

/** The door the squad came in by: the crowd comes from there. */
export function findEntryGate(world: World, sector: WorldSectorIR): SectorGateEntityIR | null {
  const { x, y } = world.room.playerSpawn;
  const far = (g: SectorGateEntityIR): number => Math.hypot(g.x + g.width / 2 - x, g.y + g.height / 2 - y);
  return sector.gates.reduce<SectorGateEntityIR | null>((best, g) => (!best || far(g) < far(best) ? g : best), null);
}

const spread = (p: Vec2, i: number): Vec2 => ({ x: p.x + Math.cos(i * 2.4) * 34, y: p.y + Math.sin(i * 2.4) * 34 });

function sendThroughDoors(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, rt: ClimaxRuntime, count: number): void {
  const doors = doorPoints(world, sector, state, RULES.siege.doorClearancePx);
  const from = doors.length > 0 ? doors : world.room.enemySpawns;
  if (from.length === 0) return;
  for (let i = 0; i < count; i++) {
    const at = findWalkableSectorPosition(sector, state, ...toXY(spread(from[i % from.length], i)));
    world.enemies.push(createEnemy(world.allocId(), world.rngs.ai.pick(rt.pool), at, Math.max(2, sector.biomeIndex + 2), world.rngs.ai, {
      noHpBloat: true,
      playerCount: world.playerCount,
    }));
  }
  assignRoomMareaRanks(world, { isEliteEncounter: false });
}

const toXY = (p: Vec2): [number, number] => [p.x, p.y];

function sendCrowd(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, from: readonly Vec2[], count: number): void {
  if (from.length === 0) return;
  for (let i = 0; i < count; i++) {
    const at = findWalkableSectorPosition(sector, state, ...toXY(spread(from[i % from.length], i)));
    const e = raiseFromTheFloor(world, world.rngs.ai.pick(CROWD), at);
    e.baseSpeed *= RULES.flight.speedMult;
    e.speed = e.baseSpeed;
  }
}

function siegePool(regionId: string, zone: EncounterZoneEntityIR, world: World): readonly EnemyArchetype[] {
  const comp = ENCOUNTER_COMPOSITION_MAP[world.rngs.ai.pick([...zone.squadPool, ...(ACT_SQUADS_BY_REGION[regionId] ?? [])])];
  return [...comp.coreArchetypes, ...comp.fillerArchetypes];
}

function spawnMidBoss(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, id: MidBossId): EnemyEntity {
  const at = findWalkableSectorPosition(sector, state, sector.widthPx / 2, sector.heightPx / 2);
  const boss = isArenaBossId(id) ? spawnArenaBoss(world, id, at) : spawnRegionBoss(world, id, at);
  boss.maxHp = Math.round(boss.maxHp * MID_BOSS_HP_SHARE);
  boss.hp = boss.maxHp;
  world.room.isBossRoom = true;
  world.roomElapsedTime = 0;
  return boss;
}

/** Fills the room. False leaves the ordinary squad to whoever asked. */
export function startZoneClimax(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, zone: EncounterZoneEntityIR): boolean {
  runtimes.delete(world);
  const climax = getZoneClimax(world, state, zone.zoneId);
  if (!climax) return false;
  if (climax.kind === 'boss' && climax.boss) {
    world.enemies = [];
    Object.assign(world.encounter, { totalWaves: 1, wavesSpawned: 1 });
    spawnMidBoss(world, sector, state, climax.boss);
    return true;
  }
  // The front of Act 1 already chose who fights here.
  if (state.regionId === 'bastionAct1') return false;
  if (climax.kind === 'stalk') return spawnStalkers(world);
  if (climax.kind === 'duel') return spawnDuelists(world);
  if (zone.zoneId === DEPOSITO_ZONE && startDeposito(world)) return true;
  if (climax.kind === 'rescue') say(world, CLIMAX_LINES.rescue);
  if (climax.kind !== 'siege' && climax.kind !== 'flight' && climax.kind !== 'quiet') return false;

  const rt: ClimaxRuntime = { zoneId: zone.zoneId, kind: climax.kind, clock: 0, nextIn: 0, waves: [], knocks: 0, pool: climax.kind === 'siege' ? siegePool(state.regionId, zone, world) : CROWD };
  world.enemies = [];
  runtimes.set(world, rt);
  // The director of ordinary fights has nothing left to send.
  Object.assign(world.encounter, { totalWaves: 1, wavesSpawned: 1 });
  if (climax.kind === 'siege') {
    const written = FIXED_CLIMAXES.get(zone.zoneId);
    const [first, ...rest] = (hasLitSquare(state, zone.zoneId) ? LIT_SQUARE_WAVES : written?.waves ?? RULES.siege.waves).map((n) => crowdFor(n, world.playerCount));
    rt.waves = rest;
    rt.nextIn = RULES.siege.everySec;
    say(world, written?.line ?? CLIMAX_LINES.siege);
    sendThroughDoors(world, sector, state, rt, first);
  } else if (climax.kind === 'flight') {
    const { pool, group, first, graceSec } = RULES.flight;
    rt.waves = Array.from({ length: Math.ceil(pool / group) }, () => crowdFor(group, world.playerCount));
    rt.nextIn = graceSec;
    say(world, CLIMAX_LINES.flight);
    sendCrowd(world, sector, state, world.room.enemySpawns, crowdFor(first, world.playerCount));
  } else if (climax.boss !== 'marga_soler') say(world, CLIMAX_LINES.quiet[0]);
  return true;
}

// ---------------------------------------------------------------- while it lasts

const active = (world: World, state: WorldRegionRuntimeState): ClimaxRuntime | null => {
  const rt = runtimes.get(world);
  return rt && rt.zoneId === state.activeEncounterZoneId ? rt : null;
};

/** People still to come, or a room that has not finished being empty. */
export function isClimaxPending(world: World, state: WorldRegionRuntimeState): boolean {
  if (state.activeEncounterZoneId === DEPOSITO_ZONE && isDepositoPending(world)) return true;
  const rt = active(world, state);
  if (!rt) return false;
  return rt.kind === 'quiet' ? rt.clock < RULES.quiet.holdSec : rt.waves.length > 0;
}

/** True while the way out is to run. Guests know it from the plan. */
export function isFlightOn(world: World, state: WorldRegionRuntimeState, sector: WorldSectorIR): boolean {
  if (world.netRole === 'client') {
    return world.livingEnemyCount() > 0 && sector.encounterZones.some((z) => !state.clearedZoneIds.includes(z.zoneId) && getPlannedKind(state, z.zoneId) === 'flight');
  }
  return active(world, state)?.kind === 'flight';
}

const getPlannedKind = (state: WorldRegionRuntimeState, zoneId: string): RoomClimaxKind | null =>
  findPlannedClimax(state.regionId, state.layoutSeed, zoneId)?.kind ?? null;

export function tickRoomClimax(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  if (world.netRole === 'client' || dt <= 0) return;
  tickBossTrace(world, sector, state);
  const rt = active(world, state);
  if (!rt || world.allPlayersDown()) return;
  rt.clock += dt;
  if (rt.kind === 'quiet') {
    tickQuiet(world, sector, state, rt);
    return;
  }
  rt.nextIn -= dt;
  const living = world.livingEnemyCount();
  if (rt.waves.length === 0) return;
  if (rt.kind === 'siege') {
    if (rt.nextIn > 0 && living > 1) return;
    sendThroughDoors(world, sector, state, rt, rt.waves.shift()!);
    rt.nextIn = RULES.siege.everySec;
    return;
  }
  if (rt.nextIn > 0 || living >= RULES.flight.maxAlive) return;
  const entry = findEntryGate(world, sector);
  const all = doorPoints(world, sector, state, RULES.flight.clearancePx);
  const far = (p: Vec2): number => (entry ? Math.hypot(p.x - entry.x - entry.width / 2, p.y - entry.y - entry.height / 2) : 0);
  const behind = all.filter((p) => far(p) < 180);
  sendCrowd(world, sector, state, behind.length > 0 ? behind : [farthestSpawn(world)], rt.waves.shift()!);
  rt.nextIn = RULES.flight.everySec;
}

/** While they stand on the door they came by, the crowd gets up from the far side of the floor. */
function farthestSpawn(world: World): Vec2 {
  const p = world.livingPlayers()[0] ?? world.player;
  return world.room.enemySpawns.reduce((best, s) => (Math.hypot(s.x - p.x, s.y - p.y) > Math.hypot(best.x - p.x, best.y - p.y) ? s : best), world.room.enemySpawns[0] ?? world.room.playerSpawn);
}

function tickQuiet(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, rt: ClimaxRuntime): void {
  const at = RULES.quiet.knockAtSec[rt.knocks];
  if (at === undefined || rt.clock < at) return;
  rt.knocks += 1;
  // It walks along the outside of the wall, level with whoever listens.
  world.bus.emit('wallKnock', { x: world.getLocalPlayer().x + (rt.knocks % 2 ? -260 : 260) });
  if (rt.knocks < 2) return;
  const isMarga = findPlannedClimax(state.regionId, state.layoutSeed, rt.zoneId)?.boss === 'marga_soler';
  if (isMarga) say(world, CLIMAX_LINES.margaPass, 'marga');
  else if (sector.encounterZones.length > 0) say(world, CLIMAX_LINES.quiet[1]);
}

// ---------------------------------------------------------------- the end

/** They got out with the crowd behind: the room counts as crossed. */
export function escapeFlight(world: World, state: WorldRegionRuntimeState): void {
  const zoneId = state.activeEncounterZoneId;
  runtimes.delete(world);
  if (!zoneId) return;
  state.activeEncounterZoneId = null;
  if (!state.clearedZoneIds.includes(zoneId)) state.clearedZoneIds.push(zoneId);
  world.bus.emit('roomCleared', { roomNumber: world.room.roomNumber, floorNumber: world.room.floorNumber, isBossRoom: false });
}

/** What is said over the boss that has just fallen. */
export function closeZoneClimax(world: World, state: WorldRegionRuntimeState, zoneId: string): MidBossId | null {
  runtimes.delete(world);
  if (zoneId === DEPOSITO_ZONE) closeDeposito(world);
  const boss = getZoneMidBoss(world, state, zoneId);
  if (!boss) return null;
  world.room.isBossRoom = false;
  say(world, MID_BOSS_STORY[boss].memory);
  return boss;
}
