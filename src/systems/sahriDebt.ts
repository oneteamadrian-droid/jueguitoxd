/**
 * The debt of Act 3 (`data/allianceScenes.ts`): the roof comes down on Tres, a patrol of the Tide walks in with the
 * weapons up, and nobody takes the trigger away from you. If you let them, they dig you out, hand your weapon back empty
 * and get caught by what the noise wakes. Host/solo decides and a guest sees it, shoots in it and can pull at the slab.
 * Nothing here is saved but its facts and that it fell. Pure headless TypeScript.
 */
import { crowdFor } from '../core/config';
import { hasStoryFact, recordStoryFact } from '../core/narrative/storyFacts';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyArchetype, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { ACT3_CITADEL_ACT_ID } from '../core/worldRegion/act3CitadelLoader';
import { addRegionMark, hasRegionMark } from '../core/worldRegion/regionMarks';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { DEBT_FACTS, DEBT_LINES as LINES, DEBT_MARK, DEBT_ROOMS, DEBT_RULES as RULES } from '../data/allianceScenes';
import { getWeaponCalibre } from '../data/ammoTable';
import { createEnemy } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import type { Floor } from './allyWalk';
import { getPlayerAmmo } from './ammo';
import { raiseFromTheFloor } from './corpseRising';
import { addToLine, doorPast, farthestDoor, findStruck, openLine, sendAway, setLineProp } from './lineSoldiers';
import { getLine, type LineRunState, type LineSoldier } from './lineSoldierTypes';
import { assignRoomMareaRanks } from './mareaMorale';
import { canStand } from './regionPaths';
import { collectRoomFightSpawns } from './regionRoomFight';
import { isStoryTalking, queueStoryLines } from './story/storyLinePlayer';

const SOLDIERS: readonly EnemyArchetype[] = ['sniper', 'feinter', 'lancer'];
const CROWD: readonly EnemyArchetype[] = ['feinter', 'zigzag', 'swarmer', 'lancer'];

type DebtPhase = 'calm' | 'crack' | 'coming' | 'dig' | 'back' | 'noise' | 'fight' | 'alone' | 'over';

interface DebtState {
  readonly sectorId: string;
  phase: DebtPhase;
  clock: number;
  /** Where the legs of Tres are caught. Null once out. */
  pin: Vec2 | null;
  lifted: number;
  wasBroken: boolean;
  seenShots: number;
}

const debts = new WeakMap<World, DebtState>();

const say = (world: World, text: string, speaker = 'narrator'): void => queueStoryLines(world, [{ speaker, text }]);
/** It happens to Tres. A guest is who can pull. */
const tresOf = (world: World): PlayerEntity => world.getLocalPlayer();

/** From the first crack until it is settled: what else there is to find in the room waits for it. */
export const isDebtOn = (world: World): boolean => {
  const d = debts.get(world);
  return Boolean(d && d.sectorId === world.runtime.worldRegion?.activeSectorId && d.phase !== 'over' && d.phase !== 'calm');
};

function isDebtTime(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): boolean {
  if (!DEBT_ROOMS.includes(sector.id) || hasRegionMark(state, DEBT_MARK)) return false;
  const ctx = getWorldCampaignContext(world);
  if (!ctx.inCampaignExpedition || ctx.actId !== ACT3_CITADEL_ACT_ID) return false;
  const memory = getNarrativeMemory();
  return !hasStoryFact(memory, DEBT_FACTS.paid) && !hasStoryFact(memory, DEBT_FACTS.broken);
}

// ---------------------------------------------------------------- it falls

function crack(world: World, sector: WorldSectorIR, d: DebtState): void {
  const p = tresOf(world);
  const line = openLine(world, sector.id);
  setLineProp(line, { id: 'roof', kind: 'rubble', x: p.x, y: p.y, amount: -1 });
  d.phase = 'crack';
  d.clock = 0;
  say(world, LINES.crack);
  world.bus.emit('wallKnock', { x: p.x });
}

