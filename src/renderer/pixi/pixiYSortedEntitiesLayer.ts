import { Container, Graphics } from 'pixi.js';
import { PET_CONFIGS, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import { getCityHubState } from '../../core/hub/cityHubState';
import type { GamePhase, ObstacleRect, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import {
  getWorldTacticalProps,
  isNearInteractableTacticalProp,
  isSolidTacticalProp,
} from '../../core/world/tacticalRoomProps';
import type { AssetRegistry } from '../../engine/assets/assetRegistry';
import {
  computeActorFootY,
  computePropFootY,
  computeRectFootY,
  DEPTH_25D,
  isAnyPlayerBehindBox,
  SORT_SUBLAYER,
} from '../depth/depth25DMetrics';
import { getObstaclePropVariant, getRoomCornerLightAnchors, type ObstaclePropVariant } from '../layers/arenaPropsLayer';
import { lerp } from '../layers/drawUtils';
import { parseColorHex, PIXI_CRIMSON_HEX, PIXI_GOLD_HEX, PIXI_INK_HEX } from './pixiColorAndTextureUtils';
import {
  drawPixiEnemy,
  drawPixiExtrudedObstacle,
  drawPixiHazard,
  drawPixiPickup,
  drawPixiPlayer,
  drawPixiTacticalProp,
  drawShadowEllipse,
  type PooledSortNode,
} from './pixiEntityDrawing';

/** Monotonic deterministic zIndex for PixiJS `sortableChildren` (footY -> subLayer -> stableId). */
export function computeGpuZIndex(footY: number, subLayer: number, stableId: number): number {
  return Math.round(footY * 100) * 100 + subLayer * 10 + (Math.abs(stableId) % 997) * 0.001;
}

function extrudeHeightForVariant(variant: ObstaclePropVariant): number {
  if (variant === 'monolith') return DEPTH_25D.monolithExtrudeH;
  if (variant === 'pillar') return DEPTH_25D.pillarExtrudeH;
  return DEPTH_25D.crateExtrudeH;
}

/**
 * GPU 2.5D Y-Sorted Entities Layer using PixiJS `sortableChildren` by `footY`,
 * visual Z elevation, grounded contact shadows, `0.44` occlusion translucency behind tall
 * blocks, white hit-flash, squash & stretch, `compact_rig` 360° weapons, and tactical props.
 */
export class PixiYSortedEntitiesLayer {
  public readonly container = new Container();

  private readonly nodes = new Map<number, PooledSortNode>();
  private readonly occludedOutlineGfx = new Graphics();
  private frameCounter = 0;

  constructor() {
    this.container.label = 'pixi_ysorted_world';
    this.container.sortableChildren = true;
    this.occludedOutlineGfx.label = 'pixi_occluded_hero_outlines';
    this.occludedOutlineGfx.zIndex = 9_999_999;
    this.container.addChild(this.occludedOutlineGfx);
  }

  public get activeNodeCount(): number {
    return this.nodes.size;
  }

  public update(
    world: World,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
    phase: GamePhase,
    alpha: number,
    clock: number,
    registry: AssetRegistry,
  ): void {
    this.frameCounter += 1;
    this.occludedOutlineGfx.clear();
    const occludedPlayers = new Set<PlayerEntity>();

    if (phase === 'hub') {
      this.updateHubScene(world, alpha, clock, registry, occludedPlayers);
    } else {
      this.updateCombatRoomScene(world, palette, theme, alpha, clock, registry, occludedPlayers);
    }

    for (const p of occludedPlayers) {
      const dx = lerp(p.prevX, p.x, alpha);
      const dy = lerp(p.prevY, p.y, alpha);
      const col = parseColorHex(p.appearance.visorColor, 0x38bdf8);
      this.occludedOutlineGfx.circle(dx, dy, p.radius + 3).stroke({ color: col, width: 2.2, alpha: 0.56 });
    }

    for (const [key, node] of this.nodes) {
      if (node.lastFrame !== this.frameCounter) {
        this.container.removeChild(node.root);
        node.root.destroy({ children: true });
        this.nodes.delete(key);
      }
    }
  }

  private acquireNode(stableId: number, footY: number, subLayer: number): PooledSortNode {
    let node = this.nodes.get(stableId);
    if (!node) {
      const root = new Container();
      const shadowGfx = new Graphics();
      const bodyContainer = new Container();
      const bodyGfx = new Graphics();
      const weaponGfx = new Graphics();
      bodyContainer.addChild(bodyGfx, weaponGfx);
      root.addChild(shadowGfx, bodyContainer);
      this.container.addChild(root);
      node = {
        root,
        shadowGfx,
        bodyContainer,
        bodyGfx,
        weaponGfx,
        sprite: null,
        weaponSprite: null,
        lastFrame: this.frameCounter,
      };
      this.nodes.set(stableId, node);
    }
    node.lastFrame = this.frameCounter;
    node.root.alpha = 1;
    node.root.zIndex = computeGpuZIndex(footY, subLayer, stableId);
    node.shadowGfx.clear();
    node.bodyGfx.clear();
    node.weaponGfx.clear();
    node.bodyContainer.position.set(0, 0);
    node.bodyContainer.scale.set(1, 1);
    node.bodyContainer.alpha = 1;
    node.weaponGfx.position.set(0, 0);
    node.weaponGfx.rotation = 0;
    node.weaponGfx.scale.set(1, 1);
    if (node.sprite) node.sprite.visible = false;
    if (node.weaponSprite) node.weaponSprite.visible = false;
    return node;
  }

  private updateCombatRoomScene(
    world: World,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
    alpha: number,
    clock: number,
    registry: AssetRegistry,
    occludedPlayers: Set<PlayerEntity>,
  ): void {
    const room = world.room;

    for (let i = 0; i < room.obstacles.length; i++) {
      const rect = room.obstacles[i];
      const variant = getObstaclePropVariant(rect, room.roomNumber);
      const extrudeH = extrudeHeightForVariant(variant);
      const occluded = isAnyPlayerBehindBox(world, rect, extrudeH);
      if (occluded) this.collectOccludedPlayers(world, rect, occludedPlayers);
      const node = this.acquireNode(1000 + i, computeRectFootY(rect), SORT_SUBLAYER.solid);
      drawPixiExtrudedObstacle(node, rect, variant, extrudeH, palette, theme, occluded);
    }

    const props = getWorldTacticalProps(world);
    const nearProp = isNearInteractableTacticalProp(world);
    for (let i = 0; i < props.length; i++) {
      const prop = props[i];
      const solid = isSolidTacticalProp(prop);
      const box: ObstacleRect = { x: prop.x - prop.radius, y: prop.y - prop.radius, w: prop.radius * 2, h: prop.radius * 2 };
      const extrudeH = prop.kind === 'collapsible_pillar' ? DEPTH_25D.pillarExtrudeH : DEPTH_25D.barricadeExtrudeH;
      const occluded = solid && isAnyPlayerBehindBox(world, box, extrudeH);
      if (occluded) this.collectOccludedPlayers(world, box, occludedPlayers);
      const footY = prop.state === 'collapsed' ? prop.y - 2000 : computePropFootY(prop.y, prop.radius);
      const subLayer = prop.state === 'collapsed' ? SORT_SUBLAYER.rubble : SORT_SUBLAYER.prop;
      const node = this.acquireNode(2000 + prop.id, footY, subLayer);
      drawPixiTacticalProp(node, prop, palette, nearProp?.id === prop.id, occluded, clock);
    }

    const anchors = getRoomCornerLightAnchors(room);
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const node = this.acquireNode(3000 + i, a.y + 8, SORT_SUBLAYER.prop);
      node.root.position.set(a.x, a.y);
      drawShadowEllipse(node.shadowGfx, 13, 6, 0, 0.68, 2, 7);
      node.bodyGfx
        .rect(-7, -10, 14, 15).fill({ color: 0x1b1f28 }).stroke({ color: PIXI_INK_HEX, width: 2.2 })
        .circle(0, -10, 9).fill({ color: a.kind === 'brazier' ? 0xea580c : parseColorHex(palette.accent, 0x38bdf8) })
        .stroke({ color: PIXI_INK_HEX, width: 2 });
    }

    for (let i = 0; i < world.hazards.length; i++) {
      const h = world.hazards[i];
      if (h.detonated) continue;
      const node = this.acquireNode(4000 + h.id, computePropFootY(h.y, h.radius), SORT_SUBLAYER.prop);
      drawPixiHazard(node, h);
    }

    this.drawRoomLandmarks(world, clock);

    for (let i = 0; i < world.pickups.length; i++) {
      const pk = world.pickups[i];
      const node = this.acquireNode(6000 + pk.id, pk.y + 10, SORT_SUBLAYER.pickup);
      drawPixiPickup(node, pk);
    }

    if (world.pet) {
      const pet = world.pet;
      const px = lerp(pet.prevX, pet.x, alpha);
      const py = lerp(pet.prevY, pet.y, alpha);
      const bob = Math.abs(Math.sin(pet.bobPhase)) * 3.2;
      const meta = PET_CONFIGS[pet.kind];
      const node = this.acquireNode(7001, py + 11, SORT_SUBLAYER.actor);
      node.root.position.set(px, py);
      drawShadowEllipse(node.shadowGfx, 11.5, 4.6, bob, 0.7, 0, 10);
      node.bodyContainer.position.set(0, -bob);
      node.bodyGfx
        .poly([0, -11, 11, -2, 8, 9, -8, 9, -11, -2])
        .fill({ color: parseColorHex(meta.bodyColor, 0x38bdf8) })
        .stroke({ color: PIXI_INK_HEX, width: 2.6 })
        .rect(-5, -2, 10, 3.5).fill({ color: PIXI_INK_HEX });
    }

    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      const ey = lerp(e.prevY, e.y, alpha);
      const node = this.acquireNode(80000 + e.id, computeActorFootY(ey, e.radius), SORT_SUBLAYER.actor);
      drawPixiEnemy(node, e, alpha, clock, registry, room.biomeId);
    }

    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      const py = lerp(p.prevY, p.y, alpha);
      const node = this.acquireNode(90000 + p.slot, computeActorFootY(py, p.radius), SORT_SUBLAYER.actor);
      drawPixiPlayer(node, world, p, alpha, clock, registry);
    }
  }

  private updateHubScene(
    world: World,
    alpha: number,
    clock: number,
    registry: AssetRegistry,
    occludedPlayers: Set<PlayerEntity>,
  ): void {
    const hub = getCityHubState(world);
    if (!hub) return;

    for (let i = 0; i < hub.obstacles.length; i++) {
      const rect = hub.obstacles[i];
      const occluded = isAnyPlayerBehindBox(world, rect, DEPTH_25D.hubColumnExtrudeH);
      if (occluded) this.collectOccludedPlayers(world, rect, occludedPlayers);
      const node = this.acquireNode(11000 + i, computeRectFootY(rect), SORT_SUBLAYER.solid);
      node.root.position.set(rect.x, rect.y);
      node.shadowGfx.rect(8, 8, rect.w + 4, rect.h + 4).fill({ color: 0x05060a, alpha: 0.56 });
      node.bodyContainer.alpha = occluded ? DEPTH_25D.occlusionAlpha : 1;
      const ex = DEPTH_25D.hubColumnExtrudeH;
      node.bodyGfx
        .rect(0, -ex, rect.w, rect.h + ex).fill({ color: 0x222634 })
        .rect(0, rect.h - ex, rect.w, ex).fill({ color: 0x05060a, alpha: 0.42 })
        .rect(2, -ex + 2, rect.w - 4, rect.h - 2).fill({ color: 0x33394a })
        .rect(0, -ex, rect.w, rect.h + ex).stroke({ color: PIXI_INK_HEX, width: 2.8 });
    }

    for (let i = 0; i < hub.stations.length; i++) {
      const st = hub.stations[i];
      const node = this.acquireNode(12000 + i, st.y + st.radius, SORT_SUBLAYER.solid);
      node.root.position.set(st.x, st.y);
      drawShadowEllipse(node.shadowGfx, st.radius * 1.15, st.radius * 0.46, 0, 0.72, 0, st.radius * 0.7);
      const col = parseColorHex(st.accentColor, PIXI_GOLD_HEX);
      const pulse = 0.65 + 0.35 * Math.sin(clock * 4 + i);
      node.bodyGfx
        .circle(0, 0, st.radius + 8).stroke({ color: col, width: 1.8, alpha: 0.35 * pulse })
        .rect(-st.radius, -st.radius - 16, st.radius * 2, st.radius * 2 + 16).fill({ color: 0x1b202c })
        .rect(-st.radius + 4, -st.radius - 12, st.radius * 2 - 8, 8).fill({ color: col, alpha: 0.85 })
        .rect(-st.radius, -st.radius - 16, st.radius * 2, st.radius * 2 + 16).stroke({ color: PIXI_INK_HEX, width: 2.8 });
    }

    const d = hub.dummy;
    const dNode = this.acquireNode(13001, computeActorFootY(d.y, d.radius), SORT_SUBLAYER.actor);
    dNode.root.position.set(d.x, d.y);
    drawShadowEllipse(dNode.shadowGfx, d.radius * 1.1, d.radius * 0.45, 0, 0.72, 0, d.radius * 0.82);
    dNode.bodyContainer.scale.set(d.squashX, d.squashY);
    dNode.bodyGfx
      .rect(-14, -22, 28, 36).fill({ color: d.hitFlashTimer > 0 ? 0xffffff : 0x9c5d28 }).stroke({ color: PIXI_INK_HEX, width: 2.8 })
      .circle(0, -24, 10).fill({ color: d.hitFlashTimer > 0 ? 0xffffff : 0xd6d3cb }).stroke({ color: PIXI_INK_HEX, width: 2.4 });

    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      const py = lerp(p.prevY, p.y, alpha);
      const node = this.acquireNode(90000 + p.slot, computeActorFootY(py, p.radius), SORT_SUBLAYER.actor);
      drawPixiPlayer(node, world, p, alpha, clock, registry);
    }
  }

  private drawRoomLandmarks(world: World, clock: number): void {
    const room = world.room;
    const stations: Array<{ id: number; x: number; y: number; col: number }> = [];
    if (room.gashapon) stations.push({ id: 5001, x: room.gashapon.x, y: room.gashapon.y, col: 0xc9973e });
    if (room.bonusAltar) stations.push({ id: 5002, x: room.bonusAltar.x, y: room.bonusAltar.y, col: PIXI_CRIMSON_HEX });
    if (room.challengeObelisk) stations.push({ id: 5003, x: room.challengeObelisk.x, y: room.challengeObelisk.y, col: PIXI_CRIMSON_HEX });
    if (room.narrativeLandmark) stations.push({ id: 5004, x: room.narrativeLandmark.x, y: room.narrativeLandmark.y, col: 0xa855f7 });
    if (room.npc) stations.push({ id: 5005, x: room.npc.x, y: room.npc.y, col: room.npc.kind === 'blacksmith' ? 0xea580c : 0x2ea893 });
    if (room.weaponDrop && !room.weaponDrop.collected) stations.push({ id: 5006, x: room.weaponDrop.x, y: room.weaponDrop.y, col: PIXI_GOLD_HEX });

    for (let i = 0; i < stations.length; i++) {
      const s = stations[i];
      const node = this.acquireNode(s.id, s.y + 22, SORT_SUBLAYER.solid);
      node.root.position.set(s.x, s.y);
      drawShadowEllipse(node.shadowGfx, 24, 10, 0, 0.72, 0, 16);
      const bob = Math.sin(clock * 4 + i) * 2.5;
      node.bodyGfx
        .rect(-18, -34, 36, 48).fill({ color: 0x1b1f2a }).stroke({ color: PIXI_INK_HEX, width: 2.8 })
        .circle(0, -18 + bob, 9).fill({ color: s.col }).stroke({ color: PIXI_INK_HEX, width: 2 });
    }
  }

  private collectOccludedPlayers(world: World, box: ObstacleRect, set: Set<PlayerEntity>): void {
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (p.hp > 0 && computeActorFootY(p.y, p.radius) < box.y + box.h) set.add(p);
    }
  }

  public clear(): void {
    for (const node of this.nodes.values()) {
      this.container.removeChild(node.root);
      node.root.destroy({ children: true });
    }
    this.nodes.clear();
    this.occludedOutlineGfx.clear();
  }

  public dispose(): void {
    this.clear();
    this.container.destroy({ children: true });
  }
}
