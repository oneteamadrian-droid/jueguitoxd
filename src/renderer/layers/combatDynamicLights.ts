/**
 * Combat & elemental light collector for the deferred pipeline (pre-allocated pool, zero per-frame allocs):
 * - One steady light for each teammate, so nobody is lost in a dark room.
 * - Live combat bursts (parry pulse, slashes, beams, dash ghosts) streamed through a writer callback.
 * - Nearest-to-hero enemies with an elemental status, capped at 4 (`'high'`) / 2 (`'low'`) / 0 (`'off'`).
 * - Synergy Peak surge envelope shared by the deferred filter and the emissive halo.
 * Read-only over simulation state. Fire/cryo/poison zones and biome traps are already lit by `lightingLayer`.
 */
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { SYNERGY_VFX_POLICY } from '../../data/synergyBalance';
import { ELEMENTAL_LIGHT_HEX, UI_ROLE_HEX, type BloomQuality, type ElementalKind } from '../../data/visualPalette';
import { lerp } from './drawUtils';
import type { RoomLightingMood } from './roomAtmosphere';

export const MAX_ELEMENTAL_LIGHTS_HIGH = 4;
export const MAX_ELEMENTAL_LIGHTS_LOW = 2;
export const LOW_HP_SURGE_DAMPING = 0.45;

export type CombatLightWriter = (
  x: number, y: number, radius: number, color: string, intensity: number, heightZ: number,
) => void;

/** A teammate has no aura of their own in the shader, so one of the lights it already has stands for it. Close to the hero's. */
export const COMPANION_LIGHT = { radiusPx: 178, heightZ: 0.19, intensity: { dramatic: 0.95, balanced: 0.9, bright_atrium: 0.6 } } as const;

/** One neutral light for each teammate who is up, or down and waiting for a hand. Nothing when alone. */
export function emitCompanionLights(world: World, mood: RoomLightingMood, alpha: number, write: CombatLightWriter): void {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.slot === world.localSlot || (p.hp <= 0 && !p.downed)) continue;
    write(lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha), COMPANION_LIGHT.radiusPx, UI_ROLE_HEX, COMPANION_LIGHT.intensity[mood], COMPANION_LIGHT.heightZ);
  }
}

/** Streams live combat bursts in priority order; the writer owns culling and the light budget. */
export function emitCombatBurstLights(world: World, parryPulseSec: number, write: CombatLightWriter): void {
  if (parryPulseSec > 0.01) {
    const me = world.getLocalPlayer();
    write(me.x, me.y, 240, '#fde047', 1.45 * Math.min(1, parryPulseSec / 0.22), 0.18);
  }
  for (let i = 0; i < world.slashes.length; i++) {
    const s = world.slashes[i];
    const ratio = Math.max(0, s.life / Math.max(0.01, s.maxLife));
    write(s.x + Math.cos(s.angle) * s.radius * 0.5, s.y + Math.sin(s.angle) * s.radius * 0.5, s.radius * 1.9, '#fbbf24', 1.15 * ratio, 0.14);
  }
  for (let i = 0; i < world.beamFlashes.length; i++) {
    const b = world.beamFlashes[i];
    const ratio = Math.max(0, b.life / Math.max(0.01, b.maxLife));
    write((b.x1 + b.x2) * 0.5, (b.y1 + b.y2) * 0.5, 195, b.color, 1.2 * ratio, 0.16);
  }
  for (let i = 0; i < world.dashGhosts.length && i < 2; i++) {
    const dg = world.dashGhosts[i];
    const ratio = Math.max(0, dg.life / Math.max(0.01, dg.maxLife));
    write(dg.x, dg.y, 105, '#38bdf8', 0.65 * ratio, 0.12);
  }
}

/**
 * Dominant elemental status of an enemy. The simulation has no dedicated shock/void timers:
 * `stunTimer` (voltaic conduits, interrupts) reads as shock and `markTimer` as void mark.
 * Shock wins over void because voltaic conduits apply both.
 */
export function resolveEnemyElement(e: EnemyEntity): ElementalKind | null {
  if ((e.burnTimer ?? 0) > 0) return 'burn';
  if (e.freezeTimer > 0) return 'frost';
  if ((e.stunTimer ?? 0) > 0) return 'shock';
  if (e.poisonTimer > 0) return 'toxic';
  if ((e.markTimer ?? 0) > 0) return 'void';
  return null;
}

