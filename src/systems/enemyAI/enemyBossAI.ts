import type { BossPhase, EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import {
  BOSS_PHASE_FLASH_SEC,
  BOSS_PHASE_TRANSITION_SEC,
  BOSS_TAUNT_DURATION_SEC,
  getBossConfig,
  type BossArchetypeConfig,
} from '../../data/bosses';
import { BOSS_VARIANT_MAP } from '../../data/rpgEncounters';
import { triggerBossVariantPhaseHazard } from '../../core/rpg/rpgEncounterDirector';
import { FEEL } from '../../data/feel';
import { bossRestMult, bossSpeedLeft, hasBossLost, isKneeling } from '../bossBreaking';
import {
  executeBossPatternRelease,
  startBossPatternWindup,
  updateBossPatternActive,
} from './bossPatterns';
import { evaluateArenaBossPhaseTransition, isArenaBossEntity, updateArenaBossAI } from './arenaBossAI';
import { isCentinelaInDefeatThreshold } from '../act1MontesSystem';
import {
  initCentinelaPhase2,
  initCentinelaPhase3,
  onCentinelaPhase1Start,
  updateCentinelaNarrativeAI,
} from './bosses/centinelaNarrativeAI';
import {
  isOlmedoInDefeatThreshold,
  onOlmedoPhase1Start,
  onOlmedoPhaseChange,
  updateOlmedoNarrativeAI,
} from './bosses/olmedoNarrativeAI';
import {
  onSovereignPhase1Start,
  onSovereignPhaseChange,
  updateSovereignNarrativeAI,
} from './bosses/sovereignNarrativeAI';
import {
  isAdaInDefeatThreshold,
  onAdaPhase1Start,
  onAdaPhaseChange,
  updateAdaNarrativeAI,
} from './bosses/adaNarrativeAI';
import {
  onVossPhase1Start,
  onVossPhaseChange,
  updateVossNarrativeAI,
} from './bosses/vossNarrativeAI';

function clearHostileProjectilesNearBoss(world: World, e: EnemyEntity, radius: number): void {
  const rSq = radius * radius;
  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'enemy') return;
    const dx = proj.x - e.x;
    const dy = proj.y - e.y;
    if (dx * dx + dy * dy <= rSq) {
      world.projectiles.release(proj);
    }
  });
}

function gentlyRepelNearbyPlayers(world: World, e: EnemyEntity, radius: number, impulse: number): void {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist < radius) {
      const nx = dist > 0.1 ? dx / dist : 0;
      const ny = dist > 0.1 ? dy / dist : 1;
      p.vx += nx * impulse;
      p.vy += ny * impulse;
      const safeDist = e.radius + p.radius + 22;
      if (dist < safeDist) {
        p.x = e.x + nx * safeDist;
        p.y = e.y + ny * safeDist;
      }
    }
  }
}

