import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import type { BossArchetypeConfig, BossAttackKind } from '../../data/bosses';
import { FEEL } from '../../data/feel';
import {
  clampArenaPos, finalizeBossWindup, fireArchitectSpiralWave, releaseJudgeOrArchitectPattern,
  spawnBossAddCapped, spawnBossBeam, spawnBossMortarCapped, spawnBossOrb, spawnBossPoisonPool,
} from './bossPatternsLate';
import {
  releaseExtraBossPattern,
  startExtraBossWindup,
  updateExtraBossPatternActive,
} from './bossPatternsExtra';

export function pickCurrentBossAttack(cfg: BossArchetypeConfig, e: EnemyEntity): BossAttackKind {
  const list = cfg.phasePatterns[e.bossPhase];
  return list[e.bossPatternIndex % list.length];
}

export function startBossPatternWindup(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
  angleToPlayer: number,
): void {
  const attack = pickCurrentBossAttack(cfg, e);
  e.attackState = 'windup';
  e.bossSubStep = 0;
  e.telegraphAngle = angleToPlayer;
  if (startExtraBossWindup(world, e, player, attack)) return;

  if (attack === 'warden_charge' || attack === 'warden_double_charge' || attack === 'warden_frenzy_charge') {
    e.bossTelegraphKind = 'charge';
    e.telegraphDuration = attack === 'warden_frenzy_charge' ? 0.46 : attack === 'warden_double_charge' ? 0.56 : 0.68;
  } else if (attack === 'warden_seismic_leap') {
    e.bossTelegraphKind = 'seismic';
    const target = clampArenaPos(world, player.x, player.y, ARENA_CONFIG.wallThickness + 76);
    e.blinkTargetX = target.x;
    e.blinkTargetY = target.y;
    e.telegraphDuration = 0.72;
  } else if (attack === 'oracle_corner_blink' || attack === 'oracle_explosive_blink') {
    e.bossTelegraphKind = 'blink';
    const inset = ARENA_CONFIG.wallThickness + 135;
    const corners = [
      { x: inset, y: inset },
      { x: world.room.width - inset, y: inset },
      { x: inset, y: world.room.height - inset },
      { x: world.room.width - inset, y: world.room.height - inset },
    ];
    const farCorners = corners.filter((c) => Math.hypot(c.x - e.x, c.y - e.y) > 220);
    const chosen = world.rngs.ai.pick(farCorners.length > 0 ? farCorners : corners);
    e.blinkTargetX = chosen.x;
    e.blinkTargetY = chosen.y;
    e.telegraphDuration = attack === 'oracle_explosive_blink' ? 0.48 : 0.66;
  } else if (attack === 'oracle_sigil_beams' || attack === 'oracle_cross_burst' || attack === 'oracle_rotating_cross') {
    e.bossTelegraphKind = 'sigil_cross';
    e.telegraphDuration = 0.54;
  } else if (attack === 'hive_spore_arc' || attack === 'hive_splitting_spores' || attack === 'hive_toxic_spiral') {
    e.bossTelegraphKind = 'spores';
    e.telegraphDuration = 0.56;
  } else if (attack === 'hive_summon_swarm' || attack === 'hive_volatile_nodes' || attack === 'architect_sigil_sentinels') {
    e.bossTelegraphKind = 'summon';
    e.telegraphDuration = 0.62;
  } else if (attack === 'judge_sniper_bolts' || attack === 'judge_delayed_arcs') {
    e.bossTelegraphKind = 'sniper';
    e.telegraphDuration = attack === 'judge_sniper_bolts' ? 0.68 : 0.54;
  } else if (attack === 'judge_lightning_grid') {
    e.bossTelegraphKind = 'grid';
    e.telegraphDuration = 0.48;
  } else if (attack === 'judge_triangle_strike') {
    e.bossTelegraphKind = 'triangle';
    e.telegraphDuration = 0.46;
  } else if (attack === 'architect_finale_sigil_burst' || attack === 'architect_finale_triple_impact') {
    e.bossTelegraphKind = 'finale';
    e.telegraphDuration = 0.52;
  } else {
    e.bossTelegraphKind = 'ring';
    e.telegraphDuration = 0.56;
  }

  finalizeBossWindup(world, e, attack);
}

