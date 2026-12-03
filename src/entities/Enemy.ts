import { getCoopScaling } from '../core/config';
import type { EnemyArchetype, EnemyEntity, Vec2 } from '../core/types';
import type { SeededRng } from '../engine/SeededRng';

export interface EnemyArchetypeConfig {
  radius: number;
  baseHp: number;
  baseSpeed: number;
  scoreValue: number;
  color: string;
  accentColor: string;
}

export const ENEMY_CONFIGS: Record<EnemyArchetype, EnemyArchetypeConfig> = {
  feinter: {
    radius: 19,
    baseHp: 56,
    baseSpeed: 235,
    scoreValue: 160,
    color: '#06b6d4',
    accentColor: '#f43f5e',
  },
  swarmer: {
    radius: 14,
    baseHp: 34,
    baseSpeed: 205,
    scoreValue: 110,
    color: '#fb7185',
    accentColor: '#fda4af',
  },
  sniper: {
    radius: 17,
    baseHp: 50,
    baseSpeed: 140,
    scoreValue: 195,
    color: '#f59e0b',
    accentColor: '#fef08a',
  },
  bulwark: {
    radius: 25,
    baseHp: 118,
    baseSpeed: 120,
    scoreValue: 260,
    color: '#a855f7',
    accentColor: '#e9d5ff',
  },
  zigzag: {
    radius: 16,
    baseHp: 46,
    baseSpeed: 280,
    scoreValue: 185,
    color: '#10b981',
    accentColor: '#6ee7b7',
  },
  blinker: {
    radius: 18,
    baseHp: 62,
    baseSpeed: 160,
    scoreValue: 225,
    color: '#ec4899',
    accentColor: '#fbcfe8',
  },
  mortar: {
    radius: 22,
    baseHp: 88,
    baseSpeed: 96,
    scoreValue: 240,
    color: '#f97316',
    accentColor: '#fed7aa',
  },
  boss: {
    radius: 42,
    baseHp: 480,
    baseSpeed: 148,
    scoreValue: 1400,
    color: '#ef4444',
    accentColor: '#fde047',
  },
};

export interface CreateEnemyOptions {
  isElite?: boolean;
  hasShield?: boolean;
  bossName?: string;
  playerCount?: number;
}

export function createEnemy(
  id: number,
  archetype: EnemyArchetype,
  pos: Vec2,
  roomNumber: number,
  rng: SeededRng,
  options: CreateEnemyOptions = {},
): EnemyEntity {
  const cfg = ENEMY_CONFIGS[archetype];
  const isBoss = archetype === 'boss';
  const isElite = !isBoss && Boolean(options.isElite);
  const coop = getCoopScaling(options.playerCount ?? 1);

  const hpScale = 1 + (roomNumber - 1) * 0.17;
  const speedScale = 1 + Math.min(0.45, (roomNumber - 1) * 0.042);

  const eliteHpMult = isElite ? 1.85 : 1;
  const eliteSpeedMult = isElite ? 1.22 : 1;
  const eliteRadiusMult = isElite ? 1.28 : 1;
  const coopHpMult = isBoss ? coop.bossHpMult : coop.enemyHpMult;

  const maxHp = Math.round(cfg.baseHp * hpScale * eliteHpMult * coopHpMult);
  const baseSpeed = cfg.baseSpeed * speedScale * eliteSpeedMult * coop.enemySpeedMult;
  const radius = Math.round(cfg.radius * eliteRadiusMult);

  // Energy shields scale cleanly: Bosses always have an energy shield; random enemies gain shields from room 2+
  const maxShield = isBoss
    ? Math.round(maxHp * 0.32)
    : options.hasShield
      ? Math.round(maxHp * (isElite ? 0.55 : 0.45))
      : 0;

  return {
    id,
    archetype,
    isElite,
    isBoss,
    bossName: options.bossName,
    bossPhase: 1,
    bossPatternIndex: 0,
    bossSummonedAdds: false,
    x: pos.x,
    y: pos.y,
    prevX: pos.x,
    prevY: pos.y,
    vx: 0,
    vy: 0,
    radius,
    baseRadius: radius,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    shieldFlashTimer: 0,
    angle: rng.range(0, Math.PI * 2),
    angVel: rng.range(-3.2, 3.2),
    speed: baseSpeed,
    baseSpeed,
    hitFlashTimer: 0,
    freezeTimer: 0,
    poisonTimer: 0,
    poisonTickAccum: 0,
    maneuverTimer: rng.range(0.45, 1.05),
    evadeCooldown: 0.4,
    feintFlash: 0,
    zigzagSign: rng.chance(0.5) ? 1 : -1,
    blinkTargetX: pos.x,
    blinkTargetY: pos.y,
    reflexWindowTimer: 0,
    feintTimestampMs: 0,
    attackState: 'idle',
    attackTimer: 0,
    attackCooldown: isBoss ? 1.4 : rng.range(1.0, 2.1),
    telegraphAngle: 0,
    telegraphDuration: archetype === 'sniper' ? 0.65 : archetype === 'mortar' ? 0.52 : 0.55,
    hasAttackToken: false,
    dying: false,
    deathTimer: 0,
    maxDeathTimer: isBoss ? 0.85 : 0.3,
    squashX: 1,
    squashY: 1,
    recoilKick: 0,
    trail: [],
  };
}