function enterBossPhase(
  world: World,
  e: EnemyEntity,
  nextPhase: Exclude<BossPhase, 1>,
  cfg: BossArchetypeConfig,
): void {
  e.bossPhase = nextPhase;
  e.phaseTransitionTimer = BOSS_PHASE_TRANSITION_SEC;
  e.attackState = 'idle';
  e.attackTimer = 0;
  const variantCdMult = e.bossVariantId ? BOSS_VARIANT_MAP[e.bossVariantId].cooldownMult : 1;
  e.attackCooldown = +(0.42 * variantCdMult).toFixed(2);
  e.bossPatternIndex = 0;
  e.bossSubStep = 0;
  e.bossTelegraphKind = undefined;
  e.vx = 0;
  e.vy = 0;

  // Voltaic Judge purges its shield permanently on Phase 3 for high-speed Overload
  if (cfg.id === 'voltaic_judge' && nextPhase === 3) {
    e.shield = 0;
    e.maxShield = 0;
  } else if (e.maxShield > 0) {
    const restoreRatio = nextPhase === 2 ? 0.55 : 0.35;
    e.shield = Math.max(e.shield, Math.round(e.maxShield * restoreRatio));
  }

  clearHostileProjectilesNearBoss(world, e, e.radius + 170);
  world.bossBeams = [];
  gentlyRepelNearbyPlayers(world, e, 220, 340);

  e.squashX = FEEL.squash.bossPhase.x;
  e.squashY = FEEL.squash.bossPhase.y;

  const taunt = nextPhase === 2 ? cfg.phaseTaunts.phase2 : cfg.phaseTaunts.phase3;
  const roman = nextPhase === 2 ? 'II' : 'III';
  world.encounter.bossTaunt = taunt;
  world.encounter.bossTauntTimer = BOSS_TAUNT_DURATION_SEC;
  world.encounter.bossPhaseFlashTimer = BOSS_PHASE_FLASH_SEC;

  world.spawnShockwave(e.x, e.y, 240, cfg.sigilColor, 0.52);
  world.spawnShockwave(e.x, e.y, 150, cfg.accentColor, 0.36);
  world.spawnParticles(e.x, e.y, cfg.sigilColor, 26, 290, [2.6, 5.6]);
  world.spawnFloatingText(e.x, e.y - e.radius - 24, `FASE ${roman}`, cfg.sigilColor, 'warning', 1.38);
  triggerBossVariantPhaseHazard(world, e);
  if (cfg.id === 'iron_warden') {
    if (nextPhase === 2) initCentinelaPhase2(world, e);
    else if (nextPhase === 3) initCentinelaPhase3(world, e);
  } else if (cfg.id === 'sigil_oracle') {
    onOlmedoPhaseChange(world, e, nextPhase);
  } else if (cfg.id === 'glass_sovereign') {
    onSovereignPhaseChange(world, e, nextPhase);
  } else if (cfg.id === 'cinder_seraph') {
    onAdaPhaseChange(world, e, nextPhase);
  } else if (cfg.id === 'abyss_architect') {
    onVossPhaseChange(world, e, nextPhase);
  }

  world.bus.emit('bossPhaseChanged', {
    x: e.x,
    y: e.y,
    phase: nextPhase,
    taunt,
  });
}

/**
 * Evaluates 3-phase thresholds (66% -> Phase 2, 33% -> Phase 3).
 * Never skips or drops an event even if a single massive hit crosses both thresholds:
 * advances 1 -> 2, holds invulnerability for ~1.1s, then immediately advances 2 -> 3.
 */
export function evaluateBossPhaseTransition(world: World, e: EnemyEntity): boolean {
  if (isArenaBossEntity(world, e)) {
    return evaluateArenaBossPhaseTransition(world, e);
  }
  if (!e.isBoss || e.dying || e.hp <= 0 || e.phaseTransitionTimer > 0) {
    return false;
  }
  const cfg = getBossConfig(e.bossArchetype, world.room.biomeIndex);
  const [p2Threshold, p3Threshold] = cfg.phaseThresholds;
  const ratio = e.hp / Math.max(1, e.maxHp);

  if (e.bossPhase === 1 && ratio <= p2Threshold) {
    enterBossPhase(world, e, 2, cfg);
    return true;
  }
  if (e.bossPhase === 2 && ratio <= p3Threshold) {
    enterBossPhase(world, e, 3, cfg);
    return true;
  }
  return false;
}

/**
 * Data-driven 3-Phase Boss FSM supporting all 5 biome archetypes with deterministic patterns.
 */
