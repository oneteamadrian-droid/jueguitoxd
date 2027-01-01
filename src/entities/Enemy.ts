import { getCoopScaling } from '../core/config';
import {
  computeBossEnemyHpScale,
  computeRegularEnemyHpScale,
  INTRA_STAGE_MAX_ROOM_STEPS,
} from '../core/difficultyCurve';
import { describeRoomProgress } from '../core/room/roomConnectivity';
import type { BossArchetypeId, EliteAffixId, EnemyArchetype, EnemyEntity, RuleEliteAffixId, Vec2 } from '../core/types';
import { BOSS_BALANCE } from '../data/balance';
import { getBossConfig } from '../data/bosses';
import { ENCOUNTER_CONSTANTS } from '../data/encounters';
import { EXPEDITION_STAGES_PER_ACT } from '../data/expeditionStages';
import { NEW_ENEMY_ARCHETYPE_MAP } from '../data/enemyArchetypesNew';
import { isResonanteArchetype } from '../data/resonanteEntities';
import type { SeededRng } from '../engine/SeededRng';
import { normalizeLegacyEnemyOnCreate } from '../systems/enemyAI/legacyRosterOverhaul';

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
  aegis_lancer: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.aegis_lancer.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.aegis_lancer.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.aegis_lancer.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.aegis_lancer.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.aegis_lancer.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.aegis_lancer.accentColor,
  },
  rift_siphon: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.rift_siphon.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.rift_siphon.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.rift_siphon.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.rift_siphon.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.rift_siphon.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.rift_siphon.accentColor,
  },
  cinder_mortar: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.cinder_mortar.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.cinder_mortar.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.cinder_mortar.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.cinder_mortar.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.cinder_mortar.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.cinder_mortar.accentColor,
  },
  phase_stalker: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.phase_stalker.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.phase_stalker.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.phase_stalker.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.phase_stalker.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.phase_stalker.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.phase_stalker.accentColor,
  },
  null_sentinel: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.null_sentinel.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.null_sentinel.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.null_sentinel.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.null_sentinel.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.null_sentinel.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.null_sentinel.accentColor,
  },
  volatile_husk: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.volatile_husk.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.volatile_husk.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.volatile_husk.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.volatile_husk.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.volatile_husk.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.volatile_husk.accentColor,
  },
  arc_weaver: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.arc_weaver.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.arc_weaver.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.arc_weaver.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.arc_weaver.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.arc_weaver.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.arc_weaver.accentColor,
  },
  chrono_bulwark: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.chrono_bulwark.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.chrono_bulwark.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.chrono_bulwark.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.chrono_bulwark.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.chrono_bulwark.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.chrono_bulwark.accentColor,
  },
  resonante_repetidor: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.resonante_repetidor.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.resonante_repetidor.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.resonante_repetidor.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.resonante_repetidor.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.resonante_repetidor.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.resonante_repetidor.accentColor,
  },
  resonante_portavoz: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.resonante_portavoz.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.resonante_portavoz.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.resonante_portavoz.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.resonante_portavoz.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.resonante_portavoz.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.resonante_portavoz.accentColor,
  },
  camillero: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.camillero.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.camillero.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.camillero.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.camillero.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.camillero.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.camillero.accentColor,
  },
  vertido: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.vertido.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.vertido.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.vertido.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.vertido.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.vertido.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.vertido.accentColor,
  },
  zurdo: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.zurdo.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.zurdo.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.zurdo.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.zurdo.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.zurdo.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.zurdo.accentColor,
  },
  quieto: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.quieto.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.quieto.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.quieto.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.quieto.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.quieto.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.quieto.accentColor,
  },
  comensal: {
    radius: NEW_ENEMY_ARCHETYPE_MAP.comensal.radius,
    baseHp: NEW_ENEMY_ARCHETYPE_MAP.comensal.baseHp,
    baseSpeed: NEW_ENEMY_ARCHETYPE_MAP.comensal.baseSpeed,
    scoreValue: NEW_ENEMY_ARCHETYPE_MAP.comensal.scoreValue,
    color: NEW_ENEMY_ARCHETYPE_MAP.comensal.color,
    accentColor: NEW_ENEMY_ARCHETYPE_MAP.comensal.accentColor,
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
  ruleAffixes?: readonly RuleEliteAffixId[];
  /** Disable flat elite/co-op HP sponge inflation (enforced for rule-altering elites & director squads). */
  noHpBloat?: boolean;
  hasShield?: boolean;
  bossArchetype?: BossArchetypeId;
  bossName?: string;
  playerCount?: number;
  stageNumber?: number;
  /** Canonical campaign Act order (1..5+). Replaces raw room-ID depth scaling. */
  actOrder?: number;
  /** Canonical Stage index within the Act (1..5). */
  stageIndex?: number;
  /** Intra-stage room step distance from stage entry (0..3, +8% HP per step capped at +24%). */
  roomStepFromEntry?: number;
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
  const ruleAffixes = !isBoss && options.ruleAffixes?.length ? [...options.ruleAffixes] : undefined;
  const isElite = !isBoss && (Boolean(options.isElite) || Boolean(ruleAffixes));
  const eliteAffix = !isBoss ? options.eliteAffix : undefined;
  const bossCfg = isBoss ? getBossConfig(options.bossArchetype) : null;
  const coop = getCoopScaling(options.playerCount ?? 1);
  const progress = describeRoomProgress(Math.max(1, roomNumber));
  const fallbackStage = Math.max(1, options.stageNumber ?? progress.stageNumber);
  const actOrder = Math.max(
    1,
    options.actOrder ?? (fallbackStage > EXPEDITION_STAGES_PER_ACT ? Math.floor((fallbackStage - 1) / EXPEDITION_STAGES_PER_ACT) + 1 : 1),
  );
  const stageIndex = Math.max(
    1,
    Math.min(
      EXPEDITION_STAGES_PER_ACT,
      options.stageIndex ??
        (fallbackStage > EXPEDITION_STAGES_PER_ACT ? ((fallbackStage - 1) % EXPEDITION_STAGES_PER_ACT) + 1 : fallbackStage),
    ),
  );
  const roomStepFromEntry = Math.max(
    0,
    Math.min(INTRA_STAGE_MAX_ROOM_STEPS, options.roomStepFromEntry ?? Math.max(0, progress.roomInStage - 1)),
  );

  // Hostile Act × Stage × intra-stage room step curve (NEVER scales by raw room ID)
  const normalHpScale = computeRegularEnemyHpScale(actOrder, stageIndex, roomStepFromEntry);
  const bossStageScale = BOSS_BALANCE.stage1HpMult * computeBossEnemyHpScale(actOrder, stageIndex);
  // +22% relentless hunt base movement tempo from Stage 1 Room 1, bounded by readable speed cap
  const speedScale = Math.min(1.64, 1.22 + (actOrder - 1) * 0.065 + (stageIndex - 1) * 0.035 + roomStepFromEntry * 0.015);

  // Rule-altering elites & Encounter Director squads carry ZERO flat "+X% HP" sponge inflation.
  const zeroBloat = Boolean(ruleAffixes || options.noHpBloat);
  const eliteHpMult = isElite && !zeroBloat ? 1.7 : 1;
  const eliteSpeedMult = isElite ? (zeroBloat ? 1.08 : 1.24) : 1;
  const eliteRadiusMult = isElite ? (zeroBloat ? 1.16 : 1.28) : 1;
  const coopHpMult = isBoss ? coop.bossHpMult : zeroBloat ? 1 : coop.eliteHpMult;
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

  const enemy: EnemyEntity = {
    id,
    archetype,
    faction: isResonanteArchetype(archetype) ? 'levantado' : 'marea',
    isElite,
    eliteAffix,
    ruleAffixes,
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
  // The Portavoz is already luring when it appears (`phasedTimer` is its replicated lure flag, see `resonantesAI.ts`)
  if (archetype === 'resonante_portavoz') enemy.verbState = { phasedTimer: 1 };
  normalizeLegacyEnemyOnCreate(enemy, stageIndex, roomStepFromEntry + 1, actOrder, eliteHpMult);
  return enemy;
}
