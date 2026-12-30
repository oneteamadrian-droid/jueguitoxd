/**
 * Things to use in the connected maps, drawn as the objects they are: camps, radios, altars, levers, lamps and doors.
 * Everything that stands joins the depth queue, so actors walk in front of it and behind it. The figures carry their
 * own light: nothing here adds a disc to the emission channel.
 */
import type { World } from '../../core/World';
import type { InteractableNodeEntityIR, SectorGateEntityIR, WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import { ORDER_9_NODE_ID } from '../../data/act1CentinelaData';
import { resolveRegionObject, type RegionObjectId } from '../../data/regionObjects';
import { PROP_GLOW_HEX, PROP_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { areActiveAct1PropsRevealed, getActiveAct1RoomProps } from '../../systems/act1RoomsSystem';
import { isInertBastionNode } from '../../systems/bastionCentinelaZone';
import { areRegionDoorsHeld } from '../../systems/regionRoomFight';
import { isStoryOwnedNode } from '../../systems/story/storyBeatDriver';
import { getWagonBox, getWagonTrack, WAGON_LEVER_REACH_PX } from '../../systems/regionWagon';
import { getActiveWorldRegion, isRegionGateUnlocked } from '../../systems/worldRegionRuntime';
import { figureTopPx, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { STOREROOM } from '../figures/brunFigure';
import { BREAKER, CAMP, DOOR, FALLEN_RIFLES, FLOOR_LANTERN, FORGE, LAMP_POST, MEMORIAL_POST, RADIO, SIGNPOST, SUPPLY_CRATE, TABLE, TABLE_LAMP, TRAPPED_CRATE } from '../figures/props/campProps';
import { LAMPS } from '../figures/props/lampProps';
import { GATE, type GateSide } from '../figures/props/gateProps';
import { ALTAR, ARCH, BELL, CONSOLE, LEVER, NAME_MACHINE, RECORDER, STANDARDS, STANDING_STONE, VALVE } from '../figures/props/machineProps';
import { PROP_RADIUS, type PropLook } from '../figures/props/propKit';
import { materialsAt, resolveRoomLook } from '../regionArt/roomLook';
import { drawRegionProp, FOOT_PX } from './regionPropDraw';
import { drawRoomMachineName } from './roomMachineLayer';
import { appendYardYSortItems } from './yardObjectsLayer';

const OBJECTS: Readonly<Record<RegionObjectId, Figure<PropLook>>> = {
  camp: CAMP,
  forge: FORGE,
  radio: RADIO,
  signpost: SIGNPOST,
  supply: SUPPLY_CRATE,
  trapped: TRAPPED_CRATE,
  breaker: BREAKER,
  door: DOOR,
  post: MEMORIAL_POST,
  rifles: FALLEN_RIFLES,
  table: TABLE,
  table_lamp: TABLE_LAMP,
  lamp_post: LAMP_POST,
  console: CONSOLE,
  name_machine: NAME_MACHINE,
  altar: ALTAR,
  arch: ARCH,
  bell: BELL,
  recorder: RECORDER,
  stone: STANDING_STONE,
  valve: VALVE,
  standards: STANDARDS,
};
/** Half width of the shade under each object, in world px. */
const SHADE: Partial<Record<RegionObjectId, number>> = { camp: 78, forge: 60, table: 62, rifles: 54, name_machine: 60, altar: 50, arch: 58, console: 52, valve: 56, standards: 50 };
/** Objects with a flame or something that turns. The others keep one single picture. */
const ALIVE: ReadonlySet<RegionObjectId> = new Set(['camp', 'forge', 'altar', 'arch', 'recorder', 'standards']);

const LABEL_REACH_PX = 200;
const STOREROOM_NODE_ID = 'bastion_b2_brun_storeroom';
/** A lamp this close to an object is the lantern left beside it. */
const LANTERN_REACH_PX = 60;

export function resolveGateSide(sector: Pick<WorldSectorIR, 'widthPx' | 'heightPx'>, gate: Pick<SectorGateEntityIR, 'x' | 'y' | 'width' | 'height'>): GateSide {
  if (gate.width >= gate.height) return gate.y + gate.height * 0.5 < sector.heightPx * 0.5 ? 'n' : 's';
  return gate.x + gate.width * 0.5 < sector.widthPx * 0.5 ? 'w' : 'e';
}

/** The prop of a finished Act 1 room stands on its own node: one thing, one drawing. */
function isTakenByAct1Prop(world: World, node: InteractableNodeEntityIR): boolean {
  return areActiveAct1PropsRevealed(world) && getActiveAct1RoomProps(world).some((p) => Math.hypot(p.x - node.x, p.y - node.y) < 24);
}

function isNodeDrawn(world: World, node: InteractableNodeEntityIR): boolean {
  return node.nodeId !== ORDER_9_NODE_ID && !isStoryOwnedNode(world, node.nodeId) && !isTakenByAct1Prop(world, node);
}

function appendGates(queue: YSortableItem[], world: World, sector: WorldSectorIR, isOpen: (g: SectorGateEntityIR) => boolean): void {
  sector.gates.forEach((g, i) => {
    const side = resolveGateSide(sector, g);
    const shut = !isOpen(g);
    const x = side === 'w' ? g.x : side === 'e' ? g.x + g.width : g.x + g.width * 0.5;
    const footY = side === 'n' ? g.y : g.y + g.height;
    queue.push({
      footY: side === 's' ? footY : g.y,
      subLayer: SORT_SUBLAYER.rubble,
      stableId: 100 + i,
      draw: (ctx) => drawRegionProp(ctx, GATE, { side, shut }, `${side}${shut ? 1 : 0}`, x, footY),
    });
  });
}

/** A lamp hangs on a wall, stands on its own, or is the lantern beside the thing it lights. */
function appendLamps(queue: YSortableItem[], sector: WorldSectorIR): void {
  const look = resolveRoomLook(sector);
  sector.lights.forEach((l, i) => {
    const cell = sector.collisionGrid[Math.floor(l.y / sector.tileSize) * sector.cols + Math.floor(l.x / sector.tileSize)];
    if (cell === REGION_CELL.PIT) return;
    const lamps = LAMPS[materialsAt(sector, look, l.x, l.y).cover];
    const near = [...sector.interactables, ...sector.switches].some((n) => Math.hypot(n.x - l.x, n.y - l.y) < LANTERN_REACH_PX);
    const figure = cell !== REGION_CELL.EMPTY && cell !== REGION_CELL.BRIDGE ? lamps.wall : near ? FLOOR_LANTERN : lamps.post;
    const x = l.x + (near ? 50 : 0);
    const footY = l.y + (near ? 34 : 12);
    queue.push({
      footY,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 200 + i,
      draw: (ctx) => {
        if (figure !== lamps.wall) drawAnchoredShadow(ctx, x, footY, near ? 8 : 14, 4, 0, 0.6);
        drawRegionProp(ctx, figure, { used: false }, '', x, footY);
      },
    });
  });
}

export function appendRegionObjectYSortItems(queue: YSortableItem[], world: World, clock: number): void {
  const active = getActiveWorldRegion(world);
  if (!active) return;
  const { sector, state } = active;
  const held = areRegionDoorsHeld(world);
  appendGates(queue, world, sector, (g) => !held && isRegionGateUnlocked(state, g.lockKey));
  appendLamps(queue, sector);
  appendYardYSortItems(queue, world, sector, state, clock);
  queue.push({ footY: sector.heightPx * 2, subLayer: SORT_SUBLAYER.overhead, stableId: 99, draw: (ctx) => drawRegionNames(ctx, world) });
  sector.switches.forEach((sw, i) => {
    const thrown = state.unlockedShortcuts.includes(sw.unlocksGateKey);
    const footY = sw.y + FOOT_PX;
    queue.push({
      footY,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 300 + i,
      draw: (ctx) => {
        drawAnchoredShadow(ctx, sw.x, footY, 30, 9, 0, 0.6);
        drawRegionProp(ctx, LEVER, { thrown }, thrown ? '1' : '0', sw.x, footY);
      },
    });
  });
  sector.interactables.forEach((n, i) => {
    if (!isNodeDrawn(world, n)) return;
    const used = state.usedInteractableIds.includes(n.nodeId);
    const id = resolveRegionObject(n.nodeId, n.nodeKind);
    const footY = n.y + FOOT_PX;
    queue.push({
      footY,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 400 + i,
      draw: (ctx) => {
        drawAnchoredShadow(ctx, n.x, footY - 2, SHADE[id] ?? 34, 12, 0, 0.62);
        if (n.nodeId === STOREROOM_NODE_ID) drawRegionProp(ctx, STOREROOM, { state: 'closed' }, 'closed', n.x, footY);
        else drawRegionProp(ctx, OBJECTS[id], { used }, used ? '1' : '0', n.x, footY, ALIVE.has(id) ? clock : 0);
      },
    });
  });
}

/** Worn plate of each threshold: arrows point the way out while the door is open. */
function drawThreshold(ctx: CanvasRenderingContext2D, g: SectorGateEntityIR, side: GateSide, open: boolean): void {
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = PROP_HEX.ironDark;
  ctx.fillRect(g.x + 6, g.y + 4, g.width - 12, g.height - 8);
  const [dx, dy] = side === 'n' ? [0, -1] : side === 's' ? [0, 1] : side === 'w' ? [-1, 0] : [1, 0];
  const cx = g.x + g.width * 0.5;
  const cy = g.y + g.height * 0.5;
  ctx.globalAlpha = open ? 0.75 : 0.3;
  ctx.strokeStyle = open ? PROP_GLOW_HEX.ready : PROP_HEX.stone;
  ctx.lineWidth = 4;
  for (const s of [-9, 5]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * s - dy * 15 - dx * 7, cy + dy * s - dx * 15 - dy * 7);
    ctx.lineTo(cx + dx * (s + 7), cy + dy * (s + 7));
    ctx.lineTo(cx + dx * s + dy * 15 - dx * 7, cy + dy * s + dx * 15 - dy * 7);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Thresholds and where each door leads, on the ground. */
export function drawRegionThresholds(ctx: CanvasRenderingContext2D, world: World): void {
  const active = getActiveWorldRegion(world);
  if (!active) return;
  const { sector, state } = active;
  const held = areRegionDoorsHeld(world);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 11px monospace';
  for (const g of sector.gates) {
    const keyed = isRegionGateUnlocked(state, g.lockKey);
    const open = keyed && !held;
    const side = resolveGateSide(sector, g);
    drawThreshold(ctx, g, side, open);
    const gt = state.gateTransition?.gateId === g.id ? state.gateTransition : null;
    ctx.fillStyle = open ? PROP_GLOW_HEX.ready : UI_ROLE_HEX;
    const caption = gt && open
      ? `${gt.countdownSec.toFixed(1)} s (${gt.insideSlots.length}/${gt.aliveCount})`
      : held ? 'Despeja la sala' : g.label;
    ctx.fillText(caption, g.x + g.width * 0.5, side === 'n' ? g.y + g.height + 12 : g.y - (side === 's' ? 8 : 44));
  }
  ctx.restore();
}

/** An object says its name only when somebody comes near. Over everything that stands, or a barrel would cut it. */
export function drawRegionNames(ctx: CanvasRenderingContext2D, world: World): void {
  const active = getActiveWorldRegion(world);
  if (!active) return;
  const { sector, state } = active;
  const local = world.getLocalPlayer();
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 11px monospace';
  for (const sw of sector.switches) {
    const reach = Math.hypot(local.x - sw.x, local.y - sw.y);
    if (reach > LABEL_REACH_PX) continue;
    const thrown = state.unlockedShortcuts.includes(sw.unlocksGateKey);
    ctx.fillStyle = thrown ? PROP_GLOW_HEX.ready : UI_ROLE_HEX;
    ctx.fillText(thrown ? 'Atajo abierto' : reach <= 90 ? `[E] ${sw.label}` : sw.label, sw.x, sw.y - 62);
  }
  const wagon = getWagonBox(sector, state);
  for (const l of getWagonTrack(sector.id)?.levers ?? []) {
    const reach = Math.hypot(local.x - l.x, local.y - l.y);
    if (reach > LABEL_REACH_PX) continue;
    ctx.fillStyle = UI_ROLE_HEX;
    ctx.fillText(wagon?.moving ? 'Vagón en marcha' : reach <= WAGON_LEVER_REACH_PX ? '[E] Mover el vagón' : 'Palanca del vagón', l.x, l.y - 76);
  }
  drawRoomMachineName(ctx, world);
  for (const n of sector.interactables) {
    const reach = Math.hypot(local.x - n.x, local.y - n.y);
    if (reach > LABEL_REACH_PX || !isNodeDrawn(world, n)) continue;
    const near = !isInertBastionNode(state, n.nodeId) && reach <= n.radius + 54;
    const top = n.nodeId === STOREROOM_NODE_ID ? STOREROOM : OBJECTS[resolveRegionObject(n.nodeId, n.nodeKind)];
    ctx.fillStyle = UI_ROLE_HEX;
    ctx.globalAlpha = near ? 1 : 0.7;
    ctx.fillText(near ? `[E] ${n.label}` : n.label, n.x, n.y - figureTopPx(top, PROP_RADIUS) - 6);
  }
  ctx.restore();
}
