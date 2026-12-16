/**
 * Canvas2D Faction-Reactive Living World Overlay:
 * - Renders allied faction banners & glowing lanterns in Hub and Sector A
 * - Renders dominant Favorito (>= 80) Hub lighting tint
 * - Renders Sector A allied field `npc_hub` offering quick supply/contract.
 * Paired with `IGameRenderer.getFactionWorldVisualState()` for Canvas2D + PixiJS 64x64 parity.
 */
import type { FactionWorldVisualState } from '../../systems/factionWorldState';

export function drawFactionWorldOverlays(
  ctx: CanvasRenderingContext2D,
  vis: FactionWorldVisualState,
  isHub: boolean,
  pulseClock: number,
  worldWidth: number,
  worldHeight: number,
): void {
  // 1. Dominant Favorito (>= 80) Hub ambient lighting tint
  if (isHub && vis.hubLightingTint) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = vis.hubLightingTint.color;
    ctx.globalAlpha = vis.hubLightingTint.alpha * (0.88 + 0.12 * Math.sin(pulseClock * 1.8));
    ctx.fillRect(0, 0, worldWidth, worldHeight);
    ctx.restore();
  }

  // 2. Allied faction banners & lanterns in Hub and Sector A
  if (vis.banners.length > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < vis.banners.length; i++) {
      const b = vis.banners[i];
      ctx.fillStyle = 'rgba(9, 11, 16, 0.88)';
      ctx.fillRect(b.x - 18, b.y - 26, 36, 48);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x - 18, b.y - 26, 36, 48);
      ctx.fillStyle = b.color;
      ctx.font = 'bold 14px monospace';
      ctx.fillText(b.glyph, b.x, b.y - 4);
      ctx.font = 'bold 8px monospace';
      ctx.fillText(b.label, b.x, b.y + 14);
    }
    for (let i = 0; i < vis.lanterns.length; i++) {
      const l = vis.lanterns[i];
      const glow = 0.22 + 0.08 * Math.sin(pulseClock * 5 + i);
      ctx.globalAlpha = glow;
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.radius * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(l.x, l.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2b. Permanent Region Victory Banner in Hub when Region 1 is conquered
  if (isHub && vis.conqueredRegionBanners && vis.conqueredRegionBanners.length > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < vis.conqueredRegionBanners.length; i++) {
      const vb = vis.conqueredRegionBanners[i];
      const glow = 0.72 + 0.28 * Math.sin(pulseClock * 3.2 + i);
      ctx.fillStyle = 'rgba(18, 12, 8, 0.94)';
      ctx.fillRect(vb.x - 106, vb.y - 18, 212, 34);
      ctx.strokeStyle = vb.color;
      ctx.globalAlpha = glow;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(vb.x - 106, vb.y - 18, 212, 34);
      ctx.globalAlpha = 1;
      ctx.fillStyle = vb.color;
      ctx.font = 'bold 11px monospace';
      ctx.fillText(vb.label, vb.x, vb.y + 4);
    }
    ctx.restore();
  }

  // 3. Sector A allied field NPC (`npc_hub`)
  const npc = vis.sectorAFieldNpc;
  if (npc?.active) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(9, 11, 16, 0.9)';
    ctx.beginPath();
    ctx.arc(npc.x, npc.y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = npc.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = npc.color;
    ctx.font = 'bold 15px monospace';
    ctx.fillText(npc.glyph, npc.x, npc.y + 5);
    ctx.font = 'bold 10px monospace';
    ctx.fillText(
      npc.supplyAvailable ? `[E] ${npc.name} (Suministro)` : npc.name,
      npc.x,
      npc.y - 30,
    );
    ctx.restore();
  }
}
