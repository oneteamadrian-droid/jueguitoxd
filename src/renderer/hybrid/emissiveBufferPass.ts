/**
 * Dedicated Emissive Buffer Pass (Zero per-frame allocs, `0.35x` reusable offscreen canvas).
 * Clears to pure black `#000000` each frame and renders ONLY true emissive light sources
 * in camera space: cached per-room emissive masks, hero visor/charge, enemy eyes/cores,
 * muzzle flashes, slashes, beam flashes, plasma projectiles, explosions, Rift Crystals,
 * portals/altars, and Pass-B crisp diegetic telegraph sightlines/reticles.
 */
import { enemyTopPx } from '../atlas/enemyBodies';
import { compactActorY, FOOT_RATIO } from '../atlas/compactActor';
import { drawQueuedActorEmission, hasBakedGlow } from '../atlas/actorFrameQueue';
import { ARENA_CONFIG } from '../../core/config';
import type { ObstacleRect, RoomLayout } from '../../core/types';
import { getWorldTacticalProps } from '../../core/world/tacticalRoomProps';
import type { World } from '../../core/World';
import { BLOOM_LIMITS } from '../../data/combatReadability';
import { areRoomLampsOut } from '../../data/roomLight';
import { RUN_FANTASY_MAP } from '../../data/runFantasies';
import { isHiddenInDark } from '../../data/stalkRoom';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, ELEMENTAL_LIGHT_HEX, PLAYER_SLASH_HEX, PLAYER_THREAT_HEX, UI_ROLE_HEX, type BloomQuality, type ElementalKind } from '../../data/visualPalette';
import { computeWaverSignalAlpha } from '../../core/narrative/echoNamesCues';
import { isEchoWavering } from '../../systems/echoWavering';
import { ENEMY_CONFIGS } from '../../entities/Enemy';
import type { EnemyEncounterVisualSnapshot } from '../../systems/telegraphSystem';
import { getBiomeLandmarkRects } from '../depth/allBiomesMaterialBake';
import {
  drawMonumentalArchitectureEmissive,
  drawMonumentalGatesEmissive,
} from '../depth/allBiomesMonumental25D';
import { paintArena } from '../regionArt/arenaBake';
import { getRoomArchitectureDescriptor } from '../depth/biomeArchitectureBake';
import { DEPTH_25D, hashString32, hashUnitFloat } from '../depth/depth25DMetrics';
import {
  renderHubEmissivePass,
  renderWorldRegionEmissivePass,
} from '../depth/hubAndRegionDeferredOverhaul';
import { drawBossSpectacleEmissivesForWorld } from '../layers/bossSpectacleAndComboFeedback';
import { drawCombatPhysicsEmissiveForWorld } from '../layers/combatPhysicsDebrisLayer';
import { resolveEnemyElement, resolveSynergySurge } from '../layers/combatDynamicLights';
import { lerp, playerProjectileColor } from '../layers/drawUtils';
import { drawLivingFloorEmissives } from '../layers/livingFloorSurfacesLayer';
import { resolveResonanteGlowHex } from '../layers/resonantesLayer';
import { drawUnifiedTelegraphsEmissive } from '../layers/unifiedTelegraphLayer';
import { applyBufferCamera, type BufferView } from './bufferCamera';

export const EMISSIVE_BUFFER_SCALE = 0.35;

interface BakedRoomEmissiveEntry { readonly key: string; readonly canvas: HTMLCanvasElement; }
const roomEmissiveCache: BakedRoomEmissiveEntry[] = [];
const MAX_BAKED_EMISSIVE_ROOMS = 3;

export function clearRoomEmissiveBakeCache(): void { roomEmissiveCache.length = 0; }

export function getOrBakeRoomEmissiveMask(room: RoomLayout): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const desc = getRoomArchitectureDescriptor(room);
  const key = `em:${room.roomNumber}:${room.biomeId}:${desc.theme}:${room.shape}:${room.width}x${room.height}:${room.wallBlocks.length}:${room.obstacles.length}`;
  for (let i = 0; i < roomEmissiveCache.length; i++) if (roomEmissiveCache[i].key === key) return roomEmissiveCache[i].canvas;
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(room.width)); off.height = Math.max(1, Math.round(room.height));
  const octx = off.getContext('2d');
  if (!octx) return null;
  paintArena(octx, room, 'glow');
  if (roomEmissiveCache.length >= MAX_BAKED_EMISSIVE_ROOMS) roomEmissiveCache.shift();
  roomEmissiveCache.push({ key, canvas: off });
  return off;
}

