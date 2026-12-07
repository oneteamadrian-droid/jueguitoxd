/**
 * Persistent Blacksmith Runes (18 rule-altering socketable runes) & Craft Material Catalog.
 * Re-exports Multi-Source Build Doctrines from `doctrines.ts`.
 * Pure static data + type guards (zero DOM, zero simulation side effects).
 */
import type { EquipmentRarity, EquipmentSlot, EquipmentTag, EquipmentTriggerEvent } from './equipment';

export {
  BRANCH_SYNERGY_TAGS,
  CLASS_SYNERGY_TAGS,
  DOCTRINE_CATALOG,
  DOCTRINE_MAP,
  isDoctrineId,
  RELIC_TAG_TO_EQUIPMENT_TAG,
  type DoctrineDef,
  type DoctrineId,
  type DoctrineTierDesc,
} from './doctrines';

export type CraftMaterialId = 'slag_shard' | 'rune_essence';

export type RuneId =
  | 'rune_cinder_detonator'
  | 'rune_pyre_wake'
  | 'rune_corrosive_breach'
  | 'rune_blight_bloom'
  | 'rune_glacial_counter'
  | 'rune_shatter_lens'
  | 'rune_arc_conduit'
  | 'rune_storm_relay'
  | 'rune_kinetic_prism'
  | 'rune_vector_echo'
  | 'rune_execution_sight'
  | 'rune_verdict_spark'
  | 'rune_phase_strider'
  | 'rune_momentum_seal'
  | 'rune_ambush_veil'
  | 'rune_phantom_reap'
  | 'rune_bastion_riposte'
  | 'rune_aegis_temper';

export type RuneEffectKind =
  | 'cinder_flare'
  | 'pyre_dash_zone'
  | 'corrosive_shield_strip'
  | 'blight_spore_burst'
  | 'glacial_counter_pulse'
  | 'cryo_shatter_refund'
  | 'mobile_volt_arc'
  | 'kill_storm_relay'
  | 'kinetic_prism_shard'
  | 'dash_flank_shards'
  | 'mark_apex_target'
  | 'verdict_crit_strike'
  | 'mobile_phase_reflex'
  | 'clear_tempo_reset'
  | 'enter_ambush_mark'
  | 'kill_phantom_veil'
  | 'damage_riposte_fracture'
  | 'clear_aegis_temper';

export interface RuneDef {
  readonly id: RuneId;
  readonly name: string;
  readonly tag: EquipmentTag;
  readonly event: EquipmentTriggerEvent;
  readonly effectKind: RuneEffectKind;
  readonly rarity: Exclude<EquipmentRarity, 'common'>;
  readonly weight: number;
  readonly glyph: string;
  readonly accentColor: string;
  readonly cooldownSec: number;
  readonly value: number;
  readonly radius?: number;
  readonly durationSec?: number;
  readonly allowedSlots: readonly EquipmentSlot[] | 'any';
  readonly ruleSummary: string;
  readonly synergyHint: string;
}

export const CRAFT_MATERIAL_META: Readonly<
  Record<CraftMaterialId, { id: CraftMaterialId; name: string; shortLabel: string; glyph: string; color: string }>
> = {
  slag_shard: { id: 'slag_shard', name: 'Escoria Férrea', shortLabel: 'ESCORIA', glyph: '⚒', color: '#fb923c' },
  rune_essence: { id: 'rune_essence', name: 'Esencia Rúnica', shortLabel: 'ESENCIA', glyph: '❖', color: '#c084fc' },
};

export const DISMANTLE_BASE_RETURNS: Readonly<
  Record<EquipmentRarity, { slag_shard: number; rune_essence: number }>
> = {
  common: { slag_shard: 6, rune_essence: 0 },
  uncommon: { slag_shard: 12, rune_essence: 1 },
  rare: { slag_shard: 20, rune_essence: 2 },
  epic: { slag_shard: 34, rune_essence: 4 },
  legendary: { slag_shard: 54, rune_essence: 7 },
};

