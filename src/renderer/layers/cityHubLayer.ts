/**
 * Atmospheric 2.5D Canvas Renderer for the Navigable City-Hub:
 * - Brutalist Y2K Citadel Plaza flooring, radial guide conduits, corner pillars, and 2D lighting pools
 * - Visible Hub Evolution (tier 0..5): boss conquest trophies, faction banners, glowing runes, emergent NPCs
 * - 5 architecturally distinct stations (Blacksmith Forge, Contracts Board, Cartographer Table,
 *   Training Dummy with live DPS/shield/status bars, Expedition Portal tinted to the selected Act)
 * - Crisp pulsing interactive [E] proximity halos and co-op ready rings.
 */
import { getCampaignActById } from '../../data/campaignActs';
import { HUB_FACTION_MAP } from '../../data/factionContracts';
import type { HubFactionId } from '../../data/campaignWorldLore';
import { getCityHubState, type CityHubState, type HubStationDef } from '../../core/hub/cityHubState';
import type { World } from '../../core/World';

function drawCitadelFloorAndWalls(ctx: CanvasRenderingContext2D, hub: CityHubState, clock: number): void {
  const { width, height, wallThickness: wt } = hub;
  const act = getCampaignActById(hub.selectedActId);

  // Stone/Obsidian Plaza base
  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, width, height);

  // Inner courtyard deck
  ctx.fillStyle = '#141720';
  ctx.fillRect(wt, wt, width - wt * 2, height - wt * 2);

  // Subtle architectural tile grid
  ctx.strokeStyle = 'rgba(229, 223, 210, 0.045)';
  ctx.lineWidth = 1;
  const tile = 56;
  ctx.beginPath();
  for (let x = wt; x <= width - wt; x += tile) {
    ctx.moveTo(x, wt);
    ctx.lineTo(x, height - wt);
  }
  for (let y = wt; y <= height - wt; y += tile) {
    ctx.moveTo(wt, y);
    ctx.lineTo(width - wt, y);
  }
  ctx.stroke();

  // Central Citadel Medallion & radial glowing conduits leading directly to each of the 5 stations
  const cx = hub.spawnPoint.x;
  const cy = hub.spawnPoint.y;
  ctx.save();
  ctx.strokeStyle = hub.evolutionTier >= 3 ? 'rgba(201, 151, 62, 0.34)' : 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 3;
  for (const st of hub.stations) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(st.x, st.y);
    ctx.stroke();
  }

  // Concentric plaza compass rings
  ctx.strokeStyle = hub.evolutionTier >= 2 ? 'rgba(201, 151, 62, 0.42)' : 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 134, 0, Math.PI * 2);
  ctx.stroke();

  // Evolution tier sigil glow in plaza center (grows richer as Acts 1..5 are cleared)
  if (hub.evolutionTier > 0) {
    const pulse = 0.22 + 0.08 * Math.sin(clock * 2.2);
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 110 + hub.evolutionTier * 14);
    grad.addColorStop(0, `rgba(201, 151, 62, ${pulse})`);
    grad.addColorStop(1, 'rgba(201, 151, 62, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 110 + hub.evolutionTier * 14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Outer brutalist wall bevels
  ctx.fillStyle = '#090a0e';
  ctx.fillRect(0, 0, width, wt);
  ctx.fillRect(0, height - wt, width, wt);
  ctx.fillRect(0, 0, wt, height);
  ctx.fillRect(width - wt, 0, wt, height);

  ctx.strokeStyle = '#3a3e47';
  ctx.lineWidth = 3;
  ctx.strokeRect(wt, wt, width - wt * 2, height - wt * 2);

  // Subtle top wall header strip matching selected Act tint
  ctx.fillStyle = act.accentColor;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(cx - 170, wt - 6, 340, 4);
  ctx.globalAlpha = 1;

  // Four 2.5D architectural columns
  for (const ob of hub.obstacles) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(ob.x + 6, ob.y + 8, ob.w, ob.h);
    ctx.fillStyle = '#1e222d';
    ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
    ctx.fillStyle = '#2d3342';
    ctx.fillRect(ob.x, ob.y - 10, ob.w, 12);
    ctx.strokeStyle = '#060609';
    ctx.lineWidth = 2;
    ctx.strokeRect(ob.x, ob.y - 10, ob.w, ob.h + 10);
  }
}

