/**
 * Data-driven Persistent 8-Slot Equipment Catalog & Affix Pool (Phase 4.6A).
 * Pure static data + type guards (zero DOM, zero runtime side effects).
 */
import type { WeaponId } from '../core/types';
import type { RelicTag } from './relics';

export type EquipmentSlot =
  | 'base_weapon'
  | 'helmet'
  | 'armor'
  | 'boots'
  | 'ring_1'
  | 'ring_2'
  | 'amulet'
  | 'major_relic';

export type EquipmentRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type EquipmentTag = 'fuego' | 'veneno' | 'escarcha' | 'rayo' | 'rebote' | 'critico' | 'dash' | 'sigilo' | 'defensa';
export type EquipmentTriggerEvent = 'onFire' | 'onHit' | 'onKill' | 'onDamageTaken' | 'onDash' | 'onRoomClear' | 'onRoomEnter';
export type EquipmentTriggerEffectKind =
  | 'ember_cone'
  | 'ricochet_shard'
  | 'volt_chain'
  | 'frost_nova'
  | 'venom_cloud'
  | 'aegis_ward'
  | 'counter_shockwave'
  | 'stealth_ambush'
  | 'dash_cooldown_trim'
  | 'mana_surge'
  | 'mark_prey'
  | 'burn_detonate'
  | 'parry_tempo';

export interface EquipmentStatMods {
  damagePct?: number;
  fireRatePct?: number;
  critChance?: number;
  cdrPct?: number;
  mitigationPct?: number;
  moveSpeedPct?: number;
}

export interface EquipmentTriggerDef {
  readonly event: EquipmentTriggerEvent;
  readonly effectKind: EquipmentTriggerEffectKind;
  readonly cooldownSec: number;
  readonly chance: number;
  readonly value: number;
  readonly radius?: number;
  readonly durationSec?: number;
  readonly tag: EquipmentTag;
  readonly description: string;
}

export interface EquipmentTemplate {
  readonly id: string;
  readonly name: string;
  readonly slot: EquipmentSlot;
  readonly rarity: EquipmentRarity;
  readonly weight: number;
  readonly glyph: string;
  readonly accentColor: string;
  readonly weaponId?: WeaponId;
  readonly tags: readonly EquipmentTag[];
  readonly mods: EquipmentStatMods;
  readonly trigger: EquipmentTriggerDef;
  readonly summary: string;
  readonly tradeoffNote?: string;
}

export interface EquipmentAffixDef {
  readonly id: string;
  readonly name: string;
  readonly slot: EquipmentSlot | 'any';
  readonly allowedSlots: readonly EquipmentSlot[];
  readonly rarity: EquipmentRarity;
  readonly weight: number;
  readonly tags: readonly EquipmentTag[];
  readonly mods: EquipmentStatMods;
  readonly trigger?: EquipmentTriggerDef;
  readonly shortDesc: string;
  readonly tradeoffNote?: string;
}

export interface EquipmentInstance {
  uid: string;
  templateId: string;
  slot: EquipmentSlot;
  rarity: EquipmentRarity;
  tags: EquipmentTag[];
  affixes: string[];
  upgradeLevel: number;
  maxSockets: number;
  sockets: Array<string | null>;
}

export const EQUIPMENT_SLOTS: readonly EquipmentSlot[] = [
  'base_weapon', 'helmet', 'armor', 'boots', 'ring_1', 'ring_2', 'amulet', 'major_relic',
];

export const EQUIPMENT_SLOT_META: Readonly<Record<EquipmentSlot, { label: string; shortLabel: string; glyph: string; roleDesc: string }>> = {
  base_weapon: { label: 'Arma Base', shortLabel: 'ARMA', glyph: '⌖', roleDesc: 'Define el arma de despliegue inicial y disparadores de tiro.' },
  helmet: { label: 'Casco', shortLabel: 'CASCO', glyph: '⛨', roleDesc: 'Óptica táctica: marca objetivos, sinergias de crítico y sigilo.' },
  armor: { label: 'Armadura', shortLabel: 'CORAZA', glyph: '⬡', roleDesc: 'Placas reactivas: resguardo breve con CD, contraataque o mitigación condicional.' },
  boots: { label: 'Botas', shortLabel: 'BOTAS', glyph: '⚡', roleDesc: 'Propulsores: ventanas de dash, estela elemental y reposicionamiento.' },
  ring_1: { label: 'Anillo I', shortLabel: 'ANILLO I', glyph: '◎', roleDesc: 'Catalizador izquierdo: arcos, rebotes y ciclos de fuego.' },
  ring_2: { label: 'Anillo II', shortLabel: 'ANILLO II', glyph: '◈', roleDesc: 'Catalizador derecho: veneno, crítico y ritmo entre salas.' },
  amulet: { label: 'Amuleto', shortLabel: 'AMULETO', glyph: '❖', roleDesc: 'Núcleo de flujo: recarga de maná y reducción de enfriamiento [Q].' },
  major_relic: { label: 'Reliquia Mayor', shortLabel: 'REL. MAYOR', glyph: '✦', roleDesc: 'Artefacto ápice: altera reglas de sala o detona reacciones elementales.' },
};

