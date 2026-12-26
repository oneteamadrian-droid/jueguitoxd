/**
 * Boss Spectacle & Escalating Kill/Parry Chain Feedback (`bossSpectacleAndComboFeedback.ts`):
 * Purely visual, zero-alloc ring-buffer layer + deterministic escalation trackers:
 * - Boss Intro & Phase-Break radial emissive shock-rings + sleek non-blocking top-center
 *   diegetic obsidian banner (`2.2s` fade-in/out, thin gold/crimson hairline rule).
 * - Local visual kill-chain (`2.2s` decay) & parry-chain (`3.5s` decay) trackers emitting
 *   crisp directional emissive spark bursts and rate-limited (`>= 60ms`) harmonic chime steps (`0..6`).
 * - Colors strictly sourced from `getPalette(biomeId)` (`src/data/visualPalette.ts`).
 */
import { fitInTopStrip } from '../../data/hudLayout';
import type { BiomeId } from '../../core/types';
import type { World } from '../../core/World';
import { getPalette } from '../../data/visualPalette';
import { hashVisual32 } from '../depth/depth25DMetrics';

export const BOSS_SPECTACLE_CONFIG = {
  bannerDurationSec: 2.2,
  bannerFadeInSec: 0.24,
  bannerFadeOutSec: 0.44,
  killChainWindowSec: 2.2,
  parryChainWindowSec: 3.5,
  maxPitchStep: 6,
  chimeMinIntervalMs: 60,
  maxEmissiveRings: 8,
  maxEmissiveSparks: 64,
} as const;

export const CHAIN_PENTATONIC_RATIOS: readonly number[] = [
  1.0,
  1.1225,
  1.2599,
  1.4983,
  1.6818,
  2.0,
  2.2449,
];

export type EmissiveColorRole = 'pickup' | 'danger' | 'hero' | 'construct';

interface EmissiveRingSlot {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  lineWidth: number;
  role: EmissiveColorRole;
}

interface EmissiveSparkSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
  role: EmissiveColorRole;
}

export interface BossSpectacleAndComboState {
  bannerTitle: string;
  bannerSubtitle: string;
  bannerTone: 'intro' | 'phase';
  bannerRemainingSec: number;
  bannerDurationSec: number;
  killChainCount: number;
  killChainTimerSec: number;
  parryChainCount: number;
  parryChainTimerSec: number;
  lastChimeMs: number;
  rngStep: number;
  ringCursor: number;
  sparkCursor: number;
  readonly rings: EmissiveRingSlot[];
  readonly sparks: EmissiveSparkSlot[];
}

export interface BossSpectacleTriggerInput {
  readonly kind: 'intro' | 'phase';
  readonly title: string;
  readonly subtitle: string;
  readonly x: number;
  readonly y: number;
  readonly durationSec?: number;
}

export interface CombatChainBurstInput {
  readonly kind: 'kill' | 'parry';
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly isBoss?: boolean;
  readonly isElite?: boolean;
  readonly lowHp?: boolean;
  readonly nowMs?: number;
}

export interface CombatChainBurstResult {
  readonly chainCount: number;
  readonly pitchStep: number;
  readonly shouldPlayChime: boolean;
  readonly shouldMicroZoom: boolean;
}

const worldSpectacleRegistry = new WeakMap<World, BossSpectacleAndComboState>();

function clampFinite(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return v < min ? min : v > max ? max : v;
}

function nextDetUnit(state: BossSpectacleAndComboState, salt: number): number {
  state.rngStep = (state.rngStep + 1) | 0;
  return (hashVisual32(state.rngStep, salt, 2654435761) & 0x00ffffff) / 0x01000000;
}

function nowTimeMs(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override)) return override;
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return 0;
}

