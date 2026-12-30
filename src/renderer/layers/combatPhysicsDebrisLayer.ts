/**
 * Zero-Alloc Persistent 2.5D Combat Physics Layer (`combatPhysicsDebrisLayer.ts`).
 * Purely visual renderer-side observer (zero simulation mutation, zero `Math.random()`):
 * - 2.5D bouncing brass/plasma shell casings (`MAX_SHELLS = 120` high / `40` low) with `0.48` restitution,
 *   permanent settle at `z === 0`, and dynamic metallic glints under hero cone & nearby lights.
 * - Tumbling 2.5D stone/steel/chitin debris chunks (`MAX_DEBRIS = 80` high / `24` low) with contact shadows.
 * - Lingering light-tinted smoke plumes (`MAX_SMOKE = 48` high / `16` low, `2.2–2.8s`, capped `<= 0.34` at `<= 2 HP`).
 * - Directional emissive wall-impact spark fans (`MAX_WALL_SPARKS = 64`) in world + emissive passes.
 */
import { enqueueFoleyCue } from '../../audio/combatFoleyAndSpatial';
import { ARENA_CONFIG } from '../../core/config';
import { getBodyInfectionPhase } from '../../systems/infectionState';
import { drawFusingCords } from './corpseRisingLayer';
import type { MuzzleFlashEffect, ObstacleRect, RoomLayout, ShockwaveEffect } from '../../core/types';
import type { World } from '../../core/World';
import { AMMO_HEAVY_HEX, AMMO_LIGHT_HEX, FIGURE_HEX } from '../../data/visualPalette';
import { getWeaponImpact, type CasingKind, type WallChipKind } from '../../data/weaponImpactTable';
import { hashVisual32 } from '../depth/depth25DMetrics';
import {
  archiveRemains,
  createCombatRemainsState,
  drawCombatRemainsGrounded,
  isBodyBeating,
  resetCombatRemainsState,
  restoreRemains,
  stampBloodSpray,
  stampCoverWearChip,
  stampFallenEnemyRemains,
  stepRemains,
  syncBeatingBodies,
  type CombatRemainsState,
  type KillingBlow,
} from './combatRemainsLayer';
import { playerProjectileColor } from './drawUtils';
import type { DynamicLightsSnapshot } from '../rendererContract';

export const MAX_SHELLS_HIGH = 120;
export const MAX_SHELLS_LOW = 40;
export const MAX_DEBRIS_HIGH = 80;
export const MAX_DEBRIS_LOW = 24;
export const MAX_SMOKE_HIGH = 48;
export const MAX_SMOKE_LOW = 16;
export const MAX_WALL_SPARKS = 64;
export const SHELL_RESTITUTION = 0.42;
const GRAVITY_Z = 760;
const SEEN_REF_CAP = 28;
const TRACKED_PROJ_CAP = 96;

interface ShellEntry {
  active: boolean; settled: boolean; x: number; y: number; vx: number; vy: number; z: number; vz: number;
  rot: number; vrot: number; bounces: number; len: number; wid: number; color: string; glintPhase: number;
}
interface DebrisEntry {
  active: boolean; settled: boolean; x: number; y: number; vx: number; vy: number; z: number; vz: number;
  rot: number; vrot: number; bounces: number; size: number; color: string; rimColor: string;
}
interface SmokeEntry {
  active: boolean; x: number; y: number; vx: number; vy: number;
  radius: number; maxRadius: number; life: number; maxLife: number; tintColor: string;
}
interface WallSparkEntry {
  active: boolean; x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string; len: number;
}

export interface CombatPhysicsDebrisState {
  roomKey: string; rngStep: number;
  shellCursor: number; debrisCursor: number; smokeCursor: number; sparkCursor: number;
  activeShells: number; activeDebris: number; activeSmoke: number; activeSparks: number;
  readonly shells: ShellEntry[]; readonly debris: DebrisEntry[];
  readonly smoke: SmokeEntry[]; readonly sparks: WallSparkEntry[];
  readonly remains: CombatRemainsState;
  readonly seenMuzzles: (MuzzleFlashEffect | null)[]; seenMuzzleCursor: number;
  readonly seenShockwaves: (ShockwaveEffect | null)[]; seenShockwaveCursor: number;
  readonly seenDeadIds: Int32Array; seenDeadCursor: number;
  prevProjCount: number;
  readonly prevProjIds: Int32Array; readonly prevProjX: Float32Array; readonly prevProjY: Float32Array;
  readonly prevProjVx: Float32Array; readonly prevProjVy: Float32Array; readonly prevProjColor: string[];
  readonly currProjIds: Int32Array;
}

