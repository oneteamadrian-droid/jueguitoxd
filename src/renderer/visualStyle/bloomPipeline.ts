import { BlurFilter, ColorMatrixFilter, Container, Graphics, type Filter } from 'pixi.js';
import type { World } from '../../core/World';
import { getWorldTacticalProps } from '../../core/world/tacticalRoomProps';
import { AMMO_TABLE, getPickupCalibre } from '../../data/ammoTable';
import { getPalette, type BloomQuality } from '../../data/visualPalette';
import { lerp } from '../layers/drawUtils';
import { parseColorHex } from '../pixi/pixiColorAndTextureUtils';

export type { BloomQuality };

export interface BloomController {
  readonly container: Container;
  readonly quality: BloomQuality;
  readonly filter: BlurFilter | null;
  setQuality(quality: BloomQuality): void;
  dispose(): void;
}

function destroyFilters(filters: Filter[]): void {
  for (let i = 0; i < filters.length; i += 1) {
    filters[i].destroy();
  }
}

function buildBloomFilters(quality: BloomQuality): { blur: BlurFilter | null; filters: Filter[] } {
  if (quality === 'off' || typeof document === 'undefined') {
    return { blur: null, filters: [] };
  }
  if (quality === 'low') {
    const blur = new BlurFilter({ strength: 5, quality: 1, resolution: 0.5 });
    return { blur, filters: [blur] };
  }
  const blur = new BlurFilter({ strength: 8, quality: 3, resolution: 1 });
  const colorMatrix = new ColorMatrixFilter();
  colorMatrix.brightness(1.15, false);
  return { blur, filters: [blur, colorMatrix] };
}

/**
 * Configures an additive bloom pass over an emissive-only container using PixiJS v8 filters.
 * Walls and opaque architecture MUST NOT be added to this container.
 */
export function createBloom(container: Container, quality: BloomQuality = 'high'): BloomController {
  container.blendMode = 'add';

  let currentQuality: BloomQuality = quality;
  let activeFilters: Filter[] = [];
  let blurFilter: BlurFilter | null = null;

  const applyQuality = (next: BloomQuality): void => {
    destroyFilters(activeFilters);
    activeFilters = [];
    blurFilter = null;
    currentQuality = next;

    const built = buildBloomFilters(next);
    blurFilter = built.blur;
    activeFilters = built.filters;
    container.filters = activeFilters;
  };

  applyQuality(quality);

  return {
    container,
    get quality(): BloomQuality {
      return currentQuality;
    },
    get filter(): BlurFilter | null {
      return blurFilter;
    },
    setQuality(next: BloomQuality): void {
      if (next === currentQuality) return;
      applyQuality(next);
    },
    dispose(): void {
      destroyFilters(activeFilters);
      activeFilters = [];
      blurFilter = null;
      container.filters = [];
    },
  };
}

/**
 * Draws ONLY selective emissive halos into the bloom container:
 * hero (and active parry arc), projectiles, telegraphs, and pickups. Never walls/obstacles.
 */
export function drawSelectiveEmissiveBloom(g: Graphics, world: World, alpha: number): void {
  g.clear();
  const pal = getPalette(world.room.biomeId);
  const heroHex = parseColorHex(pal.hero, 0xf4a8f4);
  const dangerHex = parseColorHex(pal.danger, 0xfff6b8);
  const pickupHex = parseColorHex(pal.pickup, 0xe8b84b);

  // 1. Hero & active parry arc
  for (let i = 0; i < world.players.length; i += 1) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    g.circle(px, py, p.radius * 1.15).fill({ color: heroHex, alpha: 0.28 });
    if ((p.parryWindowTimer ?? 0) > 0) {
      g.arc(px, py, p.radius + 12, p.aimAngle - 0.98, p.aimAngle + 0.98)
        .stroke({ color: heroHex, width: 5, alpha: 0.65 });
    }
  }

  // 2. Projectiles
  world.projectiles.forEachActive((proj) => {
    const px = lerp(proj.prevX, proj.x, alpha);
    const py = lerp(proj.prevY, proj.y, alpha);
    const col = proj.owner === 'enemy' ? dangerHex : heroHex;
    const r = proj.radius + (proj.owner === 'enemy' ? 3.5 : 2.5);
    g.circle(px, py, r).fill({ color: col, alpha: proj.owner === 'enemy' ? 0.5 : 0.36 });
  });

  // 3. Telegraphs (tactical props, mortars, boss beams, enemy windups)
  const props = getWorldTacticalProps(world);
  for (let i = 0; i < props.length; i += 1) {
    const prop = props[i];
    if (prop.state !== 'telegraph') continue;
    const progress = 1 - Math.max(0, prop.telegraphTimer / Math.max(0.05, prop.maxTelegraphTimer));
    g.circle(prop.x, prop.y, prop.radius + 26 * progress)
      .stroke({ color: dangerHex, width: 3.5, alpha: 0.42 });
  }

  for (let i = 0; i < world.mortarTelegraphs.length; i += 1) {
    const m = world.mortarTelegraphs[i];
    const progress = 1 - Math.max(0, m.timer / Math.max(0.01, m.maxTimer));
    g.circle(m.x, m.y, m.radius)
      .stroke({ color: dangerHex, width: 4, alpha: 0.35 + progress * 0.28 });
  }

  for (let i = 0; i < world.bossBeams.length; i += 1) {
    const b = world.bossBeams[i];
    const progress = 1 - Math.max(0, b.timer / Math.max(0.01, b.maxTimer));
    g.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2)
      .stroke({ color: dangerHex, width: b.width * 0.8 + 4, alpha: 0.22 + progress * 0.3 });
  }

  for (let i = 0; i < world.enemies.length; i += 1) {
    const e = world.enemies[i];
    if (e.dying || e.attackState !== 'windup') continue;
    const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
    const ex = lerp(e.prevX, e.x, alpha);
    const ey = lerp(e.prevY, e.y, alpha);
    const len = e.archetype === 'sniper' ? 620 : e.archetype === 'lancer' ? 320 : 220;
    const tx = ex + Math.cos(e.telegraphAngle) * len;
    const ty = ey + Math.sin(e.telegraphAngle) * len;
    g.moveTo(ex, ey).lineTo(tx, ty)
      .stroke({ color: dangerHex, width: 3.5 + progress * 2, alpha: 0.32 + progress * 0.26 });
  }

  // 4. Pickups
  for (let i = 0; i < world.pickups.length; i += 1) {
    const pk = world.pickups[i];
    const calibre = getPickupCalibre(pk.kind);
    if (calibre) {
      // A small pool of its own colour: the gold diamond would hide which calibre it is.
      g.circle(pk.x, pk.y, 7).fill({ color: parseColorHex(AMMO_TABLE[calibre].color, pickupHex), alpha: 0.28 });
      continue;
    }
    g.poly([pk.x, pk.y - 10, pk.x + 9, pk.y, pk.x, pk.y + 10, pk.x - 9, pk.y])
      .fill({ color: pickupHex, alpha: 0.45 });
  }
}
