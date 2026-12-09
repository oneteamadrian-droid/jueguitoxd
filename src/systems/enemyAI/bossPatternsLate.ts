import { ARENA_CONFIG } from '../../core/config';
import { pointInsideObstacles } from '../../core/room/roomGeometry';
import type {
  BossBeamTelegraph,
  EliteAffixId,
  EnemyArchetype,
  EnemyEntity,
  PlayerEntity,
} from '../../core/types';
import type { World } from '../../core/World';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import type { BossArchetypeConfig, BossAttackKind } from '../../data/bosses';
import { ENCOUNTER_CONSTANTS } from '../../data/encounters';
import { FEEL } from '../../data/feel';
import { createEnemy } from '../../entities/Enemy';
import {
  applyBossHeavyWindupIfSignature,
  HEAVY_TELEGRAPH_FLOORS,
  HEAVY_TELEGRAPH_PALETTE,
} from './stageEscalation';

export const MAX_BOSS_BEAMS = 12;
export const MAX_BOSS_MORTARS = 12;
export const MAX_BOSS_STATUS_ZONES = 8;

/** Finalizes boss windup timer, applies Phase 2/3 heavy 2-HP fairness floors, and emits telegraph event. */
export function finalizeBossWindup(world: World, e: EnemyEntity, attack: BossAttackKind): void {
  applyBossHeavyWindupIfSignature(world, e, attack);
  e.attackTimer = e.telegraphDuration;
  world.bus.emit('enemyTelegraph', {
    enemyId: e.id,
    archetype: 'boss',
    x: e.x,
    y: e.y,
    isHeavy: e.isHeavyTelegraph,
  });
}

export function clampArenaPos(
  world: World,
  x: number,
  y: number,
  margin = ARENA_CONFIG.wallThickness + 56,
): { x: number; y: number } {
  const cx = Math.max(margin, Math.min(world.room.width - margin, x));
  const cy = Math.max(margin, Math.min(world.room.height - margin, y));
  const solids = [...world.room.wallBlocks, ...world.room.obstacles];
  if (solids.length > 0 && pointInsideObstacles(cx, cy, 24, solids)) {
    return findSafeArenaPosition(world.room, cx, cy, 28, {
      x: world.room.width * 0.5,
      y: world.room.height * 0.5,
    });
  }
  return { x: cx, y: cy };
}

export function countNonBossLivingAdds(world: World): number {
  let count = 0;
  for (let i = 0; i < world.enemies.length; i++) {
    const en = world.enemies[i];
    if (!en.dying && !en.isBoss) count += 1;
  }
  return count;
}

export function spawnBossOrb(
  world: World,
  x: number,
  y: number,
  angle: number,
  speed: number,
  radius: number,
  maxLife: number,
  color: string,
): void {
  world.spawnProjectile({
    owner: 'enemy',
    kind: 'boss_orb',
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius,
    damage: 1,
    maxLife,
    pierceLeft: 0,
    color,
  });
}

export function spawnBossBeam(
  world: World,
  params: Omit<BossBeamTelegraph, 'id' | 'maxTimer'>,
): void {
  if (world.bossBeams.length >= MAX_BOSS_BEAMS) {
    world.bossBeams.shift();
  }
  const heavy = Boolean(params.isHeavyTelegraph || params.damage >= 2);
  const timer = heavy ? Math.max(HEAVY_TELEGRAPH_FLOORS.aoeImpactSec, params.timer) : params.timer;
  world.bossBeams.push({
    id: world.allocId(),
    ...params,
    timer,
    maxTimer: timer,
    damage: heavy ? 2 : params.damage,
    color: heavy ? HEAVY_TELEGRAPH_PALETTE.crimson : params.color,
    isHeavyTelegraph: heavy,
  });
}

export function spawnBossMortarCapped(
  world: World,
  x: number,
  y: number,
  radius: number,
  duration: number,
  color: string,
  spawnZoneKind?: 'cryo' | 'poison' | 'fire',
  heavy = false,
): void {
  if (world.mortarTelegraphs.length >= MAX_BOSS_MORTARS) return;
  const pt = clampArenaPos(world, x, y, ARENA_CONFIG.wallThickness + 44);
  const finalDur = heavy ? Math.max(HEAVY_TELEGRAPH_FLOORS.aoeImpactSec, duration) : duration;
  world.mortarTelegraphs.push({
    id: world.allocId(),
    x: pt.x,
    y: pt.y,
    radius,
    timer: finalDur,
    maxTimer: finalDur,
    damage: heavy ? 2 : 1,
    color: heavy ? HEAVY_TELEGRAPH_PALETTE.crimson : color,
    spawnZoneKind,
    isHeavyTelegraph: heavy,
  });
}

