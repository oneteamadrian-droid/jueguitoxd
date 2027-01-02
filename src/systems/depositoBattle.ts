/**
 * The Deposito as a battle (`data/deposito.ts`): Kael puts in their places whoever you brought, four assaults come in by
 * three ways, and each way is held by whoever stands in it. Who is there follows from what you did in the other acts
 * (`act4DepositoSystem.ts`). Host/solo decides and a guest sees the line. Nothing of it is saved: a loaded run starts it
 * again. Pure headless TypeScript.
 */
import { crowdFor } from '../core/config';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyArchetype, EnemyEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { ACT4_CENIZAS_ACT_ID } from '../core/worldRegion/act4CenizasLoader';
import { addRegionMark, hasRegionMark } from '../core/worldRegion/regionMarks';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import {
  DEPOSITO_ASSAULTS, DEPOSITO_DEAD, DEPOSITO_ENTRIES, DEPOSITO_FLANKS, DEPOSITO_LEFT_MARK, DEPOSITO_LINES as LINES, DEPOSITO_POSTS as POSTS, DEPOSITO_ROOM,
  DEPOSITO_RULES as RULES, DEPOSITO_TOWER, DEPOSITO_WHO, DEPOSITO_ZONE, type DepositoCell, type DepositoFlank, type DepositoPost,
} from '../data/deposito';
import { LINE_KIND_MAP } from '../data/lineSoldiers';
import { DEAD_AT_REST_MARK, TOWER_LINES } from '../data/breakingPoints';
import { createEnemy } from '../entities/Enemy';
import { resolveDepositoAllies, type DepositoAlliesResolution } from './act4DepositoSystem';
import type { Floor } from './allyWalk';
import { bringBack, doesNadirCoverYou, getCompanion, isFairTarget } from './companions';
import { isRoomPacified, layBodyOnTheFloor } from './corpseRising';
import { filterAt, isUnderRoof, soak } from './corrosiveRain';
import { addToLine, openLine, sendAway, setLineProp, shootFromLine } from './lineSoldiers';
import { returnEchoToRoom } from './fallenEchoSystem';
import { getLine, type LineRunState, type LineSoldier } from './lineSoldierTypes';
import { assignReinforcementMareaRank, assignRoomMareaRanks } from './mareaMorale';
import { createSquadAllyWound } from './squadAllyTypes';
import { SQUAD_ALLY_WOUND_RULES } from '../data/squadAllies';
import { interruptStoryLines, isStoryTalking, queueStoryLines } from './story/storyLinePlayer';
import { endTowerBreak, isTowerDown, isTowerWaitingToFall, TOWER_DOWN, TOWER_WHOLE, tickTowerBreak } from './towerBreak';
import { canStand } from './regionPaths';
import { findWalkableSectorPosition } from './worldRegionCollision';

interface Battle {
  readonly allies: DepositoAlliesResolution;
  /** `ready`: everybody is in their place and the first shot may come. */
  phase: 'prologue' | 'ready' | 'fight' | 'over';
  clock: number;
  /** Seconds Yhara has been waiting for your weapon. Null when she asks for nothing. */
  askedSec: number | null;
  /** Assaults already sent, and seconds since the last. */
  sent: number;
  sinceSec: number;
  /** Whoever did not fit in the room yet. */
  waiting: DepositoFlank[];
  entered: number;
  volleyIn: number;
  /** Ways nobody holds any more, or never did. */
  readonly broken: Set<DepositoFlank>;
  /** Where Kael put each of them. */
  readonly homes: ReadonlyMap<string, Vec2>;
  /** The Tide out of its trench, and the centre behind a voice. */
  isMisread: boolean;
  lured: readonly number[];
  isTowerAsked: boolean;
  hasLookedDown: boolean;
}

/** Of the line it belongs to: coming back to the room is another battle. */
const battles = new WeakMap<LineRunState, Battle>();

