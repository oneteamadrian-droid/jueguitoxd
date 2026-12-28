import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { getWorldTacticalProps } from '../../core/world/tacticalRoomProps';
import { areRoomLampsOut, LAMP_RULES } from '../../data/roomLight';
import { ACT1_LAMP_AMBER_HEX, MUZZLE_WARM_WHITE_HEX } from '../../data/visualPalette';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import type { DynamicLight2D, DynamicLightCategory, DynamicLightsSnapshot } from '../rendererContract';
import { getRoomCornerLightAnchors } from './arenaPropsLayer';
import { playerProjectileColor } from './drawUtils';
import { injectCorpseLightsPooled, readRiftEntryPulse } from './riftLightCues';
import { injectStoryRoomLightsPooled } from './storyRoomLayer';
import { resolveRoomLightingMood } from './roomAtmosphere';
import { injectWorldRegionLightsPooled } from './worldRegionLayer';

export const MAX_DYNAMIC_LIGHTS = 24;

export interface SceneLightSource {
  x: number;
  y: number;
  radius: number;
  color: string;
  alpha: number;
  kind: 'brazier' | 'portal' | 'station' | 'player' | 'boss' | 'projectile' | 'flash' | 'secret';
}

export interface PooledDynamicLightBuffer {
  readonly slots: DynamicLight2D[];
  count: number;
}

/** Allocates a reusable 24-slot 2D light pool once per renderer (zero per-frame allocations). */
export function createDynamicLightPool(): PooledDynamicLightBuffer {
  const slots: DynamicLight2D[] = [];
  for (let i = 0; i < MAX_DYNAMIC_LIGHTS; i++) {
    slots.push({ x: 0, y: 0, radius: 0, color: '#ffffff', alpha: 0, priority: 0, category: 'flash' });
  }
  return { slots, count: 0 };
}

function writePooledLight(
  pool: PooledDynamicLightBuffer,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
  priority: number,
  category: DynamicLightCategory,
): void {
  if (alpha <= 0.005 || radius <= 1) return;
  let idx = pool.count;
  if (idx < MAX_DYNAMIC_LIGHTS) {
    pool.count = idx + 1;
  } else {
    let minIdx = -1;
    let minPrio = priority;
    for (let i = 0; i < MAX_DYNAMIC_LIGHTS; i++) {
      if (pool.slots[i].priority < minPrio) {
        minPrio = pool.slots[i].priority;
        minIdx = i;
      }
    }
    if (minIdx < 0) return;
    idx = minIdx;
  }
  const slot = pool.slots[idx];
  slot.x = x;
  slot.y = y;
  slot.radius = radius;
  slot.color = color;
  slot.alpha = alpha;
  slot.priority = priority;
  slot.category = category;
}

/**
 * Zero-allocation prioritized 2D light collector (up to 24 lights):
 * Priority order: T3/T2 telegraphs > explosions > Peak Moments > thermal/slag zones > heavy projectiles > boss > players > props/braziers.
 */
