/**
 * The one mark of every danger (Canvas 2D). The collector says what area hurts and when; this layer draws it.
 * - `drawUnifiedTelegraphsGround`: floor pass, BEFORE the Y-sorted actors.
 * - `drawUnifiedTelegraphsEmissive`: outline pass, AFTER dramaticLightingLayer.
 * - `drawUnifiedEnemyOverlays`: shields, tethers and echoes on top of the bodies.
 * An attack that needs a mark goes through the collector. Never draw a second one from another layer.
 */
import type { World } from '../../core/World';
import { TELEGRAPH_TIERS } from '../../data/telegraphRules';
import { ELEMENTAL_LIGHT_HEX, PLAYER_THREAT_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { getHudMode } from '../../systems/screenClarity';
import type { EnemyEncounterVisualSnapshot, UnifiedTelegraphVisual } from '../../systems/telegraphSystem';
import {
  type DangerShape,
  drawClosingRing,
  drawDangerFloor,
  drawDangerOutline,
  isImpactLockFlashActive,
} from './diegeticTelegraphPrimitives';

const DEFAULT_CONE_HALF_RAD = 1;
const DEFAULT_LANE_PX = 10;

function toDangerShape(t: UnifiedTelegraphVisual): DangerShape {
  if (t.shape === 'circle' || t.shape === 'ring') return { kind: 'circle', x: t.x, y: t.y, radius: t.radius };
  if (t.shape === 'arc' || t.shape === 'cone') {
    return { kind: 'cone', x: t.x, y: t.y, radius: t.radius, angle: t.angle, halfAngle: t.coneHalfAngle ?? DEFAULT_CONE_HALF_RAD };
  }
  return {
    kind: 'line', x1: t.x, y1: t.y,
    x2: t.targetX ?? t.x + Math.cos(t.angle) * t.radius,
    y2: t.targetY ?? t.y + Math.sin(t.angle) * t.radius,
    width: t.width ?? DEFAULT_LANE_PX,
  };
}

/** Marks an area that will hurt. Channels to interrupt and arrivals are only a ring. */
function threatensArea(t: UnifiedTelegraphVisual): boolean {
  return !t.arrival && !(t.tier === 'T3' && t.shape === 'ring');
}

/** Pass A helper: draws only the overlap-damped ground halos (alpha <= 0.14). */
export function drawUnifiedTelegraphsGroundUnderlay(
  ctx: CanvasRenderingContext2D,
  snapshot: EnemyEncounterVisualSnapshot,
): void {
  let count = 0;
  for (const t of snapshot.telegraphs) if (threatensArea(t)) count += 1;
  for (const t of snapshot.telegraphs) {
    if (!threatensArea(t)) continue;
    drawDangerFloor(ctx, toDangerShape(t), t.progress, t.color ?? TELEGRAPH_TIERS[t.tier].primaryColor, t.tier === 'T2', count);
  }
}

/** Pass A (Ground Halo): rendered BEFORE Y-sorted actors so the hero always stands cleanly on top. */
export function drawUnifiedTelegraphsGround(
  ctx: CanvasRenderingContext2D,
  world: World,
  snapshot: EnemyEncounterVisualSnapshot,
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
    ctx.strokeStyle = PLAYER_THREAT_HEX;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let k = 1; k < trail.length; k++) {
      ctx.lineTo(trail[k].x, trail[k].y);
    }
    ctx.stroke();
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
    ctx.restore();
  }

  // 4. Threatened floor
  drawUnifiedTelegraphsGroundUnderlay(ctx, snapshot);
}

/** Pass B (Crisp Emissive Sightlines & Rims): rendered AFTER dramaticLightingLayer so cues cut cleanly above darkness. */
export function drawUnifiedTelegraphsEmissive(
  ctx: CanvasRenderingContext2D,
  world: World,
  snapshot: EnemyEncounterVisualSnapshot,
): void {
  for (const t of snapshot.telegraphs) {
    const color = t.color ?? TELEGRAPH_TIERS[t.tier].primaryColor;
    if (t.arrival) drawClosingRing(ctx, t.x, t.y, t.radius, t.progress, UI_ROLE_HEX, 1);
    else if (!threatensArea(t)) drawClosingRing(ctx, t.x, t.y, t.radius, t.progress, color, 2);
    else {
      const locked = isImpactLockFlashActive(t.remainingSec, t.lockInActive, t.progress);
      drawDangerOutline(ctx, toDangerShape(t), t.progress, color, t.tier === 'T2', locked);
    }
  }

  // Null Sentinel rings drain mana and heat the gun, but take no health: they never wear the threat colour
  for (const r of world.runtime.nullRings) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0.35, 1 - r.radius / Math.max(1, r.maxRadius));
    ctx.strokeStyle = ELEMENTAL_LIGHT_HEX.void;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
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

  // 4. Rule-affix badges are written notes: they belong to the full HUD
  if (getHudMode() === 'clean') return;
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
}