export function updateBossAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  angleToPlayer: number,
  chillMult: number,
): void {
  if (isArenaBossEntity(world, e)) {
    updateArenaBossAI(world, e, player, dt, ambientOnly, angleToPlayer, chillMult);
    return;
  }
  const cfg = getBossConfig(e.bossArchetype, world.room.biomeIndex);

  if (e.phaseTransitionTimer > 0) {
    e.vx *= 0.82;
    e.vy *= 0.82;
    e.angle = angleToPlayer;
    clearHostileProjectilesNearBoss(world, e, e.radius + 70);
    gentlyRepelNearbyPlayers(world, e, e.radius + 95, 180 * dt * 10);
    if (world.rngs.ai.chance(0.35)) {
      world.spawnParticles(e.x, e.y, cfg.sigilColor, 1, 140, [2.2, 4.4]);
    }
    e.phaseTransitionTimer = Math.max(0, e.phaseTransitionTimer - dt);
    if (e.phaseTransitionTimer <= 0) {
      // If a massive hit crossed both 66% and 33%, chain cleanly into Phase 3 without sticking
      evaluateBossPhaseTransition(world, e);
    }
    return;
  }

  if (evaluateBossPhaseTransition(world, e)) {
    return;
  }

  if (cfg.id === 'iron_warden') {
    if (isCentinelaInDefeatThreshold(world, e)) {
      e.vx = 0;
      e.vy = 0;
      return;
    }
    if (!ambientOnly) {
      if (e.bossPhase === 1) onCentinelaPhase1Start(world, e);
      if (updateCentinelaNarrativeAI(world, e, player, dt)) return;
    }
  } else if (cfg.id === 'sigil_oracle') {
    if (isOlmedoInDefeatThreshold(world, e)) {
      e.vx = 0;
      e.vy = 0;
      return;
    }
    if (!ambientOnly) {
      if (e.bossPhase === 1) onOlmedoPhase1Start(world, e);
      if (updateOlmedoNarrativeAI(world, e, player, dt)) return;
    }
  } else if (cfg.id === 'glass_sovereign') {
    if (!ambientOnly) {
      if (e.bossPhase === 1) onSovereignPhase1Start(world, e);
      if (updateSovereignNarrativeAI(world, e, player, dt)) return;
    }
  } else if (cfg.id === 'cinder_seraph') {
    if (isAdaInDefeatThreshold(world, e)) {
      e.vx = 0;
      e.vy = 0;
      return;
    }
    if (!ambientOnly) {
      if (e.bossPhase === 1) onAdaPhase1Start(world, e);
      if (updateAdaNarrativeAI(world, e, player, dt)) return;
    }
  } else if (cfg.id === 'abyss_architect') {
    if (!ambientOnly) {
      if (e.bossPhase === 1) onVossPhase1Start(world, e);
      if (updateVossNarrativeAI(world, e, player, dt)) return;
    }
  }

  if (isKneeling(e)) {
    e.vx *= 0.82;
    e.vy *= 0.82;
    return;
  }

  if (e.attackState === 'windup') {
    e.vx *= 0.84;
    e.vy *= 0.84;
    if (e.bossTelegraphKind !== 'blink' && e.bossTelegraphKind !== 'seismic' && !hasBossLost(e, 'blind') && e.attackTimer > e.telegraphDuration * 0.35) {
      e.telegraphAngle = angleToPlayer;
    }
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
    e.squashX = 1 + (FEEL.squash.enemyTelegraph.x - 1) * progress;
    e.squashY = 1 - (1 - FEEL.squash.enemyTelegraph.y) * progress;

    if (e.attackTimer <= 0) {
      executeBossPatternRelease(world, e, player, cfg, chillMult);
    }
    return;
  }

  if (e.attackState === 'active') {
    updateBossPatternActive(world, e, player, cfg, dt);
    return;
  }

  if (e.attackState === 'recovery') {
    e.vx *= 0.88;
    e.vy *= 0.88;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.bossPatternIndex += 1;
      e.bossSubStep = 0;
      e.bossTelegraphKind = undefined;
      e.damageAmount = 1;
      e.isHeavyTelegraph = false;
      e.attackState = 'idle';
      e.attackCooldown = 1.28 * cfg.phaseCooldownMult[e.bossPhase] * bossRestMult(e);
    }
    return;
  }

  // Boss stalking movement
  const orbitWave = Math.sin(world.roomElapsedTime * (1.2 + e.bossPhase * 0.25)) * 0.48;
  const orbit = angleToPlayer + orbitWave;
  const speed = e.baseSpeed * cfg.phaseSpeedMult[e.bossPhase] * chillMult * bossSpeedLeft(e);
  const desiredVx = Math.cos(orbit) * speed;
  const desiredVy = Math.sin(orbit) * speed;
  e.vx += (desiredVx - e.vx) * Math.min(1, dt * 4.2);
  e.vy += (desiredVy - e.vy) * Math.min(1, dt * 4.2);
  e.angle = angleToPlayer;

  if (!ambientOnly && world.roomElapsedTime > 1.0 && e.attackCooldown <= 0) {
    startBossPatternWindup(world, e, player, cfg, angleToPlayer);
  }
}
