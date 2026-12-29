/**
 * Stage Tactical Escalation, Dynamic Attack Tokens, Archetype Pattern Evolution,
 * Heavy 2-HP Telegraph Fairness Contract, and Stage 3+ Mid-Room Reinforcements.
 * Pure headless simulation (SeededRng only, zero DOM dependencies).
 */
import { ARENA_CONFIG } from '../../core/config';
import { resolveWorldDifficultyContext } from '../../core/difficultyCurve';
import { computeCampaignActCombatModifiers, getWorldCampaignContext } from '../../core/rpg/campaignAndContracts';
import type { EnemyArchetype, EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import type { BossAttackKind } from '../../data/bosses';
import { getDifficultyModeDef } from '../../data/difficultyModes';
import { ENCOUNTER_CONSTANTS } from '../../data/encounters';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { ensureSafeSpawnClearance } from '../encounterDirector';
import { spawnStatusZoneCapped } from '../RelicSystem';
import { applyRiftReinforcementThreshold, getRiftPressureTokenBonus } from '../riftPressureRuntime';
import { scheduleFairT2ImpactDelay } from '../telegraphSystem';

export const HEAVY_TELEGRAPH_PALETTE = {
  crimson: '#d92638',
  gold: '#fbbf24',
} as const;

/** Regular mid-room flankers arrive once at most this fraction of the pack is alive. */
const MID_ROOM_REINFORCEMENT_LIVING_FRACTION = 0.45;

/** Combat fairness timing floors for 2-HP heavy attacks (agile yet readable). */
export const HEAVY_TELEGRAPH_FLOORS = {
  directWindupSec: 0.64,
  aoeImpactSec: 0.8,
  globalHeavyStaggerSec: 0.38,
  /** Maximum 1 heavy (2-HP) hit allowed to resolve on the same player within 0.30s. */
  playerHeavyHitWindowSec: 0.3,
} as const;

/**
 * Dynamic room attack token budget scaling cleanly by stage:
 * Stage 1 -> 8 | Stage 2 -> 10 | Stage 3 -> 14 | Stage 4+ -> 16
 * plus the P1 Rift Pressure token, co-op squad bonus and +2 crossfire tokens if any player reaches anti-static Level 3 (Stage 2+).
 */
export function getDynamicAttackTokenCap(world: World): number {
  const stage = Math.max(1, world.room.floorNumber);
  const stageBase = stage >= 4 ? 16 : stage === 3 ? 14 : stage === 2 ? 10 : 8;
  const coopBonus = world.getCoop().attackTokensBonus;
  let antiStaticBonus = 0;
  if (stage >= 2) {
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (p.hp > 0 && (p.pressureLevel ?? 0) >= 1.0) {
        antiStaticBonus = 2;
        break;
      }
    }
  }
  const campaignCtx = getWorldCampaignContext(world);
  const actTokenBonus = campaignCtx.inCampaignExpedition
    ? computeCampaignActCombatModifiers(campaignCtx.actId, world.rpgProfile).bonusAttackTokens
    : 0;
  const diffDelta = getDifficultyModeDef(world.difficultyMode).attackTokenDelta;
  return Math.max(2, stageBase + coopBonus + antiStaticBonus + actTokenBonus + getRiftPressureTokenBonus(world) + diffDelta);
}

/** Ticks global anti-chain heavy-attack stagger cooldown once per AI frame. */
export function tickEncounterHeavyStagger(world: World, dt: number): void {
  if ((world.encounter.heavyAttackGlobalCd ?? 0) > 0) {
    world.encounter.heavyAttackGlobalCd = Math.max(0, (world.encounter.heavyAttackGlobalCd ?? 0) - dt);
  }
}

/** Returns true if a new heavy 2-HP windup may start without chaining unavoidable bursts. */
export function canStartHeavyTelegraph(world: World, enemy: EnemyEntity): boolean {
  if (enemy.isBoss) return true;
  return (world.encounter.heavyAttackGlobalCd ?? 0) <= 0;
}

/**
 * Arms a fair, unmistakably telegraphed 2-HP heavy attack on an enemy
 * enforcing >= 0.82s direct or >= 1.02s AoE reaction windows.
 */
