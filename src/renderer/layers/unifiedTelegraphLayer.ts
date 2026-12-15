/**
 * Unified 3-Tier Accessible Telegraph & Enemy Clarity Layer (Canvas 2D):
 * Strictly rendered ON TOP of player synergy/Catalyst/Peak VFX per RENDER_LAYER_ORDER:
 * - T1: Thin dashed amber-red line/cone/circle (color + dash silhouette)
 * - T2: Double crimson border + diagonal inner hatching + converging reticle + lock-in flash
 * - T3: Contracting cyan-purple ring with pulse icon (interruptible channel)
 * Plus directional/orbiting shields, Rift Siphon tethers, Coordinated Vanguard 180px aura,
 * Gravity Anchor pull rings, Phase Stalker floor trails, Null Sentinel expanding rings,
 * Death Echo translucent phantoms, and crisp elite affix nameplates.
 */
import type { World } from '../../core/World';
import { TELEGRAPH_TIERS } from '../../data/telegraphRules';
import type { EnemyEncounterVisualSnapshot, UnifiedTelegraphVisual } from '../../systems/telegraphSystem';
import { INK } from './drawUtils';
import { drawCrosshairBrackets } from './sigilArt';
import { getComicHatchPattern } from './surfaceCache';

function drawTelegraphShape(
  ctx: CanvasRenderingContext2D,
  t: UnifiedTelegraphVisual,
  hatch: CanvasPattern | null,
  pulseClock: number,
): void {
  const spec = TELEGRAPH_TIERS[t.tier];
  const progress = Math.max(0, Math.min(1, t.progress));
  ctx.save();

  if (t.tier === 'T3') {
    // Contracting cyan-purple ring around caster + pulse icon
    const outerR = t.radius * (1.25 - progress * 0.55);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(t.x, t.y, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = spec.primaryColor;
    ctx.lineWidth = 3.2;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.arc(t.x, t.y, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inner purple harmonic progress arc + diamond pulse icon
    ctx.strokeStyle = spec.secondaryColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(t.x, t.y, Math.max(10, t.radius * 0.62), -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress);
    ctx.stroke();

    const pulse = 5.5 + Math.sin(pulseClock * 20) * 1.8;
    ctx.fillStyle = spec.primaryColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y - t.radius - 14 - pulse);
    ctx.lineTo(t.x + pulse, t.y - t.radius - 14);
    ctx.lineTo(t.x, t.y - t.radius - 14 + pulse);
    ctx.lineTo(t.x - pulse, t.y - t.radius - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t.tier === 'T2') {
    // Heavy 2-HP dome-breaker: double crimson border + diagonal inner hatching + converging reticle
    const lockFlash = t.lockInActive ? 0.95 : 0.72 + progress * 0.24;
    if (t.shape === 'circle' || t.shape === 'arc') {
      const start = t.shape === 'arc' ? t.angle - (t.coneHalfAngle ?? 1.1) : 0;
      const end = t.shape === 'arc' ? t.angle + (t.coneHalfAngle ?? 1.1) : Math.PI * 2;
      ctx.beginPath();
      if (t.shape === 'arc') ctx.moveTo(t.x, t.y);
      ctx.arc(t.x, t.y, t.radius, start, end);
      if (t.shape === 'arc') ctx.closePath();

      ctx.fillStyle = spec.primaryColor;
      ctx.globalAlpha = 0.14 + progress * 0.14;
      ctx.fill();

      if (hatch) {
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = hatch;
        ctx.fillRect(t.x - t.radius, t.y - t.radius, t.radius * 2, t.radius * 2);
        ctx.restore();
      }

      ctx.globalAlpha = lockFlash;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6.2;
      ctx.stroke();
      ctx.strokeStyle = spec.primaryColor;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Double outer crimson/gold border
      ctx.beginPath();
      if (t.shape === 'arc') ctx.moveTo(t.x, t.y);
      ctx.arc(t.x, t.y, t.radius + 4.5, start, end);
      if (t.shape === 'arc') ctx.closePath();
      ctx.strokeStyle = t.lockInActive ? '#ffffff' : spec.secondaryColor;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Converging reticle ring
      const convR = Math.max(8, t.radius * (1 - progress * 0.86));
      ctx.strokeStyle = t.lockInActive ? '#ffffff' : spec.secondaryColor;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(t.x, t.y, convR, start, end);
      ctx.stroke();
      drawCrosshairBrackets(ctx, t.x, t.y, Math.max(10, t.radius * 0.34), spec.secondaryColor, 2.0);
    } else {
      // Straight-line / corridor T2 telegraph (e.g. aegis_lancer charge, heavy sniper/boss line)
      const tx = t.targetX ?? t.x + Math.cos(t.angle) * t.radius;
      const ty = t.targetY ?? t.y + Math.sin(t.angle) * t.radius;
      const bandW = t.width ?? 24;
      const len = Math.hypot(tx - t.x, ty - t.y);
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);

      ctx.fillStyle = spec.primaryColor;
      ctx.globalAlpha = 0.14 + progress * 0.15;
      ctx.fillRect(0, -bandW * 0.5, len, bandW);
      if (hatch) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, -bandW * 0.5, len, bandW);
        ctx.clip();
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = hatch;
        ctx.fillRect(0, -bandW * 0.5, len, bandW);
        ctx.restore();
      }
      ctx.globalAlpha = lockFlash;
      ctx.strokeStyle = spec.primaryColor;
      ctx.lineWidth = 3.0;
      ctx.strokeRect(0, -bandW * 0.5, len, bandW);
      ctx.strokeStyle = t.lockInActive ? '#ffffff' : spec.secondaryColor;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-2, -bandW * 0.5 - 3, len + 4, bandW + 6);

      // Converging chevron reticle sliding along the corridor
      const cx = len * (0.2 + progress * 0.72);
      ctx.strokeStyle = t.lockInActive ? '#ffffff' : '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - 10, -bandW * 0.42);
      ctx.lineTo(cx + 8, 0);
      ctx.lineTo(cx - 10, bandW * 0.42);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // T1: Thin dashed amber-red line / cone / circle
  ctx.globalAlpha = 0.58 + progress * 0.36;
  ctx.setLineDash([9, 6]);
  if (t.shape === 'circle' || t.shape === 'arc') {
    const start = t.shape === 'arc' ? t.angle - (t.coneHalfAngle ?? 1.0) : 0;
    const end = t.shape === 'arc' ? t.angle + (t.coneHalfAngle ?? 1.0) : Math.PI * 2;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    if (t.shape === 'arc') ctx.moveTo(t.x, t.y);
    ctx.arc(t.x, t.y, t.radius, start, end);
    if (t.shape === 'arc') ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = spec.primaryColor;
    ctx.lineWidth = 2.0;
    ctx.stroke();
  } else {
    const tx = t.targetX ?? t.x + Math.cos(t.angle) * t.radius;
    const ty = t.targetY ?? t.y + Math.sin(t.angle) * t.radius;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.strokeStyle = spec.primaryColor;
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

/** Ground-plane pass: rendered strictly ABOVE all player synergy/Catalyst/Peak VFX (RENDER_LAYER_ORDER = 40). */
export function drawUnifiedTelegraphsGround(
  ctx: CanvasRenderingContext2D,
  world: World,
  snapshot: EnemyEncounterVisualSnapshot,
  pulseClock: number,
): void {
  const hatch = getComicHatchPattern(ctx, '#060609', 7, 1.5);

  // 1. Coordinated Vanguard 180px command aura & Gravity Anchor 220px pull zone
  for (let i = 0; i < snapshot.eliteAffixes.length; i++) {
    const af = snapshot.eliteAffixes[i];
    if (!af.auraRadius) continue;
    ctx.save();
    ctx.strokeStyle = af.accentColor;
    ctx.globalAlpha = af.pullActive ? 0.55 : 0.36;
    ctx.lineWidth = af.pullActive ? 2.6 : 1.8;
    ctx.setLineDash(af.pullActive ? [10, 5] : [6, 8]);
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
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 5]);
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let k = 1; k < trail.length; k++) {
      ctx.lineTo(trail[k].x, trail[k].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const end = trail[trail.length - 1];
    drawCrosshairBrackets(ctx, end.x, end.y, e.radius + 8, '#e11d48', 2.2);
    ctx.restore();
  }

  // 3. Prismatic Link pre-telegraphed T1 reflection lines
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    const rp = e.verbState?.reflectionPreview;
    if (e.dying || e.ruleAffix !== 'prismatic_link' || !rp) continue;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.0;
    ctx.globalAlpha = 0.62;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(rp.x1, rp.y1);
    ctx.lineTo(rp.bx, rp.by);
    ctx.lineTo(rp.x2, rp.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(rp.bx, rp.by, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Unified T1 / T2 / T3 Telegraphs
  for (let i = 0; i < snapshot.telegraphs.length; i++) {
    drawTelegraphShape(ctx, snapshot.telegraphs[i], hatch, pulseClock);
  }

  // 5. Null Sentinel expanding dash-throughable energy rings (0 HP dmg, MP/heat drain)
  const rings = world.runtime.nullRings;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    const fade = Math.max(0.25, 1 - r.radius / Math.max(1, r.maxRadius));
    ctx.save();
    ctx.globalAlpha = fade * 0.9;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([12, 6]);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(r.x, r.y, Math.max(4, r.radius - 3), 0, Math.PI * 2);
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
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.moveTo(l.x1, l.y1);
    ctx.lineTo(l.x2, l.y2);
    ctx.stroke();
    ctx.strokeStyle = l.color;
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.85 + Math.sin(pulseClock * 14) * 0.12;
    ctx.setLineDash([9, 5]);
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
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.45;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius, start, end);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 8.2;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius, start, end);
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius, start, end);
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius + 3, start + 0.08, end - 0.08);
        ctx.stroke();
      }
    } else if (sh.kind === 'rotating_aegis' && sh.orbitingPlateAngles) {
      for (let p = 0; p < sh.orbitingPlateAngles.length; p++) {
        const ang = sh.orbitingPlateAngles[p];
        ctx.strokeStyle = INK;
        ctx.lineWidth = 7.6;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.radius, ang - sh.coneHalfAngle, ang + sh.coneHalfAngle);
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3.8;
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
    const pulse = 0.45 + Math.sin(pulseClock * 18) * 0.18;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#e879f9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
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
    const ty = af.y - 44;
    ctx.fillStyle = INK;
    ctx.fillRect(tx + 2, ty + 2, tw, 13);
    ctx.fillStyle = '#0e1015';
    ctx.fillRect(tx, ty, tw, 13);
    ctx.strokeStyle = af.accentColor;
    ctx.lineWidth = 1.4;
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
    ctx.lineWidth = 3;
    ctx.strokeText('+50% EXPUESTO', e.x, e.y - e.radius - 24);
    ctx.fillText('+50% EXPUESTO', e.x, e.y - e.radius - 24);
    ctx.restore();
  }
}
