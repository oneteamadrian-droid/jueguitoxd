/**
 * The tower of the Deposito is where Nadir can be lost (`data/breakingPoints.ts`): the last assault hits one of its legs
 * with her up there and she comes down only if somebody relieves her. Host/solo decides; a guest sees the tower lean and
 * fall. It runs inside the battle (`depositoBattle.ts`) and is not saved either. Pure headless TypeScript.
 */
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import { hasStoryFact } from '../core/narrative/storyFacts';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import { TOWER_BREAK as RULES, TOWER_LINES as LINES } from '../data/breakingPoints';
import { isBreakingPointOver, loseCompanion, saveCompanion } from './companionFate';
import { getCompanion, isFairTarget } from './companions';
import { cutCorpsesInBlast } from './corpseRising';
import { getEchoNameId } from './echoWavering';
import { getLine, type LineProp, type LineRunState } from './lineSoldierTypes';
import { hitSquadAllyInCircle } from './squadAllyWounds';
import { interruptStoryLines, type StoryLine } from './story/storyLinePlayer';

const nadir = (text: string): StoryLine => ({ speaker: 'nadir', text });
const told = (text: string): StoryLine => ({ speaker: 'narrator', text });
const kael = (text: string): StoryLine => ({ speaker: 'kael', text });

/** How far down it is, for whoever draws it: whole, leaning from a hit leg, and on the floor. */
export const TOWER_WHOLE = 0;
export const TOWER_DOWN = 1;
const LEAN_MIN = 0.15;
const LEAN_MAX = 0.9;

/** It fell another day, with her or after her. */
export const isTowerDown = (): boolean => isBreakingPointOver(getNarrativeMemory(), 'nadir');

const towerOf = (line: LineRunState): LineProp | undefined => line.props.find((p) => p.kind === 'tower');

/** She is up there and somebody can still say something to her. */
export function isTowerAnswerable(world: World): boolean {
  const br = getLine(world)?.towerBreak;
  return Boolean(br && !br.asked && !br.relieved);
}
/** Nobody has fallen yet, but she has already said that she is not coming down: the room is not over. */
export const isTowerWaitingToFall = (line: LineRunState): boolean => Boolean(line.towerBreak?.asked);

export type TowerTrust = 'rested' | 'unknown' | 'finished';
export function towerTrust(): TowerTrust {
  const memory = getNarrativeMemory();
  return hasStoryFact(memory, 'act1.lia.finished') ? 'finished' : hasStoryFact(memory, 'act1.lia.rested') ? 'rested' : 'unknown';
}
export const isWatchRelieved = (): boolean => hasStoryFact(getNarrativeMemory(), 'act4.watch.relieved');

function comeDown(world: World, line: LineRunState): void {
  const br = line.towerBreak!;
  Object.assign(br, { relieved: true, left: RULES.lastSec });
  line.tower = null;
  const her = getCompanion(world, 'nadir');
  if (her) Object.assign(her, { stands: false, up: false });
  saveCompanion(world, 'nadir');
}

/** Held [E] at the foot for as long as she takes to believe it. */
export function relieveNadir(world: World): void {
  const line = getLine(world);
  if (!line || !isTowerAnswerable(world)) return;
  comeDown(world, line);
  interruptStoryLines(world, [nadir(LINES.relieved)]);
}

export function askNadirToHold(world: World): void {
  const line = getLine(world);
  if (!line || !isTowerAnswerable(world)) return;
  line.towerBreak!.asked = true;
  interruptStoryLines(world, [nadir(LINES.asked)]);
}

/** The room is won with her still up there and the tower on its feet: her order comes from who can give it. */
export function endTowerBreak(world: World, line: LineRunState, isKaelUp: boolean): void {
  const br = line.towerBreak;
  const her = getCompanion(world, 'nadir');
  if (her) her.stands = false;
  if (!br) return;
  if (!br.relieved) {
    comeDown(world, line);
    interruptStoryLines(world, isKaelUp ? [kael(LINES.kaelRelieves), nadir(LINES.relieved)] : [nadir(LINES.relieved)]);
  }
  // What is left of it comes down with nobody under it.
  line.towerBreak = null;
  const tower = towerOf(line);
  if (!tower) return;
  tower.amount = TOWER_DOWN;
  emitCombatPresentationFx(world, { type: 'tower_falls', x: tower.x, y: tower.y, radius: RULES.fallPx });
}

function fall(world: World, line: LineRunState, tower: LineProp): void {
  const hadHer = !line.towerBreak!.relieved;
  line.towerBreak = null;
  line.tower = null;
  tower.amount = TOWER_DOWN;
  const { x, y } = tower;
  emitCombatPresentationFx(world, { type: 'tower_falls', x, y, radius: RULES.fallPx });
  if (hadHer) {
    loseCompanion(world, 'nadir');
    interruptStoryLines(world, [told(LINES.nobodyBelow), nadir(LINES.last), told(LINES.falls), told(LINES.after)]);
  }
  cutCorpsesInBlast(world, x, y, RULES.fallPx);
  for (const p of world.playersInCircle(x, y, RULES.fallPx)) world.withPlayer(p, () => world.damagePlayer(RULES.fallDamage, 'La torre del Depósito'));
  hitSquadAllyInCircle(world, x, y, RULES.fallPx, { source: 'enemy', heavy: true });
  for (const e of [...world.enemies]) {
    if (e.dying || e.hp <= 0 || e.isBoss || getEchoNameId(e) || Math.hypot(e.x - x, e.y - y) > RULES.fallPx + e.radius) continue;
    world.damageEnemy(e, RULES.fallNoiseDamage, 0, 0, false);
  }
}

/** One step of it, with the battle on. `isOver`: nobody is left to come nor standing. */
export function tickTowerBreak(world: World, line: LineRunState, sent: number, sinceSec: number, isKaelUp: boolean, isOver: boolean, dt: number): void {
  const tower = towerOf(line);
  if (!tower) return;
  const br = line.towerBreak;
  if (!br) {
    const her = getCompanion(world, 'nadir');
    if (sent < RULES.fromAssault || !her?.up || isTowerDown()) return;
    her.stands = true;
    if (sinceSec < RULES.afterSec) return;
    line.towerBreak = { left: RULES.standsSec, asked: false, relieved: false };
    emitCombatPresentationFx(world, { type: 'tower_hit', x: tower.x, y: tower.y, radius: RULES.fallPx });
    interruptStoryLines(world, [told(LINES.hit), ...(isKaelUp ? [kael(LINES.kael)] : []), nadir(LINES.stays)]);
    tower.amount = LEAN_MIN;
    return;
  }
  // She holds it up for as long as somebody needs her up there, and not a second more.
  if (br.asked && !isOver) return;
  if (br.asked && br.left > RULES.lastSec) br.left = RULES.lastSec;
  const near = br.relieved || br.asked ? 0 : world.enemies.filter((e) => isFairTarget(e) && Math.hypot(e.x - tower.x, e.y - tower.y) <= RULES.footPx + e.radius).length;
  br.left -= dt * (1 + RULES.footShare * Math.min(RULES.footMax, near));
  tower.amount = LEAN_MIN + (LEAN_MAX - LEAN_MIN) * (1 - Math.max(0, br.left) / RULES.standsSec);
  if (br.left <= 0) fall(world, line, tower);
}