export function armHeavyEnemyTelegraph(
  world: World,
  enemy: EnemyEntity,
  kind: 'direct' | 'aoe',
  requestedDuration: number,
): number {
  const floor = kind === 'aoe' ? HEAVY_TELEGRAPH_FLOORS.aoeImpactSec : HEAVY_TELEGRAPH_FLOORS.directWindupSec;
  const teleMult = getDifficultyModeDef(world.difficultyMode).enemyTelegraphMult;
  const scaledRequested = +(requestedDuration * teleMult).toFixed(3);
  const scaledFloor = +(floor * Math.min(1, teleMult)).toFixed(3);
  const finalDuration = enemy.isBoss
    ? Math.max(scaledFloor, scaledRequested)
    : scheduleFairT2ImpactDelay(world, Math.max(scaledFloor, scaledRequested), enemy.id);
  enemy.damageAmount = 2;
  enemy.isHeavyTelegraph = true;
  enemy.telegraphTier = 'T2';
  enemy.telegraphDuration = finalDuration;
  enemy.attackTimer = finalDuration;
  (enemy.verbState ??= {}).lockInFired = false;
  if (!enemy.isBoss) {
    world.encounter.heavyAttackGlobalCd = HEAVY_TELEGRAPH_FLOORS.globalHeavyStaggerSec;
  }
  return finalDuration;
}

export function clearHeavyEnemyFlags(enemy: EnemyEntity): void {
  enemy.damageAmount = 1;
  enemy.isHeavyTelegraph = false;
}

/** Active from Stage 1 Room 1: Detects incoming player ranged projectiles threatening an enemy. */
export function hasIncomingProjectileNearEnemy(world: World, enemy: EnemyEntity, detectRadius = 135): boolean {
  let threatened = false;
  world.projectiles.forEachActive((proj) => {
    if (threatened || proj.owner !== 'player' || proj.kind === 'slash_wave' || proj.kind === 'singularity_orb') return;
    const dx = enemy.x - proj.x;
    const dy = enemy.y - proj.y;
    const distSq = dx * dx + dy * dy;
    if (distSq > detectRadius * detectRadius || distSq < 4) return;
    const dot = dx * proj.vx + dy * proj.vy;
    if (dot > 0) threatened = true;
  });
  return threatened;
}

/** Active from Stage 1 Room 1: Swarmer short predictive closing leap when within <= 165px of target player. */
export function trySwarmerStage2Leap(
  world: World,
  enemy: EnemyEntity,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
  player?: PlayerEntity,
): boolean {
  if (distToPlayer > 165 || distToPlayer < 42 || enemy.attackCooldown > 0) return false;
  let leapAngle = angleToPlayer;
  if (player) {
    const leadT = Math.min(0.28, distToPlayer / Math.max(220, enemy.baseSpeed * 2.5));
    leapAngle = Math.atan2(player.y + player.vy * leadT - enemy.y, player.x + player.vx * leadT - enemy.x);
  }
  const leapSpeed = enemy.baseSpeed * 2.55 * chillMult;
  enemy.vx = Math.cos(leapAngle) * leapSpeed;
  enemy.vy = Math.sin(leapAngle) * leapSpeed;
  enemy.angle = leapAngle;
  enemy.attackCooldown = 1.85;
  enemy.feintFlash = 0.72;
  world.spawnParticles(enemy.x, enemy.y, '#fb7185', 6, 150, [1.8, 3.2]);
  return true;
}

/** Stage 3+: Bulwark radial seismic ring emitted on wall impact or end of heavy charge. */
export function triggerBulwarkStage3SeismicWave(
  world: World,
  enemy: EnemyEntity,
  projSpeedMult: number,
): void {
  if (world.room.floorNumber < 3 && !enemy.isElite) return;
  const spokes = enemy.isElite ? 8 : 6;
  const speed = 265 * projSpeedMult;
  const base = enemy.telegraphAngle;
  for (let k = 0; k < spokes; k++) {
    const a = base + (k * Math.PI * 2) / spokes;
    world.spawnProjectile({
      owner: 'enemy',
      kind: 'enemy',
      x: enemy.x + Math.cos(a) * (enemy.radius + 6),
      y: enemy.y + Math.sin(a) * (enemy.radius + 6),
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: 6.5,
      damage: 1,
      damageAmount: 1,
      maxLife: 1.55,
      pierceLeft: 0,
      color: '#c084fc',
    });
  }
  world.spawnShockwave(enemy.x, enemy.y, 138, '#d92638', 0.34);
}

/** Stage 3+: Blinker drops an explosive decoy mortar telegraph at its departure origin. */
export function spawnBlinkerStage3OriginDecoy(
  world: World,
  originX: number,
  originY: number,
  isElite: boolean,
): void {
  if (world.room.floorNumber < 3 && !isElite) return;
  world.spawnMortarTelegraph(
    originX,
    originY,
    isElite ? 70 : 60,
    HEAVY_TELEGRAPH_FLOORS.aoeImpactSec,
    1,
    '#ec4899',
    undefined,
    false,
  );
  world.spawnFloatingText(originX, originY - 22, 'SEÑUELO', '#f472b6', 'warning', 0.82);
}