const say = (world: World, text: string, speaker = 'narrator'): void => queueStoryLines(world, [{ speaker, text }]);
const at = (sector: WorldSectorIR, [col, row]: DepositoCell): Vec2 => ({ x: col * sector.tileSize, y: row * sector.tileSize });
/** The floor nearest to a place of the plan: each outing puts its own walls in this room. Nobody stands on `taken`. */
function floorNear(world: World, { sector, state }: Floor, to: Vec2, taken: readonly Vec2[] = []): Vec2 {
  for (let ring = 0; ring <= 8; ring++) for (let i = 0; i < Math.max(1, ring * 6); i++) {
    const a = (i / Math.max(1, ring * 6)) * Math.PI * 2;
    const p = { x: to.x + Math.cos(a) * ring * 24, y: to.y + Math.sin(a) * ring * 24 };
    if (canStand(world, sector, state, p.x, p.y) && taken.every((o) => Math.hypot(o.x - p.x, o.y - p.y) >= RULES.elbowPx)) return p;
  }
  return findWalkableSectorPosition(sector, state, to.x, to.y);
}
const battleOf = (world: World): Battle | null => {
  const line = getLine(world);
  return (line && battles.get(line)) ?? null;
};

// ---------------------------------------------------------------- who is there

const FLANK_KEY: Readonly<Record<DepositoFlank, string>> = { north: 'n', centre: 'c', south: 's' };
const isOf = (flank: DepositoFlank) => (s: LineSoldier): boolean => s.id.startsWith(FLANK_KEY[flank]);
const isStanding = (s: LineSoldier): boolean => s.fights && !s.leaves && s.wound.state === 'active';
/** A way in is held while somebody is on their feet in it. */
export const isFlankHeld = (line: LineRunState, flank: DepositoFlank): boolean => line.soldiers.some((s) => isOf(flank)(s) && isStanding(s));

const isKaelUp = (line: LineRunState): boolean => line.soldiers.some((s) => s.kind === 'kael' && isStanding(s));

const PACT_BY_STRENGTH = { thin: 2, holding: 3, reinforced: 4 } as const;

/** Everybody you brought, each in the way they hold. Nobody else. */
export function musterDeposito(allies: DepositoAlliesResolution, lostLineSoldier: boolean): Readonly<Record<DepositoFlank, readonly DepositoPost[]>> {
  const { pacto, marea, vigilia } = allies;
  const nine = (flank: DepositoFlank): DepositoPost[] => (pacto.enlistedWatchPresent ? POSTS.nine[flank].map((cell): DepositoPost => ({ kind: 'nueve', at: cell })) : []);
  const pact = POSTS.pact.slice(0, PACT_BY_STRENGTH[pacto.lineStrength] - (lostLineSoldier ? 1 : 0));
  const friends = ([POSTS.ilsa, POSTS.teo] as const).filter((p) => pacto.survivingSquadAllies.includes(p.kind));
  return {
    north: [...(vigilia.veyraPresent ? POSTS.vigil : []), ...nine('north')],
    centre: [POSTS.kael, ...pact, ...friends, ...(pacto.brunPresent ? [POSTS.brun] : []), ...nine('centre')],
    south: [...(marea.present ? [POSTS.yhara, ...(marea.itheTranslates ? [POSTS.ithe] : []), ...POSTS.tide.slice(0, marea.strained ? 2 : 4)] : []), ...nine('south')],
  };
}

const COMES_FROM: Readonly<Record<DepositoFlank, DepositoCell>> = { north: [4.5, 2.5], centre: [5.5, 10.5], south: [5.5, 17.5] };