function fall(world: World, floor: Floor, line: LineRunState, d: DebtState): void {
  const p = tresOf(world);
  const at = { x: p.x, y: p.y };
  addRegionMark(floor.state, DEBT_MARK);
  d.pin = at;
  d.phase = 'coming';
  d.clock = 0;
  d.seenShots = world.shotsFired;
  setLineProp(line, { id: 'roof', kind: 'rubble', x: at.x, y: at.y, amount: 0 });
  if (p.hp > RULES.hurts) world.withPlayer(p, () => world.damagePlayer(RULES.hurts, 'el derrumbe'));
  world.spawnParticles(at.x, at.y, '#8c857a', 26, 210, [2.5, 6]);
  world.bus.emit('wallKnock', { x: at.x });
  say(world, LINES.pinned);
  const from = doorPast(floor.sector, at, RULES.patrolFromPx);
  d.wasBroken = hasStoryFact(getNarrativeMemory(), 'act1.truce.broken');
  RULES.patrol.forEach((kind, i) => {
    const a = Math.atan2(from.y - at.y, from.x - at.x) + (i - 1) * 1.25;
    addToLine(world, floor, line, `patrulla_${i}`, kind, { x: at.x + Math.cos(a) * RULES.aroundPx, y: at.y + Math.sin(a) * RULES.aroundPx }, {
      from: { x: from.x, y: from.y + (i - 1) * 34 }, look: at, armed: true, gesture: 'aim', hurries: true,
    });
  });
  say(world, d.wasBroken ? LINES.comingBroken : LINES.coming);
}

/** He keeps the aim and the trigger. Only the legs are not his. */
function holdUnder(world: World, d: DebtState): void {
  if (!d.pin) return;
  const p = tresOf(world);
  Object.assign(p, { x: d.pin.x, y: d.pin.y, prevX: d.pin.x, prevY: d.pin.y, vx: 0, vy: 0 });
}

const isHelped = (world: World, at: Vec2): boolean =>
  world.livingPlayers().some((p) => p !== tresOf(world) && Math.hypot(p.x - at.x, p.y - at.y) <= RULES.helpPx);

function lift(world: World, line: LineRunState, d: DebtState, seconds: number, dt: number): boolean {
  if (!d.pin) return true;
  d.lifted = Math.min(1, d.lifted + (dt / seconds) * (isHelped(world, d.pin) ? RULES.helpMult : 1));
  setLineProp(line, { id: 'roof', kind: 'rubble', x: d.pin.x, y: d.pin.y, amount: d.lifted });
  if (d.lifted < 1) return false;
  d.pin = null;
  return true;
}

// ---------------------------------------------------------------- what you do with it

/** A round for one of them: straight through, or aimed at them from under the slab with a weapon that throws none. */
function isFiredAt(world: World, line: LineRunState, d: DebtState, dt: number): boolean {
  const fired = world.shotsFired > d.seenShots;
  d.seenShots = world.shotsFired;
  if (findStruck(world, line, dt)) return true;
  if (!fired) return false;
  return world.livingPlayers().some((p) => line.soldiers.some((s) => {
    const off = Math.atan2(s.y - p.y, s.x - p.x) - p.aimAngle;
    return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= Math.atan2(s.radius + 10, Math.hypot(s.x - p.x, s.y - p.y));
  }));
}

function breakDebt(world: World, sector: WorldSectorIR, line: LineRunState, d: DebtState): void {
  recordStoryFact(world, DEBT_FACTS.broken);
  say(world, LINES.broke);
  line.soldiers.forEach((s, i) => {
    world.enemies.push(createEnemy(world.allocId(), SOLDIERS[i % SOLDIERS.length], { x: s.x, y: s.y }, Math.max(2, sector.biomeIndex + 2), world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount }));
  });
  assignRoomMareaRanks(world, { isEliteEncounter: false });
  line.soldiers = [];
  d.phase = 'alone';
}

/** The rounds of the magazine on the floor, and the weapon back in your hands. */
function unload(world: World, at: Vec2): void {
  const p = tresOf(world);
  const weapon = p.activeWeapon;
  const calibre = getWeaponCalibre(weapon);
  if (!calibre) {
    p.mana = 0;
    return;
  }
  const ammo = getPlayerAmmo(world, p);
  const rounds = ammo.rounds[weapon] ?? 0;
  ammo.rounds[weapon] = 0;
  if (rounds <= 0) return;
  const dropped = createPickup(world.allocId(), `ammo_${calibre}`, at.x, at.y, 0, 0, rounds);
  dropped.life = RULES.droppedLifeSec;
  world.pickups.push(dropped);
}

