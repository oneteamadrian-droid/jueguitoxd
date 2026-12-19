/**
 * Unified 2.5D Y-Sorted World Layer:
 * Strictly sorts extruded obstacles, tactical interactable props, hazards, corner braziers,
 * sanctuary stations, NPCs, weapon pedestals, pickups, turrets, companion pet, enemies,
 * and players by footY with stable tie-breaking and localized player occlusion translucency.
 */
import type { AestheticThemeConfig, BiomePalette } from '../../core/config';
import type { BiomeId, ObstacleRect, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import {
  getWorldTacticalProps,
  isNearInteractableTacticalProp,
  isSolidTacticalProp,
} from '../../core/world/tacticalRoomProps';
import { drawPet, drawSinglePlayer } from '../layers/actorsLayer';
import {
  computeExtrudedBoxGeometry,
  drawExtrudedBlueprintBlock,
  EXTRUSION_HEIGHTS,
  getExtrudedArchitectureColors,
} from '../layers/architectExtrusionLayer';
import { drawArchitectShrinePedestal } from '../layers/architectPropsPrimitives';
import {
  getObstaclePropVariant,
  getRoomCornerLightAnchors,
  type CornerLightAnchor,
  type ObstaclePropVariant,
} from '../layers/arenaPropsLayer';
import { drawSingleHazard, drawSinglePickup } from '../layers/combatFieldLayer';
import { drawNarrativeShrine } from '../layers/doorsAndSecretsLayer';
import { lerp } from '../layers/drawUtils';
import { drawSingleEnemy } from '../layers/enemiesLayer';
import { drawRoomNpc, drawWeaponDrop } from '../layers/npcStationsLayer';
import { drawBonusAltar, drawChallengeObelisk, drawGashaponMachine } from '../layers/sanctuaryStationsLayer';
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
import { drawTacticalProp25D } from './tacticalPropsRender25D';

function extrudeHeightForVariant(variant: ObstaclePropVariant): number {
  if (variant === 'monolith') return EXTRUSION_HEIGHTS.wall;
  if (variant === 'pillar') return EXTRUSION_HEIGHTS.pillar;
  return EXTRUSION_HEIGHTS.barrier;
}

/**
 * Architect Blueprint 2.5D extruded obstacle block: dark obsidian facade with vertical conduits,
 * biome-tinted drafting top plane (`< 0.44` luminance), double hairline rim, and zero black INK borders.
 */
export function drawExtrudedObstacle25D(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  biomeId: BiomeId,
  variant: ObstaclePropVariant,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  occluded: boolean,
  clock: number,
): void {
  const extrudeH = extrudeHeightForVariant(variant);
  const geom = computeExtrudedBoxGeometry(rect.x, rect.y, rect.w, rect.h, extrudeH);
  const archColors = getExtrudedArchitectureColors(biomeId);

  drawExtrudedBlueprintBlock(ctx, geom, biomeId, {
    occluded,
    heavyHatch: variant === 'monolith',
  });

  // Subtle biome-specific drafting glyph on elevated top face (strictly below bloom threshold)
  const { topRect } = geom;
  ctx.save();
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  ctx.strokeStyle = archColors.rimStrokeHex;
  ctx.fillStyle = archColors.insetStrokeHex;
  if (biomeId === 'tech') {
    ctx.fillRect(topRect.x + 8, topRect.y + 8, Math.min(18, topRect.w * 0.3), 2);
    ctx.strokeRect(topRect.x + 8, topRect.y + 13, Math.max(8, topRect.w - 16), Math.max(6, topRect.h - 21));
  } else if (biomeId === 'lava') {
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(topRect.x + topRect.w * 0.25, topRect.y + 6);
    ctx.lineTo(topRect.x + topRect.w * 0.52, topRect.y + topRect.h * 0.52);
    ctx.lineTo(topRect.x + topRect.w * 0.75, topRect.y + topRect.h - 6);
    ctx.stroke();
  } else if (biomeId === 'ice') {
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(topRect.x + 6, topRect.y + 6);
    ctx.lineTo(topRect.x + topRect.w * 0.65, topRect.y + 6);
    ctx.lineTo(topRect.x + 6, topRect.y + topRect.h * 0.6);
    ctx.closePath();
    ctx.stroke();
  } else if (biomeId === 'toxic') {
    ctx.fillRect(topRect.x + topRect.w * 0.2, topRect.y + 5, 4, Math.max(4, topRect.h - 10));
    ctx.fillRect(topRect.x + 8, topRect.y + topRect.h - 9, Math.max(8, topRect.w - 16), 3);
  } else {
    const cx = topRect.x + topRect.w * 0.5;
    const cy = topRect.y + topRect.h * 0.5;
    const pulse = 0.55 + 0.35 * Math.sin(clock * 2.4 + rect.y * 0.02);
    ctx.globalAlpha = (occluded ? DEPTH_25D.occlusionAlpha : 1) * pulse;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx - 6, cy);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
  void palette;
  void theme;
}

function drawCornerFixture25D(
  ctx: CanvasRenderingContext2D,
  anchor: CornerLightAnchor,
  palette: BiomePalette,
  clock: number,
): void {
  drawArchitectShrinePedestal(ctx, anchor.x, anchor.y, palette.id, clock, {
    active: true,
    width: 18,
    height: 14,
    heightPx: EXTRUSION_HEIGHTS.chest,
    coreColor: anchor.kind === 'brazier' ? '#fff2b2' : undefined,
  });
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
    const variant = getObstaclePropVariant(rect, room.roomNumber);
    const extrudeH = extrudeHeightForVariant(variant);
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
      draw: (ctx) => drawExtrudedObstacle25D(ctx, rect, room.biomeId, variant, palette, theme, occluded, clock),
    });
  }

  // 2. Tactical interactable room props (5 families)
  const props = getWorldTacticalProps(world);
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
      draw: (ctx) => drawTacticalProp25D(ctx, prop, palette, nearProp?.id === prop.id, occluded, clock),
    });
  }

  // 3. Corner braziers & beacons
  const anchors = getRoomCornerLightAnchors(room);
  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i];
    queue.push({
      footY: anchor.y + 8,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 3000 + i,
      draw: (ctx) => drawCornerFixture25D(ctx, anchor, palette, clock),
    });
  }

  // 4. Destructible hazards (crates & elemental barrels)
  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    queue.push({
      footY: computePropFootY(h.y, h.radius),
      subLayer: SORT_SUBLAYER.prop,
      stableId: 4000 + h.id,
      draw: (ctx) => drawSingleHazard(ctx, h, clock, world.room.biomeId),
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
      draw: (ctx) => drawSinglePickup(ctx, pk, world.room.biomeId, clock),
    });
  }

  // 7. Companion pet
  if (world.pet) {
    const pet = world.pet;
    const py = lerp(pet.prevY, pet.y, alpha);
    queue.push({
      footY: py + 11,
      subLayer: SORT_SUBLAYER.actor,
      stableId: 7001,
      draw: (ctx) => drawPet(ctx, pet, alpha, world.room.biomeId),
    });
  }

  // 8. Enemies (with visual Z leap/hover & grounded contact shadows)
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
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
}