const worldDebrisRegistry = new WeakMap<World, CombatPhysicsDebrisState>();

function nextDetFloat(state: CombatPhysicsDebrisState, salt: number): number {
  state.rngStep = (state.rngStep + 1) | 0;
  return (hashVisual32(state.rngStep, salt, 2654435761) & 0x00ffffff) / 0x01000000;
}

/** The rooms of a region share number and often size, so the sector is part of the key; the seed keeps outings apart. */
function makeRoomKey(world: World): string {
  const { room } = world;
  const at = world.runtime.worldRegion;
  return `${at ? `${at.layoutSeed ?? world.seed}:${at.activeSectorId}` : world.seed}:${room.roomNumber}:${room.floorNumber}:${room.biomeId}:${room.width}x${room.height}`;
}

export function createCombatPhysicsDebrisState(): CombatPhysicsDebrisState {
  const shells: ShellEntry[] = Array.from({ length: MAX_SHELLS_HIGH }, () => ({
    active: false, settled: false, x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, rot: 0, vrot: 0, bounces: 0, len: 5, wid: 2.2, color: '#eab308', glintPhase: 0,
  }));
  const debris: DebrisEntry[] = Array.from({ length: MAX_DEBRIS_HIGH }, () => ({
    active: false, settled: false, x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, rot: 0, vrot: 0, bounces: 0, size: 5, color: '#334155', rimColor: '#64748b',
  }));
  const smoke: SmokeEntry[] = Array.from({ length: MAX_SMOKE_HIGH }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 10, maxRadius: 40, life: 0, maxLife: 2.5, tintColor: '#fb923c',
  }));
  const sparks: WallSparkEntry[] = Array.from({ length: MAX_WALL_SPARKS }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.25, color: '#fde047', len: 10,
  }));
  return {
    roomKey: '', rngStep: 1, shellCursor: 0, debrisCursor: 0, smokeCursor: 0, sparkCursor: 0,
    activeShells: 0, activeDebris: 0, activeSmoke: 0, activeSparks: 0,
    shells, debris, smoke, sparks,
    remains: createCombatRemainsState(),
    seenMuzzles: new Array<MuzzleFlashEffect | null>(SEEN_REF_CAP).fill(null), seenMuzzleCursor: 0,
    seenShockwaves: new Array<ShockwaveEffect | null>(SEEN_REF_CAP).fill(null), seenShockwaveCursor: 0,
    seenDeadIds: new Int32Array(32), seenDeadCursor: 0, prevProjCount: 0,
    prevProjIds: new Int32Array(TRACKED_PROJ_CAP), prevProjX: new Float32Array(TRACKED_PROJ_CAP),
    prevProjY: new Float32Array(TRACKED_PROJ_CAP), prevProjVx: new Float32Array(TRACKED_PROJ_CAP),
    prevProjVy: new Float32Array(TRACKED_PROJ_CAP), prevProjColor: new Array<string>(TRACKED_PROJ_CAP).fill('#fde047'),
    currProjIds: new Int32Array(TRACKED_PROJ_CAP),
  };
}

