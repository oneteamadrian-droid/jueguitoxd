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
import type { EnemyEncounterVisualSnapshot } from '../../systems/telegraphSystem';
import {
  drawDiegeticEmissiveTelegraph,
  drawDiegeticGroundZone,
} from './diegeticTelegraphPrimitives';
import { INK } from './drawUtils';
import { drawCrosshairBrackets } from './sigilArt';

/** Pass A (BEFORE drawYSortedWorld): subtle ground halos (alpha <= 0.14) strictly below actors. */
export function drawUnifiedTelegraphsGroundUnderlay(
  ctx: CanvasRenderingContext2D,
  snapshot: EnemyEncounterVisualSnapshot,
): void {
  const count = snapshot.telegraphs.length;
  for (let i = 0; i < count; i++) {
    drawDiegeticGroundZone(ctx, snapshot.telegraphs[i], count);
  }
}

/** Pass B (AFTER dramaticLightingLayer): crisp emissive sightlines, converging reticles & tactical cues. */
export function drawUnifiedTelegraphsGround(
  ctx: CanvasRenderingContext2D,
  world: World,
  snapshot: EnemyEncounterVisualSnapshot,
  pulseClock: number,
): void {
  // 1. Coordinated Vanguard 180px command aura & Gravity Anchor 220px pull zone
  for (let i = 0; i < snapshot.eliteAffixes.length; i++) {
    const af = snapshot.eliteAffixes[i];
    if (!af.auraRadius) continue;
    ctx.save();
    ctx.strokeStyle = af.accentColor;
    ctx.globalAlpha = af.pullActive ? 0.52 : 0.32;
    ctx.lineWidth = af.pullActive ? 1.8 : 1.4;
    ctx.setLineDash(af.pullActive ? [8, 5] : [5, 8]);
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
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let k = 1; k < trail.length; k++) {
      ctx.lineTo(trail[k].x, trail[k].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const end = trail[trail.length - 1];
    drawCrosshairBrackets(ctx, end.x, end.y, e.radius + 8, '#ff6b6b', 1.6);
    ctx.restore();
  }

  // 3. Prismatic Link pre-telegraphed T1 reflection lines
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    const rp = e.verbState?.reflectionPreview;
    if (e.dying || e.ruleAffix !== 'prismatic_link' || !rp) continue;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.65;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(rp.x1, rp.y1);
    ctx.lineTo(rp.bx, rp.by);
    ctx.lineTo(rp.x2, rp.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff6b8';
    ctx.beginPath();
    ctx.arc(rp.bx, rp.by, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Unified Diegetic T1 / T2 / T3 Emissive Sightlines & Converging Reticles
  for (let i = 0; i < snapshot.telegraphs.length; i++) {
    drawDiegeticEmissiveTelegraph(ctx, snapshot.telegraphs[i], pulseClock);
  }

  // 5. Null Sentinel expanding dash-throughable energy rings (0 HP dmg, MP/heat drain)
  const rings = world.runtime.nullRings;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    const fade = Math.max(0.25, 1 - r.radius / Math.max(1, r.maxRadius));
    ctx.save();
    ctx.globalAlpha = fade * 0.85;
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([10, 5]);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 1.2;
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
