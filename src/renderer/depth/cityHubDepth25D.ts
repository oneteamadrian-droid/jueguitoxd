/**
 * 2.5D Monumental Citadel Plaza Renderer for the Navigable City-Hub:
 * - Offscreen-baked courtyard flagstones, inlaid radial conduits, monumental north parapet with arches
 * - Flickering citadel braziers, diagonal courtyard light shafts, and drifting sunlit/ember motes
 * - Strict footY Y-sorting interleaving columns, the 5 stations, trophies, NPCs, and all 1-4 players
 *   with localized occlusion translucency when heroes walk behind tall columns.
 * Pure visual presentation (zero simulation RNG mutations, strictly deterministic).
 */
import { getCampaignActById } from '../../data/campaignActs';
import { HUB_FACTION_MAP } from '../../data/factionContracts';
import type { HubFactionId } from '../../data/campaignWorldLore';
import { getCityHubState, type CityHubState } from '../../core/hub/cityHubState';
import type { World } from '../../core/World';
import { drawSinglePlayer } from '../layers/actorsLayer';
import { INK, lerp } from '../layers/drawUtils';
import { drawHubStation25D } from './cityHubStations25D';
import {
  computeActorFootY,
  computeRectFootY,
  DEPTH_25D,
  drawAnchoredShadow,
  hashUnitFloat,
  hashVisual32,
  isAnyPlayerBehindBox,
  SORT_SUBLAYER,
  sortYQueue,
  type YSortableItem,
} from './depth25DMetrics';

let cachedHubKey = '';
let cachedHubCanvas: HTMLCanvasElement | null = null;

export function clearCityHubBakeCache(): void {
  cachedHubKey = '';
  cachedHubCanvas = null;
}