/** Clamps any pitch escalation step cleanly to the inclusive `[0..6]` band. */
export function clampChainPitchStep(step: number): number {
  if (!Number.isFinite(step)) return 0;
  const i = Math.trunc(step);
  return i < 0 ? 0 : i > BOSS_SPECTACLE_CONFIG.maxPitchStep ? BOSS_SPECTACLE_CONFIG.maxPitchStep : i;
}

/** Maps a clamped `[0..6]` step to its pentatonic harmonic pitch multiplier. */
export function computeChainChimePitchMult(step: number): number {
  return CHAIN_PENTATONIC_RATIOS[clampChainPitchStep(step)] ?? 1.0;
}

export function createBossSpectacleState(): BossSpectacleAndComboState {
  const rings: EmissiveRingSlot[] = [];
  for (let i = 0; i < BOSS_SPECTACLE_CONFIG.maxEmissiveRings; i++) {
    rings.push({
      active: false, x: 0, y: 0, radius: 0, maxRadius: 120,
      life: 0, maxLife: 0.4, lineWidth: 3, role: 'pickup',
    });
  }
  const sparks: EmissiveSparkSlot[] = [];
  for (let i = 0; i < BOSS_SPECTACLE_CONFIG.maxEmissiveSparks; i++) {
    sparks.push({
      active: false, x: 0, y: 0, vx: 0, vy: 0, length: 12,
      life: 0, maxLife: 0.24, role: 'pickup',
    });
  }
  return {
    bannerTitle: '',
    bannerSubtitle: '',
    bannerTone: 'intro',
    bannerRemainingSec: 0,
    bannerDurationSec: BOSS_SPECTACLE_CONFIG.bannerDurationSec,
    killChainCount: 0,
    killChainTimerSec: 0,
    parryChainCount: 0,
    parryChainTimerSec: 0,
    lastChimeMs: -1000,
    rngStep: 1,
    ringCursor: 0,
    sparkCursor: 0,
    rings,
    sparks,
  };
}

export function resetBossSpectacleState(state: BossSpectacleAndComboState): void {
  state.bannerTitle = '';
  state.bannerSubtitle = '';
  state.bannerRemainingSec = 0;
  state.killChainCount = 0;
  state.killChainTimerSec = 0;
  state.parryChainCount = 0;
  state.parryChainTimerSec = 0;
  for (let i = 0; i < state.rings.length; i++) state.rings[i].active = false;
  for (let i = 0; i < state.sparks.length; i++) state.sparks[i].active = false;
}

function pushEmissiveRing(
  state: BossSpectacleAndComboState,
  x: number,
  y: number,
  maxRadius: number,
  maxLife: number,
  lineWidth: number,
  role: EmissiveColorRole,
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const slot = state.rings[state.ringCursor];
  state.ringCursor = (state.ringCursor + 1) % state.rings.length;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.radius = 12;
  slot.maxRadius = Math.max(24, maxRadius);
  slot.life = Math.max(0.08, maxLife);
  slot.maxLife = slot.life;
  slot.lineWidth = Math.max(1.5, lineWidth);
  slot.role = role;
}

function emitDirectionalSparkFan(
  state: BossSpectacleAndComboState,
  x: number,
  y: number,
  dirAngle: number,
  count: number,
  spreadRad: number,
  speedMin: number,
  speedMax: number,
  role: EmissiveColorRole,
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const baseAngle = Number.isFinite(dirAngle) ? dirAngle : 0;
  for (let i = 0; i < count; i++) {
    const slot = state.sparks[state.sparkCursor];
    state.sparkCursor = (state.sparkCursor + 1) % state.sparks.length;
    const u0 = nextDetUnit(state, i * 17 + 3);
    const u1 = nextDetUnit(state, i * 29 + 11);
    const u2 = nextDetUnit(state, i * 43 + 7);
    const a = baseAngle + (u0 - 0.5) * spreadRad;
    const spd = speedMin + u1 * (speedMax - speedMin);
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = Math.cos(a) * spd;
    slot.vy = Math.sin(a) * spd;
    slot.length = 10 + u2 * 14;
    slot.life = 0.16 + u1 * 0.14;
    slot.maxLife = slot.life;
    slot.role = role;
  }
}

