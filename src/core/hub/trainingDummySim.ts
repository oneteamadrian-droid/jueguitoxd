/**
 * City-Hub Training Dummy Simulation:
 * Executes live player attacks, PR #28 socketed runes & Build Doctrines, status effects,
 * regenerative shield (Armored mode), and 14% Boss single-hit clamp (Boss mode)
 * with strict zero-exploit guarantees (no gold, XP, drops, inventory mutation, or contract progress).
 */
import { FRIENDLY_WARM_HEX } from '../../data/visualPalette';
import { computeBossClampedDamage } from '../../data/balance';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { resolveCombatDamage } from '../combat/combatDamagePipeline';
import { computeBuildSynergyMatrix } from '../rpg/buildSynergyMatrix';
import type { EnemyEntity, PlayerEntity } from '../types';
import type { World } from '../World';
import {
  createTrainingDummyState,
  getCityHubState,
  type CityHubState,
  type TrainingDummyMode,
} from './cityHubState';
import { profileOf } from '../rpg/squadLoadout';

const DUMMY_DPS_WINDOW_SEC = 4.5;
const DUMMY_SHIELD_REGEN_DELAY_SEC = 2.4;

export interface HubDummyHitResult {
  readonly damage: number;
  readonly isCrit: boolean;
  readonly clampedByBossRule: boolean;
  readonly triggeredProcs: readonly string[];
}

export function createVirtualDummyEntity(hub: CityHubState): EnemyEntity {
  const dummy = hub.dummy;
  const rng = new SeededRng('city_hub:training_dummy');
  const e = createEnemy(990_001, 'bulwark', { x: dummy.x, y: dummy.y }, 1, rng, {
    hasShield: dummy.maxShield > 0,
    isElite: dummy.mode === 'armored',
  });
  e.radius = dummy.radius;
  e.hp = dummy.hp;
  e.maxHp = dummy.maxHp;
  e.shield = dummy.shield;
  e.maxShield = dummy.maxShield;
  e.isBoss = dummy.mode === 'boss';
  e.bossName = dummy.mode === 'boss' ? 'MANIQUÍ JEFE (14%)' : undefined;
  e.baseSpeed = 0;
  return e;
}

export function syncDummyEntityFromRuntime(hub: CityHubState): EnemyEntity {
  if (!hub.dummyEntity) hub.dummyEntity = createVirtualDummyEntity(hub);
  const e = hub.dummyEntity;
  e.x = hub.dummy.x;
  e.y = hub.dummy.y;
  e.prevX = hub.dummy.x;
  e.prevY = hub.dummy.y;
  e.vx = 0;
  e.vy = 0;
  e.hp = hub.dummy.hp;
  e.maxHp = hub.dummy.maxHp;
  e.shield = hub.dummy.shield;
  e.maxShield = hub.dummy.maxShield;
  e.isBoss = hub.dummy.mode === 'boss';
  e.isElite = hub.dummy.mode === 'armored';
  e.dying = false;
  e.freezeTimer = hub.dummy.freezeTimer;
  e.poisonTimer = hub.dummy.poisonTimer;
  return e;
}

export function syncDummyBuildSummary(world: World, hub: CityHubState, player: PlayerEntity): void {
  const matrix = computeBuildSynergyMatrix({
    profile: profileOf(world, player),
    activeWeapon: player.activeWeapon,
    unlockedWeapons: player.unlockedWeapons,
    relics: player.relics,
  });
  hub.dummy.activeDoctrineNames = matrix.activeDoctrines.map((d) => `${d.glyph} ${d.name} T${d.activeTier}`);
  hub.dummy.activeRuneCount = matrix.socketedRunes.length;
}

