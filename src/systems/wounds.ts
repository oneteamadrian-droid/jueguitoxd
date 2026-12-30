/**
 * Wounds that change how somebody fights. A blow that leaves an ordinary body alive but low takes something off it once:
 * the weapon, the legs or, if it is a Levantado, the head. From then on `stepWounded` decides for it. Whoever is on the
 * knee, or on the floor, can be finished from up close, and that pays in ammunition.
 */
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { EnemyEntity, PlayerEntity } from '../core/types';
import { WOUND, type StrikeInfo } from '../core/woundTypes';
import type { World } from '../core/World';
import { BOSS_PART_RULES } from '../data/bossParts';
import { isHumanoidArchetype } from '../data/levantados';
import { WOUND_RULES } from '../data/woundRules';
import { tossAmmo } from './ammoDrops';
import { isKneeling, strikeBossPart } from './bossBreaking';
import { getRoomSolids } from './enemyAI/squadTacticsBrain';
import { hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import { clearEnemyAttackCommit, isEnemySurrendered, triggerSurrender } from './mareaMorale';
import { armUnifiedEnemyTelegraph } from './telegraphSystem';
import { isTruceHeld } from './truceState';

const maskOf = (e: EnemyEntity): number => (e.isBoss ? 0 : e.wounds?.mask ?? 0);

export const hasWound = (e: EnemyEntity, wound: number): boolean => (maskOf(e) & wound) !== 0;

/** People with a name or a role of their own in a scene are never maimed. */
function canBeMaimed(e: EnemyEntity): boolean {
  return !e.isBoss && !e.isElite && !e.wounds && isHumanoidArchetype(e.archetype) && !e.echoName && !e.fallenEchoAllyId &&
    !e.truceHold && !e.lurk && !isTruceHeld(e) && !isEnemySurrendered(e);
}

/** What this blow takes off. It depends on the body, not on a roll, so it does not move the other random streams. */
export function pickEnemyWound(e: EnemyEntity, kind: StrikeInfo['kind']): number {
  const roll = (Math.imul(e.id + 7, 2654435761) >>> 0) / 2 ** 32;
  if (e.risenFromCorpseId !== undefined && kind !== 'blast') return roll < 0.72 ? WOUND.head : WOUND.arms;
  if (kind === 'blast') return roll < 0.75 ? WOUND.legs : WOUND.arms;
  return roll < 0.62 ? WOUND.arms : WOUND.legs;
}

/** Whether a blow from up close ends it: on the knee or on the floor. */
export function canBeFinished(e: EnemyEntity): boolean {
  if (e.dying || e.hp <= 0 || !e.wounds || isEnemySurrendered(e)) return false;
  return isKneeling(e) || hasWound(e, WOUND.legs);
}

/** Damage a finishing blow adds, or 0. A boss keeps standing: it only loses a fixed share. */
export function finisherDamage(e: EnemyEntity, strike: StrikeInfo | undefined): number {
  if (strike?.kind !== 'melee' || !canBeFinished(e)) return 0;
  return e.isBoss ? Math.round(e.maxHp * BOSS_PART_RULES.finisherHpShare) : e.hp + e.shield;
}

/** The blow landed: whoever gave it takes what the other was carrying. */
export function onFinisher(world: World, e: EnemyEntity): void {
  if (e.wounds) e.wounds.kneelSec = 0;
  if (e.isBoss) e.attackCooldown = Math.min(e.attackCooldown, BOSS_PART_RULES.riseCooldownSec);
  tossAmmo(world, e, world.player, WOUND_RULES.finisherTossSpeed);
  emitCombatPresentationFx(world, { type: 'corpse_cut', x: e.x, y: e.y, radius: e.radius });
}

/** Called for each blow that leaves its target alive. */
export function applyStrikeWound(world: World, e: EnemyEntity, damage: number, strike: StrikeInfo | undefined): void {
  if (!strike || e.dying || e.hp <= 0) return;
  if (e.isBoss) {
    strikeBossPart(world, e, damage, strike);
    return;
  }
  if (e.hp / Math.max(1, e.maxHp) > WOUND_RULES.hpShare || !canBeMaimed(e)) return;
  woundEnemy(world, e, pickEnemyWound(e, strike.kind));
}

export function woundEnemy(world: World, e: EnemyEntity, wound: number): void {
  e.wounds = { mask: wound, kneelSec: WOUND_RULES.kneelSec, bleedSec: WOUND_RULES.bleedOutSec };
  if (wound === WOUND.arms && e.faction === 'marea' && e.mareaRank) e.wounds.fleeSec = WOUND_RULES.fleeSec;
  clearEnemyAttackCommit(world, e);
  e.attackCooldown = Math.max(e.attackCooldown, WOUND_RULES.kneelSec + 0.3);
  emitCombatPresentationFx(world, { type: 'body_wound', x: e.x, y: e.y, radius: e.radius, value: wound });
}

function slowDown(e: EnemyEntity, dt: number): void {
  const damp = Math.pow(0.8, dt * 60);
  e.vx *= damp;
  e.vy *= damp;
}

function walk(e: EnemyEntity, angle: number, speed: number, dt: number): void {
  const grip = Math.min(1, dt * 7);
  e.angle = angle;
  e.vx += (Math.cos(angle) * speed - e.vx) * grip;
  e.vy += (Math.sin(angle) * speed - e.vy) * grip;
}

/** Hands: a short warning and a grab. Returns true while it is busy with it. */
export function stepHands(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, label: string): boolean {
  if (e.attackState === 'windup') {
    slowDown(e, dt);
    e.attackTimer -= dt;
    if (e.attackTimer > 0) return true;
    e.attackState = 'idle';
    e.telegraphTier = undefined;
    e.attackCooldown = WOUND_RULES.handsCooldownSec;
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, variant: 'hands' });
    if (Math.hypot(player.x - e.x, player.y - e.y) <= e.radius + player.radius + WOUND_RULES.handsReachPx) {
      world.withPlayer(player, () => world.damagePlayer(1, label));
    }
    return true;
  }
  const dist = Math.hypot(player.x - e.x, player.y - e.y);
  if (e.attackCooldown > 0 || player.hp <= 0 || dist > e.radius + player.radius + WOUND_RULES.handsStartPx) return false;
  e.telegraphAngle = Math.atan2(player.y - e.y, player.x - e.x);
  armUnifiedEnemyTelegraph(world, e, 'T1', WOUND_RULES.handsWindupSec);
  return true;
}