function drawHubEvolutionDecor(ctx: CanvasRenderingContext2D, hub: CityHubState, clock: number): void {
  // Allied faction banners along north wall
  hub.bannerFactions.slice(0, 5).forEach((fid, idx) => {
    const def = HUB_FACTION_MAP[fid as HubFactionId];
    if (!def) return;
    const bx = 200 + idx * 92 + (idx >= 3 ? 460 : 0);
    const by = hub.wallThickness + 4;
    ctx.save();
    ctx.fillStyle = '#0b0c10';
    ctx.fillRect(bx - 16, by, 32, 42);
    ctx.fillStyle = def.accentColor;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(bx - 13, by + 3, 26, 32);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#060609';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(def.glyph, bx, by + 24);
    ctx.restore();
  });

  // Boss conquest trophies displayed on bronze pedestals flanking the central courtyard
  hub.trophies.slice(0, 5).forEach((trophy, idx) => {
    const tx = 530 + idx * 65;
    const ty = 716;
    const glow = 0.45 + 0.25 * Math.sin(clock * 3 + idx);
    ctx.save();
    ctx.fillStyle = '#1a1d26';
    ctx.fillRect(tx - 16, ty - 14, 32, 24);
    ctx.strokeStyle = '#c9973e';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tx - 16, ty - 14, 32, 24);
    ctx.fillStyle = `rgba(251, 191, 36, ${glow})`;
    ctx.beginPath();
    ctx.arc(tx, ty - 6, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e5dfd2';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(trophy.replace('trophy_', '').slice(0, 5).toUpperCase(), tx, ty + 22);
    ctx.restore();
  });
}

