/**
 * What can be torn off each boss (`docs/design/ENTREGA_2_COMBATE.md`). Three pieces each. A piece breaks after taking
 * its share of the boss's life; the damage is the same one the boss takes, so nothing here makes a fight longer.
 *
 * `x`, `y` and `reach` are drawing px of the figure (feet at 0, up is negative, looking to the right): the simulation
 * and the picture read the same place. Every phase keeps at least one attack (`bossParts.test.ts`).
 */
import type { StatusZoneEntity } from '../core/types';
import { ACTOR_VISUAL_SCALE } from './actorScale';
import type { ArenaBossId } from './arenaBosses';
import type { BossArchetypeId, BossAttackKind } from './bosses';
import type { TelegraphTier } from '../core/enemyVerbTypes';

export type BossBodyId = BossArchetypeId | ArenaBossId;

/**
 * What the boss loses besides the attacks. `slow`: it walks worse. `tired`: it rests more between attacks.
 * `blind`: it aims once and does not correct. `drained`: what is taken from its shield does not come back in the middle of
 * a phase.
 */
export type BossPartLoss = 'slow' | 'tired' | 'blind' | 'drained';

export interface BossPartDef {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly reach: number;
  readonly stops: readonly BossAttackKind[];
  /** Same for the arena bosses, whose attacks are told apart by tier. */
  readonly stopsTier?: TelegraphTier;
  readonly loss?: BossPartLoss;
  /** What spills where the piece falls. */
  readonly spills?: StatusZoneEntity['kind'];
}

export interface BossBodyDef {
  /** Size of the figure over its drawing. */
  readonly size: number;
  readonly parts: readonly [BossPartDef, BossPartDef, BossPartDef];
}

export const BOSS_PART_RULES = {
  /** Share of the boss's life that a piece holds. */
  hpShare: 0.13,
  /** The boss falls on its knee when it loses a piece. */
  kneelSec: 2.6,
  /** Rest after getting up. */
  riseCooldownSec: 0.7,
  finisherHpShare: 0.05,
  slowMult: 0.62,
  tiredMult: 1.45,
  spillRadius: 58,
  spillSec: 7,
} as const;