export const EQUIPMENT_RARITY_META: Readonly<Record<EquipmentRarity, {
  label: string; color: string; border: string; bgTint: string; maxSockets: number; affixCount: number; rank: number;
}>> = {
  common: { label: 'Común', color: '#c7c2b6', border: '#5a5f6b', bgTint: '#14161c', maxSockets: 0, affixCount: 0, rank: 0 },
  uncommon: { label: 'Inusual', color: '#2ea893', border: '#2ea893', bgTint: '#0d1917', maxSockets: 1, affixCount: 1, rank: 1 },
  rare: { label: 'Rara', color: '#38bdf8', border: '#38bdf8', bgTint: '#0b1721', maxSockets: 1, affixCount: 1, rank: 2 },
  epic: { label: 'Épica', color: '#c9973e', border: '#c9973e', bgTint: '#1d170b', maxSockets: 2, affixCount: 2, rank: 3 },
  legendary: { label: 'Legendaria', color: '#f43f5e', border: '#f43f5e', bgTint: '#210c13', maxSockets: 3, affixCount: 2, rank: 4 },
};

export const EQUIPMENT_TAG_META: Readonly<Record<EquipmentTag, { label: string; color: string; relicTag: RelicTag }>> = {
  fuego: { label: 'Fuego', color: '#f97316', relicTag: 'fire' },
  veneno: { label: 'Veneno', color: '#84cc16', relicTag: 'poison' },
  escarcha: { label: 'Escarcha', color: '#38bdf8', relicTag: 'frost' },
  rayo: { label: 'Rayo', color: '#22d3ee', relicTag: 'chain' },
  rebote: { label: 'Rebote', color: '#fde047', relicTag: 'bounce' },
  critico: { label: 'Crítico', color: '#fbbf24', relicTag: 'crit' },
  dash: { label: 'Dash', color: '#a855f7', relicTag: 'dash' },
  sigilo: { label: 'Sigilo', color: '#e11d48', relicTag: 'glass' },
  defensa: { label: 'Defensa', color: '#2ea893', relicTag: 'orbit' },
};

const ALL_NON_WEAPON_SLOTS: readonly EquipmentSlot[] = ['helmet', 'armor', 'boots', 'ring_1', 'ring_2', 'amulet', 'major_relic'];
const RING_SLOTS: readonly EquipmentSlot[] = ['ring_1', 'ring_2'];

