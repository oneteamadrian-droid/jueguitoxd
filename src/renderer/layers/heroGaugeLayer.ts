/**
 * What the hero needs to know, next to the hero, and only while it matters.
 * An arc on the right counts what is left to shoot with; one on the left counts the blows still standing.
 * Each shows up when it changes, stays a moment and leaves. Two dots tell when the parry and the Pulse are back.
 * Pure presentation: reads the local player and keeps its own timers.
 */
import type { PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { FRIENDLY_WARM_HEX, PLAYER_THREAT_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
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
  halfSweepRad: 0.85,
  gapRad: 0.05,
  offsetPx: 17,
} as const;

export interface HeroGaugeState {
  mana: number;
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
    mana: -1, hp: -1, weapon: '', glances: getGlanceCount(), manaSec: 0, healthSec: 0,
    parryWaiting: false, pulseWaiting: false, parryReadySec: 0, pulseReadySec: 0,
  };
}

/** Wakes each gauge on the change that makes it worth a look. Mana that refills on its own is not one. */
export function stepHeroGauge(state: HeroGaugeState, p: PlayerEntity, dt: number): void {
  const first = state.mana < 0;
  state.manaSec = Math.max(0, state.manaSec - dt);
  state.healthSec = Math.max(0, state.healthSec - dt);
  state.parryReadySec = Math.max(0, state.parryReadySec - dt);
  state.pulseReadySec = Math.max(0, state.pulseReadySec - dt);

  if (!first && (p.mana < state.mana || p.activeWeapon !== state.weapon || p.lowManaFlashTimer > 0)) {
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

/** `arcs` is off when the full HUD already shows the numbers: then only the ready dots are drawn. */
export function drawHeroGauge(ctx: CanvasRenderingContext2D, world: World, state: HeroGaugeState, alpha: number, arcs: boolean): void {
  const p = world.getLocalPlayer();
  if (p.hp <= 0) return;
  const radius = p.radius + HERO_GAUGE.offsetPx;
  ctx.save();
  ctx.translate(lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha));
  ctx.lineCap = 'butt';

  if (arcs && state.manaSec > 0) {
    const ratio = Math.max(0, Math.min(1, p.mana / Math.max(1, p.maxMana)));
    ctx.globalAlpha = Math.min(1, state.manaSec / HERO_GAUGE.fadeSec);
    const color = ratio <= HERO_GAUGE.lowManaRatio ? FRIENDLY_WARM_HEX : UI_ROLE_HEX;
    drawSegmentedArc(ctx, radius, 1, HERO_GAUGE.manaSegments, ratio * HERO_GAUGE.manaSegments, color);
  }
  if (arcs && state.healthSec > 0) {
    ctx.globalAlpha = Math.min(1, state.healthSec / HERO_GAUGE.fadeSec);
    const color = p.hp <= HERO_GAUGE.criticalHp ? PLAYER_THREAT_HEX : UI_ROLE_HEX;
    drawSegmentedArc(ctx, radius, -1, Math.max(1, Math.round(p.maxHp)), p.hp, color);
  }
  drawReadyDot(ctx, -5, radius + 4, state.parryReadySec, FRIENDLY_WARM_HEX);
  drawReadyDot(ctx, 5, radius + 4, state.pulseReadySec, UI_ROLE_HEX);
  ctx.restore();
}