/** Triggers boss intro / phase-break diegetic banner and radial emissive shock-rings. */
export function triggerBossSpectacle(
  state: BossSpectacleAndComboState,
  input: BossSpectacleTriggerInput,
): void {
  const dur = clampFinite(input.durationSec ?? BOSS_SPECTACLE_CONFIG.bannerDurationSec, 0.4, 4.0, BOSS_SPECTACLE_CONFIG.bannerDurationSec);
  state.bannerTitle = (input.title || 'GUARDIÁN DEL CRISOL').toUpperCase();
  state.bannerSubtitle = (input.subtitle || '').toUpperCase();
  state.bannerTone = input.kind;
  state.bannerDurationSec = dur;
  state.bannerRemainingSec = dur;

  const isPhase = input.kind === 'phase';
  pushEmissiveRing(state, input.x, input.y, isPhase ? 290 : 230, isPhase ? 0.54 : 0.46, isPhase ? 6.5 : 5.0, isPhase ? 'danger' : 'pickup');
  pushEmissiveRing(state, input.x, input.y, isPhase ? 180 : 145, 0.34, 3.2, 'hero');
  emitDirectionalSparkFan(state, input.x, input.y, 0, isPhase ? 14 : 10, Math.PI * 2, 160, 340, isPhase ? 'danger' : 'pickup');
}

/** Records a kill or parry chain event, emitting directional emissive sparks and escalation step `0..6`. */
export function recordCombatChainBurst(
  state: BossSpectacleAndComboState,
  input: CombatChainBurstInput,
): CombatChainBurstResult {
  const now = nowTimeMs(input.nowMs);
  const lowHp = Boolean(input.lowHp);

  if (input.kind === 'parry') {
    state.parryChainCount = state.parryChainTimerSec > 0 ? state.parryChainCount + 1 : 1;
    state.parryChainTimerSec = BOSS_SPECTACLE_CONFIG.parryChainWindowSec;
    const pitchStep = clampChainPitchStep(state.parryChainCount - 1);
    const sparkCount = lowHp ? 5 : Math.min(12, 7 + pitchStep);
    emitDirectionalSparkFan(state, input.x, input.y, input.angle, sparkCount, 1.05, 190, 360, 'pickup');
    pushEmissiveRing(state, input.x, input.y, lowHp ? 72 : 98 + pitchStep * 8, 0.24, 3.5, 'pickup');
    const canChime = now - state.lastChimeMs >= BOSS_SPECTACLE_CONFIG.chimeMinIntervalMs;
    if (canChime) state.lastChimeMs = now;
    return { chainCount: state.parryChainCount, pitchStep, shouldPlayChime: canChime, shouldMicroZoom: true };
  }

  state.killChainCount = state.killChainTimerSec > 0 ? state.killChainCount + 1 : 1;
  state.killChainTimerSec = BOSS_SPECTACLE_CONFIG.killChainWindowSec;
  const pitchStep = clampChainPitchStep(state.killChainCount - 1);
  const sparkCount = lowHp ? 4 : input.isBoss ? 14 : Math.min(11, 5 + pitchStep);
  emitDirectionalSparkFan(
    state,
    input.x,
    input.y,
    input.angle,
    sparkCount,
    input.isBoss ? Math.PI * 2 : 0.92,
    155,
    input.isBoss ? 360 : 300,
    input.isBoss ? 'danger' : state.killChainCount >= 3 ? 'pickup' : 'hero',
  );
  if (input.isBoss || state.killChainCount >= 3) {
    pushEmissiveRing(state, input.x, input.y, input.isBoss ? 260 : 92 + pitchStep * 10, input.isBoss ? 0.5 : 0.26, input.isBoss ? 6 : 3, input.isBoss ? 'danger' : 'pickup');
  }
  const wantsChime = state.killChainCount >= 2 || Boolean(input.isElite) || Boolean(input.isBoss);
  const canChime = wantsChime && now - state.lastChimeMs >= BOSS_SPECTACLE_CONFIG.chimeMinIntervalMs;
  if (canChime) state.lastChimeMs = now;
  return {
    chainCount: state.killChainCount,
    pitchStep,
    shouldPlayChime: canChime,
    shouldMicroZoom: state.killChainCount >= 3 || Boolean(input.isBoss),
  };
}