/** Stage 3+: Mortar triangular triad strike (center direct strike deals 2 HP heavy with >= 1.02s delay). */
export function spawnMortarStageVolley(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  campPressure: number,
): void {
  const stage = world.room.floorNumber;
  const wall = ARENA_CONFIG.wallThickness + 44;
  const leadScale = 0.28 + campPressure * 0.2;
  const cx = Math.max(wall, Math.min(world.room.width - wall, player.x + player.vx * leadScale));
  const cy = Math.max(wall, Math.min(world.room.height - wall, player.y + player.vy * leadScale));
  const isHeavyDirect = (stage >= 3 || enemy.isElite) && canStartHeavyTelegraph(world, enemy);
  const directDamage: 1 | 2 = isHeavyDirect ? 2 : 1;
  const impactDelay = isHeavyDirect
    ? Math.max(HEAVY_TELEGRAPH_FLOORS.aoeImpactSec, 0.84 - campPressure * 0.04)
    : Math.max(0.68, 0.82 - campPressure * 0.12);

  if (isHeavyDirect) {
    world.encounter.heavyAttackGlobalCd = HEAVY_TELEGRAPH_FLOORS.globalHeavyStaggerSec;
  }

  world.spawnMortarTelegraph(
    cx,
    cy,
    isHeavyDirect ? 70 : 66,
    impactDelay,
    directDamage,
    isHeavyDirect ? HEAVY_TELEGRAPH_PALETTE.crimson : '#f97316',
    stage >= 3 ? 'fire' : undefined,
    isHeavyDirect,
  );

  if (stage >= 3) {
    // Triangular triad flanking center while leaving a clean escape angle
    const baseAng = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    for (const offset of [-2.05, 2.05]) {
      const fx = Math.max(wall, Math.min(world.room.width - wall, cx + Math.cos(baseAng + offset) * 112));
      const fy = Math.max(wall, Math.min(world.room.height - wall, cy + Math.sin(baseAng + offset) * 112));
      world.spawnMortarTelegraph(fx, fy, 56, impactDelay + 0.16, 1, '#fb923c', undefined, false);
    }
  } else if (enemy.isElite || campPressure > 0.65) {
    world.spawnMortarTelegraph(
      Math.max(wall, Math.min(world.room.width - wall, player.x + world.rngs.ai.range(-72, 72))),
      Math.max(wall, Math.min(world.room.height - wall, player.y + world.rngs.ai.range(-72, 72))),
      58,
      impactDelay + 0.18,
      1,
      '#fb923c',
      undefined,
      false,
    );
  }
}

/** Stage 3+: Censor lays a 3-node burning fire corridor perpendicular to approach to deny lateral escape. */
export function spawnCensorStage3FireCorridor(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  campPressure: number,
): void {
  const stage = world.room.floorNumber;
  const wall = ARENA_CONFIG.wallThickness + 46;
  const clampX = (v: number): number => Math.max(wall, Math.min(world.room.width - wall, v));
  const clampY = (v: number): number => Math.max(wall, Math.min(world.room.height - wall, v));

  if (stage >= 3) {
    const perp = enemy.telegraphAngle + Math.PI * 0.5;
    for (const step of [-1, 0, 1]) {
      spawnStatusZoneCapped(world, {
        kind: 'fire',
        x: clampX(player.x + Math.cos(perp) * step * 68),
        y: clampY(player.y + Math.sin(perp) * step * 68),
        radius: 40,
        life: 3.0,
        maxLife: 3.0,
        dps: 14,
        tickAccum: 0,
      });
    }
  } else if (campPressure > 0.35 || enemy.isElite) {
    spawnStatusZoneCapped(world, {
      kind: 'fire',
      x: clampX(player.x),
      y: clampY(player.y),
      radius: 44,
      life: 2.4,
      maxLife: 2.4,
      dps: 14,
      tickAccum: 0,
    });
  }
}

/**
 * Stage 3+ Mid-Room Tactical Reinforcements:
 * Once 55% of initial enemies fall in a normal combat room, spawns 2-3 flankers
 * from opposite arena edges (once per room, deterministic under SeededRng).
 */