function setUp(world: World, floor: Floor): Battle {
  const { sector, state } = floor;
  const line = openLine(world, sector.id);
  const isWon = state.clearedZoneIds.includes(DEPOSITO_ZONE);
  const allies = resolveDepositoAllies(getNarrativeMemory(), state.act4RouteId);
  const hasLeft = isWon && hasRegionMark(state, DEPOSITO_LEFT_MARK);
  const homes = new Map<string, Vec2>();
  const muster = musterDeposito(allies, world.runtime.act4Story?.lostLineSoldier ?? false);
  for (const flank of DEPOSITO_FLANKS) {
    const from = at(sector, COMES_FROM[flank]);
    muster[flank].forEach(({ kind, at: cell }, i) => {
      if (hasLeft && LINE_KIND_MAP[kind].side === 'marea') return;
      const place = floorNear(world, floor, at(sector, cell), [...homes.values()]);
      const isBrun = kind === 'brun';
      const s = addToLine(world, floor, line, isBrun ? 'brun' : `${FLANK_KEY[flank]}${i}`, kind, place, {
        look: { x: place.x + 400, y: place.y }, armed: !isBrun, fights: !isWon && !isBrun,
        ...(isWon || isBrun ? {} : { from: { x: from.x - (i % 3) * 30, y: from.y + (i % 4) * 26 } }),
      });
      homes.set(s.id, { ...s.post });
    });
  }
  setLineProp(line, { id: 'torre', kind: 'tower', ...floorNear(world, floor, at(sector, DEPOSITO_TOWER), [...homes.values()]), amount: isTowerDown() ? TOWER_DOWN : TOWER_WHOLE });
  const seat = homes.get('brun');
  if (seat) setLineProp(line, { id: 'caja', kind: 'crate', x: seat.x, y: seat.y + 3, amount: 0 });
  const b: Battle = {
    allies, phase: isWon ? 'over' : 'prologue', clock: 0, askedSec: null, sent: 0, sinceSec: 0, waiting: [], entered: 0,
    volleyIn: RULES.volleyEverySec, broken: new Set(), homes, isMisread: false, lured: [], isTowerAsked: false, hasLookedDown: false,
  };
  battles.set(line, b);
  if (!isWon) present(world, b);
  return b;
}

/** What you see on coming in: who is there, and the holes. */
function present(world: World, b: Battle): void {
  const { marea, vigilia, pacto } = b.allies;
  say(world, vigilia.veyraPresent ? LINES.north.veyra : LINES.north.nobody);
  say(world, LINES.sight[marea.hostile ? 'hostile' : !marea.present ? 'alone' : marea.strained ? 'strained' : marea.flankLost ? 'misread' : marea.itheTranslates ? 'ithe' : 'breath']);
  if (pacto.enlistedWatchPresent) say(world, LINES.nine);
  else if (world.runtime.act4Story?.lostLineSoldier) say(world, LINES.gap);
  if (!marea.weaponSurrenderRequired) say(world, LINES.kael, 'kael');
  else {
    say(world, LINES.ask, 'yhara');
    b.askedSec = 0;
  }
}

// ---------------------------------------------------------------- her price

export const isYharaAsking = (world: World): boolean => battleOf(world)?.askedSec != null;

/** `world.player` gives up what is in their hands, or keeps it and she leaves with hers. */
export function answerYhara(world: World, gives: boolean): void {
  const line = getLine(world);
  const b = battleOf(world);
  const region = world.runtime.worldRegion;
  if (world.netRole === 'client' || !line || !b || b.askedSec === null || !region) return;
  b.askedSec = null;
  if (gives) {
    line.handedOver = { slot: world.player.slot, weapon: world.player.activeWeapon };
    world.player.weaponCharging = false;
    say(world, LINES.given);
  } else {
    addRegionMark(region, DEPOSITO_LEFT_MARK);
    for (const s of line.soldiers) if (LINE_KIND_MAP[s.kind].side === 'marea') sendAway(s, { x: s.x - 420, y: s.y });
    say(world, LINES.kept);
  }
  say(world, LINES.kael, 'kael');
}

// ---------------------------------------------------------------- they come

export const isDepositoHoldingFire = (world: World, zoneId: string): boolean => zoneId === DEPOSITO_ZONE && battleOf(world)?.phase === 'prologue';
/** People still to come. */
export function isDepositoPending(world: World): boolean {
  const b = battleOf(world);
  return b?.phase === 'fight' && (b.sent < DEPOSITO_ASSAULTS.length || b.waiting.length > 0 || isTowerWaitingToFall(getLine(world)!));
}

/** The doors are shut and the first shot is theirs. False where nobody set the line: the room fights as it always did. */
export function startDeposito(world: World): boolean {
  const b = battleOf(world);
  if (!b || b.phase === 'over') return false;
  world.enemies = [];
  Object.assign(world.encounter, { totalWaves: 1, wavesSpawned: 1 });
  Object.assign(b, { phase: 'fight', clock: 0, sinceSec: Infinity });
  return true;
}

