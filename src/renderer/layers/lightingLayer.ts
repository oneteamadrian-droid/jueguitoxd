import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { getWorldTacticalProps } from '../../core/world/tacticalRoomProps';
import { getRoomCornerLightAnchors } from './arenaPropsLayer';
import { resolveRoomLightingMood } from './roomAtmosphere';

export interface SceneLightSource {
  x: number;
  y: number;
  radius: number;
  color: string;
  alpha: number;
  kind: 'brazier' | 'portal' | 'station' | 'player' | 'boss' | 'projectile' | 'flash' | 'secret';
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

/**
 * Pure deterministic collector of all 2D atmospheric light sources in the current room.
 * Safe to invoke headless in unit tests; never mutates SeededRng or calls Math.random.
 */
export function collectRoomLightSources(
  world: World,
  palette: BiomePalette,
  pulseClock: number,
): SceneLightSource[] {
  const lights: SceneLightSource[] = [];
  const room = world.room;
  const mood = resolveRoomLightingMood(room);

  // 1. Corner braziers / beacons casting warm or cold biome light onto nearby concrete
  const anchors = getRoomCornerLightAnchors(room);
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const flicker = Math.sin(pulseClock * 8.5 + i * 1.9) * 0.025;
    lights.push({
      x: a.x,
      y: a.y,
      radius: (mood === 'bright_atrium' ? 210 : 185) + Math.sin(pulseClock * 6 + i) * 8,
      color: a.kind === 'brazier' ? '#f97316' : palette.accent,
      alpha: Math.max(0.08, (mood === 'bright_atrium' ? 0.16 : 0.21) + flicker),
      kind: 'brazier',
    });
  }

  // 1b. Soft overhead skylight pools in bright_atrium rooms so large halls feel well-lit and airy
  if (mood === 'bright_atrium') {
    const skylightColor =
      room.biomeId === 'ice'
        ? '#bae6fd'
        : room.biomeId === 'toxic'
          ? '#d9f99d'
          : '#f1f5f9';
    lights.push({
      x: room.width * 0.35,
      y: room.height * 0.48,
      radius: 260,
      color: skylightColor,
      alpha: 0.11,
      kind: 'station',
    });
    lights.push({
      x: room.width * 0.65,
      y: room.height * 0.52,
      radius: 260,
      color: skylightColor,
      alpha: 0.11,
      kind: 'station',
    });
  }