export function resetCombatPhysicsDebrisState(state: CombatPhysicsDebrisState, nextRoomKey = ''): void {
  archiveRemains(state.remains, state.roomKey);
  state.roomKey = nextRoomKey;
  state.shellCursor = 0; state.debrisCursor = 0; state.smokeCursor = 0; state.sparkCursor = 0;
  state.activeShells = 0; state.activeDebris = 0; state.activeSmoke = 0; state.activeSparks = 0;
  for (let i = 0; i < state.shells.length; i++) state.shells[i].active = false;
  for (let i = 0; i < state.debris.length; i++) state.debris[i].active = false;
  for (let i = 0; i < state.smoke.length; i++) state.smoke[i].active = false;
  for (let i = 0; i < state.sparks.length; i++) state.sparks[i].active = false;
  resetCombatRemainsState(state.remains);
  if (nextRoomKey) restoreRemains(state.remains, nextRoomKey);
  state.seenMuzzles.fill(null); state.seenMuzzleCursor = 0;
  state.seenShockwaves.fill(null); state.seenShockwaveCursor = 0;
  state.seenDeadIds.fill(0); state.seenDeadCursor = 0; state.prevProjCount = 0;
}

export function spawnShellCasing(
  state: CombatPhysicsDebrisState, x: number, y: number, aimAngle: number, color: string, lowQuality: boolean, kind?: CasingKind,
): void {
  const cap = lowQuality ? MAX_SHELLS_LOW : MAX_SHELLS_HIGH;
  const s = state.shells[state.shellCursor % cap];
  state.shellCursor = (state.shellCursor + 1) % cap;
  const side = nextDetFloat(state, 11) < 0.85 ? 1 : -1;
  const ejectAng = aimAngle + side * (Math.PI * 0.52 + (nextDetFloat(state, 13) - 0.5) * 0.48);
  const spd = 68 + nextDetFloat(state, 17) * 74;
  const isEnergy = kind === 'cell' || (!kind && (color === '#38bdf8' || color === '#22d3ee' || color === '#a855f7' || color === '#c084fc'));
  s.active = true; s.settled = false; s.x = x; s.y = y;
  s.vx = Math.cos(ejectAng) * spd; s.vy = Math.sin(ejectAng) * spd;
  s.z = 9 + nextDetFloat(state, 19) * 5; s.vz = 72 + nextDetFloat(state, 23) * 46;
  s.rot = ejectAng; s.vrot = (nextDetFloat(state, 29) - 0.5) * 26; s.bounces = 0;
  if (kind === 'brass_shell') { s.len = 6.0; s.wid = 2.8; s.color = AMMO_HEAVY_HEX; }
  else if (kind === 'brass_heavy') { s.len = 6.4; s.wid = 2.4; s.color = FIGURE_HEX.brass; }
  else if (isEnergy) { s.len = 4.2; s.wid = 2.2; s.color = color; }
  else { s.len = 4.8; s.wid = 2.0; s.color = AMMO_LIGHT_HEX; }
  s.glintPhase = nextDetFloat(state, 31) * Math.PI * 2;
}

export function spawnDebrisBurst(
  state: CombatPhysicsDebrisState, x: number, y: number, count: number, color: string, rimColor: string, lowQuality: boolean,
): void {
  const cap = lowQuality ? MAX_DEBRIS_LOW : MAX_DEBRIS_HIGH;
  const n = lowQuality ? Math.max(2, Math.ceil(count * 0.45)) : count;
  for (let i = 0; i < n; i++) {
    const d = state.debris[state.debrisCursor % cap];
    state.debrisCursor = (state.debrisCursor + 1) % cap;
    const ang = nextDetFloat(state, 41 + i) * Math.PI * 2;
    const spd = 75 + nextDetFloat(state, 43 + i) * 145;
    d.active = true; d.settled = false; d.x = x; d.y = y;
    d.vx = Math.cos(ang) * spd; d.vy = Math.sin(ang) * spd;
    d.z = 8 + nextDetFloat(state, 47 + i) * 10; d.vz = 95 + nextDetFloat(state, 53 + i) * 110;
    d.rot = ang; d.vrot = (nextDetFloat(state, 59 + i) - 0.5) * 20; d.bounces = 0;
    d.size = 3.6 + nextDetFloat(state, 61 + i) * 4.2; d.color = color; d.rimColor = rimColor;
  }
}

