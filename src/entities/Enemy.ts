import { getCoopScaling } from '../core/config';
import { describeRoomProgress } from '../core/room/roomConnectivity';
import type { BossArchetypeId, EliteAffixId, EnemyArchetype, EnemyEntity, Vec2 } from '../core/types';
import { BOSS_BALANCE, getBossHpStageMultiplier, getStageEnemyHpMultiplier } from '../data/balance';
import { getBossConfig } from '../data/bosses';
import { ENCOUNTER_CONSTANTS } from '../data/encounters';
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
    baseHp: 136,
    baseSpeed: 248,
    scoreValue: 160,
    color: '#06b6d4',
    accentColor: '#f43f5e',
  },
  swarmer: {
    radius: 14,
    baseHp: 92,
    baseSpeed: 224,
    scoreValue: 110,
    color: '#fb7185',
    accentColor: '#fda4af',
  },
  sniper: {
    radius: 17,
    baseHp: 126,
    baseSpeed: 152,
    scoreValue: 195,
    color: '#f59e0b',
    accentColor: '#fef08a',
  },
  bulwark: {
    radius: 25,
    baseHp: 288,
    baseSpeed: 130,
    scoreValue: 260,
    color: '#a855f7',
    accentColor: '#e9d5ff',
  },
  zigzag: {
    radius: 16,
    baseHp: 116,
    baseSpeed: 294,
    scoreValue: 185,
    color: '#10b981',
    accentColor: '#6ee7b7',
  },
  blinker: {
    radius: 18,
    baseHp: 152,
    baseSpeed: 174,
    scoreValue: 225,
    color: '#ec4899',
    accentColor: '#fbcfe8',
  },
  mortar: {
    radius: 22,
    baseHp: 216,
    baseSpeed: 106,
    scoreValue: 240,
    color: '#f97316',
    accentColor: '#fed7aa',
  },
  censor: {
    radius: 20,
    baseHp: 188,
    baseSpeed: 142,
    scoreValue: 235,
    color: '#c9973e',
    accentColor: '#ef4444',
  },
  lancer: {
    radius: 19,
    baseHp: 170,
    baseSpeed: 228,
    scoreValue: 220,
    color: '#e11d48',
    accentColor: '#fde047',
  },
  aegis_warden: {
    radius: 23,
    baseHp: 256,
    baseSpeed: 136,
    scoreValue: 255,
    color: '#0ea5e9',
    accentColor: '#fde047',
  },
  rift_weaver: {
    radius: 18,
    baseHp: 156,
    baseSpeed: 160,
    scoreValue: 245,
    color: '#9333ea',
    accentColor: '#f43f5e',
  },
  harrier: {
    radius: 16,
    baseHp: 130,
    baseSpeed: 282,
    scoreValue: 230,
    color: '#f43f5e',
    accentColor: '#fbbf24',
  },
  boss: {
    radius: 42,
    baseHp: 480,
    baseSpeed: 152,
    scoreValue: 1600,
    color: '#ef4444',
    accentColor: '#fde047',
  },
};

export interface CreateEnemyOptions {
  isElite?: boolean;
  eliteAffix?: EliteAffixId;
  hasShield?: boolean;
  bossArchetype?: BossArchetypeId;
  bossName?: string;
  playerCount?: number;
  stageNumber?: number;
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
  const eliteAffix = !isBoss ? options.eliteAffix : undefined;
  const bossCfg = isBoss ? getBossConfig(options.bossArchetype) : null;
  const coop = getCoopScaling(options.playerCount ?? 1);
  const progress = describeRoomProgress(Math.max(1, roomNumber));
  const stageNumber = options.stageNumber ?? progress.stageNumber;

  const normalHpScale = getStageEnemyHpMultiplier(stageNumber, progress.roomInStage) * (1 + (roomNumber - 1) * 0.025);
  const bossStageScale =
    getBossHpStageMultiplier(stageNumber) * (1 + (stageNumber - 1) * BOSS_BALANCE.bossExtraStageFactor);
  // +22% relentless hunt base movement tempo from Stage 1 Room 1, bounded by readable speed cap
  const speedScale = Math.min(1.64, 1.22 + (stageNumber - 1) * 0.055 + (roomNumber - 1) * 0.018);

  const eliteHpMult = isElite ? 1.7 : 1;
  const eliteSpeedMult = isElite ? 1.24 : 1;
  const eliteRadiusMult = isElite ? 1.28 : 1;
  const coopHpMult = isBoss ? coop.bossHpMult : coop.enemyHpMult;
  const bossHpMult = bossCfg ? bossCfg.baseHpMult : 1;
  const rawSpeed = bossCfg ? bossCfg.baseSpeed : cfg.baseSpeed;

  const maxHp = Math.round(
    cfg.baseHp * bossHpMult * (isBoss ? bossStageScale : normalHpScale) * eliteHpMult * coopHpMult,
  );
  const baseSpeed = rawSpeed * speedScale * eliteSpeedMult * coop.enemySpeedMult;
  const radius = Math.round(cfg.radius * eliteRadiusMult);

  let maxShield = isBoss
    ? Math.round(maxHp * (bossCfg ? bossCfg.shieldMult : 0.32))
    : options.hasShield
      ? Math.round(maxHp * (isElite ? 0.55 : 0.45))
      : 0;
  if (eliteAffix === 'bastion') {
    maxShield = Math.max(maxShield, Math.round(maxHp * ENCOUNTER_CONSTANTS.bastionShieldHpRatio));
  }

  return {
    id,
    archetype,
    isElite,
    eliteAffix,
    eliteTriggered: false,
    eliteRegenTimer: 0,
    isBoss,
    bossArchetype: bossCfg?.id,
    bossName: options.bossName ?? bossCfg?.name,
    bossPhase: 1,
    phaseTransitionTimer: 0,
    bossPatternIndex: 0,
    bossSubStep: 0,
    bossSummonedAdds: false,
    bossRecentDamage: 0,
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
    stingerStacks: 0,
    stingerTimer: 0,
    maneuverTimer: rng.range(0.45, 1.05),
    evadeCooldown: 0.4,
    feintFlash: 0,
    zigzagSign: rng.chance(0.5) ? 1 : -1,
    blinkTargetX: pos.x,
    blinkTargetY: pos.y,
    reflexWindowTimer: 0,
    feintTimestampMs: 0,
    damageAmount: 1,
    isHeavyTelegraph: false,
    attackState: 'idle',
    attackTimer: 0,
    attackCooldown: isBoss ? 0.95 : rng.range(0.42, 1.05),
    telegraphAngle: 0,
    telegraphDuration:
      archetype === 'sniper'
        ? 0.52
        : archetype === 'mortar'
          ? 0.42
          : archetype === 'lancer'
            ? 0.44
            : archetype === 'aegis_warden'
              ? 0.64
              : archetype === 'rift_weaver'
                ? 0.46
                : 0.44,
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