export function executeBossPatternRelease(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
  chillMult: number,
): void {
  const attack = pickCurrentBossAttack(cfg, e);
  e.squashX = FEEL.squash.enemyFire.x;
  e.squashY = FEEL.squash.enemyFire.y;

  // --- BIOME 1: IRON WARDEN ---
  if (attack === 'warden_charge' || attack === 'warden_double_charge' || attack === 'warden_frenzy_charge') {
    e.attackState = 'active';
    e.attackTimer = attack === 'warden_frenzy_charge' ? 0.4 : 0.42;
    if (attack === 'warden_double_charge' && e.bossSubStep === 0) {
      e.bossSubStep = 1;
    }
    const mult = attack === 'warden_frenzy_charge' ? 4.35 : attack === 'warden_double_charge' ? 4.05 : 3.7;
    e.vx = Math.cos(e.telegraphAngle) * e.baseSpeed * mult * chillMult;
    e.vy = Math.sin(e.telegraphAngle) * e.baseSpeed * mult * chillMult;
    e.squashX = FEEL.squash.enemyLunge.x;
    e.squashY = FEEL.squash.enemyLunge.y;
    e.reflexWindowTimer = 0.55;
    e.feintTimestampMs = world.roomElapsedTime * 1000;
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'charge' });
    return;
  }

  if (attack === 'warden_fan') {
    // 2 paired 3-shot volleys with a clear central dodge corridor
    for (const offset of [-0.52, -0.34, -0.16, 0.16, 0.34, 0.52]) {
      const a = e.telegraphAngle + offset;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 385, 7, 2.4, cfg.accentColor);
    }
    world.spawnParticles(e.x, e.y, cfg.accentColor, 14, 210);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'volley' });
    e.attackState = 'recovery';
    e.attackTimer = 0.54;
    return;
  }

  if (attack === 'warden_spin_ring') {
    e.attackState = 'active';
    e.attackTimer = 0.48;
    e.bossSubStep = 1;
    const base = world.roomElapsedTime * 1.4;
    for (let k = 0; k < 10; k++) {
      const a = base + (k * Math.PI * 2) / 10;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 285, 7, 2.7, cfg.accentColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'spiral' });
    return;
  }

  if (attack === 'warden_seismic_leap') {
    world.spawnParticles(e.x, e.y, cfg.accentColor, 16, 220);
    e.x = e.blinkTargetX;
    e.y = e.blinkTargetY;
    e.prevX = e.x;
    e.prevY = e.y;
    e.vx = 0;
    e.vy = 0;
    e.attackState = 'active';
    e.attackTimer = 0.66;
    e.bossSubStep = 2; // 2 more staggered concentric shockwaves to go after wave 0
    fireSeismicWave(world, e, cfg, 0);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'slam' });
    return;
  }

  // --- BIOME 2: SIGIL ORACLE ---
  if (attack === 'oracle_corner_blink' || attack === 'oracle_explosive_blink') {
    const startX = e.x;
    const startY = e.y;
    world.spawnParticles(startX, startY, cfg.sigilColor, 16, 210);
    if (attack === 'oracle_explosive_blink') {
      spawnBossMortarCapped(world, startX, startY, 76, 0.72, cfg.accentColor);
      spawnBossMortarCapped(world, (startX + e.blinkTargetX) * 0.5, (startY + e.blinkTargetY) * 0.5, 66, 0.88, cfg.sigilColor);
    }
    e.x = e.blinkTargetX;
    e.y = e.blinkTargetY;
    e.prevX = e.x;
    e.prevY = e.y;
    world.spawnShockwave(e.x, e.y, 110, cfg.sigilColor, 0.3);
    const toPlayer = Math.atan2(player.y - e.y, player.x - e.x);
    for (let k = 0; k < 4; k++) {
      const a = toPlayer + (k * Math.PI) / 2;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 330, 7, 2.5, cfg.sigilColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'blink' });
    e.attackState = 'recovery';
    e.attackTimer = attack === 'oracle_explosive_blink' ? 0.38 : 0.52;
    return;
  }

  if (attack === 'oracle_cross_burst') {
    const diag = e.bossPatternIndex % 2 === 1 ? Math.PI * 0.25 : 0;
    for (let arm = 0; arm < 4; arm++) {
      const a = diag + (arm * Math.PI) / 2;
      for (let tier = 0; tier < 3; tier++) {
        spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 240 + tier * 75, 6.5, 2.7, tier === 2 ? cfg.sigilColor : cfg.accentColor);
      }
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'cross' });
    e.attackState = 'recovery';
    e.attackTimer = 0.54;
    return;
  }

  if (attack === 'oracle_sigil_beams') {
    const diagonal = world.rngs.ai.chance(0.5);
    const base = diagonal ? Math.PI * 0.25 : 0;
    const sweep = (world.rngs.ai.chance(0.5) ? 1 : -1) * 0.22;
    const len = 820;
    for (let i = 0; i < 2; i++) {
      const a = base + i * Math.PI * 0.5;
      spawnBossBeam(world, {
        x1: e.x - Math.cos(a) * len,
        y1: e.y - Math.sin(a) * len,
        x2: e.x + Math.cos(a) * len,
        y2: e.y + Math.sin(a) * len,
        width: 26,
        timer: 1.04,
        damage: e.isHeavyTelegraph ? 2 : 1,
        isHeavyTelegraph: e.isHeavyTelegraph,
        color: cfg.sigilColor,
        sweepRate: sweep,
        originX: e.x,
        originY: e.y,
        label: 'Haz Sigilista del Oráculo',
      });
    }
    world.spawnShockwave(e.x, e.y, 125, cfg.sigilColor, 0.34);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'sigil_beam' });
    e.attackState = 'recovery';
    e.attackTimer = 0.65;
    return;
  }

  if (attack === 'oracle_mortar_ring') {
    const count = 5;
    const base = world.rngs.ai.range(0, Math.PI * 2);
    for (let i = 0; i < count; i++) {
      const a = base + (i * Math.PI * 2) / count;
      spawnBossMortarCapped(world, player.x + Math.cos(a) * 140, player.y + Math.sin(a) * 140, 60, 1.15, cfg.accentColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'mortar_ring' });
    e.attackState = 'recovery';
    e.attackTimer = 0.55;
    return;
  }

  if (attack === 'oracle_rotating_cross') {
    e.attackState = 'active';
    e.attackTimer = 0.72;
    e.bossSubStep = 2;
    fireOracleCrossWave(world, e, cfg, 0);
    const len = 760;
    for (let i = 0; i < 2; i++) {
      const a = Math.PI * 0.25 + i * Math.PI * 0.5;
      spawnBossBeam(world, { x1: e.x - Math.cos(a) * len, y1: e.y - Math.sin(a) * len, x2: e.x + Math.cos(a) * len, y2: e.y + Math.sin(a) * len, width: 22, timer: 1.04, damage: e.isHeavyTelegraph ? 2 : 1, isHeavyTelegraph: e.isHeavyTelegraph, color: cfg.sigilColor, label: 'Cruz Sigilista' });
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'cross' });
    return;
  }

  // --- BIOME 3: NECROTIC HIVE ---
  if (attack === 'hive_spore_arc') {
    for (let k = -2; k <= 2; k++) {
      const a = e.telegraphAngle + k * 0.22;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 280, 7.5, 2.5, cfg.accentColor);
    }
    for (const dist of [135, 240]) {
      const jitter = world.rngs.ai.range(-0.35, 0.35);
      spawnBossPoisonPool(world, e.x + Math.cos(e.telegraphAngle + jitter) * dist, e.y + Math.sin(e.telegraphAngle + jitter) * dist, 64, 3.4);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'spores' });
    e.attackState = 'recovery';
    e.attackTimer = 0.52;
    return;
  }

  if (attack === 'hive_summon_swarm' || attack === 'hive_volatile_nodes') {
    const isVolatile = attack === 'hive_volatile_nodes';
    const spawnedA = spawnBossAddCapped(world, 'swarmer', e.x - 105, e.y + 18, isVolatile ? 0.6 : 0.68, isVolatile ? 'voltaic' : undefined);
    const spawnedB = spawnBossAddCapped(world, isVolatile ? 'zigzag' : 'swarmer', e.x + 105, e.y + 18, isVolatile ? 0.55 : 0.68, isVolatile ? 'voltaic' : undefined);
    if (!spawnedA && !spawnedB) {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI * 2) / 8;
        spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 275, 7, 2.4, cfg.accentColor);
      }
    }
    world.spawnShockwave(e.x, e.y, 130, cfg.accentColor, 0.36);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'summon' });
    e.attackState = 'recovery';
    e.attackTimer = 0.6;
    return;
  }

  if (attack === 'hive_toxic_rain') {
    for (let s = 0; s < 4; s++) {
      const rx = player.x + world.rngs.ai.range(-170, 170);
      const ry = player.y + world.rngs.ai.range(-150, 150);
      spawnBossMortarCapped(world, rx, ry, 64, 1.04 + s * 0.14, cfg.accentColor, 'poison', s === 0 && e.isHeavyTelegraph);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'toxic_rain' });
    e.attackState = 'recovery';
    e.attackTimer = 0.58;
    return;
  }

  if (attack === 'hive_toxic_spiral') {
    e.attackState = 'active';
    e.attackTimer = 0.68;
    e.bossSubStep = 2;
    fireHiveSpiralWave(world, e, cfg, 0);
    world.spawnShockwave(e.x, e.y, 135, cfg.accentColor, 0.34);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'spiral' });
    return;
  }

  if (attack === 'hive_splitting_spores') {
    // Fires 4 splitting triads (lead core + 2 angled daughter spores) + 2 toxic mortars
    for (let k = 0; k < 4; k++) {
      const base = e.telegraphAngle + (k - 1.5) * 0.36;
      spawnBossOrb(world, e.x + Math.cos(base) * (e.radius + 8), e.y + Math.sin(base) * (e.radius + 8), base, 330, 8, 2.3, cfg.accentColor);
      spawnBossOrb(world, e.x + Math.cos(base - 0.14) * (e.radius + 6), e.y + Math.sin(base - 0.14) * (e.radius + 6), base - 0.14, 245, 5.5, 2.5, cfg.sigilColor);
      spawnBossOrb(world, e.x + Math.cos(base + 0.14) * (e.radius + 6), e.y + Math.sin(base + 0.14) * (e.radius + 6), base + 0.14, 245, 5.5, 2.5, cfg.sigilColor);
    }
    spawnBossMortarCapped(world, player.x + world.rngs.ai.range(-90, 90), player.y + world.rngs.ai.range(-90, 90), 62, 1.05, cfg.accentColor, 'poison');
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'spores' });
    e.attackState = 'recovery';
    e.attackTimer = 0.5;
    return;
  }

  // Extra 6 high-difficulty bosses delegated cleanly
  if (releaseExtraBossPattern(world, e, player, cfg, attack, chillMult)) return;

  // Biomes 4 & 5 delegated cleanly
  releaseJudgeOrArchitectPattern(world, e, player, cfg, attack);
}

