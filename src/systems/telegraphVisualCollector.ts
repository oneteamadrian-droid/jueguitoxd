/**
 * Structured Enemy Encounter Clarity Visual State Collector (Canvas2D & PixiJS parity):
 * Collects active T1/T2/T3 telegraphs, directional & orbiting shields, T3 channel progress,
 * Rift Siphon / elite tethers, and rule-altering elite affix badges/auras.
 * Pure headless TypeScript (zero DOM, zero RNG mutations).
 */
import type {
  EnemyEntity,
  PrismaticReflectionPreview,
  RuleEliteAffixId,
  TelegraphShape,
  TelegraphTier,
} from '../core/types';
import type { World } from '../core/World';
import { RULE_ELITE_AFFIX_MAP, RULE_ELITE_AFFIX_PARAMS } from '../data/eliteAffixes';
import { NEW_ARCHETYPE_PARAMS } from '../data/enemyArchetypesNew';
import { RESONANTE_PARAMS } from '../data/resonanteEntities';
import {
  BODY_MARK_MARGIN_PX,
  BOSS_LANE_TELEGRAPHS,
  BOSS_SEISMIC_RADIUS_PX,
  classifyEnemyAttackTelegraphTier,
  isDomeBreakerThreat,
  LEGACY_ATTACK_TELEGRAPH_MAP,
  TELEGRAPH_TIERS,
} from '../data/telegraphRules';
import { PLAYER_THREAT_HEX } from '../data/visualPalette';
import { getMachineDanger } from './roomMachines';
import { ACTIVE_AFFIX_CONSTANTS, isOverchargeFrontalShieldActive } from './enemyAI/eliteActiveAffixes';

/** Structured active telegraph descriptor exposed on IGameRenderer for Canvas2D & PixiJS parity. */
export interface UnifiedTelegraphVisual {
  readonly id: number;
  readonly enemyId: number;
  readonly tier: TelegraphTier;
  readonly shape: TelegraphShape;
  readonly x: number;
  readonly y: number;
  readonly targetX?: number;
  readonly targetY?: number;
  readonly angle: number;
  readonly radius: number;
  readonly width?: number;
  readonly coneHalfAngle?: number;
  readonly remainingSec: number;
  readonly durationSec: number;
  readonly progress: number;
  readonly lockInActive: boolean;
  readonly interruptible: boolean;
  /** Replaces the tier's primary colour (the tier still decides shape, timing and accent). */
  readonly color?: string;
  /** Where someone is about to appear. It does not hurt, so it never wears the threat colour. */
  readonly arrival?: boolean;
  readonly reflectionPreview?: PrismaticReflectionPreview;
}

/** Structured directional / orbiting shield visual state exposed on IGameRenderer. */
export interface EnemyDirectionalShieldVisual {
  readonly enemyId: number;
  readonly kind: 'aegis_lancer' | 'aegis_warden' | 'overcharge_aura' | 'rotating_aegis';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly facingAngle: number;
  readonly coneHalfAngle: number;
  readonly broken: boolean;
  readonly brokenRemainingSec: number;
  readonly orbitingPlateAngles?: readonly number[];
}

/** Structured T3 interruptible channel visual state exposed on IGameRenderer. */
export interface EnemyChannelProgressVisual {
  readonly enemyId: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly remainingSec: number;
  readonly durationSec: number;
  readonly progress: number;
  readonly interruptible: boolean;
}

/** Structured enemy tether / command-aura link visual state exposed on IGameRenderer. */
export interface EnemyTetherLinkVisual {
  readonly sourceId: number;
  readonly targetId: number;
  readonly kind: 'rift_siphon' | 'coordinated_vanguard' | 'elite_tether';
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
}

/** Structured rule-altering elite affix nameplate & aura visual state exposed on IGameRenderer. */
export interface EnemyEliteAffixVisual {
  readonly enemyId: number;
  readonly affixId: RuleEliteAffixId;
  readonly name: string;
  readonly shortTag: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly x: number;
  readonly y: number;
  /** Badge row above the enemy (0 = lowest) so stacked affixes never overlap. */
  readonly stackIndex: number;
  readonly auraRadius?: number;
  readonly pullActive?: boolean;
}

/** Full structured enemy encounter clarity snapshot readable by Canvas2D, PixiJS & tests. */
export interface EnemyEncounterVisualSnapshot {
  readonly telegraphs: readonly UnifiedTelegraphVisual[];
  readonly directionalShields: readonly EnemyDirectionalShieldVisual[];
  readonly channels: readonly EnemyChannelProgressVisual[];
  readonly tethers: readonly EnemyTetherLinkVisual[];
  readonly eliteAffixes: readonly EnemyEliteAffixVisual[];
}