export function trySpawnMidRoomReinforcements(world: World): boolean {
  if (world.room.floorNumber < 3) return false;
  if (world.room.isBossRoom || world.room.isBonusRoom || world.room.mutator === 'ambush_waves') return false;
  if (world.encounter.midRoomReinforcementsSpawned) return false;

  const initial = world.encounter.initialEnemyCount ?? 0;
  if (initial < 4) return false;
  const living = world.livingEnemyCount();
  // 55% defeated == 45% alive; P4 Rift Pressure calls them earlier
  if (living / initial > applyRiftReinforcementThreshold(world, MID_ROOM_REINFORCEMENT_LIVING_FRACTION)) return false;

  world.encounter.midRoomReinforcementsSpawned = true;
  const roomCapLeft = Math.max(0, ENCOUNTER_CONSTANTS.maxRoomEnemiesCap - living);
  const count = Math.min(roomCapLeft, world.room.floorNumber >= 4 ? 3 : 2);
  if (count <= 0) return false;

  const rng = new SeededRng(`${world.seed}:reinforce:${world.room.roomNumber}:${world.room.floorNumber}`);
  const pool: EnemyArchetype[] = ['harrier', 'lancer', 'blinker', 'rift_weaver', 'sniper', 'zigzag'];
  const edge = ARENA_CONFIG.wallThickness + 56;
  const anchorPlayer = world.players[0] ?? world.player;
  const oppositeX = anchorPlayer.x < world.room.width * 0.5 ? world.room.width - edge : edge;
  const oppositeY = anchorPlayer.y < world.room.height * 0.5 ? world.room.height - edge : edge;

  const diff = resolveWorldDifficultyContext(world);
  for (let i = 0; i < count; i++) {
    const targetX = i % 2 === 0 ? oppositeX : world.room.width - oppositeX;
    const targetY = i % 2 === 0 ? world.room.height * (0.3 + i * 0.2) : oppositeY;
    const rawSafe = findSafeArenaPosition(world.room, targetX, targetY, 24, { x: world.room.width * 0.5, y: world.room.height * 0.5 });
    const safePt = ensureSafeSpawnClearance(world.room, rawSafe, world.livingPlayers());
    const arch = rng.pick(pool);
    const add = createEnemy(world.allocId(), arch, safePt, diff.stageIndex, rng, {
      hasShield: world.room.floorNumber >= 4 && i === 0,
      playerCount: world.playerCount,
      actOrder: diff.actOrder,
      stageIndex: diff.stageIndex,
      roomStepFromEntry: diff.roomStepFromEntry,
    });
    world.enemies.push(add);
    world.spawnShockwave(safePt.x, safePt.y, 64, HEAVY_TELEGRAPH_PALETTE.gold, 0.34);
    world.spawnParticles(safePt.x, safePt.y, HEAVY_TELEGRAPH_PALETTE.crimson, 12, 200, [2, 4.2]);
  }
  return true;
}

const SIGNATURE_HEAVY_BOSS_ATTACKS: ReadonlySet<BossAttackKind> = new Set<BossAttackKind>([
  'warden_double_charge',
  'warden_frenzy_charge',
  'warden_seismic_leap',
  'oracle_sigil_beams',
  'oracle_rotating_cross',
  'hive_toxic_rain',
  'judge_lightning_grid',
  'judge_triangle_strike',
  'architect_rotating_collapse',
  'architect_finale_sigil_burst',
  'architect_finale_triple_impact',
  'pendulum_guillotine_cross',
  'pendulum_clockwork_cage',
  'pendulum_final_chime',
  'glass_refraction_web',
  'glass_kaleidoscope',
  'seraph_eclipse_burn',
  'seraph_ash_descent',
  'tyrant_hellfire_beams',
  'tyrant_underworld_fury',
  'colossus_hammer_chain',
  'colossus_pizza_walls',
  'colossus_lunar_vortex',
  'matriarch_brimstone_cross',
  'matriarch_abyssal_choir',
]);

/** Returns true when a boss attack in Phase 2/3 qualifies as a signature 2-HP heavy attack. */
export function isSignatureHeavyBossAttack(attack: BossAttackKind, bossPhase: number): boolean {
  return bossPhase >= 2 && SIGNATURE_HEAVY_BOSS_ATTACKS.has(attack);
}

/** Configures heavy 2-HP metadata and fair windup floor for signature Phase 2/3 boss attacks. */
export function applyBossHeavyWindupIfSignature(
  world: World,
  boss: EnemyEntity,
  attack: BossAttackKind,
): void {
  if (isSignatureHeavyBossAttack(attack, boss.bossPhase)) {
    const isAoe =
      boss.bossTelegraphKind === 'seismic' ||
      boss.bossTelegraphKind === 'sigil_cross' ||
      boss.bossTelegraphKind === 'grid' ||
      boss.bossTelegraphKind === 'triangle' ||
      boss.bossTelegraphKind === 'finale';
    armHeavyEnemyTelegraph(world, boss, isAoe ? 'aoe' : 'direct', boss.telegraphDuration);
  } else {
    clearHeavyEnemyFlags(boss);
  }
}