export function updateBossPatternActive(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
  dt: number,
): void {
  const attack = pickCurrentBossAttack(cfg, e);
  e.attackTimer -= dt;
  if (updateExtraBossPatternActive(world, e, cfg, attack)) return;

  if (attack === 'warden_charge' || attack === 'warden_double_charge' || attack === 'warden_frenzy_charge') {
    if (world.rngs.vfx.chance(0.7)) {
      world.spawnParticles(e.x, e.y, cfg.sigilColor, 2, 120, [3, 5.5]);
    }
    if (e.attackTimer <= 0) {
      const ringCount = attack === 'warden_charge' ? 6 : 8;
      for (let k = 0; k < ringCount; k++) {
        const a = (k * Math.PI * 2) / ringCount;
        spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 6), e.y + Math.sin(a) * (e.radius + 6), a, 290, 7, 2.3, cfg.accentColor);
      }
      world.spawnShockwave(e.x, e.y, 138, cfg.sigilColor, 0.35);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'slam' });
      if (attack === 'warden_double_charge' && e.bossSubStep > 0) {
        e.bossSubStep = 0;
        e.vx *= 0.2;
        e.vy *= 0.2;
        e.attackState = 'windup';
        e.bossTelegraphKind = 'charge';
        e.telegraphDuration = 0.34;
        e.attackTimer = 0.34;
        e.telegraphAngle = Math.atan2(player.y - e.y, player.x - e.x);
      } else {
        e.attackState = 'recovery';
        e.attackTimer = attack === 'warden_frenzy_charge' ? 0.42 : 0.58;
      }
    }
    return;
  }

  e.vx *= 0.86;
  e.vy *= 0.86;

  if (attack === 'warden_seismic_leap') {
    if (e.bossSubStep === 2 && e.attackTimer <= 0.44) {
      e.bossSubStep = 1;
      fireSeismicWave(world, e, cfg, 1);
    } else if (e.bossSubStep === 1 && e.attackTimer <= 0.22) {
      e.bossSubStep = 0;
      fireSeismicWave(world, e, cfg, 2);
    }
    if (e.attackTimer <= 0) {
      e.attackState = 'recovery';
      e.attackTimer = 0.56;
    }
    return;
  }

  if (attack === 'warden_spin_ring') {
    if (e.bossSubStep === 1 && e.attackTimer <= 0.24) {
      e.bossSubStep = 0;
      const base = -world.roomElapsedTime * 1.4 + Math.PI / 10;
      for (let k = 0; k < 10; k++) {
        const a = base + (k * Math.PI * 2) / 10;
        spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 275, 7, 2.7, cfg.sigilColor);
      }
    }
    if (e.attackTimer <= 0) {
      e.attackState = 'recovery';
      e.attackTimer = 0.5;
    }
    return;
  }

  if (attack === 'oracle_rotating_cross') {
    if (e.bossSubStep === 2 && e.attackTimer <= 0.48) {
      e.bossSubStep = 1;
      fireOracleCrossWave(world, e, cfg, 1);
    } else if (e.bossSubStep === 1 && e.attackTimer <= 0.24) {
      e.bossSubStep = 0;
      fireOracleCrossWave(world, e, cfg, 2);
    }
    if (e.attackTimer <= 0) {
      e.attackState = 'recovery';
      e.attackTimer = 0.52;
    }
    return;
  }

  if (attack === 'hive_toxic_spiral') {
    if (e.bossSubStep === 2 && e.attackTimer <= 0.44) {
      e.bossSubStep = 1;
      fireHiveSpiralWave(world, e, cfg, 1);
    } else if (e.bossSubStep === 1 && e.attackTimer <= 0.22) {
      e.bossSubStep = 0;
      fireHiveSpiralWave(world, e, cfg, 2);
    }
    if (e.attackTimer <= 0) {
      e.attackState = 'recovery';
      e.attackTimer = 0.5;
    }
    return;
  }

  if (attack === 'architect_ordered_spiral' || attack === 'architect_finale_spiral') {
    if (e.bossSubStep === 1 && e.attackTimer <= 0.26) {
      e.bossSubStep = 0;
      fireArchitectSpiralWave(world, e, cfg, attack === 'architect_finale_spiral' ? 12 : 10, -world.roomElapsedTime * 1.15 + 0.28, 285);
    }
    if (e.attackTimer <= 0) {
      e.attackState = 'recovery';
      e.attackTimer = attack === 'architect_finale_spiral' ? 0.34 : 0.52;
    }
    return;
  }

  if (e.attackTimer <= 0) {
    e.attackState = 'recovery';
    e.attackTimer = 0.5;
  }
}