export function spawnBossPoisonPool(
  world: World,
  x: number,
  y: number,
  radius: number,
  life: number,
): void {
  if (world.statusZones.length >= MAX_BOSS_STATUS_ZONES) {
    world.statusZones.shift();
  }
  const pt = clampArenaPos(world, x, y, ARENA_CONFIG.wallThickness + 42);
  world.statusZones.push({
    id: world.allocId(),
    kind: 'poison',
    x: pt.x,
    y: pt.y,
    radius,
    life,
    maxLife: life,
  });
}

export function spawnBossAddCapped(
  world: World,
  archetype: Exclude<EnemyArchetype, 'boss'>,
  x: number,
  y: number,
  hpMult = 0.65,
  eliteAffix?: EliteAffixId,
): boolean {
  if (
    countNonBossLivingAdds(world) >= ENCOUNTER_CONSTANTS.maxBossAddsAlive ||
    world.livingEnemyCount() >= ENCOUNTER_CONSTANTS.maxRoomEnemiesCap
  ) {
    return false;
  }
  const pt = clampArenaPos(world, x, y, ARENA_CONFIG.wallThickness + 52);
  const add = createEnemy(world.allocId(), archetype, pt, world.room.roomNumber, world.rngs.ai, {
    playerCount: world.playerCount,
    eliteAffix,
  });
  add.maxHp = Math.max(18, Math.round(add.maxHp * hpMult));
  add.hp = add.maxHp;
  add.shield = 0;
  add.maxShield = 0;
  world.enemies.push(add);
  world.spawnParticles(pt.x, pt.y, '#a3e635', 10, 150, [2, 4]);
  return true;
}