export function spawnSmokePlumes(
  state: CombatPhysicsDebrisState, x: number, y: number, count: number, tintColor: string, lowQuality: boolean,
): void {
  const cap = lowQuality ? MAX_SMOKE_LOW : MAX_SMOKE_HIGH;
  const n = lowQuality ? Math.max(1, Math.ceil(count * 0.45)) : count;
  for (let i = 0; i < n; i++) {
    const sm = state.smoke[state.smokeCursor % cap];
    state.smokeCursor = (state.smokeCursor + 1) % cap;
    const ang = nextDetFloat(state, 71 + i) * Math.PI * 2;
    const spd = 12 + nextDetFloat(state, 73 + i) * 32;
    sm.active = true; sm.x = x + Math.cos(ang) * 8; sm.y = y + Math.sin(ang) * 8;
    sm.vx = Math.cos(ang) * spd; sm.vy = Math.sin(ang) * spd - 10;
    sm.radius = 10 + nextDetFloat(state, 79 + i) * 8; sm.maxRadius = 32 + nextDetFloat(state, 83 + i) * 26;
    sm.maxLife = 2.2 + nextDetFloat(state, 89 + i) * 0.6; sm.life = sm.maxLife; sm.tintColor = tintColor;
  }
}

export function spawnWallImpactSparks(
  state: CombatPhysicsDebrisState, x: number, y: number, nx: number, ny: number, color: string, lowQuality: boolean,
): void {
  const cap = lowQuality ? 24 : MAX_WALL_SPARKS;
  const baseAng = Math.atan2(ny, nx);
  for (let i = 0; i < (lowQuality ? 3 : 6); i++) {
    const sp = state.sparks[state.sparkCursor % cap];
    state.sparkCursor = (state.sparkCursor + 1) % cap;
    const ang = baseAng + (nextDetFloat(state, 97 + i) - 0.5) * 1.45;
    const spd = 140 + nextDetFloat(state, 101 + i) * 210;
    sp.active = true; sp.x = x; sp.y = y; sp.vx = Math.cos(ang) * spd; sp.vy = Math.sin(ang) * spd;
    sp.maxLife = 0.18 + nextDetFloat(state, 103 + i) * 0.16; sp.life = sp.maxLife;
    sp.color = i % 2 === 0 ? '#fef08a' : color; sp.len = 8 + nextDetFloat(state, 107 + i) * 10;
  }
}

function findWallNormalIfNear(room: RoomLayout, x: number, y: number, vx: number, vy: number): [number, number] | null {
  const wt = ARENA_CONFIG.wallThickness;
  if (x <= wt + 26) return [1, 0];
  if (x >= room.width - wt - 26) return [-1, 0];
  if (y <= wt + 26) return [0, 1];
  if (y >= room.height - wt - 26) return [0, -1];
  const check = (list: readonly ObstacleRect[]): [number, number] | null => {
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (x >= r.x - 18 && x <= r.x + r.w + 18 && y >= r.y - 18 && y <= r.y + r.h + 18) {
        const dx = (x - (r.x + r.w * 0.5)) / Math.max(1, r.w * 0.5);
        const dy = (y - (r.y + r.h * 0.5)) / Math.max(1, r.h * 0.5);
        return Math.abs(dx) > Math.abs(dy) ? [dx >= 0 ? 1 : -1, 0] : [0, dy >= 0 ? 1 : -1];
      }
    }
    return null;
  };
  const hit = check(room.obstacles) ?? check(room.wallBlocks);
  if (hit) return hit;
  const mag = Math.hypot(vx, vy);
  if (mag > 1 && (x + (vx / mag) * 20 <= wt + 10 || x + (vx / mag) * 20 >= room.width - wt - 10)) return [vx > 0 ? -1 : 1, 0];
  return null;
}

/** How somebody died, from what is on screen: a blast that reaches the body, or the weapon in hand. */
function killingBlowOn(world: World, x: number, y: number): KillingBlow {
  if (world.slashes.some((s) => !s.hostile && Math.hypot(s.x - x, s.y - y) <= s.radius + 24)) return 'blade';
  if (world.shockwaves.some((s) => Math.hypot(s.x - x, s.y - y) <= s.maxRadius)) return 'blast';
  const impact = getWeaponImpact(world.getLocalPlayer().activeWeapon);
  if (impact.family === 'melee') return 'blade';
  return impact.ammoKind === 'explosive' ? 'blast' : impact.ammoKind === 'heavy' ? 'heavy' : 'light';
}