export const EQUIPMENT_TEMPLATES: readonly EquipmentTemplate[] = [
  // ---- BASE_WEAPON (4) ----
  {
    id: 'starter_base_weapon', name: 'Carabina de Cadete Mk.I', slot: 'base_weapon', rarity: 'common', weight: 40,
    glyph: '⌖', accentColor: '#94a3b8', weaponId: 'flick', tags: ['rebote', 'critico'], mods: { fireRatePct: 0.04 },
    trigger: { event: 'onFire', effectKind: 'ricochet_shard', cooldownSec: 1.4, chance: 1, value: 18, tag: 'rebote', description: 'Cada ráfaga sostenida (cada 1,4 s) dispara una esquirla que rebota.' },
    summary: 'Equilibrada; lanza esquirlas de rebote periódicas.',
  },
  {
    id: 'wpn_voltaic_carbine', name: 'Descargador de Bobina', slot: 'base_weapon', rarity: 'rare', weight: 22,
    glyph: '⚡', accentColor: '#38bdf8', weaponId: 'plasma', tags: ['rayo', 'rebote'], mods: { damagePct: 0.06, fireRatePct: 0.05 },
    trigger: { event: 'onHit', effectKind: 'volt_chain', cooldownSec: 0.9, chance: 0.45, value: 24, radius: 190, tag: 'rayo', description: 'Al impactar (45%, cada 0,9 s) salta un arco eléctrico a 2 objetivos.' },
    summary: 'Despliega Arco Voltaico de salida con cadenas secundarias.',
  },
  {
    id: 'wpn_cryo_arbalest', name: 'Ballesta Criogénica', slot: 'base_weapon', rarity: 'epic', weight: 14,
    glyph: '❄', accentColor: '#7dd3fc', weaponId: 'cryo_bow', tags: ['escarcha', 'critico'], mods: { critChance: 0.06, damagePct: 0.08, moveSpeedPct: -0.03 },
    trigger: { event: 'onHit', effectKind: 'frost_nova', cooldownSec: 1.6, chance: 0.5, value: 22, radius: 95, durationSec: 2.0, tag: 'escarcha', description: 'Impactos críticos o cargados liberan nova gélida (cada 1,6 s).' },
    summary: 'Despliega Arco de Escarcha y congela en área; peso reduce movilidad -3%.',
    tradeoffNote: '-3% velocidad por chasis criogénico pesado',
  },
  {
    id: 'wpn_brutal_rail', name: 'Riel de Ejecución', slot: 'base_weapon', rarity: 'legendary', weight: 7,
    glyph: '❖', accentColor: '#fde047', weaponId: 'railgun', tags: ['critico', 'sigilo'], mods: { damagePct: 0.12, critChance: 0.07, fireRatePct: -0.05 },
    trigger: { event: 'onKill', effectKind: 'mana_surge', cooldownSec: 1.2, chance: 1, value: 18, tag: 'critico', description: 'Cada baja devuelve +18 MP y recorta 0.8s el enfriamiento de [Q].' },
    summary: 'Despliega Cañón Riel Brutalista con recarga de maná por baja (-5% cadencia).',
    tradeoffNote: '-5% cadencia base por condensadores de riel',
  },
  // ---- HELMET (3) ----
  {
    id: 'starter_helmet', name: 'Yelmo de Reconocimiento', slot: 'helmet', rarity: 'common', weight: 38,
    glyph: '⛨', accentColor: '#94a3b8', tags: ['critico', 'defensa'], mods: { critChance: 0.03 },
    trigger: { event: 'onRoomEnter', effectKind: 'mark_prey', cooldownSec: 3.0, chance: 1, value: 1, durationSec: 4.5, tag: 'critico', description: 'Al entrar en sala marca al enemigo más cercano 4.5s.' },
    summary: 'Visor táctico que marca al primer objetivo en cada sala.',
  },
  {
    id: 'helm_thermal_visor', name: 'Visor de Escoria Termal', slot: 'helmet', rarity: 'rare', weight: 22,
    glyph: '🜂', accentColor: '#f97316', tags: ['fuego', 'critico'], mods: { critChance: 0.05, damagePct: 0.05 },
    trigger: { event: 'onHit', effectKind: 'burn_detonate', cooldownSec: 1.5, chance: 0.55, value: 28, radius: 96, tag: 'fuego', description: 'Críticos sobre quemados detonan explosión ígnea (cada 1,5 s).' },
    summary: 'Convierte críticos contra enemigos quemados en detonaciones de área.',
  },
  {
    id: 'helm_cowl_veil', name: 'Capucha de Rastreo', slot: 'helmet', rarity: 'epic', weight: 12,
    glyph: '☾', accentColor: '#e11d48', tags: ['sigilo', 'critico'], mods: { critChance: 0.07, cdrPct: 0.06, mitigationPct: -0.04 },
    trigger: { event: 'onDash', effectKind: 'stealth_ambush', cooldownSec: 2.6, chance: 1, value: 1, durationSec: 1.8, tag: 'sigilo', description: 'Tras el Dash entras en Emboscada 1.8s (+18% Crít, +10% Vel).' },
    summary: 'Dash activa ventana de emboscada; armadura más ligera (-4% mitigación).',
    tradeoffNote: '-4% mitigación por blindaje ligero',
  },
  // ---- ARMOR (3) ----
  {
    id: 'starter_armor', name: 'Coraza de Chatarra Remachada', slot: 'armor', rarity: 'common', weight: 38,
    glyph: '⬡', accentColor: '#94a3b8', tags: ['defensa'], mods: { mitigationPct: 0.06 },
    trigger: { event: 'onDamageTaken', effectKind: 'counter_shockwave', cooldownSec: 4.5, chance: 1, value: 26, radius: 130, tag: 'defensa', description: 'Al recibir daño emite onda de choque repulsiva de 26 daño (cada 4,5 s).' },
    summary: 'Mitigación ligera y pulso defensivo al recibir impacto.',
  },
  {
    id: 'armor_bastion_plate', name: 'Placa Bastión de Hierro', slot: 'armor', rarity: 'rare', weight: 20,
    glyph: '⬢', accentColor: '#2ea893', tags: ['defensa', 'rayo'], mods: { mitigationPct: 0.09, moveSpeedPct: -0.03 },
    trigger: { event: 'onRoomEnter', effectKind: 'aegis_ward', cooldownSec: 12.0, chance: 1, value: 1, tag: 'defensa', description: 'Otorga 1 carga táctica de Escudo de Equipo al entrar (recarga 14s).' },
    summary: 'Escudo táctico de 1 impacto con recarga lenta; reduce movilidad -3%.',
    tradeoffNote: '-3% velocidad por placas pesadas',
  },
  {
    id: 'armor_plague_carapace', name: 'Caparazón Alquímico', slot: 'armor', rarity: 'epic', weight: 12,
    glyph: '☣', accentColor: '#84cc16', tags: ['veneno', 'defensa'], mods: { mitigationPct: 0.08, cdrPct: 0.05 },
    trigger: { event: 'onDamageTaken', effectKind: 'venom_cloud', cooldownSec: 3.5, chance: 1, value: 22, radius: 135, durationSec: 4.0, tag: 'veneno', description: 'Al recibir daño libera nube ácida que envenena enemigos cercanos.' },
    summary: 'Castiga a agresores cercanos con charco tóxico persistente.',
  },
  // ---- BOOTS (3) ----
  {
    id: 'starter_boots', name: 'Grebas de Impulso Básico', slot: 'boots', rarity: 'common', weight: 38,
    glyph: '»', accentColor: '#94a3b8', tags: ['dash'], mods: { moveSpeedPct: 0.05 },
    trigger: { event: 'onDash', effectKind: 'dash_cooldown_trim', cooldownSec: 2.4, chance: 1, value: 0.4, tag: 'dash', description: 'Tras Dash recupera 8 MP y acorta ligeramente la próxima recarga.' },
    summary: 'Agilidad sólida con micro-recuperación al esquivar.',
  },
  {
    id: 'boots_frost_thrusters', name: 'Propulsores de Escarcha', slot: 'boots', rarity: 'rare', weight: 22,
    glyph: '❄', accentColor: '#38bdf8', tags: ['dash', 'escarcha'], mods: { moveSpeedPct: 0.07, cdrPct: 0.05 },
    trigger: { event: 'onDash', effectKind: 'frost_nova', cooldownSec: 2.2, chance: 1, value: 20, radius: 110, durationSec: 2.4, tag: 'escarcha', description: 'Al hacer Dash deja estela criogénica que congela enemigos 2.4s.' },
    summary: 'Convierte cada Dash en una herramienta de control glacial.',
  },
  {
    id: 'boots_kinetic_springs', name: 'Muelles de Rebote Cinético', slot: 'boots', rarity: 'epic', weight: 13,
    glyph: '⚡', accentColor: '#a855f7', tags: ['dash', 'rebote'], mods: { moveSpeedPct: 0.09, fireRatePct: 0.05 },
    trigger: { event: 'onDash', effectKind: 'ricochet_shard', cooldownSec: 1.5, chance: 1, value: 26, tag: 'rebote', description: 'Al hacer Dash dispara 2 esquirlas rebotantes hacia el frente.' },
    summary: 'Dash ofensivo que proyecta discos cinéticos al entorno.',
  },
  // ---- RING_1 (3) ----
  {
    id: 'starter_ring_1', name: 'Anillo de Chispa Estática', slot: 'ring_1', rarity: 'common', weight: 38,
    glyph: '◎', accentColor: '#22d3ee', tags: ['rayo'], mods: { fireRatePct: 0.04 },
    trigger: { event: 'onFire', effectKind: 'volt_chain', cooldownSec: 1.8, chance: 0.3, value: 18, radius: 165, tag: 'rayo', description: 'Cada ciertos disparos descarga un arco estático (cada 1,8 s).' },
    summary: 'Catalizador voltaico de entrada para cadenas de corto alcance.',
  },
  {
    id: 'ring_pyre_band', name: 'Sortija de Brasa Viva', slot: 'ring_1', rarity: 'rare', weight: 21,
    glyph: '🜂', accentColor: '#f97316', tags: ['fuego', 'rebote'], mods: { damagePct: 0.06, critChance: 0.03 },
    trigger: { event: 'onFire', effectKind: 'ember_cone', cooldownSec: 1.4, chance: 0.45, value: 22, tag: 'fuego', description: 'Al disparar (45%, cada 1,4 s) proyecta 2 ascuas incendiarias.' },
    summary: 'Añade proyectiles incendiarios que aplican Quemadura al contacto.',
  },
  {
    id: 'ring_volt_dynamo', name: 'Aro Dínamo de Alto Voltaje', slot: 'ring_1', rarity: 'epic', weight: 12,
    glyph: '⚡', accentColor: '#38bdf8', tags: ['rayo', 'critico'], mods: { fireRatePct: 0.08, critChance: 0.04 },
    trigger: { event: 'onKill', effectKind: 'volt_chain', cooldownSec: 0.8, chance: 1, value: 34, radius: 220, tag: 'rayo', description: 'Cada baja desata un rayo en cadena de 34 daño (cada 0,8 s).' },
    summary: 'Explota bajas limpias encadenando arcos de alto voltaje.',
  },
  // ---- RING_2 (3) ----
  {
    id: 'ring_viper_signet', name: 'Sello de Víbora Industrial', slot: 'ring_2', rarity: 'uncommon', weight: 28,
    glyph: '◈', accentColor: '#84cc16', tags: ['veneno'], mods: { damagePct: 0.05 },
    trigger: { event: 'onHit', effectKind: 'venom_cloud', cooldownSec: 2.2, chance: 0.35, value: 16, radius: 85, durationSec: 3.0, tag: 'veneno', description: 'Al impactar (35%, cada 2,2 s) siembra un charco tóxico bajo el objetivo.' },
    summary: 'Esparce toxinas corrosivas bajo blancos persistentes.',
  },
  {
    id: 'ring_assassin_loop', name: 'Lazo del Verdugo Silente', slot: 'ring_2', rarity: 'rare', weight: 20,
    glyph: '✦', accentColor: '#e11d48', tags: ['sigilo', 'critico'], mods: { critChance: 0.06, damagePct: 0.04, mitigationPct: -0.04 },
    trigger: { event: 'onKill', effectKind: 'stealth_ambush', cooldownSec: 3.2, chance: 1, value: 1, durationSec: 1.6, tag: 'sigilo', description: 'Al matar activa Emboscada 1.6s (+18% Crít); -4% mitigación.' },
    summary: 'Cadena de asesinatos con picos críticos a cambio de fragilidad.',
    tradeoffNote: '-4% mitigación defensiva',
  },
  {
    id: 'ring_ricochet_gyro', name: 'Giroscopio de Rebote', slot: 'ring_2', rarity: 'epic', weight: 12,
    glyph: '↺', accentColor: '#fde047', tags: ['rebote', 'dash'], mods: { fireRatePct: 0.06, moveSpeedPct: 0.04 },
    trigger: { event: 'onHit', effectKind: 'ricochet_shard', cooldownSec: 1.1, chance: 0.5, value: 26, tag: 'rebote', description: 'Impactos (50%, cada 1,1 s) fragmentan en 1 disco rebotante.' },
    summary: 'Multiplica rebotes en salas estrechas con pilares y muros.',
  },
  // ---- AMULET (3) ----
  {
    id: 'starter_amulet', name: 'Colgante de Flujo Menor', slot: 'amulet', rarity: 'common', weight: 38,
    glyph: '❖', accentColor: '#94a3b8', tags: ['defensa'], mods: { cdrPct: 0.05 },
    trigger: { event: 'onRoomClear', effectKind: 'mana_surge', cooldownSec: 2.0, chance: 1, value: 22, tag: 'defensa', description: 'Al limpiar una sala restaura +22 MP y acelera [Q].' },
    summary: 'Sostén de maná y recarga entre combates.',
  },
  {
    id: 'amulet_chrono_pendulum', name: 'Péndulo Cronal de Latón', slot: 'amulet', rarity: 'rare', weight: 20,
    glyph: '⧗', accentColor: '#22d3ee', tags: ['dash', 'escarcha'], mods: { cdrPct: 0.09, moveSpeedPct: 0.04 },
    trigger: { event: 'onRoomClear', effectKind: 'parry_tempo', cooldownSec: 2.0, chance: 1, value: 1.5, tag: 'dash', description: 'Al limpiar sala recorta 1.5s el CD de [Q] y activa Hiper-Reflejo breve.' },
    summary: 'Acelera ciclos de [Q] y Pulso al cerrar cada encuentro.',
  },
  {
    id: 'amulet_sigil_heart', name: 'Corazón del Cónclave', slot: 'amulet', rarity: 'epic', weight: 11,
    glyph: '◈', accentColor: '#c084fc', tags: ['rayo', 'fuego'], mods: { cdrPct: 0.1, damagePct: 0.06 },
    trigger: { event: 'onKill', effectKind: 'mana_surge', cooldownSec: 1.0, chance: 1, value: 14, tag: 'rayo', description: 'Cada baja restaura +14 MP y reduce 0.6s el CD de [Q] (cada 1 s).' },
    summary: 'Alimentador agresivo de habilidades para builds elementales.',
  },
  // ---- MAJOR_RELIC (3) ----
  {
    id: 'mrel_prismatic_reactor', name: 'Reactor Prismático de Arco', slot: 'major_relic', rarity: 'epic', weight: 14,
    glyph: '✦', accentColor: '#38bdf8', tags: ['rayo', 'escarcha'], mods: { damagePct: 0.08, cdrPct: 0.06 },
    trigger: { event: 'onRoomClear', effectKind: 'aegis_ward', cooldownSec: 6.0, chance: 1, value: 1, tag: 'escarcha', description: 'Al despejar sala recarga Escudo de Equipo y enfría habilidades.' },
    summary: 'Núcleo táctico que asegura un resguardo para el siguiente combate.',
  },
  {
    id: 'mrel_ash_monolith', name: 'Monolito de Ceniza y Plaga', slot: 'major_relic', rarity: 'legendary', weight: 7,
    glyph: '☠', accentColor: '#f43f5e', tags: ['fuego', 'veneno'], mods: { damagePct: 0.11, fireRatePct: 0.06, mitigationPct: -0.05 },
    trigger: { event: 'onKill', effectKind: 'burn_detonate', cooldownSec: 1.0, chance: 1, value: 36, radius: 115, tag: 'fuego', description: 'Al matar detona el cadáver en llamas corrosivas (36 daño); -5% mitigación.' },
    summary: 'Convierte cada baja en reacción térmica a costa de mayor exposición.',
    tradeoffNote: '-5% mitigación por radiación del monolito',
  },
  {
    id: 'mrel_eclipse_astrolabe', name: 'Astrolabio del Eclipse', slot: 'major_relic', rarity: 'legendary', weight: 7,
    glyph: '❂', accentColor: '#c9973e', tags: ['sigilo', 'defensa'], mods: { critChance: 0.07, cdrPct: 0.08 },
    trigger: { event: 'onRoomEnter', effectKind: 'stealth_ambush', cooldownSec: 4.0, chance: 1, value: 1, durationSec: 2.5, tag: 'sigilo', description: 'Al entrar en sala inicia Emboscada 2.5s y marca al jefe/élite cercano.' },
    summary: 'Apertura letal de sala con ventaja crítica garantizada.',
  },
];

