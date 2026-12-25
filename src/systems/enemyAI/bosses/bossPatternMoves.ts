import { ARENA_CONFIG } from '../../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import type { BossArchetypeConfig } from '../../../data/bosses';
import { FEEL } from '../../../data/feel';
import {
  clampArenaPos,
  spawnBossBeam,
  spawnBossMortarCapped,
  spawnBossOrb,
} from './bossPatternShared';

export function spawnSweepingSpokes(
  world: World,
  e: EnemyEntity,
  count: number,
  baseAngle: number,
  sweepRate: number,
  color: string,
  label: string,
  width = 24,
  timer = 0.92,
): void {
  const len = 820;
  for (let i = 0; i < count; i++) {
    const a = baseAngle + (i * Math.PI * 2) / count;
    spawnBossBeam(world, {
      x1: e.x,
      y1: e.y,
      x2: e.x + Math.cos(a) * len,
      y2: e.y + Math.sin(a) * len,
      width,
      timer,
      damage: e.isHeavyTelegraph ? 2 : 1,
      isHeavyTelegraph: e.isHeavyTelegraph,
      color,
      sweepRate,
      originX: e.x,
      originY: e.y,
      label,
    });
  }
}

export function setPunishRecovery(world: World, e: EnemyEntity, seconds = 1.05): void {
  e.reflexWindowTimer = seconds;
  e.feintTimestampMs = world.roomElapsedTime * 1000;
  world.spawnFloatingText(e.x, e.y - e.radius - 18, 'VENTANA DE CASTIGO', '#fde047', 'callout', 1.1);
  e.attackState = 'recovery';
  e.attackTimer = seconds;
}

export function setSeismicTargetWindup(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  wallMargin: number,
  duration: number,
): void {
  e.bossTelegraphKind = 'seismic';
  const pt = clampArenaPos(world, player.x, player.y, ARENA_CONFIG.wallThickness + wallMargin);
  e.blinkTargetX = pt.x;
  e.blinkTargetY = pt.y;
  e.telegraphDuration = duration;
}

export function setFlankBlinkWindup(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dist: number,
): void {
  e.bossTelegraphKind = 'blink';
  const flankAngle = Math.atan2(player.y - e.y, player.x - e.x) + Math.PI;
  const pt = clampArenaPos(
    world,
    player.x + Math.cos(flankAngle) * dist,
    player.y + Math.sin(flankAngle) * dist,
    ARENA_CONFIG.wallThickness + 80,
  );
  e.blinkTargetX = pt.x;
  e.blinkTargetY = pt.y;
  e.telegraphDuration = 0.52;
}

export function releaseFlankBlink(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
  zoneKind: 'cryo' | 'fire',
): void {
  const oldX = e.x;
  const oldY = e.y;
  spawnBossMortarCapped(world, oldX, oldY, 72, 0.75, cfg.accentColor, zoneKind);
  e.x = e.blinkTargetX;
  e.y = e.blinkTargetY;
  e.prevX = e.x;
  e.prevY = e.y;
  world.spawnShockwave(e.x, e.y, 125, cfg.sigilColor, 0.34);
  const aim = Math.atan2(player.y - e.y, player.x - e.x);
  for (const d of [-0.3, -0.14, 0.14, 0.3]) {
    spawnBossOrb(
      world,
      e.x + Math.cos(aim + d) * (e.radius + 8),
      e.y + Math.sin(aim + d) * (e.radius + 8),
      aim + d,
      430,
      7,
      2.3,
      cfg.accentColor,
    );
  }
  world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'blink' });
  e.attackState = 'recovery';
  e.attackTimer = 0.44;
}

export function releaseExtraDash(
  world: World,
  e: EnemyEntity,
  chillMult: number,
  duration: number,
  speedMult: number,
): void {
  e.attackState = 'active';
  e.attackTimer = duration;
  e.bossSubStep = 1;
  e.vx = Math.cos(e.telegraphAngle) * e.baseSpeed * speedMult * chillMult;
  e.vy = Math.sin(e.telegraphAngle) * e.baseSpeed * speedMult * chillMult;
  e.squashX = FEEL.squash.enemyLunge.x;
  e.squashY = FEEL.squash.enemyLunge.y;
  e.reflexWindowTimer = 0.55;
  e.feintTimestampMs = world.roomElapsedTime * 1000;
  world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'charge' });
}

export function updateExtraDashActive(
  world: World,
  e: EnemyEntity,
  cfg: BossArchetypeConfig,
  spokes: number,
  dropMortar: boolean,
  mortarZone?: 'fire',
): void {
  if (world.rngs.vfx.chance(0.55)) {
    world.spawnParticles(e.x, e.y, cfg.accentColor, 2, 130, [2.6, 5.0]);
  }
  if (e.attackTimer <= 0) {
    for (let k = 0; k < spokes; k++) {
      const a = (k * Math.PI * 2) / spokes;
      spawnBossOrb(
        world,
        e.x + Math.cos(a) * (e.radius + 6),
        e.y + Math.sin(a) * (e.radius + 6),
        a,
        315,
        7,
        2.3,
        cfg.sigilColor,
      );
    }
    if (dropMortar) {
      spawnBossMortarCapped(world, e.x, e.y, 70, 0.72, cfg.accentColor, mortarZone);
    }
    world.spawnShockwave(e.x, e.y, 145, cfg.accentColor, 0.34);
    e.attackState = 'recovery';
    e.attackTimer = 0.52;
  }
}

export function updateAlternatingSpiralActive(
  world: World,
  e: EnemyEntity,
  cfg: BossArchetypeConfig,
  punishOnEnd = false,
): void {
  e.vx *= 0.86;
  e.vy *= 0.86;
  if (e.bossSubStep > 0 && e.attackTimer <= e.bossSubStep * 0.22) {
    const step = e.bossSubStep;
    e.bossSubStep -= 1;
    const dir = step % 2 === 0 ? 1 : -1;
    for (let k = 0; k < 10; k++) {
      if (k === 0 || k === 5) continue;
      const a = dir * world.roomElapsedTime * 1.15 + (k * Math.PI * 2) / 10 + step * 0.24;
      spawnBossOrb(
        world,
        e.x + Math.cos(a) * (e.radius + 8),
        e.y + Math.sin(a) * (e.radius + 8),
        a,
        290 + step * 25,
        6.5,
        2.6,
        step % 2 === 0 ? cfg.sigilColor : cfg.accentColor,
      );
    }
  }
  if (e.attackTimer <= 0) {
    if (punishOnEnd) {
      setPunishRecovery(world, e, 1.0);
    } else {
      e.attackState = 'recovery';
      e.attackTimer = 0.5;
    }
  }
}