function fireSeismicWave(world: World, e: EnemyEntity, cfg: BossArchetypeConfig, step: number): void {
  const count = 8 + step * 2;
  const speed = 240 + step * 55;
  const ringRadius = 115 + step * 52;
  const offset = step * 0.22;
  for (let k = 0; k < count; k++) {
    const a = offset + (k * Math.PI * 2) / count;
    spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, speed, 7, 2.5, step === 2 ? cfg.sigilColor : cfg.accentColor);
  }
  world.spawnShockwave(e.x, e.y, ringRadius, step === 2 ? cfg.sigilColor : cfg.accentColor, 0.36);
}

function fireOracleCrossWave(world: World, e: EnemyEntity, cfg: BossArchetypeConfig, step: number): void {
  const offset = step * 0.26;
  for (let arm = 0; arm < 8; arm++) {
    const a = offset + (arm * Math.PI) / 4;
    spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 285, 6.5, 2.6, arm % 2 === 0 ? cfg.sigilColor : cfg.accentColor);
  }
}

function fireHiveSpiralWave(world: World, e: EnemyEntity, cfg: BossArchetypeConfig, step: number): void {
  const offset = step * 0.32 + world.roomElapsedTime * 0.9;
  for (let k = 0; k < 10; k++) {
    const a = offset + (k * Math.PI * 2) / 10;
    spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 265 + step * 20, 7, 2.6, step % 2 === 0 ? cfg.accentColor : cfg.sigilColor);
  }
}