function entryOf(world: World, { sector, state }: Floor, flank: DepositoFlank, i: number): Vec2 {
  const gap = (p: Vec2): number => Math.min(...world.livingPlayers().map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
  const places = DEPOSITO_ENTRIES[flank].map((cell) => at(sector, cell));
  const free = places.filter((p) => gap(p) >= RULES.clearancePx);
  const p = free.length > 0 ? free[i % free.length] : places.sort((a, b) => gap(b) - gap(a))[0];
  return findWalkableSectorPosition(sector, state, p.x + Math.cos(i * 2.4) * 30, p.y + Math.sin(i * 2.4) * 30);
}

function comeIn(world: World, floor: Floor, b: Battle, flank: DepositoFlank): EnemyEntity {
  const isVigil = flank === 'north' && !b.allies.vigilia.ceasefire;
  const pool: readonly EnemyArchetype[] = isVigil ? DEPOSITO_WHO.vigil : DEPOSITO_WHO.tide;
  const i = b.entered++;
  const e = createEnemy(world.allocId(), pool[i % pool.length], entryOf(world, floor, flank, i), Math.max(2, floor.sector.biomeIndex + 2), world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount });
  world.enemies.push(e);
  if (!isVigil && b.sent > 1) assignReinforcementMareaRank(world, e);
  return e;
}

function sendAssault(world: World, floor: Floor, line: LineRunState, b: Battle): void {
  const index = b.sent++;
  const { groups, order } = DEPOSITO_ASSAULTS[index];
  b.sinceSec = 0;
  for (const flank of DEPOSITO_FLANKS) {
    const extra = flank === 'south' && b.allies.marea.hostile ? RULES.hostileExtra : 0;
    const count = groups[flank] + extra;
    if (count > 0) b.waiting.push(...Array.from({ length: crowdFor(count, world.playerCount) }, () => flank));
  }
  if (isKaelUp(line)) interruptStoryLines(world, [{ speaker: 'kael', text: order }]);
  if (index === DEPOSITO_ASSAULTS.length - 1) bringNadir(world, floor, line);
  if (index === 2) bringTheDead(world, floor, line, b);
  else if (b.lured.length === 0) settle(world, line, b);
}

/** «Todos» is also whoever had been taken behind the line: with a tower there, she knows what for. */
function bringNadir(world: World, { sector, state }: Floor, line: LineRunState): void {
  // It was in this assault that she fell. If she did, this is when she is there.
  const zone = sector.encounterZones.find((z) => z.zoneId === DEPOSITO_ZONE);
  if (zone) returnEchoToRoom(world, sector, state, zone, true);
  const tower = line.props.find((p) => p.kind === 'tower');
  if (tower && !isTowerDown() && bringBack(world, 'nadir', { x: tower.x, y: tower.y + 30 })) say(world, TOWER_LINES.everybody, 'nadir');
}

/** The third assault: the dead get up between them, and somebody gives an order. */
function bringTheDead(world: World, floor: Floor, line: LineRunState, b: Battle): void {
  // He stayed among them so that they would not get up again.
  if (!hasRegionMark(world.runtime.worldRegion, DEAD_AT_REST_MARK)) DEPOSITO_DEAD.forEach((cell, i) => layBodyOnTheFloor(world, 'feinter', at(floor.sector, cell), i * 0.6));
  if (b.allies.marea.flankLost && isFlankHeld(line, 'south')) {
    b.isMisread = true;
    say(world, LINES.misread);
    let i = 0;
    for (const s of line.soldiers) if (LINE_KIND_MAP[s.kind].side === 'marea' && !s.leaves) Object.assign(s, { post: floorNear(world, floor, at(floor.sector, POSTS.misread[i++ % POSTS.misread.length])), hurries: true });
  }
  if (!world.runtime.act4Story?.avoidsPortavocesAmbush) return;
  b.lured = Array.from({ length: crowdFor(RULES.portavoces, world.playerCount) }, (_, i) => {
    const e = createEnemy(world.allocId(), 'resonante_portavoz', entryOf(world, floor, 'centre', i), Math.max(2, floor.sector.biomeIndex + 2), world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount });
    world.enemies.push(e);
    return e.id;
  });
  say(world, LINES.falseVoice, 'kael');
  say(world, LINES.falseVoiceSeen);
  for (const s of line.soldiers) {
    const home = b.homes.get(s.id);
    if (home && isOf('centre')(s) && s.kind !== 'kael' && !LINE_KIND_MAP[s.kind].isDead) Object.assign(s, { post: floorNear(world, floor, { x: home.x + RULES.luredCols * floor.sector.tileSize, y: home.y }), hurries: true });
  }
}