export const EQUIPMENT_TEMPLATE_MAP: Readonly<Record<string, EquipmentTemplate>> = EQUIPMENT_TEMPLATES.reduce(
  (acc, item) => { acc[item.id] = item; return acc; },
  {} as Record<string, EquipmentTemplate>,
);

export const EQUIPMENT_AFFIXES: readonly EquipmentAffixDef[] = [
  { id: 'af_ember', name: 'Ígneo', slot: 'any', allowedSlots: ALL_NON_WEAPON_SLOTS, rarity: 'uncommon', weight: 24, tags: ['fuego'], mods: { damagePct: 0.03 }, trigger: { event: 'onHit', effectKind: 'ember_cone', cooldownSec: 2.2, chance: 0.35, value: 16, tag: 'fuego', description: 'Proyecta 1 ascua ardiente al impactar.' }, shortDesc: '+Fuego · Ascuas al impactar' },
  { id: 'af_venom', name: 'Corrosivo', slot: 'any', allowedSlots: ALL_NON_WEAPON_SLOTS, rarity: 'uncommon', weight: 24, tags: ['veneno'], mods: { damagePct: 0.02 }, trigger: { event: 'onKill', effectKind: 'venom_cloud', cooldownSec: 2.5, chance: 0.6, value: 16, radius: 85, durationSec: 2.8, tag: 'veneno', description: 'Deja nube venenosa al matar.' }, shortDesc: '+Veneno · Charco al matar' },
  { id: 'af_frost', name: 'Criogénico', slot: 'any', allowedSlots: ALL_NON_WEAPON_SLOTS, rarity: 'uncommon', weight: 22, tags: ['escarcha'], mods: { cdrPct: 0.03 }, trigger: { event: 'onDamageTaken', effectKind: 'frost_nova', cooldownSec: 3.5, chance: 1, value: 16, radius: 115, durationSec: 2.0, tag: 'escarcha', description: 'Nova helada al recibir impacto.' }, shortDesc: '+Escarcha · Nova defensiva' },
  { id: 'af_voltaic', name: 'Voltaico', slot: 'any', allowedSlots: ALL_NON_WEAPON_SLOTS, rarity: 'rare', weight: 20, tags: ['rayo'], mods: { fireRatePct: 0.04 }, trigger: { event: 'onFire', effectKind: 'volt_chain', cooldownSec: 2.0, chance: 0.3, value: 18, radius: 170, tag: 'rayo', description: 'Salta arco eléctrico al disparar.' }, shortDesc: '+Rayo · Arco al disparar' },
  { id: 'af_ricochet', name: 'Rebotante', slot: 'any', allowedSlots: ['base_weapon', ...RING_SLOTS, 'boots'], rarity: 'uncommon', weight: 20, tags: ['rebote'], mods: { fireRatePct: 0.03 }, trigger: { event: 'onFire', effectKind: 'ricochet_shard', cooldownSec: 2.2, chance: 0.35, value: 16, tag: 'rebote', description: 'Dispara esquirla de rebote adicional.' }, shortDesc: '+Rebote · Esquirla extra' },
  { id: 'af_precision', name: 'De Precisión', slot: 'any', allowedSlots: ['base_weapon', 'helmet', ...RING_SLOTS], rarity: 'rare', weight: 18, tags: ['critico'], mods: { critChance: 0.04, fireRatePct: -0.02 }, shortDesc: '+4% Crít · -2% cadencia', tradeoffNote: '-2% cadencia' },
  { id: 'af_kinetic_dash', name: 'Impulsor', slot: 'boots', allowedSlots: ['boots', 'amulet', ...RING_SLOTS], rarity: 'uncommon', weight: 20, tags: ['dash'], mods: { moveSpeedPct: 0.04 }, trigger: { event: 'onDash', effectKind: 'dash_cooldown_trim', cooldownSec: 2.2, chance: 1, value: 0.35, tag: 'dash', description: 'Dash restaura +6 MP.' }, shortDesc: '+Dash · +4% Vel + maná en dash' },
  { id: 'af_shadow_veil', name: 'Umbrío', slot: 'helmet', allowedSlots: ['helmet', ...RING_SLOTS, 'major_relic'], rarity: 'epic', weight: 14, tags: ['sigilo'], mods: { critChance: 0.04, mitigationPct: -0.03 }, trigger: { event: 'onRoomEnter', effectKind: 'stealth_ambush', cooldownSec: 4.0, chance: 1, value: 1, durationSec: 1.5, tag: 'sigilo', description: 'Emboscada breve al entrar en sala.' }, shortDesc: '+Sigilo · Emboscada inicial (-3% Mit)', tradeoffNote: '-3% mitigación' },
  { id: 'af_bastion', name: 'Blindado', slot: 'armor', allowedSlots: ['helmet', 'armor', 'major_relic'], rarity: 'uncommon', weight: 20, tags: ['defensa'], mods: { mitigationPct: 0.04, moveSpeedPct: -0.02 }, shortDesc: '+4% Mitigación · -2% Vel', tradeoffNote: '-2% velocidad' },
  { id: 'af_chrono_haste', name: 'Cronal', slot: 'amulet', allowedSlots: ['amulet', 'helmet', 'boots'], rarity: 'rare', weight: 16, tags: ['dash'], mods: { cdrPct: 0.05 }, trigger: { event: 'onRoomClear', effectKind: 'parry_tempo', cooldownSec: 3.0, chance: 1, value: 0.8, tag: 'dash', description: 'Al limpiar sala recorta 0.8s el CD de [Q].' }, shortDesc: '+5% CDR · Recorta [Q] al limpiar' },
  { id: 'af_overclock', name: 'Sobrecargado', slot: 'any', allowedSlots: ['base_weapon', ...RING_SLOTS, 'amulet'], rarity: 'epic', weight: 13, tags: ['rayo', 'critico'], mods: { fireRatePct: 0.06, mitigationPct: -0.03 }, shortDesc: '+6% Cadencia · -3% Mitigación', tradeoffNote: '-3% mitigación' },
  { id: 'af_siphon_mana', name: 'Sifón Arcano', slot: 'amulet', allowedSlots: ['amulet', ...RING_SLOTS, 'helmet'], rarity: 'rare', weight: 16, tags: ['defensa'], mods: { cdrPct: 0.04 }, trigger: { event: 'onKill', effectKind: 'mana_surge', cooldownSec: 1.6, chance: 1, value: 10, tag: 'defensa', description: '+10 MP al matar (cada 1,6 s).' }, shortDesc: '+4% CDR · +10 MP por baja' },
  { id: 'af_counter_pulse', name: 'Reactivo', slot: 'armor', allowedSlots: ['armor', 'boots'], rarity: 'rare', weight: 16, tags: ['defensa', 'rayo'], mods: { mitigationPct: 0.03 }, trigger: { event: 'onDamageTaken', effectKind: 'counter_shockwave', cooldownSec: 3.2, chance: 1, value: 24, radius: 130, tag: 'defensa', description: 'Pulso de contraataque al recibir golpe.' }, shortDesc: '+Defensa · Contraataque al daño' },
  { id: 'af_glass_edge', name: 'Filo Fractal', slot: 'major_relic', allowedSlots: ['base_weapon', 'major_relic', ...RING_SLOTS], rarity: 'legendary', weight: 10, tags: ['sigilo', 'critico'], mods: { damagePct: 0.08, critChance: 0.04, mitigationPct: -0.06 }, shortDesc: '+8% Daño +4% Crít · -6% Mitigación', tradeoffNote: '-6% mitigación' },
  { id: 'af_predator_mark', name: 'Rastreador', slot: 'helmet', allowedSlots: ['helmet', 'amulet'], rarity: 'rare', weight: 15, tags: ['critico', 'sigilo'], mods: { critChance: 0.03 }, trigger: { event: 'onRoomEnter', effectKind: 'mark_prey', cooldownSec: 3.0, chance: 1, value: 1, durationSec: 4.0, tag: 'critico', description: 'Marca un blanco prioritario al entrar.' }, shortDesc: '+Crít · Marca objetivo inicial' },
  { id: 'af_pyroclast', name: 'Piroclástico', slot: 'major_relic', allowedSlots: ['armor', 'major_relic', 'ring_1'], rarity: 'epic', weight: 12, tags: ['fuego'], mods: { damagePct: 0.04 }, trigger: { event: 'onKill', effectKind: 'burn_detonate', cooldownSec: 1.4, chance: 0.75, value: 24, radius: 95, tag: 'fuego', description: 'Detona enemigos en llamas al morir.' }, shortDesc: '+Fuego · Detonación ígnea al matar' },
];

export const EQUIPMENT_AFFIX_MAP: Readonly<Record<string, EquipmentAffixDef>> = EQUIPMENT_AFFIXES.reduce(
  (acc, af) => { acc[af.id] = af; return acc; },
  {} as Record<string, EquipmentAffixDef>,
);

export function isEquipmentSlot(val: unknown): val is EquipmentSlot {
  return typeof val === 'string' && (EQUIPMENT_SLOTS as readonly string[]).includes(val);
}
export function isEquipmentRarity(val: unknown): val is EquipmentRarity {
  return val === 'common' || val === 'uncommon' || val === 'rare' || val === 'epic' || val === 'legendary';
}
export function isEquipmentTag(val: unknown): val is EquipmentTag {
  return typeof val === 'string' && val in EQUIPMENT_TAG_META;
}
export function isRingSlot(slot: EquipmentSlot): boolean {
  return slot === 'ring_1' || slot === 'ring_2';
}