function stepCrawl(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, speedMult: number): void {
  const angle = Math.atan2(player.y - e.y, player.x - e.x);
  if (e.attackState === 'windup') {
    slowDown(e, dt);
    e.attackTimer -= dt;
    if (e.attackTimer > 0) return;
    e.attackState = 'idle';
    e.telegraphTier = undefined;
    e.attackCooldown = WOUND_RULES.crawlShotCooldownSec;
    const at = e.telegraphAngle;
    world.spawnProjectile({
      owner: 'enemy', kind: 'enemy',
      x: e.x + Math.cos(at) * (e.radius + 6), y: e.y + Math.sin(at) * (e.radius + 6),
      vx: Math.cos(at) * WOUND_RULES.crawlShotSpeed, vy: Math.sin(at) * WOUND_RULES.crawlShotSpeed,
      radius: 5.5, damage: 1, damageAmount: 1, maxLife: 1.7, pierceLeft: 0, color: '#f43f5e',
    });
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, variant: 'crawl_shot' });
    return;
  }
  walk(e, angle, e.baseSpeed * WOUND_RULES.crawlSpeedMult * speedMult, dt);
  const dist = Math.hypot(player.x - e.x, player.y - e.y);
  if (e.attackCooldown > 0 || player.hp <= 0 || dist > WOUND_RULES.crawlShotRangePx || !hasClearLineOfSight(getRoomSolids(world), e.x, e.y, player.x, player.y)) return;
  e.telegraphAngle = angle;
  armUnifiedEnemyTelegraph(world, e, 'T1', WOUND_RULES.crawlShotWindupSec);
}

function stepHeadless(world: World, e: EnemyEntity, dt: number, speedMult: number): void {
  let best = Infinity;
  let tx = e.x;
  let ty = e.y;
  for (const p of world.players) {
    const x = p.lastShotOriginX;
    const y = p.lastShotOriginY;
    if (x === undefined || y === undefined) continue;
    const d = Math.hypot(x - e.x, y - e.y);
    if (d < best) { best = d; tx = x; ty = y; }
    const close = Math.hypot(p.x - e.x, p.y - e.y) <= e.radius + p.radius + WOUND_RULES.headlessTouchPx;
    if (close && stepHands(world, e, p, dt, 'Un Levantado sin cabeza')) return;
  }
  if (e.attackState === 'windup') {
    stepHands(world, e, world.player, dt, 'Un Levantado sin cabeza');
    return;
  }
  if (best > WOUND_RULES.headlessArrivePx && best < Infinity) walk(e, Math.atan2(ty - e.y, tx - e.x), e.baseSpeed * WOUND_RULES.headlessSpeedMult * speedMult, dt);
  else {
    slowDown(e, dt);
    e.angle += dt * 0.9;
  }
}

/** Clocks of everybody who has lost something, bosses included. Runs before the rest of the AI. */
export function tickWounds(world: World, e: EnemyEntity, dt: number): void {
  const w = e.wounds;
  if (!w) return;
  // A change of phase gets a boss up.
  if (e.phaseTransitionTimer > 0) w.kneelSec = 0;
  if (w.kneelSec > 0) w.kneelSec = Math.max(0, w.kneelSec - dt);
  if (e.isBoss || w.bleedSec === undefined || isEnemySurrendered(e)) return;
  w.bleedSec -= dt;
  if (w.bleedSec <= 0) {
    w.bleedSec = undefined;
    world.damageEnemy(e, e.hp + e.shield + 1, 0, 0, false);
  }
}

/** Host/solo. Returns true when the wound decides what this body does in this step. */
export function stepWounded(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, speedMult: number): boolean {
  const mask = maskOf(e);
  if (!mask) return false;
  if (isKneeling(e)) {
    e.attackState = 'idle';
    slowDown(e, dt);
    return true;
  }
  if (mask & WOUND.head) stepHeadless(world, e, dt, speedMult);
  else if (mask & WOUND.legs) stepCrawl(world, e, player, dt, speedMult);
  else if (e.wounds?.fleeSec !== undefined) {
    e.wounds.fleeSec -= dt;
    walk(e, Math.atan2(e.y - player.y, e.x - player.x), e.baseSpeed * WOUND_RULES.fleeSpeedMult * speedMult, dt);
    if (e.wounds.fleeSec <= 0) triggerSurrender(world, e);
  } else if (!stepHands(world, e, player, dt, 'Unas manos sin arma')) {
    walk(e, Math.atan2(player.y - e.y, player.x - e.x), e.baseSpeed * WOUND_RULES.handsSpeedMult * speedMult, dt);
  }
  return true;
}
