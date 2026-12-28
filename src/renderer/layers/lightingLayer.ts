import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { areRoomLampsOut, LAMP_RULES } from '../../data/roomLight';
import {
  buildDynamicLightsSnapshot,
  collectDynamicLightsPooled,
  collectRoomLightSources,
  createDynamicLightPool,
  MAX_DYNAMIC_LIGHTS,
  type PooledDynamicLightBuffer,
  type SceneLightSource,
} from './dynamicLightPool';
import { resolveRoomLightingMood } from './roomAtmosphere';

export {
  buildDynamicLightsSnapshot,
  collectDynamicLightsPooled,
  collectRoomLightSources,
  createDynamicLightPool,
  MAX_DYNAMIC_LIGHTS,
  type PooledDynamicLightBuffer,
  type SceneLightSource,
};

const glowSpriteCache = new Map<string, HTMLCanvasElement>();
const MAX_GLOW_SPRITES = 48;

/**
 * Generates and caches a 128x128 radial light sprite per color hex so the lighting pass
 * creates ZERO CanvasGradient objects per frame (60 FPS locked).
 */
function getCachedGlowSprite(color: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = glowSpriteCache.get(color);
  if (cached) return cached;
  if (glowSpriteCache.size >= MAX_GLOW_SPRITES) {
    const firstKey = glowSpriteCache.keys().next().value;
    if (firstKey !== undefined) glowSpriteCache.delete(firstKey);
  }
  const size = 128;
  const half = size * 0.5;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, color);
  grad.addColorStop(0.38, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  glowSpriteCache.set(color, c);
  return c;
}

const sharedFallbackPool = createDynamicLightPool();

/**
 * Optimized 2D atmospheric lighting pass with cohesive macro-scale mood variation:
 * - Soft `multiply` edge penumbra scaled by lighting mood (airy in bright_atrium, deep in dramatic)
 * - `lighter` cached radial light sprites casting real warm/cool color pools on the floor
 */
export function drawSceneLighting(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  pulseClock: number,
  options?: { lowQuality?: boolean; pool?: PooledDynamicLightBuffer; peakColor?: string | null; cameraX?: number; cameraY?: number },
): void {
  const room = world.room;
  const wall = ARENA_CONFIG.wallThickness;
  const innerW = room.width - wall * 2;
  const innerH = room.height - wall * 2;
  const mood = resolveRoomLightingMood(room);

  // Pass 1: Mood-calibrated perimeter penumbra (`multiply`)
  const penumbraAlpha = mood === 'bright_atrium' ? 0.08 : mood === 'balanced' ? 0.18 : 0.3;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const rgb =
    room.biomeId === 'lava'
      ? '26, 12, 12'
      : room.biomeId === 'ice'
        ? '10, 20, 28'
        : room.biomeId === 'toxic'
          ? '14, 22, 12'
          : room.biomeId === 'void'
            ? '20, 10, 24'
            : '14, 14, 18';
  ctx.fillStyle = `rgba(${rgb}, ${penumbraAlpha.toFixed(2)})`;
  const band = mood === 'bright_atrium' ? 68 : 96;
  ctx.fillRect(wall, wall, innerW, band);
  ctx.fillRect(wall, room.height - wall - band, innerW, band);
  ctx.fillRect(wall, wall + band, band, Math.max(0, innerH - band * 2));
  ctx.fillRect(room.width - wall - band, wall + band, band, Math.max(0, innerH - band * 2));
  if (areRoomLampsOut(room)) {
    ctx.fillStyle = `rgba(${rgb}, ${LAMP_RULES.floorDarkAlpha.toFixed(2)})`;
    ctx.fillRect(wall, wall, innerW, innerH);
  }
  ctx.restore();

  // Low-quality mode cleanly disables additive 2D lights for rock-solid FPS
  if (options?.lowQuality) {
    if (options.pool) options.pool.count = 0;
    return;
  }

  // Pass 2: Additive cached radial light pools (`lighter`) using pre-allocated 24-light pool (zero allocs/frame)
  const pool = options?.pool ?? sharedFallbackPool;
  const count = collectDynamicLightsPooled(world, palette, pulseClock, pool, options?.peakColor, options?.cameraX, options?.cameraY);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const s = pool.slots[i];
    if (s.alpha <= 0.005) continue;
    const sprite = getCachedGlowSprite(s.color);
    if (!sprite) continue;
    ctx.globalAlpha = Math.min(0.65, s.alpha);
    const d = s.radius * 2;
    ctx.drawImage(sprite, s.x - s.radius, s.y - s.radius, d, d);
  }
  ctx.restore();
}