/** Everybody back to where Kael put them. */
function settle(world: World, line: LineRunState, b: Battle): void {
  if (b.isMisread && line.soldiers.some((s) => LINE_KIND_MAP[s.kind].side === 'marea' && isStanding(s))) say(world, LINES.back);
  b.isMisread = false;
  for (const s of line.soldiers) {
    const home = b.homes.get(s.id);
    if (home && !s.leaves) Object.assign(s, { post: { ...home }, hurries: false });
  }
}

// ---------------------------------------------------------------- while it lasts

const isFighting = (world: World): boolean => world.enemies.some(isFairTarget);

/** At a single breath: they aim together, fire together, and then nobody fires. */
function breathe(world: World, line: LineRunState, b: Battle, dt: number): void {
  if (!b.allies.marea.singleBreathingRhythm) return;
  const tide = line.soldiers.filter((s) => LINE_KIND_MAP[s.kind].side === 'marea' && isStanding(s));
  // Their own clock never comes round: only the breath does.
  for (const s of tide) s.shotTimer = Infinity;
  if (!isFighting(world)) return;
  b.volleyIn -= dt;
  for (const s of tide) s.gesture = b.volleyIn <= RULES.volleyAimSec ? 'aim' : 'still';
  if (b.volleyIn > 0) return;
  b.volleyIn = RULES.volleyEverySec;
  let isHeard = true;
  for (const s of tide) if (shootFromLine(world, s, RULES.volleyHitsOneOf, isHeard)) isHeard = false;
}

/** What each of the others does by being there. */
function tickLine(world: World, { sector }: Floor, line: LineRunState, b: Battle, dt: number): void {
  const { pacto, lealFilters } = b.allies;
  // His filters are for whoever walks with him, or for the line. Never for both.
  const hasFilters = lealFilters.active && !getCompanion(world, 'goran_leal');
  for (const s of line.soldiers) {
    if (!s.fights || s.leaves) continue;
    const { isDead, side } = LINE_KIND_MAP[s.kind];
    if (isDead) {
      if (s.wound.state === 'wounded' && s.wound.retireTimer <= SQUAD_ALLY_WOUND_RULES.retireSec - RULES.nineUpSec) {
        s.wound = { ...createSquadAllyWound(), aguante: SQUAD_ALLY_WOUND_RULES.reviveAguante };
      }
      continue;
    }
    if (pacto.brunPresent && side === 'pacto') s.shotTimer = Math.max(0, s.shotTimer - dt * (1 / RULES.brunCadence - 1));
    const isWet = !hasFilters && !isUnderRoof(sector, s.x, s.y);
    if (soak(s, isWet, RULES.rainEverySec / filterAt(world, s), dt) && s.wound.state === 'active' && s.wound.aguante > 1) s.wound.aguante -= 1;
  }
  breathe(world, line, b, dt);
}

/** A way nobody holds lets the whole group through. Nadir sees it before anybody. */
function watchTheWays(world: World, line: LineRunState, b: Battle): void {
  for (const flank of DEPOSITO_FLANKS) {
    if (b.broken.has(flank) || (isFlankHeld(line, flank) && !(flank === 'south' && b.isMisread))) continue;
    if (!world.enemies.some((e) => !e.dying && e.hp > 0)) continue;
    b.broken.add(flank);
    say(world, LINES.broken[flank], isKaelUp(line) ? 'kael' : 'narrator');
  }
  const nadir = getCompanion(world, 'nadir');
  if (!nadir || b.broken.size === 0 || isTowerDown()) return;
  if (!line.tower && (doesNadirCoverYou() || b.isTowerAsked)) {
    const tower = line.props.find((p) => p.kind === 'tower');
    line.tower = tower ? { x: tower.x, y: tower.y } : null;
    say(world, LINES.tower, 'nadir');
  }
}

/** You finished Lía: she goes up only if you walk over and ask. */
export function canAskForTheTower(world: World): boolean {
  const b = battleOf(world);
  return b?.phase === 'fight' && b.broken.size > 0 && !b.isTowerAsked && !isTowerDown() && !doesNadirCoverYou() && getCompanion(world, 'nadir')?.wound.state === 'active';
}
export function askForTheTower(world: World): void {
  const b = battleOf(world);
  if (b && canAskForTheTower(world)) b.isTowerAsked = true;
}

