/**
 * Picks the picture of an enemy: painted atlas figures across Acts 1–5 (100% of enemy archetypes,
 * all 12 campaign/side bosses, and all 3 arena bosses), keeping the live fallback only for untyped custom entities.
 */
import { MARGA_BOSS_FIGURE, margaBossLookKey, type MargaBossLook } from '../figures/margaBossBody';
import type { BossArchetypeId, EnemyArchetype, EnemyEntity } from '../../core/types';
import { ACTOR_VISUAL_SCALE } from '../../data/actorScale';
import { ARENA_BOSS_MAP, type ArenaBossId } from '../../data/arenaBosses';
import { ECHO_NAME_LIST, type EchoNameId } from '../../data/echoNames';
import { FEEL } from '../../data/feel';
import { isHumanoidArchetype } from '../../data/levantados';
import { FIGURE_HEX, HIT_FLASH_HEX } from '../../data/visualPalette';
import { ENEMY_CONFIGS } from '../../entities/Enemy';
import { isLevantado } from '../../systems/corpseRising';
import { getReducedViolencePreference } from '../../systems/screenClarity';
import { isEnemySurrendered } from '../../systems/mareaMorale';
import { isTruceHeld } from '../../systems/truceState';
import {
  ACT2_FOUNDRY_FIGURES,
  act2EnemyLookKey,
  CRUCIBLE_ARCHITECT_FIGURE,
  crucibleArchitectLookKey,
  isAct2FoundryArchetype,
  SIGIL_ORACLE_FIGURE,
  sigilOracleLookKey,
  type Act2BossLook,
  type Act2EnemyLook,
} from '../figures/act2CastBodies';
import {
  ACT3_CITADEL_FIGURES,
  act3EnemyLookKey,
  AETHER_SOVEREIGN_FIGURE,
  aetherSovereignLookKey,
  GLASS_SOVEREIGN_FIGURE,
  glassSovereignLookKey,
  isAct3CitadelArchetype,
  type Act3BossLook,
  type Act3EnemyLook,
} from '../figures/act3CastBodies';
import {
  ACT4_ASH_FIGURES,
  act4EnemyLookKey,
  CINDER_SERAPH_FIGURE,
  cinderSeraphLookKey,
  isAct4AshArchetype,
  NECROTIC_HIVE_FIGURE,
  necroticHiveLookKey,
  VOLTAIC_JUDGE_FIGURE,
  voltaicJudgeLookKey,
  type Act4BossLook,
  type Act4EnemyLook,
} from '../figures/act4CastBodies';
import {
  ABYSS_ARCHITECT_FIGURE,
  abyssArchitectLookKey,
  MITHRIX_COLOSSUS_FIGURE,
  mithrixColossusLookKey,
  RIFT_WEAVER_BOSS_FIGURE,
  riftWeaverBossLookKey,
  type Act5BossLook,
} from '../figures/act5CastBodies';
import {
  ASHEN_TYRANT_FIGURE,
  ashenTyrantLookKey,
  BLIGHT_MATRIARCH_FIGURE,
  blightMatriarchLookKey,
  BREACH_FOREMAN_FIGURE,
  breachForemanLookKey,
  OBSIDIAN_PENDULUM_FIGURE,
  obsidianPendulumLookKey,
  type SideBossLook,
} from '../figures/sideBossBodies';
import { personLook } from '../figures/allyFigures';
import { ECHO_FIGURES } from '../figures/allyRoster';
import { CENTINELA_FIGURE, centinelaLookKey, type CentinelaLook } from '../figures/centinelaBody';
import { resolveEnemyPose, type PoseState } from '../figures/figurePose';
import { levantadoLookKey, wrapLevantadoFigure, type LevantadoGesture } from '../figures/levantadoOverlay';
import {
  inferMareaRankFromArchetype,
  MAREA_SOLDIER_FIGURES,
  mareaLookKey,
  type MareaSoldierLook,
} from '../figures/mareaSoldiers';
import { LIA_FIGURE, PORTAVOZ, REPETIDOR_NAME, REPETIDOR_NOISE } from '../figures/nameFigures';
import { NOISE_FIGURES, STALKER_FIGURE } from '../figures/noiseRoster';
import { AEGIS_LANCER_BARE } from '../figures/noiseSoldiers';
import { RISEN_REYES_FIGURE } from '../figures/reyesFigure';
import { drawElitePhysicalGear } from '../layers/enemyArticulatedGear';
import { drawAggressiveEnemy } from '../layers/enemySilhouettesLayer';
import { isLureGlitching, isLuring } from '../layers/resonantesLayer';
import type { BodyPlacement } from './actorAtlas';
import { queueLiveActor, type LiveVolume } from './actorFrameQueue';
import { compactActorY, compactAround, FOOT_RATIO } from './compactActor';
import { drawFigure, figureTopPx, type Figure, type FigureDraw } from './figureBodies';

