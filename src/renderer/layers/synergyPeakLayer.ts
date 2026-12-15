/**
 * Dedicated Canvas2D audiovisual presentation layer for Run Fantasies, Catalysts,
 * Tier-2 Deployable Network tethers, Tier-6 Peak Moments, and Sacrificial Chalice dry-mode cue.
 * Enforces <= 2 HP visual hierarchy:
 * - World-space synergy VFX render strictly BELOW enemy telegraphs & enemy projectiles.
 * - Continuous area VFX (Ascensión Carmesí, domes, tethers) are capped at <= 0.45 opacity.
 * - Screen-space edge flare renders BELOW the low-HP crimson danger vignette.
 */
import type { World } from '../../core/World';
import { RUN_FANTASY_MAP } from '../../data/runFantasies';
import { PEAK_MOMENT_CONFIG, SYNERGY_COMBAT_VALUES, SYNERGY_VFX_POLICY } from '../../data/synergyBalance';
import type { DeployableNetworkLinkState } from '../../systems/synergyDeployableNetwork';
import { INK, lerp } from './drawUtils';

export interface PeakVisualBurstState {
  color: string;
  label: string;
  flashSec: number;
  maxFlashSec: number;
}

const MAX_AREA_ALPHA = SYNERGY_VFX_POLICY.maxContinuousAreaOpacity;

