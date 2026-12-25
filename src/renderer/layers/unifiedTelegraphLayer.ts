/**
 * Unified 3-Tier Accessible Diegetic Telegraph & Enemy Clarity Layer (Canvas 2D):
 * Two-pass rendering:
 * - Pass A (`drawUnifiedTelegraphsGround`, BEFORE Y-sorted actors): ultra-subtle danger floor
 *   halos (alpha <= 0.14), elite aura perimeters, and Phase Stalker / Prismatic Link floor cues.
 * - Pass B (`drawUnifiedTelegraphsEmissive`, AFTER dramaticLightingLayer): crisp additive thin
 *   (1.0-1.8px) laser sightlines, converging lock-on rings, T3 channel rings, and final 0.16s
 *   impact-lock flashes — zero diagonal hatching, zero thick yellow/black hazard borders.
 */
import type { World } from '../../core/World';
import { TELEGRAPH_TIERS } from '../../data/telegraphRules';
import type { EnemyEncounterVisualSnapshot, UnifiedTelegraphVisual } from '../../systems/telegraphSystem';
import {
  drawDiegeticCircleEmissiveRim,
  drawDiegeticCircleGroundHalo,
  drawDiegeticConeEmissiveRim,
  drawDiegeticConeGroundHalo,
  drawDiegeticLineEmissiveSightline,
  drawDiegeticLineGroundHalo,
  drawDiegeticT3ChannelEmissive,
  isImpactLockFlashActive,
} from './diegeticTelegraphPrimitives';
import { INK } from './drawUtils';
import { drawCrosshairBrackets } from './sigilArt';

function drawTelegraphGroundHalo(ctx: CanvasRenderingContext2D, t: UnifiedTelegraphVisual, overlapCount = 1): void {
  const spec = TELEGRAPH_TIERS[t.tier];
  const primary = t.color ?? spec.primaryColor;
  const progress = Math.max(0, Math.min(1, t.progress));

  if (t.tier === 'T3') {
    drawDiegeticCircleGroundHalo(ctx, t.x, t.y, t.radius * 0.92, progress, primary, false, overlapCount);
    return;
  }

  const heavy = t.tier === 'T2';
  if (t.shape === 'circle') {
    drawDiegeticCircleGroundHalo(ctx, t.x, t.y, t.radius, progress, primary, heavy, overlapCount);
  } else if (t.shape === 'arc') {
    const half = t.coneHalfAngle ?? (heavy ? 1.1 : 1.0);
    drawDiegeticConeGroundHalo(
      ctx,
      t.x,
      t.y,
      t.radius,
      t.angle - half,
      t.angle + half,
      progress,
      primary,
      heavy,
      overlapCount,
    );
  } else {
    const tx = t.targetX ?? t.x + Math.cos(t.angle) * t.radius;
    const ty = t.targetY ?? t.y + Math.sin(t.angle) * t.radius;
    const bandW = t.width ?? (heavy ? 24 : 12);
    drawDiegeticLineGroundHalo(ctx, t.x, t.y, tx, ty, bandW, progress, primary, heavy, overlapCount);
  }
}

function drawTelegraphEmissiveCue(
  ctx: CanvasRenderingContext2D,
  t: UnifiedTelegraphVisual,
  pulseClock: number,
): void {
  const spec = TELEGRAPH_TIERS[t.tier];
  const primary = t.color ?? spec.primaryColor;
  const progress = Math.max(0, Math.min(1, t.progress));

  if (t.tier === 'T3') {
    drawDiegeticT3ChannelEmissive(ctx, t.x, t.y, t.radius, progress, primary, spec.secondaryColor, pulseClock);
    return;
  }

  const heavy = t.tier === 'T2';
  const lockFlash = isImpactLockFlashActive(t.remainingSec, t.lockInActive, progress);
  const accent = heavy ? '#fbbf24' : spec.secondaryColor;

  if (t.shape === 'circle') {
    drawDiegeticCircleEmissiveRim(ctx, t.x, t.y, t.radius, progress, primary, accent, heavy, lockFlash, !heavy);
  } else if (t.shape === 'arc') {
    const half = t.coneHalfAngle ?? (heavy ? 1.1 : 1.0);
    drawDiegeticConeEmissiveRim(
      ctx,
      t.x,
      t.y,
      t.radius,
      t.angle - half,
      t.angle + half,
      progress,
      primary,
      accent,
      heavy,
      lockFlash,
      !heavy,
    );
  } else {
    const tx = t.targetX ?? t.x + Math.cos(t.angle) * t.radius;
    const ty = t.targetY ?? t.y + Math.sin(t.angle) * t.radius;
    const bandW = t.width ?? (heavy ? 24 : 8);
    drawDiegeticLineEmissiveSightline(
      ctx,
      t.x,
      t.y,
      tx,
      ty,
      bandW,
      progress,
      primary,
      accent,
      heavy,
      lockFlash,
      !heavy,
    );
  }
}