function tickFight(world: World, floor: Floor, line: LineRunState, b: Battle, dt: number): void {
  b.sinceSec += dt;
  const living = world.livingEnemyCount();
  if (b.sent < DEPOSITO_ASSAULTS.length && b.waiting.length === 0 && (b.sinceSec >= RULES.assaultEverySec || (living <= RULES.fewLeft && b.sinceSec >= RULES.breathSec))) sendAssault(world, floor, line, b);
  const isFirst = b.sent === 1 && b.entered === 0;
  for (let room = RULES.maxAlive - world.livingEnemyCount(); room > 0 && b.waiting.length > 0; room--) comeIn(world, floor, b, b.waiting.shift()!);
  if (isFirst && b.entered > 0) assignRoomMareaRanks(world, { isEliteEncounter: false });
  if (b.lured.length > 0 && !world.enemies.some((e) => b.lured.includes(e.id) && !e.dying && e.hp > 0)) {
    b.lured = [];
    say(world, LINES.silenced);
    if (!b.isMisread) settle(world, line, b);
  }
  // With this noise nobody who gets up goes on with what they were doing.
  for (const e of world.enemies) if (e.levantadoLoop) e.levantadoLoop.interrupted = true;
  tickLine(world, floor, line, b, dt);
  watchTheWays(world, line, b);
  const isEmpty = b.sent === DEPOSITO_ASSAULTS.length && b.waiting.length === 0 && isRoomPacified(world);
  tickTowerBreak(world, line, b.sent, b.sinceSec, isKaelUp(line), isEmpty, dt);
}

// ---------------------------------------------------------------- the end

const LAST_WORDS = ['yhara', 'veyra', 'teo', 'ilsa', 'brun', 'kael'] as const;

/** Nobody claps. Whoever is left says one thing, and the weapon comes back to whoever lent it. */
export function closeDeposito(world: World): void {
  const line = getLine(world);
  const b = battleOf(world);
  if (!line || b?.phase !== 'fight') return;
  b.phase = 'over';
  b.waiting = [];
  b.isMisread = false;
  settle(world, line, b);
  endTowerBreak(world, line, isKaelUp(line));
  line.tower = null;
  for (const s of line.soldiers) {
    if (s.wound.state === 'wounded') s.wound = { ...createSquadAllyWound(), aguante: SQUAD_ALLY_WOUND_RULES.reviveAguante };
    Object.assign(s, { fights: false, gesture: 'still' });
  }
  const left = LAST_WORDS.filter((kind) => line.soldiers.some((s) => s.kind === kind && !s.leaves)).slice(0, RULES.lastWords);
  for (const kind of left) say(world, LINES.last[kind], kind);
  if (left.length === 0) say(world, LINES.last.nobody);
  if (line.handedOver) {
    line.handedOver = null;
    say(world, LINES.returned);
  }
}

// ---------------------------------------------------------------- each step

export function tickDeposito(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  if (world.netRole === 'client' || dt <= 0 || sector.id !== DEPOSITO_ROOM) return;
  const ctx = getWorldCampaignContext(world);
  if (!ctx.inCampaignExpedition || ctx.actId !== ACT4_CENIZAS_ACT_ID) return;
  const floor: Floor = { sector, state };
  const b = battleOf(world) ?? setUp(world, floor);
  const line = getLine(world)!;
  const nadir = getCompanion(world, 'nadir');
  if (nadir?.up && !b.hasLookedDown) {
    b.hasLookedDown = true;
    say(world, LINES.towerView, 'nadir');
  }
  if (b.phase === 'over' || world.allPlayersDown()) return;
  b.clock += dt;
  if (b.phase === 'fight') {
    tickFight(world, floor, line, b, dt);
    return;
  }
  if (b.askedSec !== null) {
    b.askedSec += isStoryTalking(world) ? 0 : dt;
    if (b.askedSec < RULES.askSec) return;
    answerYhara(world, false);
  }
  if (b.clock >= RULES.prologueMaxSec || (b.clock >= RULES.prologueSec && !isStoryTalking(world))) b.phase = 'ready';
}
