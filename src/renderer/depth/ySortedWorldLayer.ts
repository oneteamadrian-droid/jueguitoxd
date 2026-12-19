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
  getObstaclePropVariant,
  getRoomCornerLightAnchors,
  type CornerLightAnchor,
  type ObstaclePropVariant,
} from '../layers/arenaPropsLayer';
import { drawSingleHazard, drawSinglePickup } from '../layers/combatFieldLayer';
import { drawNarrativeShrine } from '../layers/doorsAndSecretsLayer';
import { INK, lerp } from '../layers/drawUtils';
import { drawSingleEnemy } from '../layers/enemiesLayer';
import { drawRoomNpc, drawWeaponDrop } from '../layers/npcStationsLayer';
import { drawBonusAltar, drawChallengeObelisk, drawGashaponMachine } from '../layers/sanctuaryStationsLayer';
import { getComicHatchPattern, getConcreteGrainPattern } from '../layers/surfaceCache';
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
  if (variant === 'monolith') return DEPTH_25D.monolithExtrudeH;
  if (variant === 'pillar') return DEPTH_25D.pillarExtrudeH;
  return DEPTH_25D.crateExtrudeH;
}

/**
 * Biome-authentic 2.5D extruded obstacle block with elevated top cap, lit cornice bevel,
 * shaded vertical facade, biome detail work, and localized translucency when a hero walks behind it.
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
  const topY = rect.y - extrudeH;
  const frontH = Math.max(14, extrudeH);
  const concretePattern = getConcreteGrainPattern(ctx, `${palette.id}:wall`);
  const hatchPattern = getComicHatchPattern(ctx, '#060609', 7, 1.5);

  ctx.save();
  // Cast ground shadow always grounded below structure
  ctx.fillStyle = 'rgba(5, 6, 10, 0.56)';
  ctx.fillRect(rect.x + 8, rect.y + 8, rect.w + 4, rect.h + 4);

  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;

  // Vertical front facade body
  ctx.fillStyle = variant === 'monolith' ? '#161822' : palette.pillarFill;
  ctx.fillRect(rect.x, topY, rect.w, rect.h + extrudeH);

  // Shaded south-facing front wall plane
  const facadeTop = rect.y + rect.h - frontH;
  ctx.fillStyle = 'rgba(5, 6, 10, 0.44)';
  ctx.fillRect(rect.x, facadeTop, rect.w, frontH);
  if (hatchPattern) {
    ctx.save();
    ctx.globalAlpha = (occluded ? DEPTH_25D.occlusionAlpha : 1) * 0.55;
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(rect.x, facadeTop, rect.w, frontH);
    ctx.restore();
  }

  // Elevated top cap plane
  ctx.fillStyle = variant === 'crate' ? '#332e2b' : palette.wallTop;
  ctx.fillRect(rect.x + 2, topY + 2, rect.w - 4, rect.h - 2);
  if (concretePattern) {
    ctx.fillStyle = concretePattern;
    ctx.fillRect(rect.x + 2, topY + 2, rect.w - 4, rect.h - 2);
  }

  // Top-edge lit bevel highlight
  ctx.fillStyle = 'rgba(235, 232, 222, 0.24)';
  ctx.fillRect(rect.x + 3, topY + 2, rect.w - 6, 2);
  ctx.fillStyle = 'rgba(235, 232, 222, 0.14)';
  ctx.fillRect(rect.x + 2, facadeTop - 1.5, rect.w - 4, 1.5);

  // Biome-specific material & architectural identity on cap and front facade
  if (biomeId === 'tech') {
    ctx.fillStyle = '#1b2230';
    ctx.fillRect(rect.x + 8, facadeTop + 5, rect.w - 16, Math.max(4, frontH - 11));
    ctx.fillStyle = variant === 'monolith' ? '#38bdf8' : palette.pillarHighlight;
    ctx.fillRect(rect.x + 10, topY + 7, Math.min(18, rect.w * 0.28), 3);
  } else if (biomeId === 'lava') {
    const glow = 0.45 + 0.35 * Math.sin(clock * 3.5 + rect.x * 0.03);
    ctx.strokeStyle = `rgba(249, 115, 22, ${glow.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rect.x + rect.w * 0.25, facadeTop + 3);
    ctx.lineTo(rect.x + rect.w * 0.45, facadeTop + frontH * 0.55);
    ctx.lineTo(rect.x + rect.w * 0.72, rect.y + rect.h - 3);
    ctx.stroke();
  } else if (biomeId === 'ice') {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
    ctx.beginPath();
    ctx.moveTo(rect.x + 4, topY + 4);
    ctx.lineTo(rect.x + rect.w * 0.62, topY + 4);
    ctx.lineTo(rect.x + 4, topY + rect.h * 0.58);
    ctx.closePath();
    ctx.fill();
  } else if (biomeId === 'toxic') {
    ctx.fillStyle = 'rgba(163, 210, 62, 0.32)';
    ctx.fillRect(rect.x + 6, facadeTop + frontH - 6, rect.w - 12, 4);
    ctx.fillStyle = '#474d3a';
    ctx.fillRect(rect.x + rect.w * 0.18, topY, 6, rect.h);
  } else {
    // Void: carved obsidian diamond rune
    const pulse = 0.5 + 0.45 * Math.sin(clock * 3.1 + rect.y * 0.02);
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = (occluded ? DEPTH_25D.occlusionAlpha : 1) * pulse;
    ctx.lineWidth = 1.8;
    const cx = rect.x + rect.w * 0.5;
    const cy = topY + rect.h * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx + 7, cy);
    ctx.lineTo(cx, cy + 8);
    ctx.lineTo(cx - 7, cy);
    ctx.closePath();
    ctx.stroke();
  }

  // Heavy comic-ink structural framing
  ctx.globalAlpha = occluded ? DEPTH_25D.occlusionAlpha : 1;
  ctx.strokeStyle = theme.trimStroke;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(rect.x + 3, topY + 3, rect.w - 6, rect.h - 6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(rect.x, facadeTop);
  ctx.lineTo(rect.x + rect.w, facadeTop);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeRect(rect.x, topY, rect.w, rect.h + extrudeH);
  ctx.restore();
}

function drawCornerFixture25D(
  ctx: CanvasRenderingContext2D,
  anchor: CornerLightAnchor,
  palette: BiomePalette,
  clock: number,
): void {
  const flicker = Math.sin(clock * 11 + anchor.x * 0.05) * 2.2;
  ctx.save();
  ctx.translate(anchor.x, anchor.y);
  drawAnchoredShadow(ctx, 2, 7, 13, 6, 0, 0.68);

  // Raised wrought-iron brazier/beacon stand
  ctx.fillStyle = '#1b1f28';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.fillRect(-7, -10, 14, 15);
  ctx.strokeRect(-7, -10, 14, 15);
  ctx.beginPath();
  ctx.arc(0, -10, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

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