function bakeCitadelPlaza(ctx: CanvasRenderingContext2D, hub: CityHubState): void {
  const { width, height, wallThickness: wt } = hub;
  const act = getCampaignActById(hub.selectedActId);
  const cx = hub.spawnPoint.x;
  const cy = hub.spawnPoint.y;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;

  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#141720';
  ctx.fillRect(wt, wt, innerW, innerH);

  const tile = 64;
  for (let sx = wt; sx < width - wt; sx += tile) {
    for (let sy = wt; sy < height - wt; sy += tile) {
      const h = hashVisual32(sx, sy, 771 + hub.evolutionTier) % 8;
      if (h === 0 || h === 1) {
        ctx.fillStyle = 'rgba(5, 6, 10, 0.16)';
        ctx.fillRect(sx, sy, tile, tile);
      } else if (h === 2) {
        ctx.fillStyle = 'rgba(229, 223, 210, 0.032)';
        ctx.fillRect(sx, sy, tile, tile);
      }
    }
  }

  ctx.strokeStyle = 'rgba(5, 6, 10, 0.52)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = wt + tile; x < width - wt; x += tile) {
    ctx.moveTo(x, wt);
    ctx.lineTo(x, height - wt);
  }
  for (let y = wt + tile; y < height - wt; y += tile) {
    ctx.moveTo(wt, y);
    ctx.lineTo(width - wt, y);
  }
  ctx.stroke();

  ctx.save();
  ctx.strokeStyle = hub.evolutionTier >= 3 ? 'rgba(201, 151, 62, 0.36)' : 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 4;
  for (const st of hub.stations) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(st.x, st.y);
    ctx.stroke();
  }
  ctx.strokeStyle = hub.evolutionTier >= 2 ? 'rgba(201, 151, 62, 0.45)' : 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.arc(cx, cy, 136, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const northAO = ctx.createLinearGradient(0, wt, 0, wt + 42);
  northAO.addColorStop(0, 'rgba(4, 5, 9, 0.66)');
  northAO.addColorStop(1, 'rgba(4, 5, 9, 0)');
  ctx.fillStyle = northAO;
  ctx.fillRect(wt, wt, innerW, 42);

  const parapetH = Math.max(16, Math.round(wt * 0.45));
  const facadeH = wt - parapetH;
  ctx.fillStyle = '#0c0e14';
  ctx.fillRect(0, 0, width, wt);
  ctx.fillRect(0, height - wt, width, wt);
  ctx.fillRect(0, 0, wt, height);
  ctx.fillRect(width - wt, 0, wt, height);

  ctx.fillStyle = '#252a36';
  ctx.fillRect(3, 3, width - 6, parapetH);
  ctx.fillStyle = '#181c26';
  ctx.fillRect(wt, parapetH + 2, innerW, facadeH - 2);

  for (let ax = wt + 88; ax < width - wt - 60; ax += 132) {
    ctx.fillStyle = '#0b0d13';
    ctx.beginPath();
    ctx.arc(ax, wt - 2, 22, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(201, 151, 62, 0.25)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(229, 223, 210, 0.22)';
  ctx.fillRect(wt, parapetH, innerW, 1.8);
  ctx.fillStyle = act.accentColor;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(cx - 180, parapetH - 4, 360, 4);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.strokeRect(wt, wt, innerW, innerH);
}

function drawBakedCitadelBase(ctx: CanvasRenderingContext2D, hub: CityHubState): void {
  const key = `${hub.width}x${hub.height}:${hub.evolutionTier}:${hub.selectedActId}`;
  if (typeof document !== 'undefined') {
    if (cachedHubKey !== key || !cachedHubCanvas) {
      const c = document.createElement('canvas');
      c.width = hub.width;
      c.height = hub.height;
      const octx = c.getContext('2d');
      if (octx) {
        bakeCitadelPlaza(octx, hub);
        cachedHubCanvas = c;
        cachedHubKey = key;
      }
    }
    if (cachedHubCanvas) {
      ctx.drawImage(cachedHubCanvas, 0, 0);
      return;
    }
  }
  bakeCitadelPlaza(ctx, hub);
}

function drawHubAtmosphereAndBanners(ctx: CanvasRenderingContext2D, hub: CityHubState, clock: number): void {
  const act = getCampaignActById(hub.selectedActId);
  const { width, height, wallThickness: wt } = hub;
  const cx = hub.spawnPoint.x;
  const cy = hub.spawnPoint.y;

  if (hub.evolutionTier > 0) {
    const pulse = 0.2 + 0.08 * Math.sin(clock * 2.2);
    const r = 112 + hub.evolutionTier * 15;
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
    grad.addColorStop(0, `rgba(201, 151, 62, ${pulse.toFixed(3)})`);
    grad.addColorStop(1, 'rgba(201, 151, 62, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(wt, wt, width - wt * 2, height - wt * 2);
  ctx.clip();
  for (let i = 0; i < 3; i++) {
    const bx = wt + 180 + i * 320;
    const shimmer = 0.055 + 0.015 * Math.sin(clock * 1.2 + i * 1.7);
    ctx.fillStyle = `rgba(246, 232, 198, ${shimmer.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(bx, wt);
    ctx.lineTo(bx + 128, wt);
    ctx.lineTo(bx - 70, height - wt);
    ctx.lineTo(bx - 198, height - wt);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  hub.bannerFactions.slice(0, 5).forEach((fid, idx) => {
    const def = HUB_FACTION_MAP[fid as HubFactionId];
    if (!def) return;
    const bx = 200 + idx * 92 + (idx >= 3 ? 460 : 0);
    const by = wt - 2;
    const sway = Math.sin(clock * 2.1 + idx) * 1.8;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(bx - 10, by + 5, 28, 44);
    ctx.fillStyle = '#475569';
    ctx.fillRect(bx - 19, by - 2, 38, 4);
    ctx.fillStyle = '#0b0c10';
    ctx.beginPath();
    ctx.moveTo(bx - 16, by + 2);
    ctx.lineTo(bx + 16, by + 2);
    ctx.lineTo(bx + 15 + sway, by + 44);
    ctx.lineTo(bx + sway, by + 37);
    ctx.lineTo(bx - 15 + sway, by + 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = def.accentColor;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(bx - 12, by + 5, 24, 28);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#060609';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(def.glyph, bx, by + 25);
    ctx.restore();
  });

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < hub.lights.length; i++) {
    const l = hub.lights[i];
    const color = i === 0 ? act.accentColor : l.color;
    const rad = l.radius * (0.93 + 0.07 * Math.sin(clock * 3.1 + i * 1.7));
    const grad = ctx.createRadialGradient(l.x, l.y, 8, l.x, l.y, rad);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = l.intensity * (0.86 + hub.evolutionTier * 0.04);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(l.x, l.y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCitadelColumn25D(
  ctx: CanvasRenderingContext2D,
  ob: { x: number; y: number; w: number; h: number },
  occluded: boolean,
  clock: number,
): void {
  const extrudeH = DEPTH_25D.hubColumnExtrudeH;
  const topY = ob.y - extrudeH;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 5, 10, 0.55)';
  ctx.fillRect(ob.x + 8, ob.y + 8, ob.w + 6, ob.h + 6);
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;

  ctx.fillStyle = '#1b202b';
  ctx.fillRect(ob.x, topY, ob.w, ob.h + extrudeH);
  ctx.fillStyle = 'rgba(5, 6, 10, 0.44)';
  ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
  ctx.fillStyle = '#2f3648';
  ctx.fillRect(ob.x + 2, topY + 2, ob.w - 4, ob.h - 2);
  ctx.fillStyle = 'rgba(229, 223, 210, 0.24)';
  ctx.fillRect(ob.x + 3, topY + 2, ob.w - 6, 2);

  const flame = Math.sin(clock * 9 + ob.x * 0.04) * 2;
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(ob.x + ob.w * 0.5, ob.y + ob.h * 0.45, 5.5 + flame * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(ob.x + ob.w * 0.5 - 2, ob.y + ob.h * 0.45 - 2, 4, 4);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.strokeRect(ob.x, topY, ob.w, ob.h + extrudeH);
  ctx.restore();
}

/** Builds deterministic Y-sorted queue for City-Hub (columns, stations, trophies, NPCs, players). */
export function buildCityHubYSortQueue(world: World, hub: CityHubState, alpha: number, clock: number): YSortableItem[] {
  const queue: YSortableItem[] = [];
  const localNear = hub.nearStationBySlot[world.localSlot] ?? null;
  const activeContracts = world.rpgProfile.activeContracts ?? [];
  const claimable = activeContracts.filter((c) => c.completed && !c.claimed).length;

  hub.obstacles.forEach((ob, idx) => {
    const occ = isAnyPlayerBehindBox(world, ob, DEPTH_25D.hubColumnExtrudeH);
    queue.push({
      footY: computeRectFootY(ob),
      subLayer: SORT_SUBLAYER.solid,
      stableId: 100 + idx,
      draw: (ctx) => drawCitadelColumn25D(ctx, ob, occ, clock),
    });
  });

  hub.stations.forEach((st, idx) => {
    queue.push({
      footY: st.y + 18,
      subLayer: SORT_SUBLAYER.solid,
      stableId: 200 + idx,
      draw: (ctx) => drawHubStation25D(ctx, hub, st, localNear === st.id, activeContracts.length, claimable, clock),
    });
  });

  hub.trophies.slice(0, 5).forEach((trophy, idx) => {
    const tx = 530 + idx * 65;
    const ty = 716;
    queue.push({
      footY: ty + 10,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 300 + idx,
      draw: (ctx) => {
        const glow = 0.5 + 0.28 * Math.sin(clock * 3 + idx);
        ctx.save();
        drawAnchoredShadow(ctx, tx, ty + 11, 18, 7, 0, 0.65);
        ctx.fillStyle = '#1b1f29';
        ctx.strokeStyle = '#c9973e';
        ctx.lineWidth = 1.6;
        ctx.fillRect(tx - 16, ty - 22, 32, 30);
        ctx.strokeRect(tx - 16, ty - 22, 32, 30);
        ctx.fillStyle = `rgba(251, 191, 36, ${glow.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(tx, ty - 14 - Math.sin(clock * 3.5 + idx) * 2.5, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e5dfd2';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(trophy.replace('trophy_', '').slice(0, 5).toUpperCase(), tx, ty + 20);
        ctx.restore();
      },
    });
  });

  hub.npcs.forEach((npc, idx) => {
    queue.push({
      footY: npc.y + 13,
      subLayer: SORT_SUBLAYER.actor,
      stableId: 400 + idx,
      draw: (ctx) => {
        const z = 3 + Math.sin(clock * 2.8 + idx * 1.3) * 2.2;
        ctx.save();
        drawAnchoredShadow(ctx, npc.x, npc.y + 13, 14, 6, z, 0.68);
        ctx.fillStyle = '#181b24';
        ctx.strokeStyle = npc.accentColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(npc.x, npc.y - z, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = npc.accentColor;
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(npc.glyph, npc.x, npc.y + 4 - z);
        ctx.fillStyle = '#d6d3cb';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(npc.name.split(' ').pop() ?? npc.name, npc.x, npc.y - 18 - z);
        ctx.restore();
      },
    });
  });

  const squad = world.players.length > 1;
  world.players.forEach((p) => {
    const py = lerp(p.prevY, p.y, alpha);
    queue.push({
      footY: computeActorFootY(py, p.radius),
      subLayer: SORT_SUBLAYER.actor,
      stableId: 900 + p.slot,
      draw: (ctx) => drawSinglePlayer(ctx, world, p, alpha, squad, clock),
    });
  });

  return sortYQueue(queue);
}

/** Full 2.5D City-Hub render pass (baked citadel, lighting/shafts, Y-sorted actors/stations, motes). */
export function drawCityHubWorld25D(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  clock: number,
): void {
  const hub = getCityHubState(world);
  if (!hub) return;
  drawBakedCitadelBase(ctx, hub);
  drawHubAtmosphereAndBanners(ctx, hub, clock);
  const queue = buildCityHubYSortQueue(world, hub, alpha, clock);
  for (let i = 0; i < queue.length; i++) queue[i].draw(ctx);

  const innerW = hub.width - hub.wallThickness * 2;
  const innerH = hub.height - hub.wallThickness * 2;
  ctx.save();
  for (let i = 0; i < 20; i++) {
    const u = hashUnitFloat(9012, i * 3 + 1);
    const v = hashUnitFloat(9012, i * 3 + 2);
    const x = hub.wallThickness + (((u * innerW - clock * 9) % innerW) + innerW) % innerW;
    const y = hub.wallThickness + (((v * innerH - clock * 7) % innerH) + innerH) % innerH;
    ctx.globalAlpha = 0.24 + 0.3 * Math.sin(clock * 2.5 + i);
    ctx.fillStyle = i % 3 === 0 ? '#fbbf24' : '#e5dfd2';
    ctx.fillRect(x, y, 2.2, 2.2);
  }
  ctx.restore();
}
