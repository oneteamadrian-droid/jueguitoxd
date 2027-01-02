/**
 * What the hero needs to know, next to the hero, and only while it matters.
 * An arc on the right counts what is left to shoot with; one on the left counts the blows still standing.
 * Each shows up when it changes, stays a moment and leaves. Two dots tell when the parry and the Pulse are back.
 * Pure presentation: reads the local player and keeps its own timers. Two on one machine each get their reload and medkit bars.
 */
import type { PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import {
  ACT1_LAMP_AMBER_HEX,
  ACT1_LAMP_HOT_HEX,
  FRIENDLY_WARM_HEX,
  HEAL_HEX,
  PLAYER_THREAT_HEX,
  UI_ROLE_HEX,
} from '../../data/visualPalette';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import { evaluateRiftDoubleBeat, getActiveReloadState, type ActiveReloadState } from '../../systems/activeReload';
import { getAmmoReadout, type AmmoReadout } from '../../systems/ammo';
import { isLocalCoop } from '../../systems/localCoop';
import { getPlayerMedkitState } from '../../systems/medkitSystem';
import { getMovementFeelRuntime } from '../../systems/movementFeel';
import { getGlanceCount } from '../../systems/screenClarity';
import { INK, lerp } from './drawUtils';

export const HERO_GAUGE = {
  manaHoldSec: 1.6,
  healthHoldSec: 2.6,
  readyHoldSec: 0.9,
  fadeSec: 0.35,
  criticalHp: 2,
  lowManaRatio: 0.25,
  manaSegments: 8,
  /** One segment per round up to here; bigger magazines share them out. */
  maxRoundSegments: 10,
  halfSweepRad: 0.85,
  gapRad: 0.05,
  offsetPx: 17,
} as const;

export interface HeroGaugeState {
  mana: number;
  rounds: number;
  reserve: number;
  hp: number;
  weapon: string;
  glances: number;
  manaSec: number;
  healthSec: number;
  parryWaiting: boolean;
  pulseWaiting: boolean;
  parryReadySec: number;
  pulseReadySec: number;
}

export function createHeroGaugeState(): HeroGaugeState {
  return {
    mana: -1, rounds: -1, reserve: -1, hp: -1, weapon: '', glances: getGlanceCount(), manaSec: 0, healthSec: 0,
    parryWaiting: false, pulseWaiting: false, parryReadySec: 0, pulseReadySec: 0,
  };
}

/**
 * Wakes each gauge on the change that makes it worth a look. Mana that refills on its own is not one.
 * `ammo` is the readout of the weapon in hand; without it, the right arc counts MP.
 */
export function stepHeroGauge(state: HeroGaugeState, p: PlayerEntity, dt: number, ammo: AmmoReadout | null = null): void {
  const first = state.mana < 0;
  state.manaSec = Math.max(0, state.manaSec - dt);
  state.healthSec = Math.max(0, state.healthSec - dt);
  state.parryReadySec = Math.max(0, state.parryReadySec - dt);
  state.pulseReadySec = Math.max(0, state.pulseReadySec - dt);

  const spentOrLoaded = ammo
    ? ammo.rounds !== state.rounds || ammo.reserve !== state.reserve
    : p.mana < state.mana || p.lowManaFlashTimer > 0;
  if (!first && (spentOrLoaded || p.activeWeapon !== state.weapon)) {
    state.manaSec = HERO_GAUGE.manaHoldSec;
  }
  if ((!first && p.hp !== state.hp) || p.hp <= HERO_GAUGE.criticalHp) state.healthSec = HERO_GAUGE.healthHoldSec;

  if (state.glances !== getGlanceCount()) {
    state.glances = getGlanceCount();
    state.manaSec = state.healthSec = HERO_GAUGE.healthHoldSec;
  }

  const parryWaiting = (p.parryCooldown ?? 0) > 0;
  const pulseWaiting = p.abilityCooldownTimer > 0;
  if (state.parryWaiting && !parryWaiting) state.parryReadySec = HERO_GAUGE.readyHoldSec;
  if (state.pulseWaiting && !pulseWaiting) state.pulseReadySec = HERO_GAUGE.readyHoldSec;
  state.parryWaiting = parryWaiting;
  state.pulseWaiting = pulseWaiting;
  state.mana = p.mana;
  state.rounds = ammo?.rounds ?? -1;
  state.reserve = ammo?.reserve ?? -1;
  state.hp = p.hp;
  state.weapon = p.activeWeapon;
}

/** One arc cut into segments that fill from the bottom up. `side` is 1 for the right of the hero, -1 for the left. */
function drawSegmentedArc(
  ctx: CanvasRenderingContext2D,
  radius: number,
  side: 1 | -1,
  segments: number,
  filled: number,
  color: string,
): void {
  const { halfSweepRad, gapRad } = HERO_GAUGE;
  const step = (halfSweepRad * 2) / segments;
  const centre = side === 1 ? 0 : Math.PI;
  const alpha = ctx.globalAlpha;
  for (let i = 0; i < segments; i++) {
    const from = centre + side * (halfSweepRad - i * step);
    const to = from - side * (step - gapRad);
    const amount = Math.max(0, Math.min(1, filled - i));
    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.min(from, to), Math.max(from, to));
    ctx.globalAlpha = alpha * 0.6;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.globalAlpha = alpha * (0.16 + amount * 0.84);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  ctx.globalAlpha = alpha;
}

function drawReadyDot(ctx: CanvasRenderingContext2D, x: number, y: number, sec: number, color: string): void {
  if (sec <= 0) return;
  ctx.globalAlpha = Math.min(1, sec / HERO_GAUGE.fadeSec);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawActiveReloadBar(ctx: CanvasRenderingContext2D, y: number, st: ActiveReloadState): void {
  if (!st.active && st.feedbackTimer <= 0) return;
  const barW = 40;
  const barH = 5;
  const left = -barW * 0.5;
  const alpha = st.active ? 0.96 : Math.min(1, st.feedbackTimer / 0.25);

  ctx.save();
  ctx.globalAlpha = alpha;
  // Dark ink frame
  ctx.fillStyle = INK;
  ctx.fillRect(left - 1.5, y - 1.5, barW + 3, barH + 3);

  if (st.active) {
    ctx.fillStyle = '#1d242d';
    ctx.fillRect(left, y, barW, barH);

    // Sweet spot zone (pulses in double-beat when Rift-synced)
    const sx = left + st.sweetStart * barW;
    const sw = Math.max(4, (st.sweetEnd - st.sweetStart) * barW);
    const beat = st.riftSynced ? evaluateRiftDoubleBeat(st.riftPulsePhase) : 0;
    ctx.fillStyle = st.jammed
      ? '#4b5563'
      : st.riftSynced
        ? beat > 0.35 ? ACT1_LAMP_HOT_HEX : '#c084fc'
        : ACT1_LAMP_AMBER_HEX;
    ctx.fillRect(sx, y, sw, barH);

    // Moving cursor pin
    const px = left + Math.max(0, Math.min(1, st.progress)) * barW;
    ctx.fillStyle = st.jammed ? PLAYER_THREAT_HEX : '#ffffff';
    ctx.fillRect(px - 1.2, y - 2, 2.4, barH + 4);
  } else {
    // Crisp post-decision confirmation flash (Perfect = warm amber, Jam = threat red)
    ctx.fillStyle = st.feedbackKind === 'perfect' ? ACT1_LAMP_HOT_HEX : PLAYER_THREAT_HEX;
    ctx.fillRect(left, y, barW, barH);
  }
  ctx.restore();
}

/** The slow use of a medkit, right below the hero, only while it lasts. */
function drawMedkitBar(ctx: CanvasRenderingContext2D, world: World, p: PlayerEntity, radius: number): void {
  const medkit = getPlayerMedkitState(world, p);
  if (!medkit.channeling) return;
  const barW = 36;
  const barH = 4;
  const ratio = Math.max(0, Math.min(1, medkit.channelElapsedSec / Math.max(0.1, medkit.channelDurationSec)));
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = INK;
  ctx.fillRect(-barW * 0.5 - 1, radius + 14, barW + 2, barH + 2);
  ctx.fillStyle = HEAL_HEX;
  ctx.fillRect(-barW * 0.5, radius + 15, barW * ratio, barH);
}

/** The second player of this machine looks at their own hero too: the two bars that need timing, and nothing else. */
function drawPartnerBars(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
  for (const p of world.players) {
    if (p.slot === world.localSlot || p.hp <= 0) continue;
    const radius = p.radius + HERO_GAUGE.offsetPx;
    ctx.save();
    ctx.translate(lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha));
    drawActiveReloadBar(ctx, -radius - 10, getActiveReloadState(world, p.slot, p.activeWeapon));
    drawMedkitBar(ctx, world, p, radius);
    ctx.restore();
  }
}

/** `arcs` is off when the full HUD already shows the numbers: then only the ready dots & active reload bar are drawn. */
export function drawHeroGauge(ctx: CanvasRenderingContext2D, world: World, state: HeroGaugeState, alpha: number, arcs: boolean): void {
  if (isLocalCoop(world)) drawPartnerBars(ctx, world, alpha);
  const p = world.getLocalPlayer();
  if (p.hp <= 0) return;
  const radius = p.radius + HERO_GAUGE.offsetPx;
  const impact = getWeaponImpact(p.activeWeapon);
  const reload = getActiveReloadState(world, p.slot, p.activeWeapon);
  const moveFeel = getMovementFeelRuntime(world, p.slot);

  ctx.save();
  ctx.translate(lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha));
  ctx.lineCap = 'butt';

  if (arcs && (state.manaSec > 0 || reload.empoweredRounds > 0 || reload.active)) {
    const ammo = getAmmoReadout(world, p, p.activeWeapon);
    const ratio = Math.max(0, Math.min(1, ammo ? ammo.rounds / ammo.magSize : p.mana / Math.max(1, p.maxMana)));
    const wakeAlpha = reload.active || reload.empoweredRounds > 0 ? 0.92 : Math.min(1, state.manaSec / HERO_GAUGE.fadeSec);
    ctx.globalAlpha = wakeAlpha;
    const segments = ammo ? Math.min(HERO_GAUGE.maxRoundSegments, ammo.magSize) : HERO_GAUGE.manaSegments;
    const color = reload.empoweredRounds > 0
      ? ACT1_LAMP_HOT_HEX
      : ratio <= HERO_GAUGE.lowManaRatio
        ? FRIENDLY_WARM_HEX
        : impact.ammoColor;
    drawSegmentedArc(ctx, radius, 1, segments, ratio * segments, color);
  }
  if (arcs && state.healthSec > 0) {
    ctx.globalAlpha = Math.min(1, state.healthSec / HERO_GAUGE.fadeSec);
    const color = p.hp <= HERO_GAUGE.criticalHp ? PLAYER_THREAT_HEX : UI_ROLE_HEX;
    drawSegmentedArc(ctx, radius, -1, Math.max(1, Math.round(p.maxHp)), p.hp, color);
  }

  // Diegetic active reload timing bar right above Tres
  drawActiveReloadBar(ctx, -radius - 10, reload);

  drawReadyDot(ctx, -5, radius + 4, state.parryReadySec, FRIENDLY_WARM_HEX);
  drawReadyDot(ctx, 5, radius + 4, state.pulseReadySec, UI_ROLE_HEX);

  // Subtle dash exertion pips + 3rd-dash exposed recovery indicator
  if (moveFeel.dashChain >= 2 || moveFeel.dashExposed) {
    ctx.globalAlpha = moveFeel.dashExposed ? 0.92 : 0.78;
    const pipCount = Math.max(moveFeel.dashChain, moveFeel.dashExposed ? 3 : 0);
    for (let i = 0; i < pipCount; i++) {
      const dx = (i - (pipCount - 1) * 0.5) * 6;
      ctx.fillStyle = moveFeel.dashExposed || moveFeel.dashChain >= 3 ? PLAYER_THREAT_HEX : ACT1_LAMP_AMBER_HEX;
      ctx.fillRect(dx - 1.5, radius + 9, 3, moveFeel.dashExposed ? 3 : 2);
    }
  }

  drawMedkitBar(ctx, world, p, radius);
  ctx.restore();
}
