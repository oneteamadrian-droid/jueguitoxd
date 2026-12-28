/**
 * Biome Ambient Atmosphere, Directional Volumetric 2D Light Shafts, Multi-Effect Room Life,
 * and Budgeted Ambient Particles (60 FPS Desktop & Mobile).
 * STRICT RULE: Pure visual hash + pulseClock ONLY — zero simulation RNG mutations, strictly deterministic.
 */
import { ARENA_CONFIG, type BiomePalette } from '../../core/config';
import { FLOOR_DECOR_ALPHA } from '../../data/combatReadability';
import { areRoomLampsOut } from '../../data/roomLight';
import type { BiomeId, RoomLayout, RoomVisualTheme } from '../../core/types';
import type { World } from '../../core/World';
import { resolveRoomVisualTheme } from '../../core/world/tacticalRoomProps';
import { getRoomArchitectureDescriptor } from './biomeArchitectureBake';
import { hashString32, hashUnitFloat } from './depth25DMetrics';

export interface BiomeAtmosphereProfile {
  biomeId: BiomeId;
  theme: RoomVisualTheme;
  warmColor: string;
  coolColor: string;
  shaftColor: string;
  shaftAlpha: number;
  particlePrimary: string;
  particleSecondary: string;
  particleMotion: 'rise_ember' | 'drift_frost' | 'float_spore' | 'spark_dust' | 'orbit_void' | 'sun_mote';
  desktopParticleBudget: number;
  mobileParticleBudget: number;
  effectTags: readonly string[];
}

export function getBiomeAtmosphereProfile(room: RoomLayout): BiomeAtmosphereProfile {
  const theme = resolveRoomVisualTheme(room);
  const b = room.biomeId;

  if (theme === 'sanctuary_courtyard') {
    return {
      biomeId: b,
      theme,
      warmColor: '#fbbf24',
      coolColor: '#94a3b8',
      shaftColor: 'rgba(251, 224, 152, 0.11)',
      shaftAlpha: 1,
      particlePrimary: '#fde68a',
      particleSecondary: '#e5dfd2',
      particleMotion: 'sun_mote',
      desktopParticleBudget: 30,
      mobileParticleBudget: 16,
      effectTags: ['citadel_shafts', 'sconce_flicker', 'golden_motes'],
    };
  }
  if (b === 'tech') {
    const outskirts = theme === 'tech_outskirts_gate';
    return {
      biomeId: b,
      theme,
      warmColor: outskirts ? '#fbbf24' : '#c26c38',
      coolColor: '#38bdf8',
      shaftColor: outskirts ? 'rgba(235, 222, 195, 0.095)' : 'rgba(148, 210, 248, 0.075)',
      shaftAlpha: 1,
      particlePrimary: '#38bdf8',
      particleSecondary: '#cbd5e1',
      particleMotion: outskirts ? 'sun_mote' : 'spark_dust',
      desktopParticleBudget: 30,
      mobileParticleBudget: 16,
      effectTags: ['server_telemetry', 'steam_vents', 'voltage_sparks', 'diagonal_skylight'],
    };
  }
  if (b === 'lava') {
    return {
      biomeId: b,
      theme,
      warmColor: '#f97316',
      coolColor: '#78716c',
      shaftColor: 'rgba(251, 146, 60, 0.085)',
      shaftAlpha: 1,
      particlePrimary: '#fb923c',
      particleSecondary: '#fde047',
      particleMotion: 'rise_ember',
      desktopParticleBudget: 34,
      mobileParticleBudget: 18,
      effectTags: ['furnace_flicker', 'magma_shimmer', 'rising_embers', 'heat_shafts'],
    };
  }
  if (b === 'ice') {
    return {
      biomeId: b,
      theme,
      warmColor: '#e5dfd2',
      coolColor: '#7dd3fc',
      shaftColor: 'rgba(186, 230, 253, 0.1)',
      shaftAlpha: 1,
      particlePrimary: '#bae6fd',
      particleSecondary: '#e0f2fe',
      particleMotion: 'drift_frost',
      desktopParticleBudget: 32,
      mobileParticleBudget: 16,
      effectTags: ['crystal_glint', 'frost_mist', 'snow_diamonds', 'glacial_shafts'],
    };
  }
  if (b === 'toxic') {
    return {
      biomeId: b,
      theme,
      warmColor: '#b8cc2e',
      coolColor: '#2ea893',
      shaftColor: 'rgba(190, 242, 100, 0.075)',
      shaftAlpha: 1,
      particlePrimary: '#a3e635',
      particleSecondary: '#d9f99d',
      particleMotion: 'float_spore',
      desktopParticleBudget: 32,
      mobileParticleBudget: 16,
      effectTags: ['pipe_seepage', 'spore_drift', 'acid_haze', 'conservatory_shafts'],
    };
  }
  return {
    biomeId: 'void',
    theme,
    warmColor: '#be1847',
    coolColor: '#a855f7',
    shaftColor: 'rgba(192, 132, 252, 0.075)',
    shaftAlpha: 1,
    particlePrimary: '#e879f9',
    particleSecondary: '#e5dfd2',
    particleMotion: 'orbit_void',
    desktopParticleBudget: 30,
    mobileParticleBudget: 16,
    effectTags: ['astral_runes', 'rift_sparks', 'void_motes', 'eclipse_beams'],
  };
}