type FigurePlace = Omit<BodyPlacement, 'facing' | 'flash' | 'clock'>;

/** A figure with its look, ready to draw. The closure keeps the type of the look with its figure. */
export interface EnemyFigure {
  readonly id: string;
  readonly lookKey: string;
  readonly height: number;
  readonly radius: number;
  draw(ctx: CanvasRenderingContext2D, rest: Omit<FigureDraw<never>, 'figure' | 'look' | 'lookKey'>): void;
}

function wear<K>(figure: Figure<K>, look: K, lookKey = ''): EnemyFigure {
  return {
    id: figure.id,
    lookKey,
    height: figure.height,
    radius: figure.radius,
    draw: (ctx, rest) => drawFigure(ctx, { ...rest, figure, look, lookKey }),
  };
}

function isCrucibleArchitectBoss(e: EnemyEntity): boolean {
  return (
    e.bossName === ARENA_BOSS_MAP.crucible_architect.name ||
    e.bossName === 'crucible_architect' ||
    String(e.bossArchetype ?? '') === 'crucible_architect'
  );
}

function isAetherSovereignBoss(e: EnemyEntity): boolean {
  return (
    e.bossName === ARENA_BOSS_MAP.aether_sovereign.name ||
    e.bossName === 'aether_sovereign' ||
    String(e.bossArchetype ?? '') === 'aether_sovereign'
  );
}

function isRiftWeaverArenaBoss(e: EnemyEntity): boolean {
  return (
    e.bossName === ARENA_BOSS_MAP.rift_weaver.name ||
    e.bossName === 'rift_weaver' ||
    String(e.bossArchetype ?? '') === 'rift_weaver'
  );
}

const bossPhaseOf = (e: EnemyEntity): 1 | 2 | 3 => (e.bossPhase === 3 ? 3 : e.bossPhase === 2 ? 2 : 1);

function wearBoss<K extends { readonly phase: 1 | 2 | 3 }>(
  figure: Figure<K>,
  keyOf: (look: K) => string,
  e: EnemyEntity,
): EnemyFigure {
  const look = { phase: bossPhaseOf(e) } as K;
  return wear(figure, look, keyOf(look));
}

const BOSS_FIGURES: Record<BossArchetypeId, (e: EnemyEntity) => EnemyFigure> = {
  iron_warden: (e) => wearBoss<CentinelaLook>(CENTINELA_FIGURE, centinelaLookKey, e),
  sigil_oracle: (e) => wearBoss<Act2BossLook>(SIGIL_ORACLE_FIGURE, sigilOracleLookKey, e),
  glass_sovereign: (e) => wearBoss<Act3BossLook>(GLASS_SOVEREIGN_FIGURE, glassSovereignLookKey, e),
  cinder_seraph: (e) => wearBoss<Act4BossLook>(CINDER_SERAPH_FIGURE, cinderSeraphLookKey, e),
  necrotic_hive: (e) => wearBoss<Act4BossLook>(NECROTIC_HIVE_FIGURE, necroticHiveLookKey, e),
  voltaic_judge: (e) => wearBoss<Act4BossLook>(VOLTAIC_JUDGE_FIGURE, voltaicJudgeLookKey, e),
  abyss_architect: (e) => wearBoss<Act5BossLook>(ABYSS_ARCHITECT_FIGURE, abyssArchitectLookKey, e),
  mithrix_colossus: (e) => wearBoss<Act5BossLook>(MITHRIX_COLOSSUS_FIGURE, mithrixColossusLookKey, e),
  obsidian_pendulum: (e) => wearBoss<SideBossLook>(OBSIDIAN_PENDULUM_FIGURE, obsidianPendulumLookKey, e),
  ashen_tyrant: (e) => wearBoss<SideBossLook>(ASHEN_TYRANT_FIGURE, ashenTyrantLookKey, e),
  blight_matriarch: (e) => wearBoss<SideBossLook>(BLIGHT_MATRIARCH_FIGURE, blightMatriarchLookKey, e),
  breach_foreman: (e) => wearBoss<SideBossLook>(BREACH_FOREMAN_FIGURE, breachForemanLookKey, e),
  marga_soler: (e) => wearBoss<MargaBossLook>(MARGA_BOSS_FIGURE, margaBossLookKey, e),
};

