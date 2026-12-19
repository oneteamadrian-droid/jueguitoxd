import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { AestheticThemeConfig, BiomePalette } from '../../core/config';
import type { BiomeId, EnemyEntity, HazardEntity, ObstacleRect, PickupEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import type { TacticalPropEntity } from '../../core/world/tacticalRoomProps';
import { getPalette } from '../../data/visualPalette';
import type { SpriteAnimationState } from '../../engine/assets/assetManifestTypes';
import type { AssetRegistry } from '../../engine/assets/assetRegistry';
import {
  computeEnemyVisualZ,
  computePickupVisualZ,
  computePlayerVisualZ,
  computeRubbleFallZ,
  computeShadowMetrics,
  DEPTH_25D,
} from '../depth/depth25DMetrics';
import type { ObstaclePropVariant } from '../layers/arenaPropsLayer';
import { lerp } from '../layers/drawUtils';
import {
  computeCompactRigWeaponTransform,
  getRegistryPixiTexture,
  parseColorHex,
  PIXI_BONE_HEX,
  PIXI_CRIMSON_HEX,
  PIXI_GOLD_HEX,
  PIXI_INK_HEX,
} from './pixiColorAndTextureUtils';

export interface PooledSortNode {
  readonly root: Container;
  readonly shadowGfx: Graphics;
  readonly bodyContainer: Container;
  readonly bodyGfx: Graphics;
  readonly weaponGfx: Graphics;
  sprite: Sprite | null;
  weaponSprite: Sprite | null;
  lastFrame: number;
}

export function drawShadowEllipse(
  g: Graphics,
  rx: number,
  ry: number,
  z: number,
  baseAlpha: number,
  ox = 0,
  oy = 0,
): void {
  const m = computeShadowMetrics(rx, ry, z, baseAlpha);
  g.ellipse(ox + m.offsetX, oy + m.offsetY, m.rx, m.ry).fill({ color: 0x05060a, alpha: m.alpha });
}

function resolvePlayerAnimState(p: PlayerEntity): SpriteAnimationState {
  if (p.hp <= 0) return 'death';
  if (p.hitFlashTimer > 0) return 'hurt';
  if ((p.parryWindowTimer ?? 0) > 0) return 'parry';
  if (p.dashTimer > 0) return 'dash';
  if (p.meleeCooldownTimer > 0.25) return 'attack';
  return Math.hypot(p.vx, p.vy) > 20 ? 'run' : 'idle';
}

function resolveEnemyAnimState(e: EnemyEntity): SpriteAnimationState {
  if (e.dying) return 'death';
  if (e.hitFlashTimer > 0) return 'hurt';
  if (e.attackState === 'windup') return 'windup';
  if (e.attackState === 'active') return 'attack';
  return Math.hypot(e.vx, e.vy) > 15 ? 'run' : 'idle';
}

function tryAttachManifestSprite(
  node: PooledSortNode,
  registry: AssetRegistry,
  sheetId: string,
  state: SpriteAnimationState,
  clock: number,
  hitFlash: boolean,
): boolean {
  if (!registry.isSlotRenderableAsImage(sheetId)) return false;
  const frame = registry.resolveSpriteFrame(sheetId, state, clock);
  const baseTex = getRegistryPixiTexture(registry, `sprite:${sheetId}`);
  if (!frame || !baseTex) return false;

  const frameTex = new Texture({
    source: baseTex.source,
    frame: new Rectangle(frame.sourceX, frame.sourceY, frame.frameWidth, frame.frameHeight),
  });
  if (!node.sprite) {
    node.sprite = new Sprite(frameTex);
    node.bodyContainer.addChildAt(node.sprite, 0);
  } else {
    const prev = node.sprite.texture;
    node.sprite.texture = frameTex;
    if (prev !== Texture.EMPTY && !prev.destroyed) prev.destroy(false);
  }
  node.sprite.visible = true;
  node.sprite.anchor.set(frame.pivotX, frame.pivotY);
  node.sprite.position.set(0, frame.frameHeight * (frame.pivotY - 0.5));
  node.sprite.tint = hitFlash ? 0xffffff : 0xffffff;
  return true;
}

export function drawPixiExtrudedObstacle(
  node: PooledSortNode,
  rect: ObstacleRect,
  variant: ObstaclePropVariant,
  extrudeH: number,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  occluded: boolean,
): void {
  node.root.position.set(rect.x, rect.y);
  node.shadowGfx.rect(8, 8, rect.w + 4, rect.h + 4).fill({ color: 0x05060a, alpha: 0.56 });
  node.bodyContainer.alpha = occluded ? DEPTH_25D.occlusionAlpha : 1;

  const topY = -extrudeH;
  const facadeTop = rect.h - Math.max(14, extrudeH);
  const bodyCol = variant === 'monolith' ? 0x161822 : parseColorHex(palette.pillarFill, 0x222634);
  const capCol = variant === 'crate' ? 0x332e2b : parseColorHex(palette.wallTop, 0x323746);

  node.bodyGfx
    .rect(0, topY, rect.w, rect.h + extrudeH).fill({ color: bodyCol })
    .rect(0, facadeTop, rect.w, rect.h - facadeTop).fill({ color: 0x05060a, alpha: 0.44 })
    .rect(2, topY + 2, rect.w - 4, rect.h - 2).fill({ color: capCol })
    .rect(3, topY + 2, rect.w - 6, 2).fill({ color: 0xebe8de, alpha: 0.24 })
    .rect(3, topY + 3, rect.w - 6, rect.h - 6).stroke({ color: parseColorHex(theme.trimStroke, 0x64748b), width: 1.2 })
    .moveTo(0, facadeTop).lineTo(rect.w, facadeTop).stroke({ color: PIXI_INK_HEX, width: 2.4 })
    .rect(0, topY, rect.w, rect.h + extrudeH).stroke({ color: PIXI_INK_HEX, width: 3 });
}

export function drawPixiTacticalProp(
  node: PooledSortNode,
  prop: TacticalPropEntity,
  palette: BiomePalette,
  isNear: boolean,
  occluded: boolean,
  clock: number,
): void {
  node.root.position.set(prop.x, prop.y);
  const r = prop.radius;
  const flash = prop.hitFlashTimer > 0;

  if (prop.state === 'collapsed') {
    const z = computeRubbleFallZ(prop.collapseAnimTimer, 0.45);
    const cos = Math.cos(prop.dirAngle);
    const sin = Math.sin(prop.dirAngle);
    for (let i = 0; i < 4; i++) {
      const dist = 16 + i * 26;
      const sz = 12 - i * 1.4;
      drawShadowEllipse(node.shadowGfx, sz, sz * 0.5, z * (1 - i * 0.1), 0.55, cos * dist, sin * dist + 5);
      node.bodyGfx
        .rect(cos * dist - sz, sin * dist - sz * 0.6 - z * 0.7, sz * 2, sz * 1.2)
        .fill({ color: parseColorHex(palette.pillarFill, 0x2b303d) })
        .stroke({ color: PIXI_INK_HEX, width: 2 });
    }
    return;
  }

  const extrudeH =
    prop.kind === 'collapsible_pillar'
      ? DEPTH_25D.pillarExtrudeH
      : prop.kind === 'risk_altar'
        ? DEPTH_25D.altarExtrudeH
        : prop.kind === 'elemental_relay'
          ? DEPTH_25D.relayExtrudeH
          : DEPTH_25D.barricadeExtrudeH;

  const shake = prop.state === 'telegraph' ? Math.sin(clock * 60) * 3 : 0;
  drawShadowEllipse(node.shadowGfx, r * 1.2, r * 0.52, 0, 0.74, 4, r * 0.68);
  node.bodyContainer.alpha = occluded ? DEPTH_25D.occlusionAlpha : 1;
  node.bodyContainer.position.set(shake, 0);

  const accent =
    prop.kind === 'risk_altar'
      ? PIXI_GOLD_HEX
      : prop.kind === 'conduit_switch'
        ? 0x38bdf8
        : prop.kind === 'elemental_relay'
          ? 0xf97316
          : parseColorHex(palette.pillarHighlight, 0x94a3b8);

  const fillCol = flash
    ? 0xffffff
    : prop.state === 'cooldown' || prop.state === 'consumed'
      ? 0x262934
      : prop.kind === 'destructible_barricade'
        ? 0x5c3c24
        : parseColorHex(palette.pillarFill, 0x282d3a);

  node.bodyGfx
    .rect(-r, -r * 0.65 - extrudeH, r * 2, r * 1.3 + extrudeH).fill({ color: fillCol })
    .rect(-r, -r * 0.65, r * 2, r * 1.3).fill({ color: 0x05060a, alpha: 0.42 })
    .rect(-r + 3, -r * 0.65 - extrudeH + 3, r * 2 - 6, r * 1.1).fill({ color: flash ? 0xffffff : parseColorHex(palette.wallTop, 0x363c4c) })
    .circle(0, -extrudeH * 0.65, 6.5).fill({ color: flash ? 0xffffff : accent, alpha: prop.state === 'cooldown' ? 0.3 : 0.92 })
    .rect(-r, -r * 0.65 - extrudeH, r * 2, r * 1.3 + extrudeH).stroke({ color: PIXI_INK_HEX, width: 2.6 });

  if (isNear) {
    const pulse = 0.65 + 0.35 * Math.sin(clock * 8);
    node.shadowGfx.circle(0, 0, r + 12).stroke({ color: PIXI_GOLD_HEX, width: 2.2, alpha: pulse });
  }
}

export function drawPixiHazard(node: PooledSortNode, h: HazardEntity): void {
  node.root.position.set(h.x, h.y);
  drawShadowEllipse(node.shadowGfx, h.radius * 1.06, h.radius * 0.42, 0, 0.72, 0, h.radius * 0.78);
  const col =
    h.hitFlashTimer > 0
      ? 0xffffff
      : h.kind === 'crate'
        ? 0x6b3e1b
        : h.kind === 'explosive'
          ? 0x9e1b29
          : h.kind === 'cryo'
            ? 0x1f6c68
            : 0x36491f;
  node.bodyGfx
    .rect(-15, -17, 30, 34).fill({ color: col }).stroke({ color: PIXI_INK_HEX, width: 2.6 })
    .rect(-11, -13, 22, 6).fill({ color: PIXI_BONE_HEX, alpha: 0.3 });
}

export function drawPixiPickup(node: PooledSortNode, pk: PickupEntity): void {
  const z = computePickupVisualZ(pk.bobPhase);
  node.root.position.set(pk.x, pk.y);
  drawShadowEllipse(node.shadowGfx, 8.8, 3.8, z, 0.7, 0, 10);
  node.bodyContainer.position.set(0, -z * DEPTH_25D.zToScreenY + 4);
  const col = pk.kind === 'vitality' ? PIXI_CRIMSON_HEX : pk.kind === 'mana' ? 0xd4dde6 : 0xd4a23a;
  node.bodyGfx.poly([0, -8, 7, 0, 0, 8, -7, 0]).fill({ color: col }).stroke({ color: PIXI_INK_HEX, width: 2.4 });
}

export function drawPixiEnemy(
  node: PooledSortNode,
  e: EnemyEntity,
  alpha: number,
  clock: number,
  registry: AssetRegistry,
  biomeId: BiomeId = 'tech',
): void {
  const vp = getPalette(biomeId);
  const constructCol = parseColorHex(vp.construct, PIXI_CRIMSON_HEX);
  const dangerCol = parseColorHex(vp.danger, PIXI_GOLD_HEX);
  const uiCol = parseColorHex(vp.ui, PIXI_BONE_HEX);
  node.root.position.set(lerp(e.prevX, e.x, alpha), lerp(e.prevY, e.y, alpha));
  if (e.dying) {
    const ratio = Math.max(0, e.deathTimer / Math.max(0.05, e.maxDeathTimer));
    node.root.alpha = ratio;
    const sz = e.radius * ratio * 1.45;
    node.bodyGfx.rect(-sz * 0.5, -sz * 0.5, sz, sz).fill({ color: uiCol }).stroke({ color: PIXI_INK_HEX, width: 2.4 });
    return;
  }

  const z = computeEnemyVisualZ(e, clock);
  const flash = e.hitFlashTimer > 0;
  const speed = Math.hypot(e.vx, e.vy);
  const stretch = e.attackState === 'active' ? 1.14 : 1 + Math.min(0.08, speed / 2400);

  drawShadowEllipse(node.shadowGfx, e.radius * 1.12, e.radius * 0.46, z, 0.76, 0, e.radius * 0.88);
  node.bodyContainer.position.set(0, -z * DEPTH_25D.zToScreenY);
  node.bodyContainer.scale.set(stretch, 1 / stretch);

  const sheetId = e.isBoss ? 'enemy_aegis_warden' : `enemy_${e.archetype}`;
  if (!tryAttachManifestSprite(node, registry, sheetId, resolveEnemyAnimState(e), clock, flash)) {
    const baseCol = flash ? 0xffffff : constructCol;
    const r = e.radius;
    if (e.isBoss) {
      node.bodyGfx
        .poly([0, -r * 1.18, r * 1.05, -r * 0.45, r * 0.9, r * 0.95, -r * 0.9, r * 0.95, -r * 1.05, -r * 0.45])
        .fill({ color: baseCol }).stroke({ color: PIXI_INK_HEX, width: 3.4 })
        .circle(0, -r * 0.1, r * 0.35).fill({ color: flash ? 0xffffff : dangerCol });
    } else {
      node.bodyGfx
        .poly([0, -r * 1.08, r, 0, 0, r * 0.95, -r, 0])
        .fill({ color: baseCol }).stroke({ color: PIXI_INK_HEX, width: 2.8 })
        .circle(Math.cos(e.angle) * r * 0.32, Math.sin(e.angle) * r * 0.32, Math.max(2.5, r * 0.2))
        .fill({ color: flash ? 0xffffff : dangerCol });
    }
  }

  const barW = Math.max(24, e.radius * 1.7);
  const hpRatio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
  const barY = -e.radius - 13;
  node.bodyGfx
    .rect(-barW * 0.5 - 1, barY - 1, barW + 2, 5).fill({ color: PIXI_INK_HEX })
    .rect(-barW * 0.5, barY, barW * hpRatio, 3).fill({ color: e.isBoss ? dangerCol : constructCol });
  if (e.shield > 0 && e.maxShield > 0) {
    node.bodyGfx.rect(-barW * 0.5, barY - 4, barW * Math.min(1, e.shield / e.maxShield), 2.5).fill({ color: uiCol });
  }
}

export function drawPixiPlayer(
  node: PooledSortNode,
  world: World,
  p: PlayerEntity,
  alpha: number,
  clock: number,
  registry: AssetRegistry,
): void {
  const vp = getPalette(world.room.biomeId);
  const heroCol = parseColorHex(vp.hero, 0xf4a8f4);
  const uiCol = parseColorHex(vp.ui, PIXI_BONE_HEX);
  const worldCol = parseColorHex(vp.world, 0x161b24);
  node.root.position.set(lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha));

  if (p.hp <= 0) {
    drawShadowEllipse(node.shadowGfx, p.radius * 1.2, p.radius * 0.55, 0, 0.72, 0, 5);
    node.bodyGfx
      .ellipse(0, 0, p.radius * 0.95, p.radius * 0.6)
      .fill({ color: worldCol })
      .stroke({ color: heroCol, width: 2.5 });
    return;
  }

  const z = computePlayerVisualZ(p);
  const flash = p.hitFlashTimer > 0;
  const invulnBlink = p.invulnTimer > 0 && Math.floor(clock * 20) % 2 === 0;
  const kickX = -Math.cos(p.aimAngle) * p.recoilKick * 0.3;
  const kickY = -Math.sin(p.aimAngle) * p.recoilKick * 0.3;

  node.root.alpha = invulnBlink ? 0.55 : 1;
  drawShadowEllipse(node.shadowGfx, p.radius * 1.18, p.radius * 0.46, z, 0.78, 0, p.radius * 0.96);
  node.bodyContainer.position.set(kickX, -z * DEPTH_25D.zToScreenY + kickY);
  node.bodyContainer.scale.set(p.squashX, p.squashY);

  const sheet = registry.getSpriteSheet('player_default');
  if (!tryAttachManifestSprite(node, registry, 'player_default', resolvePlayerAnimState(p), clock, flash)) {
    const armorCol = flash ? 0xffffff : worldCol;
    const visorCol = flash ? 0xffffff : heroCol;
    node.bodyGfx
      .roundRect(-11, -14, 22, 26, 4).fill({ color: armorCol }).stroke({ color: PIXI_INK_HEX, width: 2.8 })
      .rect(-7, -11, 14, 6).fill({ color: visorCol }).stroke({ color: PIXI_INK_HEX, width: 1.6 });
  }

  // 360° compact_rig weapon pivot
  const weaponTf = computeCompactRigWeaponTransform(
    0,
    0,
    p.aimAngle,
    p.recoilKick,
    sheet?.weaponPivot,
    sheet?.frameWidth ?? 32,
    sheet?.frameHeight ?? 32,
  );
  const weaponTex = getRegistryPixiTexture(registry, 'sprite_weapon:player_default');
  if (weaponTex && sheet?.renderMode === 'compact_rig') {
    if (!node.weaponSprite) {
      node.weaponSprite = new Sprite(weaponTex);
      node.weaponSprite.anchor.set(0.25, 0.5);
      node.bodyContainer.addChild(node.weaponSprite);
    } else {
      node.weaponSprite.texture = weaponTex;
    }
    node.weaponSprite.visible = true;
    node.weaponSprite.position.set(weaponTf.x, weaponTf.y);
    node.weaponSprite.rotation = weaponTf.rotation;
    node.weaponSprite.scale.set(1, weaponTf.flipY ? -1 : 1);
  } else {
    node.weaponGfx.position.set(weaponTf.x, weaponTf.y);
    node.weaponGfx.rotation = weaponTf.rotation;
    node.weaponGfx.scale.set(1, weaponTf.flipY ? -1 : 1);
    node.weaponGfx
      .rect(-3, -3.5, 19, 7).fill({ color: flash ? 0xffffff : uiCol }).stroke({ color: PIXI_INK_HEX, width: 2 })
      .rect(12, -2, 6, 4).fill({ color: flash ? 0xffffff : heroCol });
  }
}