export function collectDynamicLightsPooled(
  world: World,
  palette: BiomePalette,
  pulseClock: number,
  pool: PooledDynamicLightBuffer,
  peakColor?: string | null,
  cameraX?: number,
  cameraY?: number,
): number {
  pool.count = 0;
  const room = world.room;
  const mood = resolveRoomLightingMood(room);

  // 1. T2/T3 telegraphs (Priority 100 / 95)
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const isT3 = (e.verbState?.channelTimer ?? 0) > 0;
    const isT2 = Boolean(e.isHeavyTelegraph) && e.attackState === 'windup';
    if (isT3) {
      writePooledLight(pool, e.x, e.y, e.radius + 95, '#a855f7', 0.24, 100, 'telegraph_t3');
    } else if (isT2) {
      writePooledLight(pool, e.x, e.y, e.radius + 88, '#ef4444', 0.22, 95, 'telegraph_t2');
    }
  }
  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const mz = world.mortarTelegraphs[i];
    writePooledLight(pool, mz.x, mz.y, mz.radius * 1.15, '#ef4444', 0.2, 95, 'telegraph_t2');
  }

  // 2. Explosions / shockwaves / muzzle flashes (Priority 90)
  for (let i = 0; i < world.shockwaves.length && i < 6; i++) {
    const sw = world.shockwaves[i];
    const ratio = Math.max(0, sw.life / Math.max(0.01, sw.maxLife));
    writePooledLight(pool, sw.x, sw.y, Math.max(64, sw.maxRadius * 1.15), sw.color, 0.22 * ratio, 90, 'explosion');
  }
  for (let i = 0; i < world.muzzleFlashes.length && i < 4; i++) {
    const mf = world.muzzleFlashes[i];
    const ratio = Math.max(0, mf.life / Math.max(0.01, mf.maxLife));
    const impact = mf.weaponId ? getWeaponImpact(mf.weaponId) : null;
    const rad = impact ? impact.flashLightRadius : mf.radius * 3.8;
    const intensity = impact ? impact.flashLightIntensity : 0.28;
    writePooledLight(pool, mf.x, mf.y, rad, ratio > 0.55 ? MUZZLE_WARM_WHITE_HEX : mf.color, intensity * ratio, 88, 'flash');
  }

  // 3. Peak Moment local player radiance (Priority 85)
  if (peakColor) {
    const me = world.getLocalPlayer();
    if (me.hp > 0) {
      writePooledLight(pool, me.x, me.y, 210, peakColor, 0.28, 85, 'peak_moment');
    }
  }

  // 4. Thermal / slag & elemental status zones (Priority 80)
  for (let i = 0; i < world.statusZones.length; i++) {
    const sz = world.statusZones[i];
    const col = sz.kind === 'cryo' ? '#38bdf8' : sz.kind === 'poison' ? '#84cc16' : '#f97316';
    writePooledLight(pool, sz.x, sz.y, sz.radius * 1.15, col, 0.2, 80, 'thermal_zone');
  }
  for (let i = 0; i < world.classSkillZones.length; i++) {
    const cz = world.classSkillZones[i];
    if (cz.kind === 'pyre_seal' || cz.kind === 'convergence_seal') {
      writePooledLight(pool, cz.x, cz.y, cz.radius * 1.1, cz.color, 0.2, 80, 'thermal_zone');
    }
  }
  for (let i = 0; i < world.biomeTraps.length; i++) {
    const tr = world.biomeTraps[i];
    if (tr.kind === 'lava_vent' || tr.kind === 'void_rift') {
      writePooledLight(pool, tr.x, tr.y, tr.radius * 1.3, tr.kind === 'lava_vent' ? '#f97316' : '#a855f7', 0.17, 78, 'thermal_zone');
    }
  }

  // 5. Heavy projectiles (Priority 70)
  let heavyCount = 0;
  world.projectiles.forEachActive((proj) => {
    if (heavyCount >= 10) return;
    const isHeavy =
      proj.kind === 'rocket' ||
      proj.kind === 'plasma' ||
      proj.kind === 'singularity_orb' ||
      proj.kind === 'flame' ||
      proj.kind === 'blood_bolt' ||
      proj.kind === 'stinger';
    if (!isHeavy && proj.owner !== 'enemy') return;
    heavyCount += 1;
    writePooledLight(
      pool,
      proj.x,
      proj.y,
      isHeavy ? 64 : 36,
      proj.owner === 'player' ? playerProjectileColor(proj) : proj.relicTint ?? proj.color,
      isHeavy ? 0.16 : 0.1,
      isHeavy ? 70 : 45,
      'heavy_projectile',
    );
  });

  // 6. Boss & Living Players (Priority 60 / 50)
  const boss = world.getLivingBoss();
  if (boss) {
    const p3 = boss.bossPhase === 3;
    const p2 = boss.bossPhase === 2;
    writePooledLight(
      pool,
      boss.x,
      boss.y,
      p3 ? 235 : p2 ? 190 : 152,
      p3 ? '#d92638' : palette.accent,
      (p3 ? 0.24 : p2 ? 0.17 : 0.12) + (boss.attackState === 'windup' ? 0.08 : 0),
      60,
      'boss',
    );
  }
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    writePooledLight(
      pool,
      p.x,
      p.y,
      p.hyperReflexTimer > 0 ? 170 : 128,
      p.hyperReflexTimer > 0 ? '#fde047' : palette.pillarHighlight,
      p.hyperReflexTimer > 0 ? 0.17 : mood === 'bright_atrium' ? 0.065 : 0.095,
      50,
      'player',
    );
  }

  // 7. Ambient landmarks, stations, tactical props & corner braziers (Priority 20-35)
  if (room.exitGate.unlocked) {
    const g = room.exitGate;
    writePooledLight(pool, g.x + g.width * 0.5, g.y + g.height * 0.5, 150 + Math.sin(pulseClock * 5) * 12, room.isBonusRoom ? '#c9973e' : palette.accent, 0.2, 35, 'portal');
  }
  if (room.npc) {
    writePooledLight(pool, room.npc.x, room.npc.y, 125, room.npc.kind === 'blacksmith' ? '#ea580c' : '#2ea893', 0.15 + Math.sin(pulseClock * 8) * 0.02, 32, 'station');
  }
  if (room.bonusAltar && !room.bonusAltar.used) writePooledLight(pool, room.bonusAltar.x, room.bonusAltar.y, 130, '#d92638', 0.16, 30, 'station');
  if (room.gashapon && !room.gashapon.exploded) writePooledLight(pool, room.gashapon.x, room.gashapon.y, 118, '#c9973e', 0.14, 30, 'station');
  if (room.challengeObelisk && room.challengeObelisk.state !== 'completed') writePooledLight(pool, room.challengeObelisk.x, room.challengeObelisk.y, 130, '#d92638', 0.16, 30, 'station');
  if (room.narrativeLandmark && !room.narrativeLandmark.used) {
    const lm = room.narrativeLandmark;
    const lmColor = lm.eventId === 'blood_altar' ? '#d92638' : lm.eventId === 'cursed_merchant' ? '#c9973e' : lm.eventId === 'chained_prisoner' ? '#a855f7' : '#ea580c';
    writePooledLight(pool, lm.x, lm.y, 142, lmColor, 0.19, 31, 'station');
  }
  if (room.secretWall?.opened) {
    const sw = room.secretWall;
    writePooledLight(pool, sw.x + sw.w * 0.5, sw.y + sw.h * 0.5, 140, '#fde047', 0.22, 34, 'secret');
  }
  const tacticalProps = getWorldTacticalProps(world);
  for (let i = 0; i < tacticalProps.length; i++) {
    const tp = tacticalProps[i];
    if (tp.state === 'collapsed' || tp.state === 'consumed') continue;
    if (tp.kind === 'elemental_relay' || tp.kind === 'risk_altar' || tp.state === 'telegraph') {
      const col = tp.state === 'telegraph' ? '#d92638' : tp.kind === 'risk_altar' ? '#fbbf24' : tp.biomeId === 'lava' ? '#f97316' : tp.biomeId === 'toxic' ? '#b8cc2e' : tp.biomeId === 'void' ? '#be1847' : '#38bdf8';
      writePooledLight(pool, tp.x, tp.y, tp.state === 'telegraph' ? 148 : 112 + Math.sin(pulseClock * 5 + tp.id) * 8, col, tp.state === 'telegraph' ? 0.24 : tp.state === 'cooldown' ? 0.06 : 0.16, tp.state === 'telegraph' ? 75 : 28, 'station');
    }
  }
  injectWorldRegionLightsPooled(world, pulseClock, pool, cameraX, cameraY, writePooledLight);
  injectCorpseLightsPooled(world, pool, writePooledLight);
  injectStoryRoomLightsPooled(world, pulseClock, pool, writePooledLight);
  const riftPulse = readRiftEntryPulse(world, pulseClock);
  if (areRoomLampsOut(room)) {
    if (room.lampPanel) writePooledLight(pool, room.lampPanel.x, room.lampPanel.y, 70, ACT1_LAMP_AMBER_HEX, 0.12, 30, 'station');
    return pool.count;
  }
  const anchors = getRoomCornerLightAnchors(room);
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const flicker = Math.sin(pulseClock * 8.5 + i * 1.9) * 0.025 + riftPulse;
    writePooledLight(pool, a.x, a.y, (mood === 'bright_atrium' ? 210 : 185) + Math.sin(pulseClock * 6 + i) * 8, a.kind === 'brazier' ? '#f97316' : palette.accent, Math.max(0.08, (mood === 'bright_atrium' ? 0.16 : 0.21) + flicker), 25, 'brazier');
  }
  if (mood === 'bright_atrium') {
    const skyCol = room.biomeId === 'ice' ? '#bae6fd' : room.biomeId === 'toxic' ? '#d9f99d' : '#f1f5f9';
    writePooledLight(pool, room.width * 0.35, room.height * 0.48, 260, skyCol, 0.11, 20, 'station');
    writePooledLight(pool, room.width * 0.65, room.height * 0.52, 260, skyCol, 0.11, 20, 'station');
  }
  return pool.count;
}