/** Steps spectacle timers, ring expansions, and spark kinematics (zero allocs). */
export function stepBossSpectacleAndCombo(
  state: BossSpectacleAndComboState,
  world: World,
  dtSec: number,
): void {
  worldSpectacleRegistry.set(world, state);
  const dt = clampFinite(dtSec, 0, 0.1, 0);
  if (dt <= 0) return;

  if (state.bannerRemainingSec > 0) state.bannerRemainingSec = Math.max(0, state.bannerRemainingSec - dt);
  if (state.killChainTimerSec > 0) {
    state.killChainTimerSec = Math.max(0, state.killChainTimerSec - dt);
    if (state.killChainTimerSec <= 0) state.killChainCount = 0;
  }
  if (state.parryChainTimerSec > 0) {
    state.parryChainTimerSec = Math.max(0, state.parryChainTimerSec - dt);
    if (state.parryChainTimerSec <= 0) state.parryChainCount = 0;
  }

  for (let i = 0; i < state.rings.length; i++) {
    const r = state.rings[i];
    if (!r.active) continue;
    r.life -= dt;
    if (r.life <= 0) { r.active = false; continue; }
    const progress = 1 - r.life / Math.max(0.01, r.maxLife);
    const eased = 1 - (1 - progress) * (1 - progress);
    r.radius = 12 + (r.maxRadius - 12) * eased;
  }

  const drag = Math.exp(-dt * 7.5);
  for (let i = 0; i < state.sparks.length; i++) {
    const s = state.sparks[i];
    if (!s.active) continue;
    s.life -= dt;
    if (s.life <= 0) { s.active = false; continue; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= drag;
    s.vy *= drag;
  }
}

function resolveRoleHex(biomeId: BiomeId, role: EmissiveColorRole): string {
  const pal = getPalette(biomeId);
  return pal[role];
}

/** Renders active boss radial shock-rings and directional combo sparks into the Emissive Buffer (or fallback pass). */
export function drawBossSpectacleEmissives(
  ctx: CanvasRenderingContext2D,
  state: BossSpectacleAndComboState,
  biomeId: BiomeId,
  localPlayerHp: number,
  alphaScale = 1,
): void {
  const hpMult = localPlayerHp > 0 && localPlayerHp <= 2 ? 0.52 : 1;
  const scale = alphaScale * hpMult;
  let hasAny = false;
  for (let i = 0; i < state.rings.length; i++) if (state.rings[i].active) { hasAny = true; break; }
  if (!hasAny) {
    for (let i = 0; i < state.sparks.length; i++) if (state.sparks[i].active) { hasAny = true; break; }
  }
  if (!hasAny) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < state.rings.length; i++) {
    const r = state.rings[i];
    if (!r.active) continue;
    const t = Math.max(0, r.life / Math.max(0.01, r.maxLife));
    ctx.strokeStyle = resolveRoleHex(biomeId, r.role);
    ctx.lineWidth = Math.max(1.5, r.lineWidth * (0.45 + 0.55 * t));
    ctx.globalAlpha = Math.min(0.95, t * 0.9 * scale);
    ctx.beginPath();
    ctx.arc(r.x, r.y, Math.max(4, r.radius), 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < state.sparks.length; i++) {
    const s = state.sparks[i];
    if (!s.active) continue;
    const t = Math.max(0, s.life / Math.max(0.01, s.maxLife));
    const spd = Math.hypot(s.vx, s.vy);
    const nx = spd > 1 ? s.vx / spd : 1;
    const ny = spd > 1 ? s.vy / spd : 0;
    const tail = s.length * (0.45 + 0.55 * t);
    ctx.strokeStyle = resolveRoleHex(biomeId, s.role);
    ctx.lineWidth = Math.max(1.4, 2.6 * t);
    ctx.globalAlpha = Math.min(0.95, t * 0.92 * scale);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - nx * tail, s.y - ny * tail);
    ctx.stroke();
  }
  ctx.restore();
}