function nameFigure(id: EchoNameId): EnemyFigure {
  if (id === 'ilsa' || id === 'teo') return wear(ECHO_FIGURES[id], personLook(id, true));
  return id === 'lia_estevez' ? wear(LIA_FIGURE, null) : wear(REPETIDOR_NAME, { name: id }, id);
}

/** Figure of an enemy, or null while its archetype or boss is painted live. */
export function resolveEnemyFigure(e: EnemyEntity, clock: number): EnemyFigure | null {
  if (e.isBoss) {
    if (isCrucibleArchitectBoss(e)) return wearBoss<Act2BossLook>(CRUCIBLE_ARCHITECT_FIGURE, crucibleArchitectLookKey, e);
    if (isAetherSovereignBoss(e)) return wearBoss<Act3BossLook>(AETHER_SOVEREIGN_FIGURE, aetherSovereignLookKey, e);
    if (isRiftWeaverArenaBoss(e)) return wearBoss<Act5BossLook>(RIFT_WEAVER_BOSS_FIGURE, riftWeaverBossLookKey, e);
    const paintedBoss = e.bossArchetype ? BOSS_FIGURES[e.bossArchetype] : undefined;
    return paintedBoss ? paintedBoss(e) : null;
  }
  const gesture: LevantadoGesture = e.truceHold?.gesture === 'neck' ? 'neck_pulse' : 'none';
  if (e.risenAs === 'reyes') {
    const risenReyes = wrapLevantadoFigure(RISEN_REYES_FIGURE, 'pacto');
    return wear(risenReyes, { base: null, originFaction: 'pacto', gesture }, levantadoLookKey('pacto', 'reyes', gesture));
  }
  if (e.fallenEchoAllyId) return wear(ECHO_FIGURES[e.fallenEchoAllyId], personLook(e.fallenEchoAllyId, true));
  const name = e.echoName?.nameId ?? null;
  if (e.archetype === 'resonante_repetidor') return name ? wear(REPETIDOR_NAME, { name }, name) : wear(REPETIDOR_NOISE, { name });
  if (e.archetype === 'resonante_portavoz') {
    const mode = !isLuring(e) ? 'open' : isLureGlitching(e, clock) ? 'slip' : 'lure';
    return wear(PORTAVOZ, { mode }, mode);
  }
  if (name) return nameFigure(name);

  if (isLevantado(e) || e.faction === 'levantado') {
    const phase = e.infection?.phase ?? 1;
    const covered = phase > 1 && getReducedViolencePreference();
    if (e.mareaRank !== undefined || isHumanoidArchetype(e.archetype)) {
      const rank = e.mareaRank ?? inferMareaRankFromArchetype(e.archetype);
      const baseLook: MareaSoldierLook = { rank, shieldDropped: Boolean(e.shieldDropped) };
      const baseFigure = MAREA_SOLDIER_FIGURES[rank];
      const wrapped = wrapLevantadoFigure(baseFigure, 'marea', phase);
      return wear(
        wrapped,
        { base: baseLook, originFaction: 'marea', gesture, phase, covered },
        levantadoLookKey('marea', mareaLookKey(baseLook), gesture, phase, covered),
      );
    }
    const noiseBase = NOISE_FIGURES[e.archetype];
    if (noiseBase) {
      const wrapped = wrapLevantadoFigure(noiseBase, 'pacto', phase);
      return wear(
        wrapped,
        { base: null, originFaction: 'pacto', gesture, phase, covered },
        levantadoLookKey('pacto', noiseBase.id, gesture, phase, covered),
      );
    }
    return null;
  }

  if (
    e.faction === 'marea' &&
    (e.mareaRank !== undefined || (e.truceHold !== undefined && isHumanoidArchetype(e.archetype)))
  ) {
    const rank = e.mareaRank ?? inferMareaRankFromArchetype(e.archetype);
    const look: MareaSoldierLook = {
      rank,
      shieldDropped: Boolean(e.shieldDropped),
      holdingBreath: rank === 'mudo' && (e.mareaMorale?.mudoSilenceTimer ?? 0) > 0,
      surrendered: isEnemySurrendered(e),
    };
    return wear(MAREA_SOLDIER_FIGURES[rank], look, mareaLookKey(look));
  }

  if (e.archetype === 'phase_stalker') {
    const faded = (e.verbState?.phasedTimer ?? 0) > 0;
    return wear(STALKER_FIGURE, { faded }, faded ? 'faded' : '');
  }
  if (e.archetype === 'aegis_lancer' && e.shieldDropped) return wear(AEGIS_LANCER_BARE, null);
  const noise = NOISE_FIGURES[e.archetype];
  if (noise) return wear(noise, null);
  if (isAct2FoundryArchetype(e.archetype)) {
    const heated = e.attackState === 'windup' || e.attackState === 'active' || (e.verbState?.phasedTimer ?? 0) > 0;
    const look: Act2EnemyLook = { archetype: e.archetype, heated };
    return wear(ACT2_FOUNDRY_FIGURES[e.archetype], look, act2EnemyLookKey(look));
  }
  if (isAct3CitadelArchetype(e.archetype)) {
    const charged =
      e.attackState === 'windup' ||
      e.attackState === 'active' ||
      (e.verbState?.channelTimer ?? 0) > 0;
    const look: Act3EnemyLook = { archetype: e.archetype, charged };
    return wear(ACT3_CITADEL_FIGURES[e.archetype], look, act3EnemyLookKey(look));
  }
  if (isAct4AshArchetype(e.archetype)) {
    const charged =
      e.attackState === 'windup' ||
      e.attackState === 'active' ||
      (e.verbState?.channelTimer ?? 0) > 0;
    const look: Act4EnemyLook = { archetype: e.archetype, charged };
    return wear(ACT4_ASH_FIGURES[e.archetype], look, act4EnemyLookKey(look));
  }
  return null;
}