export function buildDynamicLightsSnapshot(
  pool: PooledDynamicLightBuffer,
  lowQuality: boolean,
): DynamicLightsSnapshot {
  if (lowQuality) {
    return { enabled: false, lowQuality: true, count: 0, maxLights: MAX_DYNAMIC_LIGHTS, lights: [] };
  }
  return {
    enabled: true,
    lowQuality: false,
    count: pool.count,
    maxLights: MAX_DYNAMIC_LIGHTS,
    lights: pool.slots.slice(0, pool.count),
  };
}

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

function mapCategoryToLegacyKind(category: DynamicLightCategory): SceneLightSource['kind'] {
  if (category === 'brazier' || category === 'portal' || category === 'station' || category === 'player' || category === 'boss' || category === 'secret') {
    return category;
  }
  if (category === 'heavy_projectile') return 'projectile';
  return 'flash';
}

/**
 * Pure deterministic collector of all 2D atmospheric light sources in the current room.
 * Delegates to the prioritized 24-light pool; never mutates SeededRng or calls Math.random.
 */
export function collectRoomLightSources(
  world: World,
  palette: BiomePalette,
  pulseClock: number,
): SceneLightSource[] {
  const pool = createDynamicLightPool();
  const count = collectDynamicLightsPooled(world, palette, pulseClock, pool);
  const lights: SceneLightSource[] = [];
  for (let i = 0; i < count; i++) {
    const s = pool.slots[i];
    lights.push({ x: s.x, y: s.y, radius: s.radius, color: s.color, alpha: s.alpha, kind: mapCategoryToLegacyKind(s.category) });
  }
  return lights;
}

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

const sharedFallbackPool = createDynamicLightPool();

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
