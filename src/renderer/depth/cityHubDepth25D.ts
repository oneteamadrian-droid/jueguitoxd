/**
 * 2.5D Monumental Citadel Plaza Renderer for the Navigable City-Hub:
 * - Offscreen-baked courtyard flagstones, inlaid radial conduits, monumental north parapet with arches
 * - Flickering citadel braziers, diagonal courtyard light shafts, and drifting sunlit/ember motes
 * - Strict footY Y-sorting interleaving columns, the 5 stations, trophies, NPCs, and all 1-4 players
 *   with localized occlusion translucency when heroes walk behind tall columns.
 * Pure visual presentation (zero simulation RNG mutations, strictly deterministic).
 */
import { getCampaignActById } from '../../data/campaignActs';
import { getFurnaceFate } from '../../systems/furnace';
import { HUB_FACTION_MAP } from '../../data/factionContracts';
import type { HubFactionId } from '../../data/campaignWorldLore';
import { getCityHubState, type CityHubState } from '../../core/hub/cityHubState';
import { campaignProfileOf } from '../../core/net/hostCampaign';
import type { World } from '../../core/World';
import { hasUnreadPage } from '../../core/narrative/reyesNotebook';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { warmRoster } from '../atlas/warmFigures';
import { drawHubResidentFigure } from '../figures/hubResidents';
import { drawBrun } from '../layers/act1RoomsLayer';
import { drawSinglePlayer } from '../layers/actorsLayer';
import { lerp } from '../layers/drawUtils';
import { isVisitorAbroad } from '../../core/hub/hubVisitor';
import { appendVisitorYSortItem, drawAmarraFall, withVisitor } from './amarraFallLayer';
import {
  AMARRA_PROP_ANCHORS,
  deriveAmarraVisualPropsFromMemory,
  drawAmarraLivingProps,
  type AmarraVisualProps,
} from './amarraPropsLayer';
import { drawHubStation25D } from './cityHubStations25D';
import {
  computeActorFootY,
  computeRectFootY,
  DEPTH_25D,
  drawAnchoredShadow,
  hashUnitFloat,
  isAnyPlayerBehindBox,
  SORT_SUBLAYER,
  sortYQueue,
  type YSortableItem,
} from './depth25DMetrics';
import { paintHub } from '../regionArt/hubGround';
import { TROPHY } from '../figures/props/amarraProps';
import { MAST } from '../figures/props/hubProps';
import { MEMENTO_TABLE } from '../figures/props/mementoProps';
import { drawRegionProp } from '../layers/regionPropDraw';
import { clearHubRegionDeferredCaches } from './hubAndRegionDeferredOverhaul';
import { drawDarkStreets, drawForgeWhisper, hubLightsFor } from './hubFurnaceLight';
import { drawReyesNotebook25D } from './reyesNotebook25D';

let cachedHubKey = '';
let cachedHubCanvas: HTMLCanvasElement | null = null;

/** What is on the table is small: it has to be told apart from the door of the locker. */
const MEMENTO_SCALE = 1.4;
export function clearCityHubBakeCache(): void {
  cachedHubKey = '';
  cachedHubCanvas = null;
  clearHubRegionDeferredCaches();
}