export function releaseJudgeOrArchitectPattern(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
  attack: BossAttackKind,
): void {
  const wall = ARENA_CONFIG.wallThickness + 24;
  const w = world.room.width;
  const h = world.room.height;

  // --- BIOME 4: VOLTAIC JUDGE ---
  if (attack === 'judge_shield_pulse') {
    if (e.maxShield > 0) {
      e.shield = Math.min(e.maxShield, e.shield + Math.round(e.maxShield * 0.35));
      e.shieldFlashTimer = 0.25;
    }
    const spokes = 8;
    const base = e.telegraphAngle;
    for (let k = 0; k < spokes; k++) {
      const a = base + (k * Math.PI * 2) / spokes;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 285, 6.5, 2.5, cfg.accentColor);
    }
    world.spawnShockwave(e.x, e.y, 130, cfg.accentColor, 0.34);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'shield_pulse' });
    e.attackState = 'recovery';
    e.attackTimer = 0.48;
    return;
  }

  if (attack === 'judge_sniper_bolts') {
    for (const delta of [-0.09, 0, 0.09]) {
      const a = e.telegraphAngle + delta;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 10), e.y + Math.sin(a) * (e.radius + 10), a, 540, 6.5, 2.1, '#e0f2fe');
    }
    world.spawnBeamFlash(
      e.x,
      e.y,
      e.x + Math.cos(e.telegraphAngle) * 420,
      e.y + Math.sin(e.telegraphAngle) * 420,
      cfg.accentColor,
      4.2,
      0.16,
    );
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'volley' });
    e.attackState = 'recovery';
    e.attackTimer = 0.48;
    return;
  }

  if (attack === 'judge_lightning_grid') {
    const offset = world.rngs.ai.range(-48, 48);
    const yLines = [Math.max(wall + 90, player.y - 120 + offset), Math.min(h - wall - 90, player.y + 120 + offset)];
    const xLines = [Math.max(wall + 110, player.x - 165), Math.min(w - wall - 110, player.x + 165)];
    for (const ly of yLines) {
      spawnBossBeam(world, { x1: wall, y1: ly, x2: w - wall, y2: ly, width: 22, timer: 1.04, damage: e.isHeavyTelegraph ? 2 : 1, isHeavyTelegraph: e.isHeavyTelegraph, color: cfg.accentColor, label: 'Rejilla Voltaica' });
    }
    for (const lx of xLines) {
      spawnBossBeam(world, { x1: lx, y1: wall, x2: lx, y2: h - wall, width: 22, timer: 1.04, damage: e.isHeavyTelegraph ? 2 : 1, isHeavyTelegraph: e.isHeavyTelegraph, color: cfg.sigilColor, label: 'Rejilla Voltaica' });
    }
    world.spawnShockwave(e.x, e.y, 120, cfg.accentColor, 0.3);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'lightning_grid' });
    e.attackState = 'recovery';
    e.attackTimer = 0.65;
    return;
  }

  if (attack === 'judge_delayed_arcs') {
    const target = clampArenaPos(world, player.x, player.y, wall + 40);
    spawnBossMortarCapped(world, target.x, target.y, 68, 0.78, cfg.accentColor);
    spawnBossMortarCapped(world, target.x + player.vx * 0.25, target.y + player.vy * 0.25, 62, 0.96, cfg.sigilColor);
    world.chainArcs.push({ x1: e.x, y1: e.y, x2: target.x, y2: target.y, life: 0.24, maxLife: 0.24, color: cfg.accentColor, width: 3.4 });
    for (const d of [-0.18, 0, 0.18]) {
      const a = e.telegraphAngle + d;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 420, 6.5, 2.2, cfg.accentColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'volley' });
    e.attackState = 'recovery';
    e.attackTimer = 0.46;
    return;
  }

  if (attack === 'judge_triangle_strike') {
    const rot = world.rngs.ai.range(0, Math.PI * 2);
    const rad = 165;
    const pts = [0, 1, 2].map((idx) => {
      const a = rot + (idx * Math.PI * 2) / 3;
      return clampArenaPos(world, player.x + Math.cos(a) * rad, player.y + Math.sin(a) * rad, wall + 30);
    });
    for (let i = 0; i < 3; i++) {
      const pA = pts[i];
      const pB = pts[(i + 1) % 3];
      spawnBossBeam(world, { x1: pA.x, y1: pA.y, x2: pB.x, y2: pB.y, width: 22, timer: 1.04, damage: e.isHeavyTelegraph ? 2 : 1, isHeavyTelegraph: e.isHeavyTelegraph, color: '#22d3ee', label: 'Triángulo Voltaico' });
    }
    world.spawnParticles(e.x, e.y, '#22d3ee', 18, 230);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'triangle_strike' });
    e.attackState = 'recovery';
    e.attackTimer = 0.52;
    return;
  }

  if (attack === 'judge_overcharge_fan') {
    const count = 7;
    const half = (count - 1) * 0.5;
    for (let k = 0; k < count; k++) {
      const a = e.telegraphAngle + (k - half) * 0.16;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 10), e.y + Math.sin(a) * (e.radius + 10), a, 480, 6.5, 2.1, '#22d3ee');
    }
    world.spawnParticles(e.x, e.y, '#22d3ee', 16, 250);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'volley' });
    e.attackState = 'recovery';
    e.attackTimer = 0.38;
    return;
  }

  // --- BIOME 5: ABYSS ARCHITECT ---
  if (attack === 'architect_ordered_spiral') {
    e.attackState = 'active';
    e.attackTimer = 0.52;
    e.bossSubStep = 1;
    fireArchitectSpiralWave(world, e, cfg, 10, world.roomElapsedTime * 1.1, 285);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'spiral' });
    return;
  }

  if (attack === 'architect_perimeter_mortars') {
    const baseAng = e.telegraphAngle + Math.PI * 0.5;
    for (let s = -1.5; s <= 1.5; s += 1) {
      const mx = player.x + Math.cos(baseAng) * s * 105;
      const my = player.y + Math.sin(baseAng) * s * 105;
      spawnBossMortarCapped(world, mx, my, 62, 1.05, cfg.sigilColor);
    }
    for (let k = 0; k < 4; k++) {
      const a = e.telegraphAngle + (k - 1.5) * 0.24;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 350, 7, 2.4, cfg.accentColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'mortar_line' });
    e.attackState = 'recovery';
    e.attackTimer = 0.56;
    return;
  }

  if (attack === 'architect_rotating_collapse') {
    const baseAngle = world.rngs.ai.chance(0.5) ? 0 : Math.PI * 0.25;
    const len = 760;
    for (let i = 0; i < 2; i++) {
      const a = baseAngle + i * Math.PI * 0.5;
      spawnBossBeam(world, {
        x1: e.x - Math.cos(a) * len,
        y1: e.y - Math.sin(a) * len,
        x2: e.x + Math.cos(a) * len,
        y2: e.y + Math.sin(a) * len,
        width: 24,
        timer: 1.05,
        damage: e.isHeavyTelegraph ? 2 : 1,
        isHeavyTelegraph: e.isHeavyTelegraph,
        color: cfg.sigilColor,
        sweepRate: 0.24,
        originX: e.x,
        originY: e.y,
        label: 'Colapso Geométrico',
      });
    }
    for (let m = 0; m < 3; m++) {
      const a = baseAngle + (m * Math.PI * 2) / 3 + world.roomElapsedTime * 0.6;
      spawnBossMortarCapped(world, player.x + Math.cos(a) * 145, player.y + Math.sin(a) * 145, 64, 1.1, cfg.accentColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'collapse' });
    e.attackState = 'recovery';
    e.attackTimer = 0.62;
    return;
  }

  if (attack === 'architect_sigil_sentinels') {
    const s1 = spawnBossAddCapped(world, 'sniper', e.x - 125, e.y, 0.58);
    const s2 = spawnBossAddCapped(world, 'feinter', e.x + 125, e.y, 0.58);
    const spokes = s1 || s2 ? 8 : 12;
    for (let k = 0; k < spokes; k++) {
      const a = (k * Math.PI * 2) / spokes + Math.PI / 8;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 295, 7, 2.6, cfg.accentColor);
    }
    world.spawnShockwave(e.x, e.y, 150, cfg.sigilColor, 0.36);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'summon' });
    e.attackState = 'recovery';
    e.attackTimer = 0.62;
    return;
  }

  // Architect Phase 3 Finale — 3-Measure Sequence + Clear Punish Window
  if (attack === 'architect_finale_spiral') {
    e.attackState = 'active';
    e.attackTimer = 0.56;
    e.bossSubStep = 1;
    fireArchitectSpiralWave(world, e, cfg, 12, world.roomElapsedTime * 1.3, 295);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'spiral' });
    return;
  }

  if (attack === 'architect_finale_triple_impact') {
    for (let s = 0; s < 3; s++) {
      const lead = 0.14 * s;
      spawnBossMortarCapped(world, player.x + player.vx * lead + world.rngs.ai.range(-38, 38), player.y + player.vy * lead + world.rngs.ai.range(-38, 38), 66, 1.04 + s * 0.2, cfg.accentColor, undefined, s === 0 && e.isHeavyTelegraph);
    }
    for (let k = 0; k < 6; k++) {
      const a = e.telegraphAngle + (k - 2.5) * 0.26;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 340, 6.5, 2.3, cfg.sigilColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'slam' });
    e.attackState = 'recovery';
    e.attackTimer = 0.38;
    return;
  }

  // Compás 3: Total Sigil Discharge followed by a clear Punish Window
  const len = 800;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    spawnBossBeam(world, {
      x1: e.x - Math.cos(a) * len,
      y1: e.y - Math.sin(a) * len,
      x2: e.x + Math.cos(a) * len,
      y2: e.y + Math.sin(a) * len,
      width: 22,
      timer: 1.05,
      damage: e.isHeavyTelegraph ? 2 : 1,
      isHeavyTelegraph: e.isHeavyTelegraph,
      color: i % 2 === 0 ? cfg.accentColor : cfg.sigilColor,
      label: 'Descarga de Sigilo Total',
    });
  }
  fireArchitectSpiralWave(world, e, cfg, 10, Math.PI / 10, 260);
  world.spawnShockwave(e.x, e.y, 185, cfg.sigilColor, 0.42);
  world.spawnFloatingText(e.x, e.y - e.radius - 18, 'VENTANA DE CASTIGO', '#fde047', 1.12);
  e.reflexWindowTimer = 1.15;
  e.feintTimestampMs = world.roomElapsedTime * 1000;
  e.squashX = FEEL.squash.enemyFire.x;
  e.squashY = FEEL.squash.enemyFire.y;
  world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'finale' });
  e.attackState = 'recovery';
  e.attackTimer = 1.15;
}

export function fireArchitectSpiralWave(
  world: World,
  e: EnemyEntity,
  cfg: BossArchetypeConfig,
  spokes: number,
  offset: number,
  speed: number,
): void {
  for (let k = 0; k < spokes; k++) {
    // Leave two clean opposite dodge corridors when dense
    if (spokes >= 12 && (k === 0 || k === 6)) continue;
    const a = offset + (k * Math.PI * 2) / spokes;
    spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, speed, 7, 2.8, k % 2 === 0 ? cfg.accentColor : cfg.sigilColor);
  }
}