export interface EmissiveBufferState { canvas: HTMLCanvasElement | null; ctx: CanvasRenderingContext2D | null; width: number; height: number; }
export function createEmissiveBufferState(): EmissiveBufferState { return { canvas: null, ctx: null, width: 0, height: 0 }; }
export function disposeEmissiveBufferState(state: EmissiveBufferState): void { state.canvas = null; state.ctx = null; state.width = 0; state.height = 0; }

export function ensureEmissiveBufferSurface(
  state: EmissiveBufferState, viewportW: number, viewportH: number, canvasFactory?: () => HTMLCanvasElement,
): boolean {
  if (typeof document === 'undefined' && !canvasFactory) return false;
  const targetW = Math.max(1, Math.round(viewportW * EMISSIVE_BUFFER_SCALE));
  const targetH = Math.max(1, Math.round(viewportH * EMISSIVE_BUFFER_SCALE));
  if (!state.canvas) {
    const c = canvasFactory ? canvasFactory() : document.createElement('canvas');
    c.width = targetW; c.height = targetH;
    state.canvas = c; state.ctx = c.getContext('2d'); state.width = targetW; state.height = targetH;
    return true;
  }
  if (state.width !== targetW || state.height !== targetH) {
    state.canvas.width = targetW; state.canvas.height = targetH; state.width = targetW; state.height = targetH;
    return true;
  }
  return false;
}

const MAX_ELEMENTAL_AURAS_HIGH = 12;
const MAX_ELEMENTAL_AURAS_LOW = 5;

/** One small deterministic glint set per element: embers, frost shards, volt arc, bubbles or rift arcs. */
function drawElementalAura(ctx: CanvasRenderingContext2D, kind: ElementalKind, x: number, y: number, r: number, seed: number, timeSec: number): void {
  ctx.beginPath();
  if (kind === 'burn' || kind === 'toxic') {
    const speed = kind === 'burn' ? 1.5 : 0.7;
    const dot = kind === 'burn' ? 2.4 : 3;
    for (let k = 0; k < 3; k++) {
      const rise = (timeSec * speed + k / 3 + seed * 0.37) % 1;
      const gx = x + Math.sin(seed * 1.9 + k * 2.1 + rise * 3) * r * 0.75;
      const gy = y + r * 0.35 - rise * r * 1.7;
      const gr = dot * (1 - rise * 0.6);
      ctx.moveTo(gx + gr, gy);
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    }
    ctx.fill();
    return;
  }
  if (kind === 'shock') {
    const step = Math.floor(timeSec * 14) + seed * 7;
    const start = step * 2.4;
    for (let k = 0; k <= 6; k++) {
      const a = start + k * 0.34;
      const jr = r + 5 + Math.sin(step * 12.9 + k * 78.2) * 5;
      if (k === 0) ctx.moveTo(x + Math.cos(a) * jr, y + Math.sin(a) * jr);
      else ctx.lineTo(x + Math.cos(a) * jr, y + Math.sin(a) * jr);
    }
  } else if (kind === 'frost') {
    for (let k = 0; k < 4; k++) {
      const a = seed + timeSec * 0.35 + (k * Math.PI) / 2;
      const c = Math.cos(a); const s = Math.sin(a);
      ctx.moveTo(x + c * (r + 2), y + s * (r + 2)); ctx.lineTo(x + c * (r + 9), y + s * (r + 9));
    }
  } else {
    for (let k = 0; k < 2; k++) {
      const a = seed - timeSec * 2.2 + k * Math.PI;
      ctx.moveTo(x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6));
      ctx.arc(x, y, r + 6, a, a + 0.95);
    }
  }
  ctx.stroke();
}