export function cycleHubDummyMode(world: World, forcedMode?: TrainingDummyMode): TrainingDummyMode {
  const hub = getCityHubState(world);
  if (!hub) return 'normal';
  const order: readonly TrainingDummyMode[] = ['normal', 'armored', 'boss'];
  const nextMode = forcedMode ?? order[(order.indexOf(hub.dummy.mode) + 1) % order.length];
  hub.dummy = createTrainingDummyState(nextMode);
  hub.dummyEntity = createVirtualDummyEntity(hub);
  syncDummyBuildSummary(world, hub, world.getLocalPlayer());

  const label =
    nextMode === 'boss'
      ? 'MANIQUÍ: MODO JEFE (TECHO 14%)'
      : nextMode === 'armored'
        ? 'MANIQUÍ: BLINDADO (ESCUDO 420)'
        : 'MANIQUÍ: MODO NORMAL';
  world.spawnFloatingText(hub.dummy.x, hub.dummy.y - 46, label, '#fbbf24', 'callout', 1.08);
  world.spawnShockwave(hub.dummy.x, hub.dummy.y, 76, FRIENDLY_WARM_HEX, 0.28);
  return nextMode;
}

export function strikeTrainingDummy(
  world: World,
  player: PlayerEntity,
  rawDamage: number,
  options?: { knockX?: number; knockY?: number; allowCrit?: boolean; statusHint?: 'burn' | 'poison' | 'cryo' | 'shock' },
): HubDummyHitResult {
  const hub = getCityHubState(world);
  if (!hub || !Number.isFinite(rawDamage) || rawDamage <= 0) {
    return { damage: 0, isCrit: false, clampedByBossRule: false, triggeredProcs: [] };
  }
  const d = hub.dummy;
  const dummyEntity = syncDummyEntityFromRuntime(hub);
  syncDummyBuildSummary(world, hub, player);

  const resolved = resolveCombatDamage({
    world,
    player,
    enemy: dummyEntity,
    rawDamage,
    allowReflexCrit: Boolean(options?.allowCrit),
    applyBossClamp: false,
    recordReflexStats: false,
  });
  const isCrit = resolved.isReflexCrit;
  let finalDamage = resolved.finalDamage;

  const triggeredProcs: string[] = [];
  const matrix = computeBuildSynergyMatrix({
    profile: profileOf(world, player),
    activeWeapon: player.activeWeapon,
    unlockedWeapons: player.unlockedWeapons,
    relics: player.relics,
  });

  for (const doc of matrix.activeDoctrines) {
    if (doc.activeTier >= 1) {
      const bonusPct = doc.activeTier >= 3 ? 0.14 : doc.activeTier === 2 ? 0.09 : 0.05;
      finalDamage = Math.round(finalDamage * (1 + bonusPct));
      triggeredProcs.push(`${doc.glyph} ${doc.name} T${doc.activeTier}`);
    }
  }
  for (const compiled of matrix.socketedRunes.slice(0, 3)) {
    const def = compiled.def;
    triggeredProcs.push(`${def.glyph} ${def.name}`);
    if (def.tag === 'fuego') d.burnTimer = Math.max(d.burnTimer, 3.0);
    else if (def.tag === 'veneno') d.poisonTimer = Math.max(d.poisonTimer, 3.0);
    else if (def.tag === 'escarcha') d.freezeTimer = Math.max(d.freezeTimer, 2.5);
    else if (def.tag === 'rayo') d.shockTimer = Math.max(d.shockTimer, 2.5);
  }
  if (options?.statusHint === 'burn') d.burnTimer = Math.max(d.burnTimer, 3.0);
  if (options?.statusHint === 'poison') d.poisonTimer = Math.max(d.poisonTimer, 3.0);
  if (options?.statusHint === 'cryo') d.freezeTimer = Math.max(d.freezeTimer, 2.5);
  if (options?.statusHint === 'shock') d.shockTimer = Math.max(d.shockTimer, 2.5);

  let clampedByBossRule = false;
  if (d.mode === 'boss') {
    const preClamp = finalDamage;
    finalDamage = computeBossClampedDamage(finalDamage, d.maxHp, 0);
    clampedByBossRule = finalDamage < preClamp;
  }

  let rem = finalDamage;
  if (d.shield > 0) {
    const abs = Math.min(d.shield, rem);
    d.shield -= abs;
    rem -= abs;
    d.shieldFlashTimer = 0.14;
    if (d.shield <= 0) {
      world.spawnShockwave(d.x, d.y, 64, '#38bdf8', 0.24);
      world.spawnFloatingText(d.x, d.y - 42, 'ESCUDO ROTO (PRUEBA)', '#38bdf8', 'damage', 0.96);
    }
  }
  d.hp = Math.max(200, d.hp - rem);
  if (d.hp <= 260) d.hp = d.maxHp;

  d.hitFlashTimer = 0.12;
  d.squashX = isCrit ? 1.24 : 1.14;
  d.squashY = isCrit ? 0.78 : 0.88;
  d.recoilKick = (options?.knockX ?? 1) < 0 ? -5 : 5;
  d.idleSinceHitSec = 0;
  d.lastHitDamage = finalDamage;
  d.lastHitWasCrit = isCrit;
  d.lastHitWasClamped = clampedByBossRule;
  d.peakHit = Math.max(d.peakHit, finalDamage);
  d.totalHits += 1;
  if (isCrit) d.totalCrits += 1;
  d.samples.push({ time: hub.clock, damage: finalDamage, isCrit });
  if (triggeredProcs.length > 0) {
    d.recentProcs = [...new Set([...triggeredProcs, ...d.recentProcs])].slice(0, 4);
  }

  const label = clampedByBossRule ? `${finalDamage} (CAP 14%)` : isCrit ? `CRÍT ${finalDamage}!` : `${finalDamage}`;
  world.spawnFloatingText(
    d.x + (world.rngs.vfx.next() - 0.5) * 18,
    d.y - d.radius - 10,
    label,
    clampedByBossRule ? '#c084fc' : isCrit ? '#fbbf24' : '#f8fafc',
    'damage',
    isCrit ? 1.15 : 0.95,
    isCrit || clampedByBossRule ? 0 : finalDamage,
  );
  world.spawnParticles(d.x, d.y, isCrit ? FRIENDLY_WARM_HEX : '#f8fafc', isCrit ? 10 : 6, 190, [2, 4]);
  return { damage: finalDamage, isCrit, clampedByBossRule, triggeredProcs };
}