/** Observes live combat snapshots and advances 2.5D casings, debris, smoke & wall sparks (zero allocs). */
export function stepCombatPhysicsDebris(
  state: CombatPhysicsDebrisState, world: World, lightsSnap: DynamicLightsSnapshot, dtSec: number, lowQuality: boolean,
): void {
  worldDebrisRegistry.set(world, state);
  const key = makeRoomKey(world);
  if (state.roomKey !== key) resetCombatPhysicsDebrisState(state, key);

  const dt = Number.isFinite(dtSec) && dtSec > 0 ? Math.min(0.05, dtSec) : 0;
  const wt = ARENA_CONFIG.wallThickness;
  const minX = wt + 8; const maxX = Math.max(minX + 10, world.room.width - wt - 8);
  const minY = wt + 8; const maxY = Math.max(minY + 10, world.room.height - wt - 8);

  for (let i = 0; i < world.muzzleFlashes.length; i++) {
    const mf = world.muzzleFlashes[i];
    let seen = false;
    for (let j = 0; j < SEEN_REF_CAP; j++) if (state.seenMuzzles[j] === mf) { seen = true; break; }
    if (!seen) {
      state.seenMuzzles[state.seenMuzzleCursor] = mf;
      state.seenMuzzleCursor = (state.seenMuzzleCursor + 1) % SEEN_REF_CAP;
      const impact = getWeaponImpact(mf.weaponId ?? world.getLocalPlayer().activeWeapon);
      for (let s = 0; s < impact.casingCount; s++) {
        spawnShellCasing(state, mf.x, mf.y, mf.angle, mf.color, lowQuality, impact.casingKind);
      }
      if (impact.smokeCount > 0) spawnSmokePlumes(state, mf.x, mf.y, impact.smokeCount, mf.color, lowQuality);
    }
  }
  for (let i = 0; i < world.shockwaves.length; i++) {
    const sw = world.shockwaves[i];
    let seen = false;
    for (let j = 0; j < SEEN_REF_CAP; j++) if (state.seenShockwaves[j] === sw) { seen = true; break; }
    if (!seen) {
      state.seenShockwaves[state.seenShockwaveCursor] = sw;
      state.seenShockwaveCursor = (state.seenShockwaveCursor + 1) % SEEN_REF_CAP;
      spawnDebrisBurst(state, sw.x, sw.y, sw.maxRadius >= 110 ? 10 : 6, FIGURE_HEX.noiseSteelDark, FIGURE_HEX.noiseSteel, lowQuality);
      spawnSmokePlumes(state, sw.x, sw.y, sw.maxRadius >= 110 ? 5 : 3, sw.color, lowQuality);
    }
  }
  stepRemains(state.remains, dt, minX, minY, maxX, maxY);
  syncBeatingBodies(state.remains, world, lowQuality);
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dying) {
      if (e.hitFlashTimer > 0.072 && e.lastHitDirX !== undefined && e.lastHitDirY !== undefined) {
        stampBloodSpray(state.remains, e.x, e.y, e.lastHitDirX, e.lastHitDirY, 1, e.radius * 0.9, lowQuality);
      }
      continue;
    }
    let seen = false;
    for (let j = 0; j < state.seenDeadIds.length; j++) if (state.seenDeadIds[j] === e.id) { seen = true; break; }
    if (!seen) {
      state.seenDeadIds[state.seenDeadCursor] = e.id;
      state.seenDeadCursor = (state.seenDeadCursor + 1) % state.seenDeadIds.length;
      if (!e.risenAs && !isBodyBeating(state.remains, e.id)) stampFallenEnemyRemains(state.remains, e, e.lastHitDirX ?? 1, e.lastHitDirY ?? 0, lowQuality, killingBlowOn(world, e.x, e.y));
      spawnDebrisBurst(state, e.x, e.y, e.isBoss ? 14 : 6, FIGURE_HEX.noiseSteelDark, FIGURE_HEX.noiseSteel, lowQuality);
      spawnSmokePlumes(state, e.x, e.y, e.isBoss ? 5 : 2, '#fb923c', lowQuality);
    }
  }

  let currCount = 0;
  world.projectiles.forEachActive((p) => { if (currCount < TRACKED_PROJ_CAP) state.currProjIds[currCount++] = p.id; });
  for (let i = 0; i < state.prevProjCount; i++) {
    let alive = false;
    for (let j = 0; j < currCount; j++) if (state.currProjIds[j] === state.prevProjIds[i]) { alive = true; break; }
    if (!alive) {
      const normal = findWallNormalIfNear(world.room, state.prevProjX[i], state.prevProjY[i], state.prevProjVx[i], state.prevProjVy[i]);
      if (normal) {
        const chipKind: WallChipKind = getWeaponImpact(world.getLocalPlayer().activeWeapon).wallChipKind;
        stampCoverWearChip(state.remains, state.prevProjX[i], state.prevProjY[i], normal[0], normal[1], chipKind, lowQuality);
        spawnDebrisBurst(state, state.prevProjX[i], state.prevProjY[i], 3, chipKind === 'splinter' ? FIGURE_HEX.crateWood : FIGURE_HEX.noiseSteel, FIGURE_HEX.noiseRim, lowQuality);
        spawnWallImpactSparks(state, state.prevProjX[i], state.prevProjY[i], normal[0], normal[1], state.prevProjColor[i], lowQuality);
        enqueueFoleyCue('wall_hit', state.prevProjX[i], 0);
      }
    }
  }
  let nextPrev = 0;
  world.projectiles.forEachActive((p) => {
    if (nextPrev < TRACKED_PROJ_CAP) {
      state.prevProjIds[nextPrev] = p.id; state.prevProjX[nextPrev] = p.x; state.prevProjY[nextPrev] = p.y;
      state.prevProjVx[nextPrev] = p.vx; state.prevProjVy[nextPrev] = p.vy; state.prevProjColor[nextPrev] = p.owner === 'player' ? playerProjectileColor(p) : p.relicTint ?? p.color;
      nextPrev += 1;
    }
  });
  state.prevProjCount = nextPrev;

  const shellCap = lowQuality ? MAX_SHELLS_LOW : MAX_SHELLS_HIGH;
  let shCount = 0;
  for (let i = 0; i < MAX_SHELLS_HIGH; i++) {
    const s = state.shells[i];
    if (i >= shellCap) { s.active = false; continue; }
    if (!s.active) continue;
    shCount += 1;
    if (dt <= 0 || s.settled) continue;
    s.x = Math.max(minX, Math.min(maxX, s.x + s.vx * dt));
    s.y = Math.max(minY, Math.min(maxY, s.y + s.vy * dt));
    s.rot += s.vrot * dt; s.z += s.vz * dt; s.vz -= GRAVITY_Z * dt;
    if (s.z <= 0) {
      s.z = 0;
      if (Math.abs(s.vz) > 28 && s.bounces < 3) {
        s.vz = -s.vz * SHELL_RESTITUTION;
        s.vx *= 0.62;
        s.vy *= 0.62;
        s.vrot *= 0.62;
        s.bounces += 1;
        enqueueFoleyCue('casing', s.x, s.bounces - 1);
      }
      else { s.vz = 0; s.vx = 0; s.vy = 0; s.vrot = 0; s.settled = true; }
    }
  }
  state.activeShells = shCount;

  const debCap = lowQuality ? MAX_DEBRIS_LOW : MAX_DEBRIS_HIGH;
  let debCount = 0;
  for (let i = 0; i < MAX_DEBRIS_HIGH; i++) {
    const d = state.debris[i];
    if (i >= debCap) { d.active = false; continue; }
    if (!d.active) continue;
    debCount += 1;
    if (dt <= 0 || d.settled) continue;
    d.x = Math.max(minX, Math.min(maxX, d.x + d.vx * dt));
    d.y = Math.max(minY, Math.min(maxY, d.y + d.vy * dt));
    d.rot += d.vrot * dt; d.z += d.vz * dt; d.vz -= GRAVITY_Z * dt;
    if (d.z <= 0) {
      d.z = 0;
      if (Math.abs(d.vz) > 34 && d.bounces < 2) { d.vz = -d.vz * 0.42; d.vx *= 0.55; d.vy *= 0.55; d.vrot *= 0.5; d.bounces += 1; }
      else { d.vz = 0; d.vx = 0; d.vy = 0; d.vrot = 0; d.settled = true; }
    }
  }
  state.activeDebris = debCount;

  const smokeCap = lowQuality ? MAX_SMOKE_LOW : MAX_SMOKE_HIGH;
  let smCount = 0; const dampSmoke = dt > 0 ? Math.pow(0.95, dt * 60) : 1;
  for (let i = 0; i < MAX_SMOKE_HIGH; i++) {
    const sm = state.smoke[i];
    if (i >= smokeCap) { sm.active = false; continue; }
    if (!sm.active) continue;
    if (dt > 0) {
      sm.life -= dt; if (sm.life <= 0) { sm.active = false; continue; }
      sm.x += sm.vx * dt; sm.y += sm.vy * dt; sm.vx *= dampSmoke; sm.vy *= dampSmoke;
      sm.radius += (sm.maxRadius - sm.radius) * Math.min(1, dt * 1.4 + (1 - sm.life / Math.max(0.1, sm.maxLife)) * 0.02);
    }
    let bestD2 = 250 * 250;
    for (let l = 0; l < lightsSnap.lights.length; l++) {
      const lt = lightsSnap.lights[l]; const dx = lt.x - sm.x; const dy = lt.y - sm.y; const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; sm.tintColor = lt.color; }
    }
    smCount += 1;
  }
  state.activeSmoke = smCount;

  let spCount = 0; const dampSpark = dt > 0 ? Math.pow(0.9, dt * 60) : 1;
  for (let i = 0; i < MAX_WALL_SPARKS; i++) {
    const sp = state.sparks[i];
    if (!sp.active) continue;
    if (dt > 0) { sp.life -= dt; if (sp.life <= 0) { sp.active = false; continue; } sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vx *= dampSpark; sp.vy *= dampSpark; }
    spCount += 1;
  }
  state.activeSparks = spCount;
}