/**
 * Soft crimson peripheral pulse when local player has <= 2 HP.
 * Drawn strictly BELOW T1/T2/T3 telegraphs so danger readability remains supreme.
 */
export function drawLowHpPeripheralPulse(
  ctx: CanvasRenderingContext2D,
  world: World,
  viewportWidth: number,
  viewportHeight: number,
  pulseClock: number,
): number {
  const me = world.getLocalPlayer();
  if (me.hp <= 0 || me.hp > 2) return 0;
  const beat = 0.5 + 0.5 * Math.sin(pulseClock * ((Math.PI * 2) / 1.1));
  const cx = viewportWidth * 0.5;
  const cy = viewportHeight * 0.5;
  const outerR = Math.hypot(cx, cy);
  const lowVig = ctx.createRadialGradient(cx, cy, outerR * 0.52, cx, cy, outerR);
  lowVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  lowVig.addColorStop(1, `rgba(217, 38, 56, ${(0.18 + beat * 0.16).toFixed(3)})`);
  ctx.fillStyle = lowVig;
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);
  return +(0.35 + beat * 0.65).toFixed(3);
}

/**
 * Biome- & mood-tuned atmospheric screen vignette + low-HP / boss tension pulse + Y2K corner ticks.
 */
export function drawAtmosphericVignette(
  ctx: CanvasRenderingContext2D,
  world: World,
  theme: AestheticThemeConfig,
  viewportWidth: number,
  viewportHeight: number,
  pulseClock: number,
): void {
  const cx = viewportWidth * 0.5;
  const cy = viewportHeight * 0.5;
  const outerR = Math.hypot(cx, cy);
  const mood = resolveRoomLightingMood(world.room);
  const midAlpha = mood === 'bright_atrium' ? 0.09 : mood === 'balanced' ? 0.19 : 0.28;
  const vig = ctx.createRadialGradient(cx, cy, outerR * (mood === 'bright_atrium' ? 0.58 : 0.46), cx, cy, outerR);
  vig.addColorStop(0, 'rgba(6, 6, 9, 0)');
  vig.addColorStop(0.75, `rgba(6, 6, 9, ${midAlpha.toFixed(2)})`);
  vig.addColorStop(1, mood === 'bright_atrium' ? 'rgba(6, 6, 9, 0.24)' : theme.vignetteTint);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  if (world.getLivingBoss()) {
    const bossBeat = 0.5 + 0.5 * Math.sin(pulseClock * 4.2);
    const bossVig = ctx.createRadialGradient(cx, cy, outerR * 0.52, cx, cy, outerR);
    bossVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bossVig.addColorStop(1, `rgba(148, 22, 44, ${(0.18 + bossBeat * 0.12).toFixed(3)})`);
    ctx.fillStyle = bossVig;
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);
  }

  // Crisp Y2K architectural registration ticks at viewport corners
  ctx.save();
  ctx.strokeStyle = 'rgba(229, 223, 210, 0.16)';
  ctx.lineWidth = 1;
  const m = 10;
  const t = 14;
  ctx.beginPath();
  ctx.moveTo(m, m + t);
  ctx.lineTo(m, m);
  ctx.lineTo(m + t, m);
  ctx.moveTo(viewportWidth - m - t, m);
  ctx.lineTo(viewportWidth - m, m);
  ctx.lineTo(viewportWidth - m, m + t);
  ctx.moveTo(m, viewportHeight - m - t);
  ctx.lineTo(m, viewportHeight - m);
  ctx.lineTo(m + t, viewportHeight - m);
  ctx.moveTo(viewportWidth - m - t, viewportHeight - m);
  ctx.lineTo(viewportWidth - m, viewportHeight - m);
  ctx.lineTo(viewportWidth - m, viewportHeight - m - t);
  ctx.stroke();
  ctx.restore();
}