  // 2. Living players subtle tactical lantern aura
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    lights.push({
      x: p.x,
      y: p.y,
      radius: p.hyperReflexTimer > 0 ? 170 : 128,
      color: p.hyperReflexTimer > 0 ? '#fde047' : palette.pillarHighlight,
      alpha: p.hyperReflexTimer > 0 ? 0.17 : mood === 'bright_atrium' ? 0.065 : 0.095,
      kind: 'player',
    });
  }

  // 3. Active muzzle flashes & explosion shockwaves
  for (let i = 0; i < world.muzzleFlashes.length; i++) {
    const mf = world.muzzleFlashes[i];
    const ratio = Math.max(0, mf.life / Math.max(0.01, mf.maxLife));
    lights.push({
      x: mf.x,
      y: mf.y,
      radius: mf.radius * 3.6,
      color: mf.color,
      alpha: 0.25 * ratio,
      kind: 'flash',
    });
  }
  for (let i = 0; i < world.shockwaves.length && i < 6; i++) {
    const sw = world.shockwaves[i];
    const ratio = Math.max(0, sw.life / Math.max(0.01, sw.maxLife));
    lights.push({
      x: sw.x,
      y: sw.y,
      radius: Math.max(60, sw.maxRadius * 1.15),
      color: sw.color,
      alpha: 0.18 * ratio,
      kind: 'flash',
    });
  }

  // 4. Unlocked exit portal threshold glow
  if (room.exitGate.unlocked) {
    const g = room.exitGate;
    lights.push({
      x: g.x + g.width * 0.5,
      y: g.y + g.height * 0.5,
      radius: 150 + Math.sin(pulseClock * 5) * 12,
      color: room.isBonusRoom ? '#c9973e' : palette.accent,
      alpha: 0.2,
      kind: 'portal',
    });
  }

  // 5. Sanctuary altars, NPCs, Narrative Landmarks & opened Secret Room alcove
  if (room.npc) {
    lights.push({
      x: room.npc.x,
      y: room.npc.y,
      radius: 125,
      color: room.npc.kind === 'blacksmith' ? '#ea580c' : '#2ea893',
      alpha: 0.15 + Math.sin(pulseClock * 8) * 0.02,
      kind: 'station',
    });
  }
  if (room.bonusAltar && !room.bonusAltar.used) {
    lights.push({ x: room.bonusAltar.x, y: room.bonusAltar.y, radius: 130, color: '#d92638', alpha: 0.16, kind: 'station' });
  }
  if (room.gashapon && !room.gashapon.exploded) {
    lights.push({ x: room.gashapon.x, y: room.gashapon.y, radius: 118, color: '#c9973e', alpha: 0.14, kind: 'station' });
  }
  if (room.challengeObelisk && room.challengeObelisk.state !== 'completed') {
    lights.push({ x: room.challengeObelisk.x, y: room.challengeObelisk.y, radius: 130, color: '#d92638', alpha: 0.16, kind: 'station' });
  }
  if (room.narrativeLandmark && !room.narrativeLandmark.used) {
    const lm = room.narrativeLandmark;
    const lmColor =
      lm.eventId === 'blood_altar'
        ? '#d92638'
        : lm.eventId === 'cursed_merchant'
          ? '#c9973e'
          : lm.eventId === 'chained_prisoner'
            ? '#a855f7'
            : '#ea580c';
    lights.push({ x: lm.x, y: lm.y, radius: 142, color: lmColor, alpha: 0.19, kind: 'station' });
  }
  if (room.secretWall?.opened) {
    const sw = room.secretWall;
    lights.push({
      x: sw.x + sw.w * 0.5,
      y: sw.y + sw.h * 0.5,
      radius: 140,
      color: '#fde047',
      alpha: 0.22,
      kind: 'secret',
    });
  }

  // 5b. Active tactical room props cast warm/elemental localized pools (zero RNG mutations)
  const tacticalProps = getWorldTacticalProps(world);
  for (let i = 0; i < tacticalProps.length; i++) {
    const tp = tacticalProps[i];
    if (tp.state === 'collapsed' || tp.state === 'consumed') continue;
    if (tp.kind === 'elemental_relay' || tp.kind === 'risk_altar' || tp.state === 'telegraph') {
      const col =
        tp.state === 'telegraph'
          ? '#d92638'
          : tp.kind === 'risk_altar'
            ? '#fbbf24'
            : tp.biomeId === 'lava'
              ? '#f97316'
              : tp.biomeId === 'ice'
                ? '#38bdf8'
                : tp.biomeId === 'toxic'
                  ? '#b8cc2e'
                  : tp.biomeId === 'void'
                    ? '#be1847'
                    : '#38bdf8';
      lights.push({
        x: tp.x,
        y: tp.y,
        radius: tp.state === 'telegraph' ? 148 : 112 + Math.sin(pulseClock * 5 + tp.id) * 8,
        color: col,
        alpha: tp.state === 'telegraph' ? 0.24 : tp.state === 'cooldown' ? 0.06 : 0.16,
        kind: 'station',
      });
    }
  }

  // 6. Boss presence & phase telegraph glow
  const boss = world.getLivingBoss();
  if (boss) {
    const p3 = boss.bossPhase === 3;
    const p2 = boss.bossPhase === 2;
    const windupBoost = boss.attackState === 'windup' ? 0.08 : 0;
    lights.push({
      x: boss.x,
      y: boss.y,
      radius: p3 ? 235 : p2 ? 190 : 152,
      color: p3 ? '#d92638' : palette.accent,
      alpha: (p3 ? 0.24 : p2 ? 0.17 : 0.12) + windupBoost + Math.sin(pulseClock * 12) * 0.03,
      kind: 'boss',
    });
  }

  // 7. Energetic projectiles (capped at 14 for guaranteed 60 FPS & crisp bullet contrast)
  let projCount = 0;
  world.projectiles.forEachActive((proj) => {
    if (projCount >= 14) return;
    if (proj.kind !== 'rocket' && proj.kind !== 'plasma' && proj.kind !== 'stinger' && proj.owner !== 'enemy') {
      return;
    }
    projCount += 1;
    const isHeavy = proj.kind === 'rocket' || proj.kind === 'plasma';
    lights.push({
      x: proj.x,
      y: proj.y,
      radius: isHeavy ? 60 : proj.kind === 'stinger' ? 40 : 34,
      color: proj.relicTint ?? proj.color,
      alpha: isHeavy ? 0.13 : 0.1,
      kind: 'projectile',
    });
  });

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
  ctx.restore();

  // Pass 2: Additive cached radial light pools (`lighter`) with ZERO per-frame gradient allocations
  const sources = collectRoomLightSources(world, palette, pulseClock);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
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

  if (world.player.hp > 0 && world.player.hp <= 2) {
    const beat = 0.5 + 0.5 * Math.sin(pulseClock * 7.2);
    const lowVig = ctx.createRadialGradient(cx, cy, outerR * 0.44, cx, cy, outerR);
    lowVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    lowVig.addColorStop(1, `rgba(217, 38, 56, ${(0.22 + beat * 0.2).toFixed(3)})`);
    ctx.fillStyle = lowVig;
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);
  } else if (world.getLivingBoss()) {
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