export const RUNE_CATALOG: readonly RuneDef[] = [
  // ---- FUEGO (2) ----
  {
    id: 'rune_cinder_detonator', name: 'Runa de Ignición Termal', tag: 'fuego', event: 'onHit',
    effectKind: 'cinder_flare', rarity: 'uncommon', weight: 24, glyph: '🜂', accentColor: '#f97316',
    cooldownSec: 0.9, value: 22, radius: 88, allowedSlots: 'any',
    ruleSummary: 'Críticos o impactos sobre quemados detonan bengala ígnea (88px) y fracturan blindaje.',
    synergyHint: 'Conecta con Piromante, Sortija de Brasa y Reacciones Térmicas.',
  },
  {
    id: 'rune_pyre_wake', name: 'Runa de Estela Piroclástica', tag: 'fuego', event: 'onDash',
    effectKind: 'pyre_dash_zone', rarity: 'rare', weight: 18, glyph: '🔥', accentColor: '#fb923c',
    cooldownSec: 1.8, value: 14, radius: 82, durationSec: 2.6, allowedSlots: 'any',
    ruleSummary: 'Al hacer Dash deja franja ardiente (2.6s) que quema perseguidores y prepara Choque Térmico.',
    synergyHint: 'Premia esquiva agresiva y cruces con Escarcha o Veneno.',
  },
  // ---- VENENO (2) ----
  {
    id: 'rune_corrosive_breach', name: 'Runa de Brecha Ácida', tag: 'veneno', event: 'onHit',
    effectKind: 'corrosive_shield_strip', rarity: 'uncommon', weight: 24, glyph: '☣', accentColor: '#84cc16',
    cooldownSec: 0.8, value: 20, durationSec: 3.0, allowedSlots: 'any',
    ruleSummary: 'Impactar escudos enemigos aplica Veneno, derrite escudo extra y rompe Auras frontales.',
    synergyHint: 'Ideal contra Bastiones, Aegis Wardens y élites con escudo.',
  },
  {
    id: 'rune_blight_bloom', name: 'Runa de Eclosión Séptica', tag: 'veneno', event: 'onKill',
    effectKind: 'blight_spore_burst', rarity: 'rare', weight: 18, glyph: '⚗', accentColor: '#a3e635',
    cooldownSec: 1.1, value: 24, radius: 108, durationSec: 3.2, allowedSlots: 'any',
    ruleSummary: 'Abatir un objetivo envenenado libera esporas (108px) que propagan Veneno y Fractura.',
    synergyHint: 'Escala en salas densas junto a Alquimista y Caparazón Alquímico.',
  },
  // ---- ESCARCHA (2) ----
  {
    id: 'rune_glacial_counter', name: 'Runa de Contrapulso Glacial', tag: 'escarcha', event: 'onDamageTaken',
    effectKind: 'glacial_counter_pulse', rarity: 'uncommon', weight: 24, glyph: '❄', accentColor: '#38bdf8',
    cooldownSec: 2.4, value: 20, radius: 132, durationSec: 2.0, allowedSlots: 'any',
    ruleSummary: 'Al recibir daño emite pulso criogénico (132px, 2.0s congelación) y recorta 0.5s el Dash.',
    synergyHint: 'Castiga flanqueadores y abre ventana de reposicionamiento.',
  },
  {
    id: 'rune_shatter_lens', name: 'Runa de Lente de Fractura', tag: 'escarcha', event: 'onHit',
    effectKind: 'cryo_shatter_refund', rarity: 'epic', weight: 12, glyph: '◈', accentColor: '#7dd3fc',
    cooldownSec: 1.0, value: 28, radius: 96, allowedSlots: 'any',
    ruleSummary: 'Impactos críticos sobre congelados detonan esquirlas gélidas (96px) y devuelven +10 MP.',
    synergyHint: 'Conecta Crio-Arcano, Ballesta Criogénica y reliquias de Escarcha.',
  },
  // ---- RAYO (2) ----
  {
    id: 'rune_arc_conduit', name: 'Runa de Conducto Móvil', tag: 'rayo', event: 'onFire',
    effectKind: 'mobile_volt_arc', rarity: 'uncommon', weight: 24, glyph: '⚡', accentColor: '#22d3ee',
    cooldownSec: 1.1, value: 20, radius: 195, allowedSlots: 'any',
    ruleSummary: 'Disparar en movimiento activo (presión < 25%) descarga un arco voltaico al objetivo cercano.',
    synergyHint: 'Recompensa juego móvil anti-estático y armas voltaicas.',
  },
  {
    id: 'rune_storm_relay', name: 'Runa de Relé de Tormenta', tag: 'rayo', event: 'onKill',
    effectKind: 'kill_storm_relay', rarity: 'epic', weight: 12, glyph: '✦', accentColor: '#a855f7',
    cooldownSec: 0.9, value: 30, radius: 215, allowedSlots: 'any',
    ruleSummary: 'Cada baja encadena un rayo de 30 daño (215px) y recorta 0.6s el enfriamiento de [Q].',
    synergyHint: 'Acelera ciclos de Sello de Convergencia y Tejedor Voltaico.',
  },
  // ---- REBOTE (2) ----
  {
    id: 'rune_kinetic_prism', name: 'Runa de Prisma Cinético', tag: 'rebote', event: 'onFire',
    effectKind: 'kinetic_prism_shard', rarity: 'uncommon', weight: 24, glyph: '↺', accentColor: '#fde047',
    cooldownSec: 1.3, value: 19, allowedSlots: 'any',
    ruleSummary: 'Al disparar libera una esquirla rebotante (2 rebotes) que atraviesa ángulos cerrados.',
    synergyHint: 'Se potencia con Custodio del Nexo y reliquias de Rebote.',
  },
  {
    id: 'rune_vector_echo', name: 'Runa de Eco Vectorial', tag: 'rebote', event: 'onDash',
    effectKind: 'dash_flank_shards', rarity: 'rare', weight: 18, glyph: '⟐', accentColor: '#facc15',
    cooldownSec: 1.4, value: 22, allowedSlots: 'any',
    ruleSummary: 'Al hacer Dash proyecta 2 discos rebotantes laterales para flanquear escudos frontales.',
    synergyHint: 'Contrarresta Auras de Sobrecarga y premia reposicionamiento.',
  },
  // ---- CRITICO (2) ----
  {
    id: 'rune_execution_sight', name: 'Runa de Mira de Sentencia', tag: 'critico', event: 'onRoomEnter',
    effectKind: 'mark_apex_target', rarity: 'uncommon', weight: 22, glyph: '⌖', accentColor: '#fbbf24',
    cooldownSec: 3.0, value: 1, durationSec: 5.0, allowedSlots: 'any',
    ruleSummary: 'Al entrar en sala marca 5.0s al enemigo de mayor vida (priorizando Jefe/Élite).',
    synergyHint: 'Abre prioridad de blanco para Acechador Ejecutor y Riel.',
  },
  {
    id: 'rune_verdict_spark', name: 'Runa de Chispa de Veredicto', tag: 'critico', event: 'onHit',
    effectKind: 'verdict_crit_strike', rarity: 'epic', weight: 12, glyph: '❖', accentColor: '#f59e0b',
    cooldownSec: 0.85, value: 26, allowedSlots: 'any',
    ruleSummary: 'Críticos contra objetivos Marcados o Fracturados descargan corte extra y +8 MP.',
    synergyHint: 'Conecta marcas de Casco, Paso de Cuchilla y Doctrina de Sentencia.',
  },
  // ---- DASH (2) ----
  {
    id: 'rune_phase_strider', name: 'Runa de Paso de Fase', tag: 'dash', event: 'onDash',
    effectKind: 'mobile_phase_reflex', rarity: 'uncommon', weight: 22, glyph: '»', accentColor: '#a855f7',
    cooldownSec: 2.2, value: 8, durationSec: 1.0, allowedSlots: 'any',
    ruleSummary: 'Hacer Dash en movimiento activo (presión < 35%) otorga 1.0s Hiper-Reflejo y +8 MP.',
    synergyHint: 'Fomenta movilidad constante y críticos tácticos tras esquivar.',
  },
  {
    id: 'rune_momentum_seal', name: 'Runa de Sello de Impulso', tag: 'dash', event: 'onRoomClear',
    effectKind: 'clear_tempo_reset', rarity: 'rare', weight: 18, glyph: '⧗', accentColor: '#c084fc',
    cooldownSec: 2.0, value: 1.4, allowedSlots: 'any',
    ruleSummary: 'Al despejar una sala recorta 1.4s el CD de [Q] y [C] y reinicia el Dash al instante.',
    synergyHint: 'Mantiene el ritmo agresivo entre salas y en Oleadas.',
  },
  // ---- SIGILO (2) ----
  {
    id: 'rune_ambush_veil', name: 'Runa de Velo de Apertura', tag: 'sigilo', event: 'onRoomEnter',
    effectKind: 'enter_ambush_mark', rarity: 'rare', weight: 18, glyph: '☾', accentColor: '#e11d48',
    cooldownSec: 4.0, value: 1, durationSec: 2.0, allowedSlots: 'any',
    ruleSummary: 'Al entrar en sala activa 2.0s de Emboscada (+Crít/+Vel) y marca al flanqueador cercano.',
    synergyHint: 'Combina con Acechador Sombra, Capucha y Astrolabio.',
  },
  {
    id: 'rune_phantom_reap', name: 'Runa de Cosecha Espectral', tag: 'sigilo', event: 'onKill',
    effectKind: 'kill_phantom_veil', rarity: 'epic', weight: 12, glyph: '☠', accentColor: '#f43f5e',
    cooldownSec: 2.0, value: 10, durationSec: 1.4, allowedSlots: 'any',
    ruleSummary: 'Abatir un enemigo Marcado o Sangrando reactiva 1.4s de Emboscada y devuelve +10 MP.',
    synergyHint: 'Encadena asesinatos de alto riesgo sin depender de daño plano.',
  },
  // ---- DEFENSA (2) ----
  {
    id: 'rune_bastion_riposte', name: 'Runa de Represalia Férrea', tag: 'defensa', event: 'onDamageTaken',
    effectKind: 'damage_riposte_fracture', rarity: 'uncommon', weight: 22, glyph: '⛨', accentColor: '#2ea893',
    cooldownSec: 2.6, value: 26, radius: 138, allowedSlots: 'any',
    ruleSummary: 'Al recibir impacto emite onda repulsiva (138px) que empuja y aplica Fractura 3.5s.',
    synergyHint: 'Sinergiza con Vanguardia Bastión y contraataques de parry.',
  },
  {
    id: 'rune_aegis_temper', name: 'Runa de Temple de Égida', tag: 'defensa', event: 'onRoomClear',
    effectKind: 'clear_aegis_temper', rarity: 'legendary', weight: 8, glyph: '⬢', accentColor: '#34d399',
    cooldownSec: 5.0, value: 16, allowedSlots: ['armor', 'helmet', 'amulet', 'major_relic'],
    ruleSummary: 'Al limpiar sala (si no estás estático) templa 1 carga de Escudo de Equipo y +16 MP.',
    synergyHint: 'Sujeta a pausa anti-estático y tope de 1 escudo de equipo.',
  },
];

export const RUNE_MAP: Readonly<Record<RuneId, RuneDef>> = RUNE_CATALOG.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<RuneId, RuneDef>,
);

export function isRuneId(val: unknown): val is RuneId {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(RUNE_MAP, val);
}