const SHOT_LANE_PX = 10;
const HEAVY_SHOT_LANE_PX = 18;
/** The heavy slam reaches its listed range; the light one falls short of it. */
const AEGIS_WARDEN_LIGHT_SLAM_PX = 112;

type TelegraphFootprint = Pick<UnifiedTelegraphVisual, 'shape' | 'x' | 'y' | 'radius'> &
  Partial<Pick<UnifiedTelegraphVisual, 'targetX' | 'targetY' | 'width' | 'coneHalfAngle'>>;

function laneFrom(e: EnemyEntity, rangePx: number, width: number): TelegraphFootprint {
  return {
    shape: 'line', x: e.x, y: e.y, radius: rangePx, width,
    targetX: e.x + Math.cos(e.telegraphAngle) * rangePx,
    targetY: e.y + Math.sin(e.telegraphAngle) * rangePx,
  };
}

function bossFootprint(e: EnemyEntity): TelegraphFootprint {
  const kind = e.bossTelegraphKind ?? 'ring';
  if (kind === 'blink' || kind === 'seismic') {
    return {
      shape: 'circle', x: e.blinkTargetX, y: e.blinkTargetY,
      radius: kind === 'seismic' ? BOSS_SEISMIC_RADIUS_PX : e.radius + BODY_MARK_MARGIN_PX,
    };
  }
  const lane = BOSS_LANE_TELEGRAPHS[kind];
  if (lane) return laneFrom(e, lane.rangePx, lane.widthPx);
  return { shape: 'circle', x: e.x, y: e.y, radius: e.radius + BODY_MARK_MARGIN_PX };
}

/** The area that a wind-up threatens, or null when the pose or what it spawns already shows it. */
function windupFootprint(e: EnemyEntity, tier: TelegraphTier): TelegraphFootprint | null {
  if (e.isBoss) return bossFootprint(e);
  const desc = LEGACY_ATTACK_TELEGRAPH_MAP[e.archetype];
  const heavy = tier === 'T2';
  if (desc.tell === 'spawned' || (desc.tell === 'body' && !heavy)) return null;
  if (e.archetype === 'blinker') {
    return { shape: 'circle', x: e.blinkTargetX, y: e.blinkTargetY, radius: e.radius + BODY_MARK_MARGIN_PX };
  }
  if (desc.shape === 'line') {
    const width = desc.lane === 'body' ? e.radius * 2 : heavy ? HEAVY_SHOT_LANE_PX : SHOT_LANE_PX;
    return laneFrom(e, desc.defaultRangePx, width);
  }
  const radius = e.archetype === 'aegis_warden' && !heavy ? AEGIS_WARDEN_LIGHT_SLAM_PX : desc.defaultRangePx;
  return {
    shape: desc.shape, x: e.x, y: e.y, radius,
    ...(desc.shape === 'arc' ? { coneHalfAngle: NEW_ARCHETYPE_PARAMS.phaseStalker.slashArcHalfRad } : {}),
    ...(desc.shape === 'cone' ? { coneHalfAngle: 0.48 } : {}),
  };
}