/** True when a boss archetype or arena boss has a painted atlas figure instead of live silhouette art. */
export function hasPaintedBossFigure(bossId: BossArchetypeId | ArenaBossId | undefined): boolean {
  if (bossId === undefined) return false;
  if (bossId === 'crucible_architect' || bossId === 'aether_sovereign' || bossId === 'rift_weaver') return true;
  return bossId in BOSS_FIGURES;
}

/** Archetypes with a painted figure: the rest still use the live art of `enemyArticulatedLayer.ts`. */
export function hasPaintedFigure(archetype: EnemyArchetype): boolean {
  return (
    archetype === 'phase_stalker' ||
    archetype.startsWith('resonante_') ||
    NOISE_FIGURES[archetype] !== undefined ||
    isAct2FoundryArchetype(archetype) ||
    isAct3CitadelArchetype(archetype) ||
    isAct4AshArchetype(archetype)
  );
}

/** World px from the centre of an enemy to the top of its head: bars and plates go above it. */
export function enemyTopPx(e: EnemyEntity): number {
  const figure = resolveEnemyFigure(e, 0);
  if (figure) return figureTopPx(figure, e.radius);
  return e.isBoss ? e.radius : -compactActorY(-e.radius, e.radius * FOOT_RATIO);
}

/** Whoever the truce has them look at, the heading of the shield for those whose shield is a rule, and the hero for everyone else. */
function resolveLook(e: EnemyEntity, toPlayerX: number, toPlayerY: number): number {
  if (e.truceHold && isTruceHeld(e)) return Math.atan2(e.truceHold.faceY - e.y, e.truceHold.faceX - e.x);
  if (e.truceGrab) return Math.atan2(e.truceGrab.y - e.y, e.truceGrab.x - e.x);
  if (e.archetype === 'aegis_lancer' && e.verbState?.shieldFacingAngle !== undefined) return e.verbState.shieldFacingAngle;
  if (e.attackState === 'windup' || e.attackState === 'active') return e.telegraphAngle;
  return Math.atan2(toPlayerY, toPlayerX);
}

/** Who kneels in the truce is bent over, whatever else happens to him, and who has just fired beside the player shows it. */
function poseOf(e: EnemyEntity, clock: number): PoseState {
  if ((isTruceHeld(e) && e.truceHold?.gesture === 'kneel') || isEnemySurrendered(e)) {
    return { pose: 'hurt', clock: clock + e.id * 0.37 };
  }
  if (isTruceHeld(e) && e.truceHold?.shot) return { pose: 'strike', clock: 0 };
  return resolveEnemyPose(e, clock);
}

const LEVANTADO_SLUMP = 0.16;
/** What a body that got up looks like, for whoever paints it once it is down again. */
export const LEVANTADO_LOOK = { tint: FIGURE_HEX.noiseRim, slump: LEVANTADO_SLUMP } as const;