/** Draws grounded casings (with dynamic light glints) & tumbling debris BEFORE Y-sorted actors. */
export function drawCombatPhysicsGrounded(
  ctx: CanvasRenderingContext2D, state: CombatPhysicsDebrisState, world: World, lightsSnap: DynamicLightsSnapshot, timeSec: number,
): void {
  drawFusingCords(ctx, world.runtime.risingCorpses, getBodyInfectionPhase(world));
  drawCombatRemainsGrounded(ctx, state.remains, lightsSnap.lowQuality);
  const hero = world.getLocalPlayer();
  const aimCos = Math.cos(hero.aimAngle); const aimSin = Math.sin(hero.aimAngle);
  ctx.save();
  for (let i = 0; i < MAX_DEBRIS_HIGH; i++) {
    const d = state.debris[i];
    if (!d.active) continue;
    ctx.fillStyle = 'rgba(4, 6, 12, 0.56)';
    ctx.beginPath(); ctx.ellipse(d.x + d.z * 0.14, d.y + 1.5, d.size * 0.72, d.size * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(d.x, d.y - d.z); ctx.rotate(d.rot);
    ctx.fillStyle = d.color; ctx.beginPath();
    ctx.moveTo(-d.size * 0.65, -d.size * 0.4); ctx.lineTo(d.size * 0.55, -d.size * 0.55);
    ctx.lineTo(d.size * 0.7, d.size * 0.35); ctx.lineTo(-d.size * 0.35, d.size * 0.55);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = d.rimColor; ctx.globalAlpha = 0.48; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < MAX_SHELLS_HIGH; i++) {
    const s = state.shells[i];
    if (!s.active) continue;
    if (s.z > 0.5) {
      ctx.fillStyle = 'rgba(4, 6, 12, 0.45)';
      ctx.beginPath(); ctx.ellipse(s.x + s.z * 0.12, s.y + 1, 2.6, 1.3, 0, 0, Math.PI * 2); ctx.fill();
    }
    let glint = 0;
    const hdx = s.x - hero.x; const hdy = s.y - hero.y; const hDist = Math.hypot(hdx, hdy);
    if (hDist > 4 && hDist < 290 && (hdx * aimCos + hdy * aimSin) / hDist > 0.78) {
      glint = 0.65 + 0.35 * Math.sin(timeSec * 11 + s.glintPhase);
    } else {
      for (let l = 0; l < lightsSnap.lights.length && l < 6; l++) {
        const lt = lightsSnap.lights[l]; const dx = s.x - lt.x; const dy = s.y - lt.y;
        if (dx * dx + dy * dy < lt.radius * lt.radius * 0.75) { glint = 0.72; break; }
      }
    }
    ctx.save(); ctx.translate(s.x, s.y - s.z); ctx.rotate(s.rot);
    ctx.fillStyle = s.color; ctx.fillRect(-s.len * 0.5, -s.wid * 0.5, s.len, s.wid);
    if (glint > 0.45) { ctx.fillStyle = '#ffffff'; ctx.globalAlpha = Math.min(0.95, glint); ctx.fillRect(-s.len * 0.3, -s.wid * 0.5, s.len * 0.55, 1.15); }
    ctx.restore();
  }
  ctx.restore();
}

/** Draws lingering light-tinted volumetric smoke plumes & wall-impact sparks AFTER Y-sort (below telegraphs). */
export function drawCombatPhysicsAirborne(ctx: CanvasRenderingContext2D, state: CombatPhysicsDebrisState, world: World): void {
  const hero = world.getLocalPlayer();
  const maxSmokeA = hero.hp > 0 && hero.hp <= 2 ? 0.34 : 0.56;
  ctx.save();
  for (let i = 0; i < MAX_SMOKE_HIGH; i++) {
    const sm = state.smoke[i];
    if (!sm.active) continue;
    const lifeR = Math.max(0, sm.life / Math.max(0.1, sm.maxLife));
    const alpha = Math.min(maxSmokeA, Math.min(1, lifeR * 1.45) * Math.min(1, (1 - lifeR) * 6 + 0.25) * 0.44);
    if (alpha <= 0.01) continue;
    ctx.globalAlpha = alpha; ctx.fillStyle = '#141923';
    ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.radius, 0, Math.PI * 2); ctx.fill();
    if (lifeR > 0.25) {
      ctx.strokeStyle = sm.tintColor; ctx.lineWidth = Math.max(1.5, sm.radius * 0.16);
      ctx.globalAlpha = Math.min(maxSmokeA * 0.85, alpha * lifeR * 0.95);
      ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.radius * 0.84, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < MAX_WALL_SPARKS; i++) {
    const sp = state.sparks[i];
    if (!sp.active) continue;
    const r = Math.max(0, sp.life / Math.max(0.01, sp.maxLife));
    const mag = Math.max(1, Math.hypot(sp.vx, sp.vy));
    ctx.strokeStyle = sp.color; ctx.lineWidth = 1.8 * r + 0.6; ctx.globalAlpha = r * 0.95;
    ctx.beginPath(); ctx.moveTo(sp.x, sp.y); ctx.lineTo(sp.x - (sp.vx / mag) * sp.len * r, sp.y - (sp.vy / mag) * sp.len * r); ctx.stroke();
  }
  ctx.restore();
}

/** Emissive-only pass wired into `emissiveBufferPass.ts` for blooming wall-impact spark fans. */
export function drawCombatPhysicsEmissiveForWorld(ctx: CanvasRenderingContext2D, world: World): void {
  const state = worldDebrisRegistry.get(world);
  if (!state || state.activeSparks <= 0) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < MAX_WALL_SPARKS; i++) {
    const sp = state.sparks[i];
    if (!sp.active) continue;
    const r = Math.max(0, sp.life / Math.max(0.01, sp.maxLife));
    const mag = Math.max(1, Math.hypot(sp.vx, sp.vy));
    ctx.strokeStyle = sp.color; ctx.lineWidth = 2.6 * r + 0.8; ctx.globalAlpha = r;
    ctx.beginPath(); ctx.moveTo(sp.x, sp.y); ctx.lineTo(sp.x - (sp.vx / mag) * (sp.len * 1.25) * r, sp.y - (sp.vy / mag) * (sp.len * 1.25) * r); ctx.stroke();
  }
  ctx.restore();
}