function wake(world: World, floor: Floor, line: LineRunState): void {
  const spawns = collectRoomFightSpawns(world, floor.sector, floor.state);
  const count = crowdFor(RULES.risen, world.playerCount);
  for (let i = 0; i < count && spawns.length > 0; i++) {
    const e = raiseFromTheFloor(world, CROWD[i % CROWD.length], spawns[i % spawns.length]);
    if (e.levantadoLoop) e.levantadoLoop.interrupted = true;
  }
  for (const s of line.soldiers) Object.assign(s, { fights: true, armed: true, gesture: 'still', look: null, post: { x: s.x, y: s.y } });
}

function settle(world: World, sector: WorldSectorIR, line: LineRunState, d: DebtState): void {
  d.phase = 'over';
  const left = line.soldiers.filter((s: LineSoldier) => !s.leaves);
  if (left.length === 0) {
    say(world, LINES.nobodyLeft);
    return;
  }
  recordStoryFact(world, DEBT_FACTS.paid);
  say(world, LINES.paid, 'voz_sahri');
  const way = farthestDoor(sector, tresOf(world));
  for (const s of left) sendAway(s, way);
}

// ---------------------------------------------------------------- each step

export function tickSahriDebt(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  if (world.netRole === 'client' || dt <= 0) return;
  let d = debts.get(world);
  if (d && d.sectorId !== sector.id) {
    debts.delete(world);
    d = undefined;
  }
  if (!d) {
    if (!isDebtTime(world, sector, state)) return;
    debts.set(world, (d = { sectorId: sector.id, phase: 'calm', clock: 0, pin: null, lifted: 0, wasBroken: false, seenShots: 0 }));
  }
  const p = tresOf(world);
  if (d.phase === 'calm') {
    const isCalm = state.activeEncounterZoneId === null && sector.encounterZones.every((z) => state.clearedZoneIds.includes(z.zoneId)) &&
      world.enemies.every((e) => e.dying) && !isStoryTalking(world) && !world.runtime.act3Story?.echoMirrorActive && p.hp > 0 && canStand(world, sector, state, p.x, p.y) && !state.gateTransition;
    d.clock = isCalm ? d.clock + dt : 0;
    if (d.clock >= RULES.calmSec) crack(world, sector, d);
    return;
  }
  const line = getLine(world);
  if (!line || d.phase === 'over') return;
  const floor: Floor = { sector, state };
  d.clock += dt;
  holdUnder(world, d);
  switch (d.phase) {
    case 'crack':
      setLineProp(line, { id: 'roof', kind: 'rubble', x: p.x, y: p.y, amount: -1 });
      if (d.clock >= RULES.crackSec && p.hp > 0) fall(world, floor, line, d);
      return;
    case 'coming':
    case 'dig': {
      if (isFiredAt(world, line, d, dt)) {
        breakDebt(world, sector, line, d);
        return;
      }
      const here = line.soldiers.filter((s) => Math.hypot(s.post.x - s.x, s.post.y - s.y) <= RULES.arrivedPx);
      if (d.phase === 'coming') {
        if (here.length < 2) return;
        d.phase = 'dig';
        say(world, d.wasBroken ? LINES.digBroken : LINES.dig);
      }
      here.forEach((s) => {
        const guards = d!.wasBroken && s === line.soldiers[2];
        Object.assign(s, guards ? { gesture: 'aim' } : { gesture: 'work', armed: false });
      });
      if (!lift(world, line, d, d.wasBroken ? RULES.digBrokenSec : RULES.digSec, dt)) return;
      Object.assign(d, { phase: 'back', clock: 0 });
      say(world, LINES.handBack);
      unload(world, { x: p.x + 30, y: p.y + 22 });
      return;
    }
    case 'back':
      if (d.clock < RULES.handBackSec) return;
      say(world, LINES.handBackVoice, 'voz_sahri');
      for (const s of line.soldiers) {
        s.gesture = 'still';
        s.hurries = false;
        s.armed = true;
        s.look = null;
        s.post = farthestDoor(sector, p);
      }
      Object.assign(d, { phase: 'noise', clock: 0 });
      return;
    case 'noise':
      if (d.clock < RULES.noiseAtSec) return;
      say(world, LINES.noise);
      wake(world, floor, line);
      d.phase = 'fight';
      return;
    case 'fight':
      if (world.enemies.some((e) => !e.dying && e.hp > 0) || world.runtime.risingCorpses.length > 0) return;
      settle(world, sector, line, d);
      return;
    case 'alone':
      if (d.pin) lift(world, line, d, RULES.aloneSec, dt);
      else if (!world.enemies.some((e) => !e.dying && e.hp > 0)) d.phase = 'over';
  }
}
