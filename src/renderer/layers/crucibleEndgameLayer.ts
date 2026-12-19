/**
 * Rift Crisis Endgame Canvas2D Presentation Layer:
 * - Crimson-violet Rift atmospheric tint in Corrupted Sectors / high Rift Pressure
 * - Destructible Rift Crystals (with 180px shockwave pulse feedback)
 * - Active Crucible badge & Rift Pressure visual state for `IGameRenderer.getCrucibleEndgameVisualState?()`.
 * Drawn strictly BELOW enemy telegraphs in `canvasWorldPass.ts`.
 */
import type { CrucibleEndgameVisualState } from '../../core/crucibleEndgameTypes';
import type { World } from '../../core/World';
import { CRUCIBLE_MUTATOR_MAP } from '../../data/crucibleMutators';
import { getActiveCorruptedSectorEntry, RIFT_CRYSTAL_SHOCKWAVE_RADIUS_PX } from '../../systems/corruptedSectors';
import { getActiveCrucibleMutators } from '../../systems/crucibleRuntime';

export type { CrucibleEndgameVisualState };

export function buildCrucibleEndgameVisualState(world: World): CrucibleEndgameVisualState | null {
  const c = world.runtime.crucible;
  if (!c) return null;
  const activeEntry = getActiveCorruptedSectorEntry(world);
  const corruptedSectorActive = Boolean(activeEntry && !activeEntry.purified);
  const activeMutators = getActiveCrucibleMutators(world);
  const crucibleLevel = c.activeMutators.length;
  const active = crucibleLevel > 0 || c.riftPressure > 0 || c.isDaily || corruptedSectorActive;
  if (!active) return null;

  const tintAlpha = corruptedSectorActive
    ? Math.min(0.22, 0.1 + c.riftPressure * 0.022)
    : c.riftPressure >= 3
      ? 0.06
      : 0;
  const mutGlyphs = activeMutators.map((m) => CRUCIBLE_MUTATOR_MAP[m].glyph).join('');
  const badgeLabel = c.isDaily
    ? `♛ DIARIA · P${c.riftPressure} ${mutGlyphs}`.trim()
    : `◈ CRISOL ${crucibleLevel} · P${c.riftPressure} ${mutGlyphs}`.trim();

  return {
    active: true,
    riftPressure: c.riftPressure,
    crucibleLevel,
    isDaily: c.isDaily,
    seedCode: c.seedCode,
    activeMutators,
    badgeLabel,
    riftTint: tintAlpha > 0 ? { color: '#a21caf', alpha: +tintAlpha.toFixed(3) } : null,
    corruptedSectorActive,
    rotatingMutatorId: corruptedSectorActive && activeEntry ? activeEntry.rotatingMutatorId : null,
    crystals: (activeEntry?.crystals ?? []).map((cr) => ({
      id: cr.id,
      x: cr.x,
      y: cr.y,
      radius: cr.radius,
      hp: cr.hp,
      maxHp: cr.maxHp,
      destroyed: cr.destroyed,
      shockwaveVisualTimer: cr.shockwaveVisualTimer,
    })),
  };
}

/** Draws Rift ambient wash and destructible Rift Crystals strictly BELOW enemy telegraphs. */
export function drawCrucibleEndgameLayer(
  ctx: CanvasRenderingContext2D,
  visual: CrucibleEndgameVisualState | null,
  pulseClock: number,
  roomWidth: number,
  roomHeight: number,
): void {
  if (!visual || !visual.active) return;

  if (visual.riftTint && visual.riftTint.alpha > 0) {
    ctx.save();
    ctx.globalAlpha = visual.riftTint.alpha * (0.88 + 0.12 * Math.sin(pulseClock * 2.4));
    ctx.fillStyle = visual.riftTint.color;
    ctx.fillRect(0, 0, roomWidth, roomHeight);
    ctx.restore();
  }

  for (let i = 0; i < visual.crystals.length; i++) {
    const cr = visual.crystals[i];
    if (cr.shockwaveVisualTimer > 0) {
      const t = 1 - Math.min(1, cr.shockwaveVisualTimer / 0.45);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 0.55 * (1 - t));
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, RIFT_CRYSTAL_SHOCKWAVE_RADIUS_PX * (0.25 + 0.75 * t), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (cr.destroyed) continue;

    const pulse = 0.85 + 0.15 * Math.sin(pulseClock * 4.5 + cr.id);
    const hover = Math.sin(pulseClock * 3.8 + cr.id * 1.7) * 3.2;
    ctx.save();
    ctx.translate(cr.x, cr.y);

    // Anchored base shadow + dark metallic anchor pedestal
    ctx.fillStyle = 'rgba(3, 5, 10, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, cr.radius * 0.82, cr.radius * 0.95, cr.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#141a26';
    ctx.fillRect(-cr.radius * 0.52, cr.radius * 0.35, cr.radius * 1.04, cr.radius * 0.38);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.38)';
    ctx.fillRect(-cr.radius * 0.52, cr.radius * 0.35, cr.radius * 1.04, 1.2);

    // Subtle ground rift halo
    ctx.globalAlpha = 0.22 * pulse;
    ctx.fillStyle = '#c026d3';
    ctx.beginPath();
    ctx.arc(0, 0, cr.radius * 1.55, 0, Math.PI * 2);
    ctx.fill();

    // Articulated orbiting containment shards
    ctx.globalAlpha = 0.92;
    for (let s = 0; s < 3; s++) {
      const a = pulseClock * 2.2 + (s * Math.PI * 2) / 3 + cr.id;
      const sx = Math.cos(a) * cr.radius * 0.92;
      const sy = Math.sin(a) * cr.radius * 0.42 + hover * 0.6;
      ctx.fillStyle = '#1e1b2e';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6);
      ctx.lineTo(sx + 3.5, sy);
      ctx.lineTo(sx, sy + 6);
      ctx.lineTo(sx - 3.5, sy);
      ctx.closePath();
      ctx.fill();
    }

    // Floating multi-plane rift spire + blazing emissive core
    ctx.translate(0, hover);
    ctx.fillStyle = cr.hp <= 1 ? '#be123c' : '#86198f';
    ctx.beginPath();
    ctx.moveTo(0, -cr.radius * 1.12);
    ctx.lineTo(cr.radius * 0.58, -cr.radius * 0.15);
    ctx.lineTo(cr.radius * 0.34, cr.radius * 0.52);
    ctx.lineTo(-cr.radius * 0.34, cr.radius * 0.52);
    ctx.lineTo(-cr.radius * 0.58, -cr.radius * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 208, 254, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = cr.hp <= 1 ? '#fb7185' : '#f0abfc';
    ctx.beginPath();
    ctx.arc(0, -cr.radius * 0.12, cr.radius * 0.28 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -cr.radius * 0.12, cr.radius * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