/** Emissive buffer pass hook: looks up spectacle state for `world` with zero per-frame allocations. */
export function drawBossSpectacleEmissivesForWorld(ctx: CanvasRenderingContext2D, world: World): void {
  const state = worldSpectacleRegistry.get(world);
  if (!state) return;
  drawBossSpectacleEmissives(ctx, state, world.room.biomeId, world.getLocalPlayer().hp, 1);
}

/** Renders the sleek non-blocking top-center diegetic boss intro / phase-break banner (`2.2s` fade). */
export function drawBossSpectacleBanner(
  ctx: CanvasRenderingContext2D,
  state: BossSpectacleAndComboState,
  biomeId: BiomeId,
  viewportWidth: number,
  viewportHeight: number,
  reducedMotion: boolean,
): void {
  if (state.bannerRemainingSec <= 0 || !state.bannerTitle) return;
  const elapsed = state.bannerDurationSec - state.bannerRemainingSec;
  let alpha = 1;
  if (elapsed < BOSS_SPECTACLE_CONFIG.bannerFadeInSec) {
    alpha = Math.max(0, elapsed / BOSS_SPECTACLE_CONFIG.bannerFadeInSec);
  } else if (state.bannerRemainingSec < BOSS_SPECTACLE_CONFIG.bannerFadeOutSec) {
    alpha = Math.max(0, state.bannerRemainingSec / BOSS_SPECTACLE_CONFIG.bannerFadeOutSec);
  }
  if (alpha <= 0.01) return;

  const pal = getPalette(biomeId);
  const accent = state.bannerTone === 'phase' ? pal.danger : pal.pickup;
  const plateW = Math.min(440, Math.max(260, viewportWidth * 0.36));
  const plateH = state.bannerSubtitle ? 54 : 38;
  const cx = viewportWidth * 0.5;
  const slideOffset = reducedMotion ? 0 : (1 - Math.min(1, elapsed / BOSS_SPECTACLE_CONFIG.bannerFadeInSec)) * -8;
  const topY = fitInTopStrip(74, plateH, viewportHeight) + slideOffset;

  ctx.save();
  ctx.globalAlpha = alpha * 0.88;
  ctx.fillStyle = pal.world;
  ctx.fillRect(cx - plateW * 0.5, topY, plateW, plateH);

  // Thin obsidian edge hairline rules (gold for intro, high-contrast flare for phase break)
  ctx.globalAlpha = alpha * 0.92;
  ctx.fillStyle = accent;
  ctx.fillRect(cx - plateW * 0.5, topY, plateW, 1.5);
  ctx.fillRect(cx - plateW * 0.34, topY + plateH - 1.2, plateW * 0.68, 1.2);

  // Subtle corner ticks
  ctx.fillRect(cx - plateW * 0.5, topY, 2, 8);
  ctx.fillRect(cx + plateW * 0.5 - 2, topY, 2, 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pal.ui;
  ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(state.bannerTitle, cx, topY + (state.bannerSubtitle ? 20 : plateH * 0.5));

  if (state.bannerSubtitle) {
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = accent;
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(state.bannerSubtitle, cx, topY + 39);
  }
  ctx.restore();
}