function drawLightingPools(ctx: CanvasRenderingContext2D, hub: CityHubState, clock: number): void {
  const act = getCampaignActById(hub.selectedActId);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < hub.lights.length; i++) {
    const l = hub.lights[i];
    const color = i === 0 ? act.accentColor : l.color;
    const flicker = 0.92 + 0.08 * Math.sin(clock * 3.1 + i * 1.7);
    const rad = l.radius * flicker;
    const grad = ctx.createRadialGradient(l.x, l.y, 8, l.x, l.y, rad);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = l.intensity * (0.88 + hub.evolutionTier * 0.04);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(l.x, l.y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStationHalo(
  ctx: CanvasRenderingContext2D,
  st: HubStationDef,
  color: string,
  isNear: boolean,
  clock: number,
): void {
  const pulse = 1 + 0.06 * Math.sin(clock * 4.5);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = isNear ? 0.85 : 0.28;
  ctx.lineWidth = isNear ? 3 : 1.5;
  ctx.setLineDash(isNear ? [] : [8, 6]);
  ctx.beginPath();
  ctx.arc(st.x, st.y, (st.radius + (isNear ? 24 : 16)) * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Floating Station Plate + [E] Prompt
  const labelY = st.y + st.radius + 26;
  ctx.globalAlpha = 1;
  ctx.fillStyle = isNear ? '#090a0e' : 'rgba(9, 10, 14, 0.82)';
  ctx.fillRect(st.x - 74, labelY - 13, 148, 22);
  ctx.strokeStyle = isNear ? color : '#3a3e47';
  ctx.lineWidth = isNear ? 2 : 1;
  ctx.strokeRect(st.x - 74, labelY - 13, 148, 22);
  ctx.fillStyle = isNear ? color : '#e5dfd2';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(isNear ? `[E] ${st.shortLabel}` : `${st.glyph} ${st.shortLabel}`, st.x, labelY + 2);
  ctx.restore();
}

function drawBlacksmithForge(ctx: CanvasRenderingContext2D, st: HubStationDef, clock: number): void {
  // 2.5D Industrial Anvil & Glowing Hearth
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(st.x, st.y + 18, 44, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Furnace hearth
  ctx.fillStyle = '#241b19';
  ctx.fillRect(st.x - 32, st.y - 38, 64, 34);
  ctx.strokeStyle = '#060609';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(st.x - 32, st.y - 38, 64, 34);

  // Blazing core
  const heat = 0.72 + 0.25 * Math.sin(clock * 6.5);
  ctx.fillStyle = `rgba(251, 146, 60, ${heat})`;
  ctx.fillRect(st.x - 20, st.y - 26, 40, 16);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(st.x - 10, st.y - 22, 20, 8);

  // Anvil pedestal
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(st.x - 24, st.y + 2);
  ctx.lineTo(st.x + 26, st.y + 2);
  ctx.lineTo(st.x + 18, st.y + 16);
  ctx.lineTo(st.x - 18, st.y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawContractBoard(ctx: CanvasRenderingContext2D, st: HubStationDef, activeCount: number, claimable: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(st.x - 36, st.y + 12, 72, 14);
  ctx.fillStyle = '#1d1a16';
  ctx.fillRect(st.x - 34, st.y - 34, 68, 48);
  ctx.strokeStyle = '#c9973e';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(st.x - 34, st.y - 34, 68, 48);

  // Pinned contract slips
  const colors = ['#fb923c', '#a855f7', '#38bdf8', '#a3e635'];
  for (let i = 0; i < 4; i++) {
    const px = st.x - 26 + (i % 2) * 28;
    const py = st.y - 26 + Math.floor(i / 2) * 19;
    ctx.fillStyle = i < activeCount ? colors[i] : '#3a3e47';
    ctx.fillRect(px, py, 22, 14);
  }
  if (claimable > 0) {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(st.x + 32, st.y - 32, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#060609';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('!', st.x + 32, st.y - 28);
  }
  ctx.restore();
}

function drawCartographerTable(ctx: CanvasRenderingContext2D, st: HubStationDef, clock: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(st.x, st.y + 16, 42, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#122120';
  ctx.fillRect(st.x - 36, st.y - 24, 72, 42);
  ctx.strokeStyle = '#2ea893';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(st.x - 36, st.y - 24, 72, 42);

  // Glowing 5-Act constellation line on map parchment
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  const pts = [[-24, 6], [-12, -8], [0, 4], [13, -10], [24, 0]];
  pts.forEach(([dx, dy], idx) => {
    if (idx === 0) ctx.moveTo(st.x + dx, st.y + dy);
    else ctx.lineTo(st.x + dx, st.y + dy);
  });
  ctx.stroke();
  pts.forEach(([dx, dy], idx) => {
    ctx.fillStyle = idx === Math.floor(clock * 2) % 5 ? '#fbbf24' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(st.x + dx, st.y + dy, 3, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawTrainingDummy(ctx: CanvasRenderingContext2D, hub: CityHubState, clock: number): void {
  const d = hub.dummy;
  ctx.save();
  ctx.translate(d.x + d.recoilKick, d.y);
  ctx.scale(d.squashX, d.squashY);

  // Target yard concentric rings
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, d.radius + 26, 0, Math.PI * 2);
  ctx.stroke();

  // Armored mannequin silhouette
  ctx.fillStyle = d.hitFlashTimer > 0 ? '#ffffff' : d.mode === 'boss' ? '#581c87' : d.mode === 'armored' ? '#334155' : '#292524';
  ctx.strokeStyle = d.mode === 'boss' ? '#e11d48' : d.mode === 'armored' ? '#38bdf8' : '#f43f5e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Bullseye core
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Active shield halo
  if (d.shield > 0) {
    ctx.strokeStyle = d.shieldFlashTimer > 0 ? '#ffffff' : '#38bdf8';
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.72 + 0.18 * Math.sin(clock * 6);
    ctx.beginPath();
    ctx.arc(0, 0, d.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Overhead Telemetry: Mode, Shield bar, Live DPS & Status Pips
  ctx.save();
  const topY = d.y - d.radius - 30;
  const modeTag = d.mode === 'boss' ? 'JEFE (CAP 14%)' : d.mode === 'armored' ? 'BLINDADO' : 'NORMAL';
  ctx.fillStyle = 'rgba(9, 10, 14, 0.9)';
  ctx.fillRect(d.x - 66, topY - 22, 132, 34);
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(d.x - 66, topY - 22, 132, 34);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`DPS ${Math.round(d.dps)} · MAX ${Math.round(d.peakHit)}`, d.x, topY - 8);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(modeTag, d.x, topY + 5);

  if (d.maxShield > 0) {
    const ratio = Math.max(0, Math.min(1, d.shield / d.maxShield));
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(d.x - 44, d.y - d.radius - 14, 88, 6);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(d.x - 44, d.y - d.radius - 14, 88 * ratio, 6);
  }

  // Active status pips
  const badges: Array<{ label: string; color: string }> = [];
  if (d.burnTimer > 0) badges.push({ label: '🔥', color: '#fb923c' });
  if (d.poisonTimer > 0) badges.push({ label: '☣', color: '#a3e635' });
  if (d.freezeTimer > 0) badges.push({ label: '❄', color: '#38bdf8' });
  if (d.shockTimer > 0) badges.push({ label: '⚡', color: '#fde047' });
  badges.forEach((b, idx) => {
    ctx.fillStyle = b.color;
    ctx.font = 'bold 12px monospace';
    ctx.fillText(b.label, d.x - ((badges.length - 1) * 14) * 0.5 + idx * 14, topY - 27);
  });
  ctx.restore();
}

function drawExpeditionPortal(ctx: CanvasRenderingContext2D, hub: CityHubState, st: HubStationDef, clock: number): void {
  const act = getCampaignActById(hub.selectedActId);
  ctx.save();
  ctx.translate(st.x, st.y);

  // Outer stone dais
  ctx.fillStyle = '#11131a';
  ctx.strokeStyle = act.accentColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, st.radius + 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Swirling portal vortex rings
  for (let r = 0; r < 3; r++) {
    ctx.save();
    ctx.rotate(clock * (r % 2 === 0 ? 1.4 : -1.9) + r);
    ctx.strokeStyle = r === 0 ? act.accentColor : act.secondaryColor;
    ctx.globalAlpha = 0.72 - r * 0.16;
    ctx.lineWidth = 3 - r * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, st.radius - r * 10, 0.3, Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();
  }

  // Core Act Roman Numeral
  ctx.fillStyle = '#e5dfd2';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`ACTO ${act.roman}`, 0, 5);
  ctx.restore();

  // Act Name Banner above Portal
  ctx.save();
  ctx.fillStyle = 'rgba(9, 10, 14, 0.9)';
  ctx.fillRect(st.x - 108, st.y - st.radius - 42, 216, 24);
  ctx.strokeStyle = act.accentColor;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(st.x - 108, st.y - st.radius - 42, 216, 24);
  ctx.fillStyle = act.accentColor;
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(act.name.toUpperCase(), st.x, st.y - st.radius - 26);
  ctx.restore();
}

function drawHubNpcs(ctx: CanvasRenderingContext2D, hub: CityHubState, clock: number): void {
  for (let i = 0; i < hub.npcs.length; i++) {
    const npc = hub.npcs[i];
    const bob = Math.sin(clock * 2.8 + i * 1.3) * 2.2;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(npc.x, npc.y + 13, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cloak & shoulder silhouette
    ctx.fillStyle = '#181b24';
    ctx.strokeStyle = npc.accentColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(npc.x, npc.y + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = npc.accentColor;
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(npc.glyph, npc.x, npc.y + 4 + bob);

    ctx.fillStyle = '#d6d3cb';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(npc.name.split(' ').pop() ?? npc.name, npc.x, npc.y - 18 + bob);
    ctx.restore();
  }
}

export function drawCityHubWorld(ctx: CanvasRenderingContext2D, world: World, clock: number): void {
  const hub = getCityHubState(world);
  if (!hub) return;

  drawCitadelFloorAndWalls(ctx, hub, clock);
  drawHubEvolutionDecor(ctx, hub, clock);
  drawLightingPools(ctx, hub, clock);

  const localNear = hub.nearStationBySlot[world.localSlot] ?? null;
  const activeContracts = world.rpgProfile.activeContracts ?? [];
  const claimable = activeContracts.filter((c) => c.completed && !c.claimed).length;
  const act = getCampaignActById(hub.selectedActId);

  for (const st of hub.stations) {
    const isNear = localNear === st.id;
    const accent = st.id === 'expedition_portal' ? act.accentColor : st.accentColor;
    if (st.id === 'blacksmith_forge') drawBlacksmithForge(ctx, st, clock);
    else if (st.id === 'contract_board') drawContractBoard(ctx, st, activeContracts.length, claimable);
    else if (st.id === 'cartographer_table') drawCartographerTable(ctx, st, clock);
    else if (st.id === 'training_dummy') drawTrainingDummy(ctx, hub, clock);
    else if (st.id === 'expedition_portal') drawExpeditionPortal(ctx, hub, st, clock);
    drawStationHalo(ctx, st, accent, isNear, clock);
  }

  drawHubNpcs(ctx, hub, clock);
}