/** Pass A helper: draws only the overlap-damped ground halos (alpha <= 0.14). */
export function drawUnifiedTelegraphsGroundUnderlay(
  ctx: CanvasRenderingContext2D,
  snapshot: EnemyEncounterVisualSnapshot,
): void {
  const count = snapshot.telegraphs.length;
  for (let i = 0; i < count; i++) {
    drawTelegraphGroundHalo(ctx, snapshot.telegraphs[i], count);
  }
}

/** Pass A (Ground Halo): rendered BEFORE Y-sorted actors so the hero always stands cleanly on top. */
export function drawUnifiedTelegraphsGround(
  ctx: CanvasRenderingContext2D,
  world: World,
  snapshot: EnemyEncounterVisualSnapshot,
  _pulseClock: number,
): void {
  // 1. Coordinated Vanguard 180px command aura & Gravity Anchor 220px pull zone
  for (let i = 0; i < snapshot.eliteAffixes.length; i++) {
    const af = snapshot.eliteAffixes[i];
    if (!af.auraRadius) continue;
    ctx.save();
    ctx.strokeStyle = af.accentColor;
    ctx.globalAlpha = af.pullActive ? 0.36 : 0.22;
    ctx.lineWidth = af.pullActive ? 1.4 : 1.1;
    ctx.setLineDash(af.pullActive ? [8, 6] : [5, 8]);
    ctx.beginPath();
    ctx.arc(af.x, af.y, af.auraRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 2. Phase Stalker readable floor trails during 0.55s phase-out
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    const trail = e.verbState?.phaseTrail;
    if (e.dying || !trail || trail.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    ctx.globalAlpha = 0.58;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let k = 1; k < trail.length; k++) {
      ctx.lineTo(trail[k].x, trail[k].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const end = trail[trail.length - 1];
    drawCrosshairBrackets(ctx, end.x, end.y, e.radius + 7, '#e11d48', 1.4);
    ctx.restore();
  }

  // 3. Prismatic Link pre-telegraphed T1 reflection lines
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    const rp = e.verbState?.reflectionPreview;
    if (e.dying || !e.ruleAffixes?.includes('prismatic_link') || !rp) continue;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 0.48;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(rp.x1, rp.y1);
    ctx.lineTo(rp.bx, rp.by);
    ctx.lineTo(rp.x2, rp.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fde047';
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(rp.bx, rp.by, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Unified T1 / T2 / T3 Ground Danger Halos (alpha <= 0.14)
  drawUnifiedTelegraphsGroundUnderlay(ctx, snapshot);
}

/** Pass B (Crisp Emissive Sightlines & Rims): rendered AFTER dramaticLightingLayer so cues cut cleanly above darkness. */
export function drawUnifiedTelegraphsEmissive(
  ctx: CanvasRenderingContext2D,
  world: World,
  snapshot: EnemyEncounterVisualSnapshot,
  pulseClock: number,
): void {
  for (let i = 0; i < snapshot.telegraphs.length; i++) {
    drawTelegraphEmissiveCue(ctx, snapshot.telegraphs[i], pulseClock);
  }

  // Incoming multi-wave reinforcement spawn reticles (0.9s ground + emissive cue in hybrid & Canvas2D)
  const pendingWaves = world.encounter.pendingWaveTelegraphs ?? [];
  for (let i = 0; i < pendingWaves.length; i++) {
    const sp = pendingWaves[i];
    const progress = Math.max(0, Math.min(1, 1 - sp.timer / Math.max(0.01, sp.maxTimer)));
    const outerR = (sp.isElite ? 36 : 28) * (1.28 - progress * 0.42);
    const col = sp.isElite ? '#f43f5e' : '#fbbf24';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55 + progress * 0.4;
    drawCrosshairBrackets(ctx, sp.x, sp.y, Math.max(12, outerR), col, sp.isElite ? 1.8 : 1.4);
    ctx.strokeStyle = sp.isElite ? '#fde047' : '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, Math.max(4, (sp.isElite ? 20 : 14) * (1 - progress * 0.65)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Null Sentinel expanding dash-throughable energy rings (crisp emissive double hairline)
  const rings = world.runtime.nullRings;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    const fade = Math.max(0.28, 1 - r.radius / Math.max(1, r.maxRadius));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * 0.85;
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([10, 5]);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(r.x, r.y, Math.max(4, r.radius - 2.5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/** Actor-top pass: directional/orbiting shields, Rift Siphon tethers, Death Echo ghosts & elite affix pills. */
export function drawUnifiedEnemyOverlays(
  ctx: CanvasRenderingContext2D,
  world: World,
  snapshot: EnemyEncounterVisualSnapshot,
  pulseClock: number,
): void {
  // 1. Rift Siphon cyan-purple tether beams
  for (let i = 0; i < snapshot.tethers.length; i++) {
    const l = snapshot.tethers[i];
    if (l.kind !== 'rift_siphon') continue;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = l.color;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.72 + Math.sin(pulseClock * 14) * 0.14;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(l.x1, l.y1);
    ctx.lineTo(l.x2, l.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 2. Aegis Lancer 140° directional shield & Rotating Aegis 2 orbiting plates
  for (let i = 0; i < snapshot.directionalShields.length; i++) {
    const sh = snapshot.directionalShields[i];
    ctx.save();
    if (sh.kind === 'aegis_lancer') {
      const start = sh.facingAngle - sh.coneHalfAngle;
      const end = sh.facingAngle + sh.coneHalfAngle;
      if (sh.broken) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = 0.42;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius, start, end);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = 'rgba(4, 6, 12, 0.55)';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius, start, end);
        ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius, start, end);
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius + 2.5, start + 0.08, end - 0.08);
        ctx.stroke();
      }
    } else if (sh.kind === 'rotating_aegis' && sh.orbitingPlateAngles) {
      for (let p = 0; p < sh.orbitingPlateAngles.length; p++) {
        const ang = sh.orbitingPlateAngles[p];
        ctx.strokeStyle = 'rgba(4, 6, 12, 0.55)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius, ang - sh.coneHalfAngle, ang + sh.coneHalfAngle);
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius, ang - sh.coneHalfAngle, ang + sh.coneHalfAngle);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 3. Death Echo translucent ghost phantoms
  const echoes = world.runtime.deathEchoes;
  for (let i = 0; i < echoes.length; i++) {
    const echo = echoes[i];
    if (echo.parried) continue;
    const pulse = 0.42 + Math.sin(pulseClock * 18) * 0.16;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#e879f9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(echo.x, echo.y, echo.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 4. Crisp Rule-Affix Elite Badges & Exposed (+50%) Markers
  for (let i = 0; i < snapshot.eliteAffixes.length; i++) {
    const af = snapshot.eliteAffixes[i];
    const tag = `${af.glyph} ${af.shortTag}`;
    ctx.save();
    ctx.font = '800 9.5px "JetBrains Mono", ui-monospace, monospace';
    const tw = ctx.measureText(tag).width + 10;
    const tx = af.x - tw * 0.5;
    const ty = af.y - 44 - af.stackIndex * 15;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.88)';
    ctx.fillRect(tx, ty, tw, 13);
    ctx.strokeStyle = af.accentColor;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(tx, ty, tw, 13);
    ctx.fillStyle = af.accentColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, af.x, ty + 6.8);
    ctx.restore();
  }

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || (e.verbState?.exposedTimer ?? 0) <= 0) continue;
    ctx.save();
    ctx.font = '800 9px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeText('+50% EXPUESTO', e.x, e.y - e.radius - 24);
    ctx.fillText('+50% EXPUESTO', e.x, e.y - e.radius - 24);
    ctx.restore();
  }
}