/** Subtle, low-clutter player<->turret/zone tether line for `zone_deployable` Tier 2 (<= 160 px). */
export function drawDeployableNetworkTethers(
  ctx: CanvasRenderingContext2D,
  world: World,
  links: readonly DeployableNetworkLinkState[],
  alpha: number,
  pulseClock: number,
): void {
  if (links.length === 0) return;
  const lowHp = world.getLocalPlayer().hp <= SYNERGY_VFX_POLICY.lowHpThreshold;
  const maxAlpha = lowHp ? 0.3 : 0.42;

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < links.length; i++) {
    const link = links[i];
    const p = world.getPlayerBySlot(link.slot);
    const px = p ? lerp(p.prevX, p.x, alpha) : link.playerX;
    const py = p ? lerp(p.prevY, p.y, alpha) : link.playerY;
    const color = link.overdriven ? '#34d399' : '#10b981';

    ctx.strokeStyle = color;
    ctx.lineWidth = link.overdriven ? 2.2 : 1.5;
    ctx.globalAlpha = Math.min(MAX_AREA_ALPHA, link.overdriven ? maxAlpha : maxAlpha * 0.78);
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -pulseClock * (link.overdriven ? 42 : 24);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(link.nodeX, link.nodeY);
    ctx.stroke();

    // Subtle node anchor ring
    ctx.setLineDash([]);
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = Math.min(MAX_AREA_ALPHA, maxAlpha * 0.75);
    ctx.beginPath();
    ctx.arc(link.nodeX, link.nodeY, link.nodeKind === 'turret' ? 16 : 20, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** World-space rotating kinetic sigil & continuous Peak auras/domes (STRICTLY <= 0.45 opacity). */
export function drawPeakMomentWorldVfx(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  pulseClock: number,
): void {
  const bySlot = world.runtime.synergyBySlot;
  if (!bySlot) return;

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const peak = bySlot[p.slot]?.activePeak;
    if (!peak || peak.remainingSec <= 0) continue;

    const def = RUN_FANTASY_MAP[peak.fantasyId];
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    const progress = Math.max(0, Math.min(1, peak.remainingSec / Math.max(0.1, peak.durationSec)));
    const radius = p.radius + 26 + Math.sin(pulseClock * 9) * 3.5;

    ctx.save();
    ctx.translate(px, py);

    // Fortaleza Inquebrantable bullet-blocking dome (capped strictly <= 0.45 opacity)
    if (peak.fantasyId === 'guard_counter') {
      const domeR = SYNERGY_COMBAT_VALUES.guardDomeRadius;
      const absorbs = peak.absorbsRemaining ?? 0;
      const domeAlpha = absorbs > 0 ? Math.min(MAX_AREA_ALPHA, 0.32 + Math.sin(pulseClock * 7) * 0.05) : 0.14;
      ctx.fillStyle = def.accentColor;
      ctx.globalAlpha = Math.min(MAX_AREA_ALPHA, domeAlpha * 0.42);
      ctx.beginPath();
      ctx.arc(0, 0, domeR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = def.accentColor;
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = Math.min(MAX_AREA_ALPHA, domeAlpha);
      ctx.setLineDash(absorbs > 0 ? [12, 6] : [4, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, domeR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Remaining absorb pips around outer dome rim (max 12)
      const totalPips = PEAK_MOMENT_CONFIG.guardDomeMaxAbsorbs;
      for (let k = 0; k < absorbs && k < totalPips; k++) {
        const a = -Math.PI * 0.5 + (k * Math.PI * 2) / totalPips;
        ctx.fillStyle = def.accentColor;
        ctx.globalAlpha = MAX_AREA_ALPHA;
        ctx.fillRect(Math.cos(a) * (domeR + 3) - 2, Math.sin(a) * (domeR + 3) - 2, 4, 4);
      }
    }

    // Continuous area wash (Ascensión Carmesí & other Peak auras strictly capped <= 0.45)
    const auraR = peak.fantasyId === 'blood_vampiric' ? 132 : radius + 14;
    ctx.fillStyle = def.accentColor;
    ctx.globalAlpha = peak.fantasyId === 'blood_vampiric' ? 0.16 : 0.14;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Outer duration arc ring (capped <= 0.45 so telegraphs & enemy bullets pop cleanly on top)
    ctx.strokeStyle = def.accentColor;
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = MAX_AREA_ALPHA;
    ctx.beginPath();
    ctx.arc(0, 0, radius, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress);
    ctx.stroke();

    // Rotating 6-spoke kinetic reticle ticks
    ctx.rotate(pulseClock * 2.4);
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = Math.min(MAX_AREA_ALPHA, 0.4);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      const r0 = radius - 6;
      const r1 = radius + 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // Counter-rotating inner diamond sigil
    ctx.rotate(-pulseClock * 4.8);
    ctx.globalAlpha = Math.min(MAX_AREA_ALPHA, 0.35);
    ctx.lineWidth = 1.4;
    const inner = p.radius + 13;
    ctx.beginPath();
    ctx.moveTo(0, -inner);
    ctx.lineTo(inner, 0);
    ctx.lineTo(0, inner);
    ctx.lineTo(-inner, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }
}

/** Unmistakable "empty chalice" warning icon beside players wielding `sacrificial_chalice` at 1 HP. */
export function drawEmptyChaliceCue(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  pulseClock: number,
): void {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp !== 1 || p.activeWeapon !== 'sacrificial_chalice') continue;
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha) - p.radius - 20;
    const dryFlash = (p.chaliceDryCueTimer ?? 0) > 0;
    const pulse = dryFlash ? 0.8 + 0.2 * Math.sin(pulseClock * 22) : 0.72 + 0.14 * Math.sin(pulseClock * 6);

    ctx.save();
    ctx.translate(px, py);
    ctx.globalAlpha = pulse;

    // Hollow chalice silhouette + stem + dry diagonal slash
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(6, -6);
    ctx.lineTo(4, 1);
    ctx.lineTo(-4, 1);
    ctx.closePath();
    ctx.moveTo(0, 1);
    ctx.lineTo(0, 6);
    ctx.moveTo(-4, 6);
    ctx.lineTo(4, 6);
    ctx.stroke();

    ctx.strokeStyle = dryFlash ? '#f8fafc' : '#94a3b8';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Crimson "empty / disabled" slash across the chalice cup
    ctx.strokeStyle = '#d92638';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(8, -8);
    ctx.stroke();
    ctx.restore();
  }
}

/** Screen-space edge rim flare on Peak Moment ignition (strictly below low-HP danger vignette). */
export function drawPeakMomentEdgeFlare(
  ctx: CanvasRenderingContext2D,
  world: World,
  burst: PeakVisualBurstState | null,
  viewportWidth: number,
  viewportHeight: number,
  pulseClock: number,
): void {
  const localPlayer = world.getLocalPlayer();
  const localPeak = world.runtime.synergyBySlot?.[world.localSlot]?.activePeak;
  const flashRatio = burst && burst.flashSec > 0 ? burst.flashSec / Math.max(0.05, burst.maxFlashSec) : 0;
  if (!localPeak && flashRatio <= 0) return;

  const lowHp = localPlayer.hp > 0 && localPlayer.hp <= SYNERGY_VFX_POLICY.lowHpThreshold;
  const maxRim = lowHp ? SYNERGY_VFX_POLICY.lowHpEdgeFlareMaxOpacity : 0.36;
  const color = localPeak ? RUN_FANTASY_MAP[localPeak.fantasyId].accentColor : burst?.color ?? '#fde047';
  const rimAlpha = Math.min(maxRim, (localPeak ? 0.12 + Math.sin(pulseClock * 8) * 0.03 : 0) + flashRatio * 0.24);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3 + flashRatio * 5;
  ctx.globalAlpha = rimAlpha;
  ctx.strokeRect(2, 2, Math.max(1, viewportWidth - 4), Math.max(1, viewportHeight - 4));

  // Brief high-contrast corner brackets during ignition flash (attenuated at <= 2 HP)
  if (flashRatio > 0.05) {
    const len = 32 + flashRatio * 20;
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = Math.min(lowHp ? 0.28 : MAX_AREA_ALPHA, flashRatio * 0.5);
    const corners: ReadonlyArray<[number, number, number, number]> = [
      [14, 14, 1, 1],
      [viewportWidth - 14, 14, -1, 1],
      [14, viewportHeight - 14, 1, -1],
      [viewportWidth - 14, viewportHeight - 14, -1, -1],
    ];
    for (let i = 0; i < corners.length; i++) {
      const [cx, cy, sx, sy] = corners[i];
      ctx.beginPath();
      ctx.moveTo(cx + sx * len, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * len);
      ctx.stroke();
    }
  }
  ctx.restore();
}