/** Colour of an enemy with no state on it: that of its archetype, or the grey of a body that got up. */
export function restingFill(e: EnemyEntity): string {
  return isLevantado(e) ? LEVANTADO_LOOK.tint : ENEMY_CONFIGS[e.archetype].color;
}

/** Round volume of a body painted live, in world px around its centre. */
export function liveVolume(e: EnemyEntity): LiveVolume {
  const half = e.radius * (e.isBoss ? 1.65 : 1.5);
  if (e.isBoss) return { halfWidth: half, top: half * -1.1, bottom: half * 0.9 };
  const footY = e.radius * FOOT_RATIO;
  return { halfWidth: half * ACTOR_VISUAL_SCALE.width, top: compactActorY(half * -1.1, footY), bottom: compactActorY(half * 0.9, footY) };
}

/**
 * Draws the body of an enemy at the origin of `ctx`, already squashed and moved there. `fill` is the colour of its
 * state (frozen, poisoned...) or that of its archetype when it has none.
 */
export function drawEnemyBody(
  ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, toPlayerX: number, toPlayerY: number,
  place: FigurePlace & { readonly clock: number }, isHitFlash: boolean, pose: PoseState = poseOf(e, place.clock),
): void {
  const figure = resolveEnemyFigure(e, place.clock);
  if (figure) {
    figure.draw(ctx, {
      ...place,
      actor: e,
      state: pose,
      facing: resolveLook(e, toPlayerX, toPlayerY),
      radius: e.radius,
      flash: isHitFlash ? 1 : 0,
      tint: fill === restingFill(e) ? undefined : fill,
      bare: e.truceHold?.unarmed || isEnemySurrendered(e),
    });
    // Bosses and echoes wear no elite trophies.
    if (e.isBoss || e.fallenEchoAllyId || pose.pose === 'fall') return;
    ctx.save();
    // The gear is drawn around a round body: its top goes where the head is.
    ctx.translate(0, -figureTopPx(figure, e.radius));
    ctx.scale(ACTOR_VISUAL_SCALE.width, ACTOR_VISUAL_SCALE.height);
    ctx.translate(0, e.radius * 1.02);
    drawElitePhysicalGear(ctx, e, e.radius, place.clock, isHitFlash);
    ctx.restore();
    return;
  }
  const paint = (target: CanvasRenderingContext2D): void => {
    target.save();
    if (!e.isBoss) compactAround(target, 0, e.radius * FOOT_RATIO);
    if (isLevantado(e)) target.transform(1, LEVANTADO_SLUMP, LEVANTADO_SLUMP * -0.5, 1, 0, 0);
    drawAggressiveEnemy(target, e, isHitFlash ? HIT_FLASH_HEX : fill, toPlayerX, toPlayerY, place.clock, isHitFlash);
    target.restore();
  };
  paint(ctx);
  queueLiveActor(place, liveVolume(e), paint);
}

/** A Name that rests: stands still and leaves from the feet up. `name` is the full name the cue carries. */
export function drawRestingName(ctx: CanvasRenderingContext2D, cue: object, name: string, x: number, y: number, t: number): void {
  const id = ECHO_NAME_LIST.find((n) => n.name === name)?.id;
  if (!id) return;
  const figure = nameFigure(id);
  ctx.save();
  ctx.translate(x, y);
  figure.draw(ctx, { actor: cue, state: { pose: 'rest', clock: t }, facing: 0, radius: figure.radius, x, y, scaleX: 1, scaleY: 1, flash: 0 });
  ctx.restore();
}

/** Last part of a fall, when the body goes. Names fade through all of it. */
const FADE_FROM = 0.55;

export function drawFallingEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, x: number, y: number, toPlayerX: number, toPlayerY: number): boolean {
  if (!resolveEnemyFigure(e, 0)) return false;
  const state = resolveEnemyPose(e, 0);
  const somebody = Boolean(e.fallenEchoAllyId || e.echoName);
  const from = somebody ? 0.25 : FADE_FROM;
  ctx.save();
  ctx.translate(x, y);
  // Reyes does not go: her body stays where it falls (`reyesLayer.ts`).
  ctx.globalAlpha = e.risenAs ? 1 : Math.max(0, Math.min(1, (1 - state.clock) / (1 - from)));
  const place = { x, y, scaleX: 1, scaleY: 1, clock: 0 };
  drawEnemyBody(ctx, e, restingFill(e), toPlayerX, toPlayerY, place, state.clock * e.maxDeathTimer < FEEL.hitFlash.enemySolidWhiteSec, state);
  ctx.restore();
  return true;
}