export function tickTrainingDummyRuntime(hub: CityHubState, dt: number): void {
  const d = hub.dummy;
  d.hitFlashTimer = Math.max(0, d.hitFlashTimer - dt);
  d.shieldFlashTimer = Math.max(0, d.shieldFlashTimer - dt);
  d.freezeTimer = Math.max(0, d.freezeTimer - dt);
  d.poisonTimer = Math.max(0, d.poisonTimer - dt);
  d.burnTimer = Math.max(0, d.burnTimer - dt);
  d.shockTimer = Math.max(0, d.shockTimer - dt);
  d.squashX += (1 - d.squashX) * Math.min(1, dt * 14);
  d.squashY += (1 - d.squashY) * Math.min(1, dt * 14);
  d.recoilKick *= Math.max(0, 1 - dt * 14);
  d.idleSinceHitSec += dt;

  if (d.maxShield > 0 && d.shield < d.maxShield && d.idleSinceHitSec >= DUMMY_SHIELD_REGEN_DELAY_SEC) {
    d.shield = Math.min(d.maxShield, d.shield + d.maxShield * 0.45 * dt);
  }
  const cutoff = hub.clock - DUMMY_DPS_WINDOW_SEC;
  while (d.samples.length > 0 && d.samples[0].time < cutoff) d.samples.shift();
  if (d.samples.length === 0) {
    d.dps = 0;
  } else {
    let total = 0;
    for (let i = 0; i < d.samples.length; i++) total += d.samples[i].damage;
    d.dps = total / Math.max(1.0, hub.clock - d.samples[0].time);
  }
}
