/**
 * Unified 2.5D Y-Sorted World Layer:
 * Strictly sorts extruded obstacles, tactical interactable props, hazards, corner braziers,
 * sanctuary stations, NPCs, weapon pedestals, pickups, turrets, companion pet, enemies,
 * and players by footY with stable tie-breaking and localized player occlusion translucency.
 */
import { queueCover } from '../atlas/actorFrameQueue';
import { warmRoomFigures } from '../atlas/warmFigures';
import { drawAct1RoomProp } from '../layers/act1RoomsLayer';
import { appendRegionObjectYSortItems } from '../layers/regionObjectsLayer';
import { appendStoryRoomYSortItems } from '../layers/storyRoomLayer';
import { isSquadAllyOccupiedByStoryRoom } from '../../systems/storyRoomSystem';
import { drawDroppedShield } from '../layers/duelShieldLayer';
import { drawLampPanel } from '../layers/lampPanelLayer';
import { areRoomLampsOut } from '../../data/roomLight';
import { isHiddenInDark } from '../../data/stalkRoom';
import { areActiveAct1PropsRevealed, getActiveAct1RoomProps } from '../../systems/act1RoomsSystem';
import type { AestheticThemeConfig, BiomePalette } from '../../core/config';
import type { BiomeId, ObstacleRect, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import {
  getWorldTacticalProps,
  isNearInteractableTacticalProp,
  isSolidTacticalProp,
} from '../../core/world/tacticalRoomProps';
import { appendTradeTools } from '../layers/tradeToolsLayer';
import { drawPet, drawSinglePlayer } from '../layers/actorsLayer';
import { getCompanions } from '../../systems/companions';
import { drawCompanion } from '../layers/companionLayer';
import { appendLineYSortItems } from '../layers/lineSoldierLayer';
import { drawSquadAlly } from '../layers/squadAllyLayer';
import {
  getRoomCornerLightAnchors,
  type CornerLightAnchor,
} from '../layers/arenaPropsLayer';
import { drawSingleHazard, drawSinglePickup } from '../layers/combatFieldLayer';
import { drawNarrativeShrine } from '../layers/doorsAndSecretsLayer';
import { lerp } from '../layers/drawUtils';
import { drawSingleEnemy } from '../layers/enemiesLayer';
import { drawFallenEchoCharges } from '../layers/fallenEchoLayer';
import { drawRoomNpc, drawWeaponDrop } from '../layers/npcStationsLayer';
import { drawReyes, isReyesDrawn } from '../layers/reyesLayer';
import { drawYhara } from '../layers/yharaLayer';
import { drawTruceDroppedWeapon, drawTruceShots, truceShotsFootY } from '../layers/truceLayer';
import { getTruceDroppedWeapon } from '../../systems/truceState';
import { isYharaDrawn } from '../../systems/yharaState';
import { drawBonusAltar, drawChallengeObelisk, drawGashaponMachine } from '../layers/sanctuaryStationsLayer';
import { OBSTACLE_HEIGHT, appendArenaDressing, drawArenaObstacle } from '../layers/arenaObjectsLayer';
import {
  computeActorFootY,
  computePropFootY,
  computeRectFootY,
  DEPTH_25D,
  drawAnchoredShadow,
  isAnyPlayerBehindBox,
  SORT_SUBLAYER,
  sortYQueue,
  type YSortableItem,
} from './depth25DMetrics';
import { getArenaLook } from '../regionArt/arenaBake';
import { drawTacticalProp25D } from './tacticalPropsRender25D';
import { appendStoryFigureYSortItems } from '../layers/storyMarkerLayer';
import { appendStageYSortItems, isPlayingPart } from '../layers/stageLayer';

function drawCornerFixture25D(
  ctx: CanvasRenderingContext2D,
  anchor: CornerLightAnchor,
  palette: BiomePalette,
  clock: number,
  lit: boolean,
): void {
  const flicker = Math.sin(clock * 11 + anchor.x * 0.05) * 2.2;
  ctx.save();
  ctx.translate(anchor.x, anchor.y);
  drawAnchoredShadow(ctx, 2, 7, 13, 6, 0, 0.62);

  // Raised wrought-iron brazier/beacon stand
  ctx.fillStyle = '#1b1f28';
  ctx.strokeStyle = 'rgba(6, 8, 14, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.fillRect(-7, -10, 14, 15);
  ctx.strokeRect(-7, -10, 14, 15);
  ctx.beginPath();
  ctx.arc(0, -10, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (lit) {
    if (anchor.kind === 'brazier') {
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(-6, -9);
      ctx.lineTo(0, -22 + flicker * 0.5);
      ctx.lineTo(6, -9);
      ctx.lineTo(0, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-2.4, -14, 4.8, 5);
    } else {
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(0, -22 - flicker * 0.35);
      ctx.lineTo(5.5, -11);
      ctx.lineTo(0, -5);
      ctx.lineTo(-5.5, -11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5f1e6';
      ctx.fillRect(-1.8, -15, 3.6, 4.5);
    }
  }
  ctx.restore();
}

function drawOccludedHeroOutline(ctx: CanvasRenderingContext2D, p: PlayerEntity, alpha: number): void {
  const dx = lerp(p.prevX, p.x, alpha);
  const dy = lerp(p.prevY, p.y, alpha);
  ctx.save();
  ctx.globalAlpha = 0.52;
  ctx.strokeStyle = p.appearance.visorColor || '#38bdf8';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(dx, dy, p.radius + 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export interface LocalHitstopRenderHint {
  readonly active: boolean;
  readonly targetEntityId: number | null;
}

/**
 * Builds the complete deterministic Y-sorted render queue for the active room.
 * Exported so unit tests can assert exact footY sorting stability headlessly.
 */
export function buildRoomYSortQueue(
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  alpha: number,
  clock: number,
  localHitstop?: LocalHitstopRenderHint,
): { queue: YSortableItem[]; occludedPlayers: PlayerEntity[] } {
  const queue: YSortableItem[] = [];
  const occludedSet = new Set<PlayerEntity>();
  const room = world.room;

  // 1. Extruded interior obstacle structures
  for (let i = 0; i < room.obstacles.length; i++) {
    const rect = room.obstacles[i];
    const extrudeH = OBSTACLE_HEIGHT;
    const occluded = isAnyPlayerBehindBox(world, rect, extrudeH);
    if (occluded) {
      for (const p of world.players) {
        if (p.hp > 0 && computeActorFootY(p.y, p.radius) < rect.y + rect.h) occludedSet.add(p);
      }
    }
    queue.push({
      footY: computeRectFootY(rect),
      subLayer: SORT_SUBLAYER.solid,
      stableId: 1000 + i,
      draw: (ctx) => {
        drawArenaObstacle(ctx, room, rect, i, occluded);
        queueCover(rect, extrudeH);
      },
    });
  }

  if (!world.runtime.worldRegion) appendArenaDressing(queue, room);

  // 2. Tactical interactable room props (5 families)
  const props = getWorldTacticalProps(world);
  const place = getArenaLook(room).cover;
  const nearProp = isNearInteractableTacticalProp(world);
  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    const solid = isSolidTacticalProp(prop);
    const propBox: ObstacleRect = { x: prop.x - prop.radius, y: prop.y - prop.radius, w: prop.radius * 2, h: prop.radius * 2 };
    const occluded = solid && isAnyPlayerBehindBox(world, propBox, prop.kind === 'collapsible_pillar' ? DEPTH_25D.pillarExtrudeH : DEPTH_25D.barricadeExtrudeH);
    if (occluded) {
      for (const p of world.players) {
        if (p.hp > 0 && computeActorFootY(p.y, p.radius) < propBox.y + propBox.h) occludedSet.add(p);
      }
    }
    queue.push({
      footY: prop.state === 'collapsed' ? prop.y - 2000 : computePropFootY(prop.y, prop.radius),
      subLayer: prop.state === 'collapsed' ? SORT_SUBLAYER.rubble : SORT_SUBLAYER.prop,
      stableId: 2000 + prop.id,
      draw: (ctx) => drawTacticalProp25D(ctx, prop, place, nearProp?.id === prop.id, occluded, clock),
    });
  }

  // 3. Corner braziers & beacons; the connected maps have lamps of their own
  const lampsLit = !areRoomLampsOut(room);
  const anchors = world.runtime.worldRegion ? [] : getRoomCornerLightAnchors(room);
  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i];
    queue.push({
      footY: anchor.y + 8,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 3000 + i,
      draw: (ctx) => drawCornerFixture25D(ctx, anchor, palette, clock, lampsLit),
    });
  }

  appendTradeTools(queue, world, clock);

  // 4. Destructible hazards (crates & elemental barrels)
  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    queue.push({
      footY: computePropFootY(h.y, h.radius),
      subLayer: SORT_SUBLAYER.prop,
      stableId: 4000 + h.id,
      draw: (ctx) => drawSingleHazard(ctx, h, clock),
    });
  }

  // 5. Sanctuary stations, room NPCs & weapon drops
  if (room.gashapon) {
    queue.push({ footY: room.gashapon.y + 24, subLayer: SORT_SUBLAYER.solid, stableId: 5001, draw: (ctx) => drawGashaponMachine(ctx, world, clock) });
  }
  if (room.bonusAltar) {
    queue.push({ footY: room.bonusAltar.y + 22, subLayer: SORT_SUBLAYER.solid, stableId: 5002, draw: (ctx) => drawBonusAltar(ctx, world, clock) });
  }
  if (room.challengeObelisk) {
    queue.push({ footY: room.challengeObelisk.y + 24, subLayer: SORT_SUBLAYER.solid, stableId: 5003, draw: (ctx) => drawChallengeObelisk(ctx, world, clock) });
  }
  if (room.narrativeLandmark) {
    queue.push({ footY: room.narrativeLandmark.y + 22, subLayer: SORT_SUBLAYER.solid, stableId: 5004, draw: (ctx) => drawNarrativeShrine(ctx, world, clock) });
  }
  if (room.npc) {
    queue.push({ footY: room.npc.y + 24, subLayer: SORT_SUBLAYER.actor, stableId: 5005, draw: (ctx) => drawRoomNpc(ctx, world, clock) });
  }
  if (room.weaponDrop && !room.weaponDrop.collected) {
    queue.push({ footY: room.weaponDrop.y + 18, subLayer: SORT_SUBLAYER.prop, stableId: 5006, draw: (ctx) => drawWeaponDrop(ctx, world, clock) });
  }

  // 6. Pickups with Z-axis levitation
  for (let i = 0; i < world.pickups.length; i++) {
    const pk = world.pickups[i];
    queue.push({
      footY: pk.y + 10,
      subLayer: SORT_SUBLAYER.pickup,
      stableId: 6000 + pk.id,
      draw: (ctx) => drawSinglePickup(ctx, pk),
    });
  }

  // 7. Companion pet & Act 1 squad ally
  if (world.pet) {
    const pet = world.pet;
    const py = lerp(pet.prevY, pet.y, alpha);
    queue.push({
      footY: py + 11,
      subLayer: SORT_SUBLAYER.actor,
      stableId: 7001,
      draw: (ctx) => drawPet(ctx, pet, alpha),
    });
  }
  const squadAlly = world.runtime.squadAlly;
  if (squadAlly && (squadAlly.activeAlly || squadAlly.pendingCharges.length > 0) && !isSquadAllyOccupiedByStoryRoom(world)) {
    const ally = squadAlly.activeAlly;
    const ay = ally ? lerp(ally.prevY, ally.y, alpha) : world.player.y;
    queue.push({
      footY: ally ? computeActorFootY(ay, ally.radius) : ay + 12,
      subLayer: SORT_SUBLAYER.actor,
      stableId: 7002,
      draw: (ctx) => drawSquadAlly(ctx, world, squadAlly, alpha, clock),
    });
  }

  getCompanions(world).forEach((c, i) => {
    if (isPlayingPart(world, c.id)) return;
    queue.push({
      // On the tower she goes over it, and behind whoever walks past its feet.
      footY: computeActorFootY(lerp(c.prevY, c.y, alpha), c.radius) + (c.up ? 14 : 0),
      subLayer: SORT_SUBLAYER.actor,
      stableId: 7005 + i,
      draw: (ctx) => drawCompanion(ctx, world, c, alpha, clock),
    });
  });

  appendLineYSortItems(queue, world, alpha, clock);
  appendStageYSortItems(queue, world, clock);

  const reyes = world.runtime.reyes;
  if (reyes && isReyesDrawn(world)) {
    queue.push({
      footY: computeActorFootY(lerp(reyes.prevY, reyes.y, alpha), reyes.radius),
      subLayer: reyes.phase === 'with_you' ? SORT_SUBLAYER.actor : SORT_SUBLAYER.prop,
      stableId: 7003,
      draw: (ctx) => drawReyes(ctx, world, alpha, clock),
    });
  }

  const { yhara } = world.runtime;
  if (yhara && isYharaDrawn(world)) {
    queue.push({
      footY: computeActorFootY(lerp(yhara.prevY, yhara.y, alpha), yhara.radius),
      subLayer: SORT_SUBLAYER.actor,
      stableId: 7004,
      draw: (ctx) => drawYhara(ctx, world, alpha, clock),
    });
  }

  if (room.lampPanel) {
    const panel = room.lampPanel;
    queue.push({
      footY: panel.y + 13,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79980,
      draw: (ctx) => drawLampPanel(ctx, world, clock),
    });
  }
  if (room.droppedShield) {
    const shield = room.droppedShield;
    queue.push({
      footY: shield.y - 10,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79981,
      draw: (ctx) => drawDroppedShield(ctx, shield),
    });
  }
  if (areActiveAct1PropsRevealed(world)) {
    getActiveAct1RoomProps(world).forEach((prop, i) => {
      queue.push({
        footY: prop.y + 13,
        subLayer: SORT_SUBLAYER.prop,
        stableId: 79990 + i,
        draw: (ctx) => drawAct1RoomProp(ctx, world, i, clock),
      });
    });
  }
  appendRegionObjectYSortItems(queue, world, clock);
  appendStoryRoomYSortItems(queue, world, clock);
  const droppedWeapon = getTruceDroppedWeapon(world);
  if (droppedWeapon) {
    queue.push({
      footY: droppedWeapon.y,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79998,
      draw: (ctx) => drawTruceDroppedWeapon(ctx, world),
    });
  }
  const truceShotsY = truceShotsFootY(world);
  if (truceShotsY !== null) {
    queue.push({ footY: truceShotsY, subLayer: SORT_SUBLAYER.actor, stableId: 79997, draw: (ctx) => drawTruceShots(ctx, world) });
  }
  // 8. Enemies (with visual Z leap/hover & grounded contact shadows)
  if ((world.runtime.fallenEcho?.pendingCharges.length ?? 0) > 0) {
    queue.push({
      footY: world.room.height * 0.5,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79999,
      draw: (ctx) => drawFallenEchoCharges(ctx, world, clock),
    });
  }
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (isHiddenInDark(e)) continue;
    const frozen = Boolean(
      localHitstop?.active && (localHitstop.targetEntityId === null || localHitstop.targetEntityId === e.id),
    );
    const ey = lerp(e.prevY, e.y, frozen ? 0 : alpha);
    queue.push({
      footY: computeActorFootY(ey, e.radius),
      subLayer: SORT_SUBLAYER.actor,
      stableId: 80000 + e.id,
      draw: (ctx) => drawSingleEnemy(ctx, world, e, alpha, clock, frozen),
    });
  }

  // 9. Players (squad & local)
  const squad = world.players.length > 1;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    const freezeLocal = Boolean(localHitstop?.active && p.slot === world.localSlot);
    const pAlpha = freezeLocal ? 0 : alpha;
    const pClock = freezeLocal ? 0 : clock;
    const py = lerp(p.prevY, p.y, pAlpha);
    queue.push({
      footY: computeActorFootY(py, p.radius),
      subLayer: SORT_SUBLAYER.actor,
      stableId: 90000 + p.slot,
      draw: (ctx) => drawSinglePlayer(ctx, world, p, pAlpha, squad, pClock),
    });
  }

  appendStoryFigureYSortItems(queue, world, clock);
  sortYQueue(queue);
  return { queue, occludedPlayers: Array.from(occludedSet) };
}

/** Renders the complete Y-sorted 2.5D world plus crisp silhouette hints for occluded players. */
export function drawYSortedWorld(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  alpha: number,
  clock: number,
  localHitstop?: LocalHitstopRenderHint,
): void {
  const { queue, occludedPlayers } = buildRoomYSortQueue(world, palette, theme, alpha, clock, localHitstop);
  for (let i = 0; i < queue.length; i++) {
    queue[i].draw(ctx);
  }
  for (let i = 0; i < occludedPlayers.length; i++) {
    drawOccludedHeroOutline(ctx, occludedPlayers[i], alpha);
  }
  warmRoomFigures(world);
}