/**
 * Draws lightweight 2D diagonal volumetric light shafts aligned to north architectural bays.
 * Automatically dims slightly when a boss windup or heavy combat telegraph demands focus.
 */
export function drawBiomeVolumetricLightShafts(
  ctx: CanvasRenderingContext2D,
  world: World,
  clock: number,
): void {
  const room = world.room;
  if (areRoomLampsOut(room)) return;
  const w = ARENA_CONFIG.wallThickness;
  const innerW = room.width - w * 2;
  const innerH = room.height - w * 2;
  const profile = getBiomeAtmosphereProfile(room);
  const desc = getRoomArchitectureDescriptor(room);
  const bossThreat = world.bossBeams.length > 0 || world.mortarTelegraphs.length > 0;
  const threatDamp = bossThreat ? 0.55 : 1.0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(w, w, innerW, innerH);
  ctx.clip();

  const shaftCount = room.shape === 'gallery' ? 3 : 2;
  const step = innerW / (shaftCount + 0.6);
  const skew = innerH * desc.skylightAngle;

  for (let i = 0; i < shaftCount; i++) {
    const shimmer = 0.84 + 0.16 * Math.sin(clock * 1.15 + i * 2.1);
    const bx = w + step * (i + 0.4);
    const bw = Math.min(132, step * 0.38);
    const grad = ctx.createLinearGradient(bx, w, bx - skew * 0.65, w + innerH * 0.85);
    grad.addColorStop(0, profile.shaftColor);
    grad.addColorStop(0.75, profile.shaftColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.globalAlpha = shimmer * threatDamp * 0.45;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx, w);
    ctx.lineTo(bx + bw, w);
    ctx.lineTo(bx + bw - skew, room.height - w);
    ctx.lineTo(bx - skew, room.height - w);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Multiple subtle animated environmental effects inside each room (wall fixture life,
 * periodic floor vent steam/mist/sparks, shimmering fissures) driven purely by hash + clock.
 */
export function drawBiomeAnimatedRoomDetails(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  palette: BiomePalette,
  clock: number,
): void {
  const w = ARENA_CONFIG.wallThickness;
  const innerW = room.width - w * 2;
  const innerH = room.height - w * 2;
  const desc = getRoomArchitectureDescriptor(room);
  const profile = getBiomeAtmosphereProfile(room);
  const seed = hashString32(`${room.roomNumber}:${room.biomeId}:${desc.theme}`);
  const gate = room.exitGate;
  const parapetH = Math.max(16, w - 24);

  ctx.save();
  // 1. Live animated north-wall fixture pulses (server LEDs, furnace fire, frost glints, pipe drips, astral runes)
  for (let mx = w + 74; mx < room.width - w - 74; mx += 148) {
    if (gate.direction === 'north' && mx > gate.x - 42 && mx < gate.x + gate.width + 42) continue;
    if (room.wallBlocks.some((wb) => wb.y <= w + 12 && mx > wb.x - 32 && mx < wb.x + wb.w + 32)) continue;
    const phase = clock * 3.4 + mx * 0.03;

    if (desc.northFixtureKind === 'server_rack') {
      const blink = Math.sin(phase * 2.2) > 0.15;
      ctx.fillStyle = blink ? '#38bdf8' : '#f59e0b';
      ctx.globalAlpha = blink ? 0.85 : 0.45;
      ctx.fillRect(mx - 15, parapetH + 9, 5, 2.5);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(mx + 4, parapetH + 16, 7, 2.5);
    } else if (desc.northFixtureKind === 'furnace_grate') {
      const heat = 0.28 + 0.24 * Math.sin(phase * 2.8);
      ctx.globalAlpha = heat;
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(mx, w - 3, 14, Math.PI, 0);
      ctx.fill();
    } else if (desc.northFixtureKind === 'frost_arch') {
      const glint = Math.max(0, Math.sin(phase * 1.4));
      ctx.globalAlpha = 0.25 + glint * 0.5;
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(mx - 2, parapetH + 7, 4, 8);
    } else if (desc.northFixtureKind === 'bio_pipe') {
      const dropT = (clock * 0.85 + mx * 0.01) % 1;
      ctx.globalAlpha = 0.72 * (1 - dropT);
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.arc(mx, w - 4 + dropT * 18, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (desc.northFixtureKind === 'astral_niche') {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(phase * 1.7);
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(mx, parapetH + 12, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = 0.48 + 0.25 * Math.sin(phase * 2.5);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(mx, parapetH + 10, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Periodic localized floor micro-events (steam hiss, frost mist wisps, lava glow pulse, void ripple)
  for (let i = 0; i < 3; i++) {
    const px = w + 120 + hashUnitFloat(seed, 200 + i) * (innerW - 240);
    const py = w + 110 + hashUnitFloat(seed, 210 + i) * (innerH - 220);
    const cycle = (clock * 0.35 + i * 0.37) % 1;
    const pulse = Math.sin(cycle * Math.PI);
    ctx.globalAlpha = pulse * 0.16 * FLOOR_DECOR_ALPHA;
    if (room.biomeId === 'lava') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(px, py, 24 + cycle * 16, 12 + cycle * 8, 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (room.biomeId === 'ice') {
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.ellipse(px + cycle * 24, py, 34, 14, -0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (room.biomeId === 'toxic') {
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.arc(px, py - cycle * 16, 5 + cycle * 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (room.biomeId === 'void') {
      ctx.strokeStyle = profile.coolColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 10 + cycle * 28, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Tech / Sanctuary drifting steam or sunlit dust wisp
      ctx.fillStyle = profile.coolColor;
      ctx.beginPath();
      ctx.ellipse(px + cycle * 28, py - cycle * 10, 22 + cycle * 14, 10, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Stateless pure-hash ambient biome particles (zero allocations, zero RNG mutations).
 * Automatically uses a lighter budget on compact mobile viewports to sustain 60 FPS.
 */
export function drawBiomeAmbientParticles(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  clock: number,
  viewportWidth: number,
): void {
  const w = ARENA_CONFIG.wallThickness;
  const innerW = room.width - w * 2;
  const innerH = room.height - w * 2;
  const profile = getBiomeAtmosphereProfile(room);
  const isCompact = viewportWidth < 900;
  const count = isCompact ? profile.mobileParticleBudget : profile.desktopParticleBudget;
  const seed = hashString32(`${room.roomNumber}:${room.biomeId}:${profile.theme}:pts`);

  ctx.save();
  for (let i = 0; i < count; i++) {
    const u = hashUnitFloat(seed, i * 5 + 1);
    const v = hashUnitFloat(seed, i * 5 + 2);
    const spd = 0.55 + hashUnitFloat(seed, i * 5 + 3) * 0.9;
    const sz = 1.6 + hashUnitFloat(seed, i * 5 + 4) * 2.4;
    const phase = clock * spd + u * 12;

    let x = w + u * innerW;
    let y = w + v * innerH;
    if (profile.particleMotion === 'rise_ember') {
      x = w + ((u * innerW + Math.sin(phase * 1.6) * 24 + innerW) % innerW);
      y = w + ((v * innerH - clock * 26 * spd) % innerH + innerH) % innerH;
    } else if (profile.particleMotion === 'drift_frost') {
      x = w + ((u * innerW + clock * 18 * spd) % innerW);
      y = w + ((v * innerH + clock * 14 * spd + Math.sin(phase) * 10) % innerH);
    } else if (profile.particleMotion === 'float_spore') {
      x = w + ((u * innerW + Math.sin(phase * 1.1) * 32 + innerW) % innerW);
      y = w + ((v * innerH - clock * 12 * spd + Math.cos(phase * 0.9) * 14) % innerH + innerH) % innerH;
    } else if (profile.particleMotion === 'orbit_void') {
      x = w + ((u * innerW + Math.cos(phase * 0.8) * 26 + innerW) % innerW);
      y = w + ((v * innerH + Math.sin(phase * 0.8) * 26 + innerH) % innerH);
    } else if (profile.particleMotion === 'spark_dust') {
      x = w + ((u * innerW + clock * 14 * spd) % innerW);
      y = w + ((v * innerH - clock * 8 * spd) % innerH + innerH) % innerH;
    } else {
      x = w + ((u * innerW - clock * 10 * spd) % innerW + innerW) % innerW;
      y = w + ((v * innerH + clock * 12 * spd) % innerH);
    }

    const alpha = (0.28 + 0.44 * (0.5 + 0.5 * Math.sin(phase * 2.2))) * (isCompact ? 0.82 : 0.92);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = i % 3 === 0 ? profile.particleSecondary : profile.particlePrimary;

    if (profile.particleMotion === 'drift_frost') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(phase * 0.6);
      ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    } else if (profile.particleMotion === 'float_spore') {
      ctx.beginPath();
      ctx.arc(x, y, sz * 0.65, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, sz * 1.25, sz * 0.9);
    }
  }
  ctx.restore();
}