export const BOSS_BODIES: Readonly<Record<BossBodyId, BossBodyDef>> = {
  iron_warden: { size: 1.2, parts: [
    { name: 'el ariete', x: 46, y: -62, reach: 25, stops: ['warden_fan', 'warden_spin_ring'] },
    { name: 'el pistón de la pata', x: 4, y: -16, reach: 22, stops: ['warden_seismic_leap'], loss: 'slow' },
    { name: 'la plancha del pecho', x: 0, y: -74, reach: 20, stops: [], loss: 'tired' },
  ] },
  sigil_oracle: { size: 1.2, parts: [
    { name: 'las reglas', x: -4, y: -112, reach: 32, stops: ['oracle_cross_burst', 'oracle_sigil_beams'] },
    { name: 'las patas de compás', x: 0, y: -20, reach: 24, stops: ['oracle_explosive_blink'], loss: 'slow' },
    { name: 'la lámpara', x: 44, y: -84, reach: 18, stops: [], loss: 'blind', spills: 'fire' },
  ] },
  crucible_architect: { size: 1.24, parts: [
    { name: 'el cazo', x: 46, y: -58, reach: 24, stops: [], stopsTier: 'T2' },
    { name: 'el fuelle', x: -40, y: -84, reach: 24, stops: [], stopsTier: 'T3', loss: 'tired' },
    { name: 'la puerta del horno', x: 2, y: -52, reach: 22, stops: [], loss: 'slow', spills: 'fire' },
  ] },
  ashen_tyrant: { size: 1.2, parts: [
    { name: 'las llaves de la espalda', x: -22, y: -112, reach: 28, stops: ['tyrant_cast_skulls', 'tyrant_hellfire_beams'] },
    { name: 'el pie de escoria', x: 0, y: -14, reach: 26, stops: ['tyrant_underworld_fury'], loss: 'slow', spills: 'fire' },
    { name: 'la máscara', x: 4, y: -112, reach: 15, stops: [], loss: 'blind' },
  ] },
  obsidian_pendulum: { size: 1.2, parts: [
    { name: 'la hoja', x: 0, y: -40, reach: 22, stops: ['pendulum_sweep_arc', 'pendulum_guillotine_cross'], loss: 'tired' },
    { name: 'el banco de los que se van', x: -58, y: -24, reach: 24, stops: ['pendulum_clockwork_cage'] },
    { name: 'el banco de los que se quedan', x: 58, y: -24, reach: 24, stops: [], loss: 'slow' },
  ] },
  breach_foreman: { size: 1.2, parts: [
    { name: 'el ariete', x: 52, y: -48, reach: 24, stops: ['breach_ram_charge', 'breach_piston_slam'] },
    { name: 'la rodilla', x: 8, y: -16, reach: 22, stops: [], loss: 'slow' },
    { name: 'la caldera', x: -36, y: -92, reach: 24, stops: ['breach_seismic_breach'], loss: 'tired', spills: 'fire' },
  ] },
  glass_sovereign: { size: 1.3, parts: [
    { name: 'el fusil de vidrio', x: 42, y: -76, reach: 24, stops: ['glass_prism_lance', 'glass_refraction_web'] },
    { name: 'la pierna', x: 2, y: -14, reach: 20, stops: ['glass_shatter_crown'], loss: 'slow' },
    { name: 'medio casco', x: 2, y: -104, reach: 20, stops: [], loss: 'blind' },
  ] },
  aether_sovereign: { size: 1.22, parts: [
    { name: 'la mano que mide', x: 44, y: -96, reach: 24, stops: [], stopsTier: 'T2' },
    { name: 'el otro lado del banco', x: -42, y: -20, reach: 28, stops: [], loss: 'slow' },
    { name: 'la corona de agujas', x: 6, y: -140, reach: 20, stops: [], stopsTier: 'T3', loss: 'blind' },
  ] },
  necrotic_hive: { size: 1.24, parts: [
    { name: 'la cama de la puerta', x: 50, y: -38, reach: 26, stops: ['hive_summon_swarm', 'hive_volatile_nodes'] },
    { name: 'la cama del fondo', x: -50, y: -38, reach: 26, stops: ['hive_splitting_spores'], loss: 'slow' },
    { name: 'el gotero', x: 6, y: -104, reach: 20, stops: [], loss: 'tired', spills: 'poison' },
  ] },
  rift_weaver: { size: 1.24, parts: [
    { name: 'la cuerda de los primeros', x: 50, y: -78, reach: 24, stops: [], stopsTier: 'T2' },
    { name: 'la cuerda de los últimos', x: -50, y: -78, reach: 24, stops: [], stopsTier: 'T3', loss: 'tired' },
    { name: 'el nudo del pecho', x: 0, y: -66, reach: 18, stops: [], loss: 'slow' },
  ] },
  cinder_seraph: { size: 1.2, parts: [
    { name: 'el ala de los faroles nuevos', x: 52, y: -100, reach: 34, stops: ['seraph_wing_barrage', 'seraph_pyre_pillars'], spills: 'fire' },
    { name: 'el ala de los faroles viejos', x: -52, y: -100, reach: 34, stops: ['seraph_eclipse_burn'], loss: 'slow', spills: 'fire' },
    { name: 'la bengala', x: 28, y: -70, reach: 17, stops: [], loss: 'blind' },
  ] },
  voltaic_judge: { size: 1.2, parts: [
    { name: 'el plato', x: 54, y: -56, reach: 28, stops: ['judge_sniper_bolts', 'judge_delayed_arcs'], loss: 'drained' },
    { name: 'el contrapeso', x: -52, y: -108, reach: 22, stops: ['judge_overcharge_fan'], loss: 'slow' },
    { name: 'la lente', x: 0, y: -132, reach: 18, stops: [], loss: 'blind' },
  ] },
  blight_matriarch: { size: 1.2, parts: [
    { name: 'la bocina grande', x: 46, y: -64, reach: 26, stops: ['matriarch_continuum_wave', 'matriarch_brimstone_cross'] },
    { name: 'los tubos', x: -4, y: -122, reach: 28, stops: ['matriarch_abyssal_choir'], loss: 'tired' },
    { name: 'la rejilla', x: 0, y: -40, reach: 20, stops: [], loss: 'slow', spills: 'poison' },
  ] },
  abyss_architect: { size: 1.24, parts: [
    { name: 'el candelabro', x: 48, y: -74, reach: 24, stops: ['architect_ordered_spiral', 'architect_rotating_collapse'], spills: 'fire' },
    { name: 'la pata de la mesa', x: 0, y: -18, reach: 24, stops: ['architect_finale_triple_impact'], loss: 'slow' },
    { name: 'los planos', x: -32, y: -88, reach: 22, stops: ['architect_finale_sigil_burst'], loss: 'tired' },
  ] },
  mithrix_colossus: { size: 1.24, parts: [
    { name: 'el mazo', x: 50, y: -66, reach: 26, stops: ['colossus_hammer_slam', 'colossus_pizza_walls'] },
    { name: 'la pierna', x: 2, y: -14, reach: 22, stops: [], loss: 'slow' },
    { name: 'el badajo', x: -2, y: -50, reach: 18, stops: ['colossus_lunar_vortex'], loss: 'tired' },
  ] },
  marga_soler: { size: 1.12, parts: [
    { name: 'la pica', x: 40, y: -58, reach: 24, stops: ['marga_pike_thrust', 'marga_triple_thrust'] },
    { name: 'la greba', x: 2, y: -14, reach: 20, stops: [], loss: 'slow' },
    { name: 'la puerta que carga', x: -44, y: -66, reach: 30, stops: ['marga_hold_the_door'], loss: 'tired' },
  ] },
};

/** Room between the centre of an entity and its feet, in radii (`compactActor.ts`). */
const FOOT_RATIO = 0.9;
const DRAWN_RADIUS = 42;

export interface PartPlace { readonly x: number; readonly y: number; readonly reach: number }

/** World offset of a piece from the centre of its boss. */
export function placeBossPart(body: BossBodyDef, part: BossPartDef, radius: number, looksLeft: boolean): PartPlace {
  const k = (radius / DRAWN_RADIUS) * body.size;
  return {
    x: part.x * k * ACTOR_VISUAL_SCALE.width * (looksLeft ? -1 : 1),
    y: radius * FOOT_RATIO + part.y * k * ACTOR_VISUAL_SCALE.height,
    reach: part.reach * k * ACTOR_VISUAL_SCALE.width,
  };
}