/** Elemental auras on afflicted enemies plus the Synergy Peak halo; drawn below projectiles and telegraphs. */
function drawElementalAndPeakEmissives(ctx: CanvasRenderingContext2D, world: World, alpha: number, timeSec: number, quality: BloomQuality): void {
  if (quality === 'off') return;
  const maxAuras = quality === 'low' ? MAX_ELEMENTAL_AURAS_LOW : MAX_ELEMENTAL_AURAS_HIGH;
  const baseAuraAlpha = world.getLocalPlayer().hp <= 2 ? 0.45 : 0.8;
  ctx.lineWidth = 2.2;
  for (let i = 0, drawn = 0; i < world.enemies.length && drawn < maxAuras; i++) {
    const e = world.enemies[i];
    const kind = e.dying || isHiddenInDark(e) ? null : resolveEnemyElement(e);
    if (!kind) continue;
    drawn += 1;
    ctx.globalAlpha = baseAuraAlpha * (e.lurk ? e.lurk.shown : 1);
    ctx.fillStyle = ELEMENTAL_LIGHT_HEX[kind];
    ctx.strokeStyle = ELEMENTAL_LIGHT_HEX[kind];
    drawElementalAura(ctx, kind, lerp(e.prevX, e.x, alpha), lerp(e.prevY, e.y, alpha), e.radius, e.id, timeSec);
  }
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    const surge = resolveSynergySurge(world, p.slot, p.hp);
    const peak = world.runtime.synergyBySlot?.[p.slot]?.activePeak;
    if (surge <= 0.01 || !peak) continue;
    const px = lerp(p.prevX, p.x, alpha); const py = lerp(p.prevY, p.y, alpha);
    const haloR = p.radius + 14 + surge * 8;
    ctx.strokeStyle = RUN_FANTASY_MAP[peak.fantasyId].accentColor;
    // Hollow rings (soft skirt + crisp edge) keep the hero silhouette readable
    ctx.lineWidth = 11; ctx.globalAlpha = 0.26 * surge;
    ctx.beginPath(); ctx.arc(px, py, haloR, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2.4; ctx.globalAlpha = 0.85 * surge;
    ctx.beginPath(); ctx.arc(px, py, haloR, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawWorldLiveEmissives(
  ctx: CanvasRenderingContext2D, world: World, enemyVisualState: EnemyEncounterVisualSnapshot, alpha: number, timeSec: number, isHub: boolean,
  quality: BloomQuality,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. Tactical relays, altars, obelisks, portals, active traps & Rift Crystals
  const tProps = getWorldTacticalProps(world);
  for (let i = 0; i < tProps.length; i++) {
    const tp = tProps[i];
    if (tp.state !== 'intact' && tp.state !== 'telegraph') continue;
    if (tp.kind === 'elemental_relay' || tp.kind === 'conduit_switch' || tp.kind === 'risk_altar') {
      ctx.fillStyle = tp.kind === 'risk_altar' ? '#fbbf24' : tp.biomeId === 'lava' ? '#f97316' : tp.biomeId === 'toxic' ? '#84cc16' : tp.biomeId === 'void' ? '#e879f9' : '#38bdf8';
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(tp.x, tp.y - 18, tp.kind === 'risk_altar' ? 9 : 11, 0, Math.PI * 2); ctx.fill();
    }
  }
  const altar = world.room.bonusAltar;
  if (altar && !altar.used) { ctx.fillStyle = '#f43f5e'; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(altar.x, altar.y - 34, 11, 0, Math.PI * 2); ctx.fill(); }
  const ob = world.room.challengeObelisk;
  if (ob && ob.state !== 'completed') { ctx.fillStyle = ob.state === 'active' ? '#ff4d6d' : '#fbbf24'; ctx.globalAlpha = 0.88; ctx.fillRect(ob.x - 3.5, ob.y - 36, 7, 40); }
  if (!isHub && !world.runtime.worldRegion) {
    drawMonumentalGatesEmissive(ctx, world.room);
  }
  const sectors = world.runtime.crucible?.corruptedSectors;
  if (sectors) {
    const activeSecId = world.runtime.worldRegion?.activeSectorId;
    for (let s = 0; s < sectors.length; s++) {
      const sec = sectors[s];
      if (activeSecId && sec.sectorId !== activeSecId) continue;
      for (let c = 0; c < sec.crystals.length; c++) {
        const cr = sec.crystals[c];
        if (cr.destroyed) continue;
        ctx.fillStyle = '#e879f9'; ctx.globalAlpha = 0.92;
        ctx.beginPath(); ctx.arc(cr.x, cr.y - 10, 12, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  for (let i = 0; i < world.biomeTraps.length; i++) {
    const tr = world.biomeTraps[i];
    if (tr.active && (tr.kind === 'lava_vent' || tr.kind === 'void_rift')) {
      ctx.fillStyle = tr.kind === 'lava_vent' ? '#ff5a1f' : '#a855f7'; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.arc(tr.x, tr.y, tr.radius * 0.65, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 2. Visors, eyes and cores baked with their bodies; below, the live signals and whoever has no bake
  ctx.globalAlpha = 0.9;
  drawQueuedActorEmission(ctx);
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const px = lerp(p.prevX, p.x, alpha); const py = lerp(p.prevY, p.y, alpha);
    if (p.hp <= 2 || !hasBakedGlow(p)) {
      ctx.fillStyle = p.hp <= 2 ? '#fda4af' : '#67e8f9'; ctx.globalAlpha = 0.88;
      ctx.beginPath(); ctx.arc(px + Math.cos(p.aimAngle) * 5, py + compactActorY(-36, p.radius * FOOT_RATIO) + Math.sin(p.aimAngle) * 3, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    if (p.weaponCharge > 0.12) {
      ctx.fillStyle = '#fde047'; ctx.globalAlpha = Math.min(1, 0.4 + p.weaponCharge * 0.6);
      ctx.beginPath(); ctx.arc(px + Math.cos(p.aimAngle) * 18, py + Math.sin(p.aimAngle) * 18, 4 + p.weaponCharge * 7, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 3. Enemy emissive eyes / cores
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || isHiddenInDark(e)) continue;
    const ex = lerp(e.prevX, e.x, alpha); const ey = lerp(e.prevY, e.y, alpha);
    const cfg = ENEMY_CONFIGS[e.archetype];
    const wavering = isEchoWavering(e);
    const eyesBaked = hasBakedGlow(e) && !wavering && e.attackState !== 'windup';
    ctx.fillStyle = wavering
      ? UI_ROLE_HEX
      : resolveResonanteGlowHex(e, timeSec) ?? (e.attackState === 'windup' ? '#ff6b6b' : e.isBoss ? '#f43f5e' : cfg?.accentColor ?? '#f97316');
    const lurkAlpha = e.lurk ? e.lurk.shown : 1;
    ctx.globalAlpha = (wavering ? computeWaverSignalAlpha(e.id, timeSec) * 0.65 : e.attackState === 'windup' ? 0.95 : 0.72) * lurkAlpha;
    const eyeOff = Math.min(8, e.radius * 0.32);
    if (!eyesBaked) { ctx.beginPath(); ctx.arc(ex + Math.cos(e.angle) * eyeOff, ey - 4 - (enemyTopPx(e) - e.radius) * 0.8 + Math.sin(e.angle) * eyeOff * 0.5, e.isBoss ? 7.5 : 3.4, 0, Math.PI * 2); ctx.fill(); }
    if (e.fallenEchoAllyId) {
      ctx.strokeStyle = ELEMENTAL_LIGHT_HEX.void;
      ctx.lineWidth = 2.0;
      ctx.globalAlpha = 0.65;
      ctx.beginPath(); ctx.ellipse(ex, ey + e.radius * 0.9, e.radius * 1.5, e.radius * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }

  drawElementalAndPeakEmissives(ctx, world, alpha, timeSec, quality);

  // 4. Muzzle flashes, slashes, beam flashes, shockwaves & plasma projectiles
  for (let i = 0; i < world.muzzleFlashes.length; i++) {
    const mf = world.muzzleFlashes[i]; const r = Math.max(0, mf.life / Math.max(0.01, mf.maxLife));
    ctx.fillStyle = mf.color; ctx.globalAlpha = r;
    ctx.beginPath(); ctx.arc(mf.x, mf.y, mf.radius * (1.25 + r * 0.6), 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < world.slashes.length; i++) {
    const s = world.slashes[i]; const r = Math.max(0, s.life / Math.max(0.01, s.maxLife));
    ctx.strokeStyle = s.hostile ? PLAYER_THREAT_HEX : PLAYER_SLASH_HEX; ctx.lineWidth = Math.max(2.5, 5.5 * r); ctx.globalAlpha = r * 0.92;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.radius * 0.9, s.angle - s.arc * 0.48, s.angle + s.arc * 0.48); ctx.stroke();
  }
  for (let i = 0; i < world.beamFlashes.length; i++) {
    const b = world.beamFlashes[i]; const r = Math.max(0, b.life / Math.max(0.01, b.maxLife));
    ctx.strokeStyle = b.color; ctx.lineWidth = Math.max(2, b.width * 1.45 * r); ctx.globalAlpha = r;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
  }
  for (let i = 0; i < world.shockwaves.length; i++) {
    const sw = world.shockwaves[i]; const r = Math.max(0, sw.life / Math.max(0.01, sw.maxLife));
    ctx.strokeStyle = sw.color; ctx.lineWidth = Math.max(2, 5.5 * r); ctx.globalAlpha = r * 0.85;
    ctx.beginPath(); ctx.arc(sw.x, sw.y, Math.max(4, sw.radius), 0, Math.PI * 2); ctx.stroke();
  }
  world.projectiles.forEachActive((proj) => {
    const px = lerp(proj.prevX, proj.x, alpha); const py = lerp(proj.prevY, proj.y, alpha);
    const isHeavy = Boolean(proj.isHeavyTelegraph || proj.damageAmount >= 2);
    ctx.fillStyle = proj.owner === 'enemy' ? (isHeavy ? '#ff4d6d' : proj.color) : playerProjectileColor(proj);
    ctx.globalAlpha = proj.owner === 'enemy' ? 0.96 : 0.88;
    ctx.beginPath(); ctx.arc(px, py, Math.max(2.6, proj.radius * (isHeavy ? 1.55 : 1.2)), 0, Math.PI * 2); ctx.fill();
  });

  // 5. Pass-B danger outlines
  if (!isHub) {
    drawUnifiedTelegraphsEmissive(ctx, world, enemyVisualState);
  }
  ctx.restore();
}

export interface EmissiveFrame extends BufferView {
  readonly world: World;
  readonly enemyVisualState: EnemyEncounterVisualSnapshot;
  readonly alpha: number;
  readonly timeSec: number;
  readonly isHub: boolean;
  readonly quality: BloomQuality;
  readonly drawScreenSpace?: (ctx: CanvasRenderingContext2D, scale: number) => void;
}

/** Renders the dedicated black-backed Emissive Buffer in camera space (zero per-frame allocs). */
export function renderEmissiveBufferFrame(state: Pick<EmissiveBufferState, 'ctx' | 'width' | 'height'>, frame: EmissiveFrame): void {
  const { world, timeSec, isHub } = frame;
  const ctx = state.ctx;
  if (!ctx) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, state.width, state.height);
  applyBufferCamera(ctx, EMISSIVE_BUFFER_SCALE, frame);

  if (isHub) {
    renderHubEmissivePass(ctx, world, timeSec);
  } else if (world.runtime.worldRegion) {
    renderWorldRegionEmissivePass(ctx, world, timeSec);
  } else {
    // With the lamps out nothing of the room itself glows
    const baked = areRoomLampsOut(world.room) ? null : getOrBakeRoomEmissiveMask(world.room);
    // The room glows less than the fight: its lamps and grates are only scenery
    ctx.globalAlpha = BLOOM_LIMITS.roomEmissive;
    if (baked) ctx.drawImage(baked, 0, 0);
    ctx.globalAlpha = 1;
  }
  drawCombatPhysicsEmissiveForWorld(ctx, world);
  drawWorldLiveEmissives(ctx, world, frame.enemyVisualState, frame.alpha, timeSec, isHub, frame.quality);
  if (!isHub) drawBossSpectacleEmissivesForWorld(ctx, world);
  ctx.restore();
  frame.drawScreenSpace?.(ctx, EMISSIVE_BUFFER_SCALE);
}