function drawBakedCitadelBase(ctx: CanvasRenderingContext2D, hub: CityHubState): void {
  const fate = getFurnaceFate();
  const key = `${hub.width}x${hub.height}:${hub.evolutionTier}:${hub.selectedActId}:${fate ?? ''}`;
  if (typeof document !== 'undefined') {
    if (cachedHubKey !== key || !cachedHubCanvas) {
      const c = document.createElement('canvas');
      c.width = hub.width;
      c.height = hub.height;
      const octx = c.getContext('2d');
      if (octx) {
        paintHub(octx, hub, 'color', fate);
        cachedHubCanvas = c;
        cachedHubKey = key;
      }
    }
    if (cachedHubCanvas) {
      ctx.drawImage(cachedHubCanvas, 0, 0);
      return;
    }
  }
  paintHub(ctx, hub, 'color', fate);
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
  // The lighthouse still turns, because the children sleep better.
  const turn = clock * 0.16 + 0.6;
  const beam = ctx.createRadialGradient(cx, -160, 60, cx, -160, 1150);
  beam.addColorStop(0, 'rgba(255, 226, 164, 0.2)');
  beam.addColorStop(1, 'rgba(255, 226, 164, 0)');
  ctx.fillStyle = beam;
  for (const [from, half] of [[turn, 0.15], [turn, 0.07], [turn + Math.PI, 0.15], [turn + Math.PI, 0.07]]) {
    ctx.beginPath();
    ctx.moveTo(cx, -160);
    ctx.lineTo(cx + Math.cos(from - half) * 1300, -160 + Math.sin(from - half) * 1300);
    ctx.lineTo(cx + Math.cos(from + half) * 1300, -160 + Math.sin(from + half) * 1300);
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
  const lights = hubLightsFor(hub, getFurnaceFate());
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.intensity <= 0) continue;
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

function drawMast(ctx: CanvasRenderingContext2D, ob: { x: number; y: number; w: number; h: number }, occluded: boolean): void {
  const x = ob.x + ob.w * 0.5;
  ctx.save();
  drawAnchoredShadow(ctx, x + 6, ob.y + ob.h - 4, 30, 11, 0, 0.7);
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  drawRegionProp(ctx, MAST, { used: false }, '', x, ob.y + ob.h - 3);
  ctx.restore();
}

/** By the wall of names, out of the way of every station. */
const BRUN_AT_HOME = { x: 420, y: 185 } as const;
/** Where a Hub NPC touches the floor, below its centre. */
const HUB_NPC_FOOT_Y = 13;

/** Builds deterministic Y-sorted queue for City-Hub (columns, stations, trophies, NPCs, players). */
export function buildCityHubYSortQueue(
  world: World,
  hub: CityHubState,
  alpha: number,
  clock: number,
  livingProps?: AmarraVisualProps,
): YSortableItem[] {
  const queue: YSortableItem[] = [];
  const localNear = hub.nearStationBySlot[world.localSlot] ?? null;
  const localPlayer = world.players[world.localSlot] ?? world.players[0] ?? null;
  const activeContracts = campaignProfileOf(world).activeContracts ?? [];
  const claimable = activeContracts.filter((c) => c.completed && !c.claimed).length;
  const visualProps = livingProps ?? deriveAmarraVisualPropsFromMemory(getNarrativeMemory(), localPlayer);

  hub.obstacles.forEach((ob, idx) => {
    const occ = isAnyPlayerBehindBox(world, ob, DEPTH_25D.hubColumnExtrudeH);
    queue.push({
      footY: computeRectFootY(ob),
      subLayer: SORT_SUBLAYER.solid,
      stableId: 100 + idx,
      draw: (ctx) => drawMast(ctx, ob, occ),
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
        ctx.save();
        drawAnchoredShadow(ctx, tx, ty + 11, 18, 7, 0, 0.65);
        drawRegionProp(ctx, TROPHY, null, '', tx, ty + 6);
        ctx.fillStyle = '#e5dfd2';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(trophy.replace('trophy_', '').slice(0, 5).toUpperCase(), tx, ty + 20);
        ctx.restore();
      },
    });
  });

  const indoors = isVisitorAbroad(hub.visitor);
  appendVisitorYSortItem(queue, hub, clock);
  if (!indoors && (visualProps.brunState === 'desk' || getNarrativeMemory().facts.includes('act1.brun.saved'))) {
    queue.push({
      footY: BRUN_AT_HOME.y + 13,
      subLayer: SORT_SUBLAYER.actor,
      stableId: 399,
      draw: (ctx) => drawBrun(ctx, BRUN_AT_HOME.x, BRUN_AT_HOME.y, true, clock),
    });
  }

  const notebook = hub.notebook;
  if (notebook) {
    const unread = hasUnreadPage(getNarrativeMemory());
    queue.push({
      // It hangs from the column whose foot is its own `y`: just after it.
      footY: notebook.y + 0.5,
      subLayer: SORT_SUBLAYER.solid,
      stableId: 398,
      draw: (ctx) => drawReyesNotebook25D(ctx, notebook, unread, localNear === notebook.id),
    });
  }

  (indoors ? [] : hub.npcs).forEach((npc, idx) => {
    const nearNpc =
      localNear === npc.stationId ||
      (localPlayer !== null && Math.hypot(localPlayer.x - npc.x, localPlayer.y - npc.y) <= 78);
    const lookX = nearNpc && localPlayer ? localPlayer.x : hub.spawnPoint.x;
    const facing = lookX >= npc.x ? 0 : Math.PI;
    queue.push({
      footY: npc.y + HUB_NPC_FOOT_Y,
      subLayer: SORT_SUBLAYER.actor,
      stableId: 400 + idx,
      draw: (ctx) => {
        drawHubResidentFigure(ctx, npc.id, npc.x, npc.y, clock + idx * 0.41, {
          facing,
          near: nearNpc,
          accentColor: npc.accentColor,
          label: npc.name.split(' ').pop() ?? npc.name,
          withSuitcases: npc.id === 'npc_seren' ? visualProps.serenArrivedWithSuitcases !== false : undefined,
        });
      },
    });
  });

  const seen = getNarrativeMemory().endingsSeen ?? [];
  if (seen.length > 0) {
    const at = AMARRA_PROP_ANCHORS.mementos;
    queue.push({
      footY: at.y,
      subLayer: SORT_SUBLAYER.solid,
      stableId: 397,
      draw: (ctx) => {
        drawAnchoredShadow(ctx, at.x, at.y, 62, 11, 0, 0.6);
        ctx.save();
        ctx.translate(at.x, at.y);
        ctx.scale(MEMENTO_SCALE, MEMENTO_SCALE);
        drawRegionProp(ctx, MEMENTO_TABLE, { seen }, seen.join(), 0, 0);
        ctx.restore();
      },
    });
  }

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

/** Full 2.5D City-Hub render pass (baked citadel, living Amarra props, lighting/shafts, Y-sorted actors/stations, motes). */
export function drawCityHubWorld25D(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  clock: number,
  livingProps?: AmarraVisualProps,
): void {
  const hub = getCityHubState(world);
  if (!hub) return;
  const localPlayer = world.players[world.localSlot] ?? world.players[0] ?? null;
  const visualProps = withVisitor(livingProps ?? deriveAmarraVisualPropsFromMemory(getNarrativeMemory(), localPlayer), hub);
  drawBakedCitadelBase(ctx, hub);
  drawHubAtmosphereAndBanners(ctx, hub, clock);
  drawAmarraLivingProps(ctx, visualProps, clock);
  drawAmarraFall(ctx, hub, getNarrativeMemory(), clock);
  const queue = buildCityHubYSortQueue(world, hub, alpha, clock, visualProps);
  for (let i = 0; i < queue.length; i++) queue[i].draw(ctx);
  drawDarkStreets(ctx, getFurnaceFate(), clock);
  drawForgeWhisper(ctx, world, hub);
  warmRoster();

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