/** Collects the complete structured visual state of enemy telegraphs, shields, channels, tethers & affixes. */
export function collectEnemyEncounterVisualState(world: World): EnemyEncounterVisualSnapshot {
  const telegraphs: UnifiedTelegraphVisual[] = [];
  const directionalShields: EnemyDirectionalShieldVisual[] = [];
  const channels: EnemyChannelProgressVisual[] = [];
  const tethers: EnemyTetherLinkVisual[] = [];
  const eliteAffixes: EnemyEliteAffixVisual[] = [];
  const lead = TELEGRAPH_TIERS.T2.lockInLeadSec;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const vs = e.verbState;

    // 1. Directional & orbiting shields
    if (e.archetype === 'aegis_lancer' && !e.shieldDropped) {
      const brokenRem = Math.max(0, vs?.shieldBrokenTimer ?? 0);
      directionalShields.push({
        enemyId: e.id,
        kind: 'aegis_lancer',
        x: e.x,
        y: e.y,
        radius: e.radius + 10,
        facingAngle: vs?.shieldFacingAngle ?? e.angle,
        coneHalfAngle: NEW_ARCHETYPE_PARAMS.aegisLancer.shieldHalfAngleRad,
        broken: brokenRem > 0,
        brokenRemainingSec: +brokenRem.toFixed(2),
      });
    } else if (e.archetype === 'aegis_warden' && e.attackState === 'idle') {
      directionalShields.push({
        enemyId: e.id,
        kind: 'aegis_warden',
        x: e.x,
        y: e.y,
        radius: e.radius + 9,
        facingAngle: e.angle,
        coneHalfAngle: 0.92,
        broken: false,
        brokenRemainingSec: 0,
      });
    }
    if (isOverchargeFrontalShieldActive(e)) {
      directionalShields.push({
        enemyId: e.id,
        kind: 'overcharge_aura',
        x: e.x,
        y: e.y,
        radius: e.radius + 13,
        facingAngle: e.activeAffixState?.facingAngle ?? e.angle,
        coneHalfAngle: ACTIVE_AFFIX_CONSTANTS.overchargeConeHalfRad,
        broken: false,
        brokenRemainingSec: 0,
      });
    }
    if (e.ruleAffixes?.includes('rotating_aegis')) {
      const baseAngle = vs?.aegisOrbitAngle ?? 0;
      directionalShields.push({
        enemyId: e.id,
        kind: 'rotating_aegis',
        x: e.x,
        y: e.y,
        radius: e.radius + RULE_ELITE_AFFIX_PARAMS.rotatingAegis.orbitExtraRadiusPx,
        facingAngle: baseAngle,
        coneHalfAngle: RULE_ELITE_AFFIX_PARAMS.rotatingAegis.plateArcHalfRad,
        broken: false,
        brokenRemainingSec: 0,
        orbitingPlateAngles: [baseAngle, baseAngle + Math.PI],
      });
    }

    // 2. Active T3 channels & standard T1/T2 enemy wind-ups
    const isChanneling = (vs?.channelTimer ?? 0) > 0 || (e.attackState === 'windup' && e.telegraphTier === 'T3' && e.attackTimer > 0);
    if (isChanneling) {
      const rem = Math.max(0, vs?.channelTimer ?? e.attackTimer);
      const dur = Math.max(0.01, vs?.channelDuration ?? e.telegraphDuration);
      const progress = Math.max(0, Math.min(1, 1 - rem / dur));
      channels.push({
        enemyId: e.id, x: e.x, y: e.y, radius: e.radius + 26,
        remainingSec: +rem.toFixed(2), durationSec: +dur.toFixed(2),
        progress: +progress.toFixed(3), interruptible: true,
      });
      // The Repetidor's channel ends in a blast, so its mark is that blast; every other channel only asks to be cut.
      const blasts = e.archetype === 'resonante_repetidor';
      telegraphs.push({
        id: e.id * 10 + 3, enemyId: e.id, tier: 'T3', shape: blasts ? 'circle' : 'ring',
        x: e.x, y: e.y, angle: e.angle, radius: blasts ? RESONANTE_PARAMS.repetidor.blastRadiusPx : e.radius + 26,
        remainingSec: +rem.toFixed(2), durationSec: +dur.toFixed(2),
        progress: +progress.toFixed(3), lockInActive: false, interruptible: true,
        ...(blasts ? { color: PLAYER_THREAT_HEX } : {}),
      });
    } else if (e.attackState === 'windup' && e.attackTimer > 0 && !((vs?.primedBlastTimer ?? 0) > 0)) {
      const tier = classifyEnemyAttackTelegraphTier(e.archetype, {
        explicitTier: e.telegraphTier, isHeavy: e.isHeavyTelegraph, damageAmount: e.damageAmount,
      });
      const footprint = windupFootprint(e, tier);
      const dur = Math.max(0.01, e.telegraphDuration);
      const progress = Math.max(0, Math.min(1, 1 - e.attackTimer / dur));
      if (footprint) telegraphs.push({
        ...footprint,
        id: e.id * 10 + 1, enemyId: e.id, tier, angle: e.telegraphAngle,
        remainingSec: +e.attackTimer.toFixed(2), durationSec: +dur.toFixed(2),
        progress: +progress.toFixed(3), lockInActive: tier === 'T2' && e.attackTimer <= lead,
        interruptible: tier === 'T3', reflectionPreview: vs?.reflectionPreview,
        ...(e.archetype === 'resonante_portavoz' ? { color: PLAYER_THREAT_HEX } : {}),
      });
    }

    // 3. Primed Volatile Husk blast, Gravity Anchor slash, Thermal Seal vent
    if (vs?.primedBlastTimer && vs.primedBlastTimer > 0) {
      const dur = Math.max(0.01, vs.primedBlastMax ?? NEW_ARCHETYPE_PARAMS.volatileHusk.blastWindupSec);
      telegraphs.push({
        id: e.id * 10 + 4, enemyId: e.id, tier: 'T2', shape: 'circle',
        x: e.x, y: e.y, angle: 0, radius: NEW_ARCHETYPE_PARAMS.volatileHusk.blastRadiusPx,
        remainingSec: +vs.primedBlastTimer.toFixed(2), durationSec: +dur.toFixed(2),
        progress: +Math.max(0, Math.min(1, 1 - vs.primedBlastTimer / dur)).toFixed(3),
        lockInActive: vs.primedBlastTimer <= lead, interruptible: false,
      });
    }
    if (vs?.gravitySlashTimer && vs.gravitySlashTimer > 0) {
      const dur = RULE_ELITE_AFFIX_PARAMS.gravityAnchor.slashWindupSec;
      telegraphs.push({
        id: e.id * 10 + 5, enemyId: e.id, tier: 'T2', shape: 'circle',
        x: e.x, y: e.y, angle: 0, radius: RULE_ELITE_AFFIX_PARAMS.gravityAnchor.slashRadiusPx,
        remainingSec: +vs.gravitySlashTimer.toFixed(2), durationSec: dur,
        progress: +Math.max(0, Math.min(1, 1 - vs.gravitySlashTimer / dur)).toFixed(3),
        lockInActive: vs.gravitySlashTimer <= lead, interruptible: false,
      });
    }
    if (vs?.thermalVentWindup && vs.thermalVentWindup > 0) {
      const dur = RULE_ELITE_AFFIX_PARAMS.thermalSeal.ventWindupSec;
      telegraphs.push({
        id: e.id * 10 + 6, enemyId: e.id, tier: 'T1', shape: 'circle',
        x: e.x, y: e.y, angle: 0, radius: RULE_ELITE_AFFIX_PARAMS.thermalSeal.ventRadiusPx,
        remainingSec: +vs.thermalVentWindup.toFixed(2), durationSec: dur,
        progress: +Math.max(0, Math.min(1, 1 - vs.thermalVentWindup / dur)).toFixed(3),
        lockInActive: false, interruptible: false,
      });
    }

    const blink = e.activeAffix === 'hunter' ? e.activeAffixState : undefined;
    if (blink && blink.activeWindow > 0 && blink.blinkTargetX !== undefined && blink.blinkTargetY !== undefined) {
      const dur = ACTIVE_AFFIX_CONSTANTS.hunterWindupSec;
      telegraphs.push({
        id: e.id * 10 + 7, enemyId: e.id, tier: 'T1', shape: 'circle',
        x: blink.blinkTargetX, y: blink.blinkTargetY, angle: 0, radius: e.radius + BODY_MARK_MARGIN_PX,
        remainingSec: +blink.activeWindow.toFixed(2), durationSec: dur,
        progress: +Math.max(0, Math.min(1, 1 - blink.activeWindow / dur)).toFixed(3),
        lockInActive: false, interruptible: false,
      });
    }

    // 4. Tethers (Rift Siphon & legacy elite tether)
    if (vs?.tetherTargetIds && vs.tetherTargetIds.length > 0) {
      for (let k = 0; k < vs.tetherTargetIds.length; k++) {
        const ally = world.enemies.find((cand) => cand.id === vs.tetherTargetIds![k] && !cand.dying);
        if (ally) tethers.push({ sourceId: e.id, targetId: ally.id, kind: 'rift_siphon', x1: e.x, y1: e.y, x2: ally.x, y2: ally.y, color: '#22d3ee' });
      }
    }
    if (e.activeAffix === 'tether' && e.activeAffixState?.linkedIds.length) {
      for (let k = 0; k < e.activeAffixState.linkedIds.length; k++) {
        const ally = world.enemies.find((cand) => cand.id === e.activeAffixState!.linkedIds[k] && !cand.dying);
        if (ally) tethers.push({ sourceId: e.id, targetId: ally.id, kind: 'elite_tether', x1: e.x, y1: e.y, x2: ally.x, y2: ally.y, color: '#fbbf24' });
      }
    }

    // 5. Rule-altering elite affix nameplate & aura state
    const ruleAffixes = e.ruleAffixes ?? [];
    for (let k = 0; k < ruleAffixes.length; k++) {
      const affixId = ruleAffixes[k];
      const def = RULE_ELITE_AFFIX_MAP[affixId];
      const auraRadius =
        affixId === 'coordinated_vanguard'
          ? RULE_ELITE_AFFIX_PARAMS.coordinatedVanguard.auraRadiusPx
          : affixId === 'gravity_anchor' && (vs?.gravityPullTimer ?? 0) > 0
            ? RULE_ELITE_AFFIX_PARAMS.gravityAnchor.pullRadiusPx
            : undefined;
      eliteAffixes.push({
        enemyId: e.id, affixId, name: def.name, shortTag: def.shortTag,
        glyph: def.glyph, accentColor: def.accentColor, x: e.x, y: e.y, stackIndex: k,
        ...(auraRadius !== undefined ? { auraRadius } : {}),
        ...(affixId === 'gravity_anchor' ? { pullActive: (vs?.gravityPullTimer ?? 0) > 0 } : {}),
      });
    }
  }

  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    const tier: TelegraphTier = isDomeBreakerThreat(m.telegraphTier, m.isHeavyTelegraph, m.damage) ? 'T2' : 'T1';
    telegraphs.push({
      id: m.id, enemyId: m.sourceEnemyId ?? -1, tier, shape: 'circle',
      x: m.x, y: m.y, angle: 0, radius: m.radius,
      remainingSec: +Math.max(0, m.timer).toFixed(2), durationSec: +m.maxTimer.toFixed(2),
      progress: +Math.max(0, Math.min(1, 1 - m.timer / Math.max(0.01, m.maxTimer))).toFixed(3),
      lockInActive: tier === 'T2' && m.timer <= lead, interruptible: false,
    });
  }

  const machine = getMachineDanger(world);
  if (machine) telegraphs.push({ id: -7601, enemyId: -1, tier: 'T2', shape: 'circle', angle: 0, interruptible: false, ...machine });

  for (let i = 0; i < world.bossBeams.length; i++) {
    const b = world.bossBeams[i];
    const tier: TelegraphTier = isDomeBreakerThreat(b.telegraphTier, b.isHeavyTelegraph, b.damage) ? 'T2' : 'T1';
    telegraphs.push({
      id: b.id, enemyId: -1, tier, shape: 'line',
      x: b.x1, y: b.y1, targetX: b.x2, targetY: b.y2,
      angle: Math.atan2(b.y2 - b.y1, b.x2 - b.x1), radius: Math.hypot(b.x2 - b.x1, b.y2 - b.y1), width: b.width,
      remainingSec: +Math.max(0, b.timer).toFixed(2), durationSec: +b.maxTimer.toFixed(2),
      progress: +Math.max(0, Math.min(1, 1 - b.timer / Math.max(0.01, b.maxTimer))).toFixed(3),
      lockInActive: tier === 'T2' && b.timer <= lead, interruptible: false,
    });
  }

  const echoes = world.runtime.deathEchoes;
  for (let i = 0; i < echoes.length; i++) {
    const echo = echoes[i];
    if (echo.parried) continue;
    telegraphs.push({
      id: -echo.id, enemyId: -echo.id, tier: 'T2', shape: 'circle',
      x: echo.x, y: echo.y,
      angle: echo.angle, radius: echo.attackRadius,
      remainingSec: +Math.max(0, echo.timer).toFixed(2), durationSec: +echo.maxTimer.toFixed(2),
      progress: +Math.max(0, Math.min(1, 1 - echo.timer / Math.max(0.01, echo.maxTimer))).toFixed(3),
      lockInActive: echo.timer <= lead, interruptible: false,
    });
  }

  const pendingSpawns = world.encounter.pendingWaveTelegraphs ?? [];
  for (let i = 0; i < pendingSpawns.length; i++) {
    const sp = pendingSpawns[i];
    const dur = Math.max(0.01, sp.maxTimer);
    const rem = Math.max(0, sp.timer);
    const tier: TelegraphTier = sp.isElite ? 'T2' : 'T1';
    telegraphs.push({
      id: -10000 - sp.id,
      enemyId: -sp.id,
      tier,
      arrival: true,
      shape: 'circle',
      x: sp.x,
      y: sp.y,
      angle: 0,
      radius: sp.isElite ? 34 : 26,
      remainingSec: +rem.toFixed(2),
      durationSec: +dur.toFixed(2),
      progress: +Math.max(0, Math.min(1, 1 - rem / dur)).toFixed(3),
      lockInActive: rem <= lead,
      interruptible: false,
    });
  }

  return { telegraphs, directionalShields, channels, tethers, eliteAffixes };
}
