/**
 * 2.5D Monumental Citadel Plaza Renderer for the Navigable City-Hub:
 * - Offscreen-baked courtyard flagstones, inlaid radial conduits, monumental north parapet with arches
 * - Flickering citadel braziers, diagonal courtyard light shafts, and drifting sunlit/ember motes
 * - Strict footY Y-sorting interleaving columns, the 5 stations, trophies, NPCs, and all 1-4 players
 *   with localized occlusion translucency when heroes walk behind tall columns.
 * Pure visual presentation (zero simulation RNG mutations, strictly deterministic).
 */
import { getFurnaceFate } from '../../systems/furnace';
import { getReduceMotionPreference } from '../../systems/atmosphereAndCamera';
import { HUB_FACTION_MAP } from '../../data/factionContracts';
import type { HubFactionId } from '../../data/campaignWorldLore';
import { ACT1_LAMP_HOT_HEX, FIGURE_HEX, NIGHT_HEX, PROP_HEX } from '../../data/visualPalette';
import { getCityHubState, type CityHubState } from '../../core/hub/cityHubState';
import { campaignProfileOf } from '../../core/net/hostCampaign';
import type { World } from '../../core/World';
import { hasUnreadPage } from '../../core/narrative/reyesNotebook';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { warmRoster } from '../atlas/warmFigures';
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
import { drawAmarraGrade, drawAmarraWeather } from './amarraSky';
import { appendNeighbours, drawOverheard } from './hubNeighbours';
import { drawHubStation25D } from './cityHubStations25D';
import {
  computeActorFootY,
  computeRectFootY,
  DEPTH_25D,
  drawAnchoredShadow,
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
  const { width, height, wallThickness: wt } = hub;
  const cx = hub.spawnPoint.x;
  const still = getReduceMotionPreference();
  const tClock = still ? 0 : clock;

  ctx.save();
  ctx.beginPath();
  ctx.rect(wt, wt, width - wt * 2, height - wt * 2);
  ctx.clip();
  // The lighthouse still turns, because the children sleep better.
  const turn = tClock * 0.16 + 0.6;
  const beam = ctx.createRadialGradient(cx, -160, 60, cx, -160, 1150);
  beam.addColorStop(0, `${ACT1_LAMP_HOT_HEX}1c`);
  beam.addColorStop(1, `${ACT1_LAMP_HOT_HEX}00`);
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
    const sway = still ? 0 : Math.sin(tClock * 2.1 + idx) * 1.8;
    ctx.save();
    ctx.fillStyle = NIGHT_HEX;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(bx - 10, by + 5, 28, 44);
    ctx.globalAlpha = 1;
    ctx.fillStyle = PROP_HEX.iron;
    ctx.fillRect(bx - 19, by - 2, 38, 4);
    ctx.fillStyle = FIGURE_HEX.ink;
    ctx.beginPath();
    ctx.moveTo(bx - 16, by + 2);
    ctx.lineTo(bx + 16, by + 2);
    ctx.lineTo(bx + 15 + sway, by + 44);
    ctx.lineTo(bx + sway, by + 37);
    ctx.lineTo(bx - 15 + sway, by + 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = def.accentColor;
    ctx.globalAlpha = 0.76;
    ctx.fillRect(bx - 12, by + 5, 24, 28);
    ctx.fillStyle = FIGURE_HEX.ink;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(bx - 12, by + 17, 24, 4);
    ctx.restore();
  });

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const lights = hubLightsFor(hub, getFurnaceFate());
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.intensity <= 0) continue;
    const rad = l.radius * (still ? 1 : 0.94 + 0.06 * Math.sin(tClock * 3.1 + i * 1.7));
    const grad = ctx.createRadialGradient(l.x, l.y, 8, l.x, l.y, rad);
    grad.addColorStop(0, l.color);
    grad.addColorStop(1, `${NIGHT_HEX}00`);
    ctx.globalAlpha = l.intensity * 0.84;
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

  const localPlayerPos = localPlayer
    ? { x: lerp(localPlayer.prevX, localPlayer.x, alpha), y: lerp(localPlayer.prevY, localPlayer.y, alpha) }
    : null;

  hub.stations.forEach((st, idx) => {
    queue.push({
      footY: st.y + 18,
      subLayer: SORT_SUBLAYER.solid,
      stableId: 200 + idx,
      draw: (ctx) =>
        drawHubStation25D(ctx, hub, st, localNear === st.id, activeContracts.length, claimable, clock, localPlayerPos),
    });
  });

  hub.trophies.slice(0, 5).forEach((_trophy, idx) => {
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

  appendNeighbours(queue, hub, visualProps, getNarrativeMemory(), localPlayer, clock);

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

/** Full 2.5D City-Hub render pass (baked hull decks, hour grade, lamps, living props, Y-sorted actors/stations, weather). */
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
  drawAmarraGrade(ctx, hub, clock);
  drawHubAtmosphereAndBanners(ctx, hub, clock);
  drawAmarraLivingProps(ctx, visualProps, clock);
  drawAmarraFall(ctx, hub, getNarrativeMemory(), clock);
  const queue = buildCityHubYSortQueue(world, hub, alpha, clock, visualProps);
  for (let i = 0; i < queue.length; i++) queue[i].draw(ctx);
  drawDarkStreets(ctx, getFurnaceFate(), clock);
  drawForgeWhisper(ctx, world, hub);
  drawAmarraWeather(ctx, hub, clock);
  drawOverheard(ctx, hub, visualProps, getNarrativeMemory(), localPlayer);
  warmRoster();
}