function elementTimer(e: EnemyEntity, kind: ElementalKind): number {
  if (kind === 'burn') return e.burnTimer ?? 0;
  if (kind === 'frost') return e.freezeTimer;
  if (kind === 'shock') return e.stunTimer ?? 0;
  return kind === 'toxic' ? e.poisonTimer : e.markTimer ?? 0;
}

export interface ElementalLightSlot {
  x: number; y: number; radius: number; intensity: number; color: string; distSq: number;
}

export interface ElementalLightPool { readonly slots: ElementalLightSlot[]; count: number; }

export function createElementalLightPool(): ElementalLightPool {
  const slots: ElementalLightSlot[] = [];
  for (let i = 0; i < MAX_ELEMENTAL_LIGHTS_HIGH; i++) {
    slots.push({ x: 0, y: 0, radius: 0, intensity: 0, color: '#ffffff', distSq: 0 });
  }
  return { slots, count: 0 };
}

export function resolveElementalLightCap(quality: BloomQuality): number {
  if (quality === 'off') return 0;
  return quality === 'low' ? MAX_ELEMENTAL_LIGHTS_LOW : MAX_ELEMENTAL_LIGHTS_HIGH;
}

/** Inserts a candidate keeping the pool sorted nearest-first; slot objects are reused, never replaced. */
function offerElementalLight(
  pool: ElementalLightPool, cap: number, x: number, y: number, bodyRadius: number, timerSec: number, color: string, distSq: number,
): void {
  if (!Number.isFinite(distSq) || !Number.isFinite(bodyRadius)) return;
  const { slots } = pool;
  if (pool.count >= cap && distSq >= slots[cap - 1].distSq) return;
  let idx = pool.count < cap ? pool.count++ : cap - 1;
  const slot = slots[idx];
  slot.x = x;
  slot.y = y;
  slot.radius = Math.min(145, Math.max(95, 80 + bodyRadius * 1.2));
  slot.intensity = 0.45 + 0.3 * Math.min(1, Math.max(0, timerSec));
  slot.color = color;
  slot.distSq = distSq;
  for (; idx > 0 && slots[idx - 1].distSq > distSq; idx--) {
    slots[idx] = slots[idx - 1];
    slots[idx - 1] = slot;
  }
}

/** Fills the pool with the elemental lights nearest to the local hero. */
export function collectElementalLights(world: World, quality: BloomQuality, pool: ElementalLightPool): number {
  pool.count = 0;
  const cap = resolveElementalLightCap(quality);
  if (cap <= 0) return 0;
  const me = world.getLocalPlayer();
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const kind = resolveEnemyElement(e);
    if (!kind) continue;
    const dx = e.x - me.x;
    const dy = e.y - me.y;
    offerElementalLight(pool, cap, e.x, e.y, e.radius, elementTimer(e, kind), ELEMENTAL_LIGHT_HEX[kind], dx * dx + dy * dy);
  }
  // Rails energize many adjacent cells at once: only the nearest one competes for a slot.
  const conduits = world.runtime.voltaicTerrain?.energizedConduits;
  if (conduits && conduits.length > 0) {
    let best = conduits[0];
    let bestSq = Infinity;
    for (let i = 0; i < conduits.length; i++) {
      const dx = conduits[i].x - me.x;
      const dy = conduits[i].y - me.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestSq) { bestSq = distSq; best = conduits[i]; }
    }
    offerElementalLight(pool, cap, best.x, best.y, 24, best.timer, ELEMENTAL_LIGHT_HEX.shock, bestSq);
  }
  return pool.count;
}

/** Peak envelope in `[0, 1]`: fast ignition, decay to a low sustain, soft release; damped at `<= 2 HP`. */
export function computeSynergySurge(remainingSec: number, durationSec: number, hp: number): number {
  if (!(remainingSec > 0) || !(hp > 0) || !Number.isFinite(remainingSec + durationSec)) return 0;
  const elapsed = Math.max(0, durationSec - remainingSec);
  const attack = Math.min(1, 0.25 + elapsed / 0.12);
  const level = 0.4 + 0.6 * Math.exp(-Math.max(0, elapsed - 0.12) / 0.5);
  const surge = attack * level * Math.min(1, remainingSec / 0.4);
  return hp <= SYNERGY_VFX_POLICY.lowHpThreshold ? surge * LOW_HP_SURGE_DAMPING : surge;
}

/** Live surge of a player slot, read from the authoritative synergy runtime. */
export function resolveSynergySurge(world: World, slot: number, hp: number): number {
  const peak = world.runtime.synergyBySlot?.[slot]?.activePeak;
  return peak ? computeSynergySurge(peak.remainingSec, peak.durationSec, hp) : 0;
}
