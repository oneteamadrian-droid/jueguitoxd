/**
 * Multi-Source Build Doctrines (6 archetypes) & Cross-Source Tag Mappings.
 * Pure static data + type guards (zero DOM, zero simulation side effects).
 */
import type { RpgClassId, SpecBranchId } from './classes';
import type { EquipmentTag } from './equipment';
import type { RelicTag } from './relics';

export type DoctrineId =
  | 'doctrine_riposte_vanguard'
  | 'doctrine_elemental_cascade'
  | 'doctrine_verdict_execution'
  | 'doctrine_kinetic_flow'
  | 'doctrine_plague_crucible'
  | 'doctrine_arc_conductor';

export interface DoctrineTierDesc {
  readonly tier: 1 | 2 | 3;
  readonly tagThreshold: number;
  readonly minSources: number;
  readonly title: string;
  readonly ruleSummary: string;
}

export interface DoctrineDef {
  readonly id: DoctrineId;
  readonly name: string;
  readonly shortName: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly requiredTags: readonly EquipmentTag[];
  readonly fantasy: string;
  readonly tiers: readonly [DoctrineTierDesc, DoctrineTierDesc, DoctrineTierDesc];
}

export const DOCTRINE_CATALOG: readonly DoctrineDef[] = [
  {
    id: 'doctrine_riposte_vanguard',
    name: 'Doctrina del Contragolpe',
    shortName: 'CONTRAGOLPE',
    glyph: '⛨',
    accentColor: '#2ea893',
    requiredTags: ['defensa', 'escarcha'],
    fantasy: 'Convierte esquivas, parries y bloqueos en ventanas de Fractura y ruptura de escudos.',
    tiers: [
      { tier: 1, tagThreshold: 3, minSources: 2, title: 'Guardia Reactiva', ruleSummary: 'Tras Dash, Parry o absorber golpe, tu próximo impacto fractura defensas y emite onda (28 daño).' },
      { tier: 2, tagThreshold: 5, minSources: 2, title: 'Contrapaso Táctico', ruleSummary: 'Hacer Parry o romper un escudo enemigo recorta 1.2s el CD de [Q] y activa 1.0s Hiper-Reflejo.' },
      { tier: 3, tagThreshold: 7, minSources: 3, title: 'Muro Inquebrantable', ruleSummary: 'Parry o [Q] duplica ruptura de escudos enemigos y puede recuperar +1 HP (bajo presupuesto de sala).' },
    ],
  },
  {
    id: 'doctrine_elemental_cascade',
    name: 'Doctrina de Cascada Elemental',
    shortName: 'CASCADA',
    glyph: '❖',
    accentColor: '#a855f7',
    requiredTags: ['fuego', 'escarcha', 'rayo'],
    fantasy: 'Enlaza [Q]/[C] con estados elementales cruzados para encadenar descargas y zonas.',
    tiers: [
      { tier: 1, tagThreshold: 3, minSources: 2, title: 'Catalizador de Ciclo', ruleSummary: 'Usar [Q] o [C] proyecta un arco elemental al objetivo cercano e inflige Quemadura o Escarcha.' },
      { tier: 2, tagThreshold: 5, minSources: 2, title: 'Resonancia Cruzada', ruleSummary: 'Impactar objetivos Quemados o Congelados detona pulso elemental (95px) y recupera +10 MP.' },
      { tier: 3, tagThreshold: 7, minSources: 3, title: 'Convergencia Total', ruleSummary: 'Cada reacción elemental recorta 1.0s el CD de [Q] y [C] y siembra zona elemental breve.' },
    ],
  },
  {
    id: 'doctrine_verdict_execution',
    name: 'Doctrina de Sentencia',
    shortName: 'SENTENCIA',
    glyph: '⌖',
    accentColor: '#fbbf24',
    requiredTags: ['critico', 'sigilo'],
    fantasy: 'Prioriza objetivos Marcados o Fracturados con ejecuciones precisas y cadenas de Emboscada.',
    tiers: [
      { tier: 1, tagThreshold: 3, minSources: 2, title: 'Marca de Verdugo', ruleSummary: 'Críticos contra Marcados o Fracturados lanzan descarga de sentencia (+26 daño) y +8 MP.' },
      { tier: 2, tagThreshold: 5, minSources: 2, title: 'Herencia Silente', ruleSummary: 'Abatir un objetivo Marcado transfiere la Marca al superviviente de mayor vida y otorga 1.2s Emboscada.' },
      { tier: 3, tagThreshold: 7, minSources: 3, title: 'Juicio Terminal', ruleSummary: 'Romper escudo o crítico sobre blanco <=45% HP aplica Fractura y onda de veredicto (sujeto a tope jefe).' },
    ],
  },
  {
    id: 'doctrine_kinetic_flow',
    name: 'Doctrina de Flujo Cinético',
    shortName: 'FLUJO',
    glyph: '»',
    accentColor: '#38bdf8',
    requiredTags: ['dash', 'rebote'],
    fantasy: 'Premia el desplazamiento continuo anti-estático con descargas de rebote y ritmo de [Q].',
    tiers: [
      { tier: 1, tagThreshold: 3, minSources: 2, title: 'Despliegue Dinámico', ruleSummary: 'Hacer Dash con presión < 30% proyecta 2 esquirlas de rebote que rodean coberturas.' },
      { tier: 2, tagThreshold: 5, minSources: 2, title: 'Cadencia Perpetua', ruleSummary: 'Cada 2.º Dash en movimiento activo recorta 1.0s el CD de [Q] y restaura +12 MP.' },
      { tier: 3, tagThreshold: 7, minSources: 3, title: 'Órbita Incesante', ruleSummary: 'Críticos en movimiento (< 25% presión) emiten esquirla extra; se apaga al quedarte estático.' },
    ],
  },
  {
    id: 'doctrine_plague_crucible',
    name: 'Doctrina del Crisol Tóxico',
    shortName: 'CRISOL',
    glyph: '☣',
    accentColor: '#84cc16',
    requiredTags: ['veneno', 'fuego'],
    fantasy: 'Mezcla toxinas y combustión para disolver escudos enemigos y propagar rupturas ácidas.',
    tiers: [
      { tier: 1, tagThreshold: 3, minSources: 2, title: 'Combustión Séptica', ruleSummary: 'Impactos críticos o de fuego contra envenenados liberan estallido ácido-ígneo (92px).' },
      { tier: 2, tagThreshold: 5, minSources: 2, title: 'Corrosión de Escuadra', ruleSummary: 'Bajas infectadas reducen 30% el escudo de enemigos cercanos y propagan Veneno.' },
      { tier: 3, tagThreshold: 7, minSources: 3, title: 'Alquimia Depredadora', ruleSummary: 'Bajas corrosivas restauran +10 MP y cada 4 bajas pueden curar +1 HP (bajo tope por sala).' },
    ],
  },
  {
    id: 'doctrine_arc_conductor',
    name: 'Doctrina del Conductor de Arco',
    shortName: 'ARCO',
    glyph: '⚡',
    accentColor: '#22d3ee',
    requiredTags: ['rayo', 'rebote'],
    fantasy: 'Canaliza cadenas voltaicas al romper escudos o usar [Q]/[C] para sobrecargar ráfagas.',
    tiers: [
      { tier: 1, tagThreshold: 3, minSources: 2, title: 'Descarga de Ruptura', ruleSummary: 'Romper un escudo enemigo o acertar crítico descarga arco voltaico de 2 saltos.' },
      { tier: 2, tagThreshold: 5, minSources: 2, title: 'Bobina de Comando', ruleSummary: 'Activar [Q] o [C] sobrecarga tus próximos 2 disparos con arcos eléctricos garantizados.' },
      { tier: 3, tagThreshold: 7, minSources: 3, title: 'Sobretensión Táctica', ruleSummary: 'Bajas con arco/crítico recortan 0.8s el CD de [Q] y liberan anillo estático (110px).' },
    ],
  },
];

export const DOCTRINE_MAP: Readonly<Record<DoctrineId, DoctrineDef>> = DOCTRINE_CATALOG.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<DoctrineId, DoctrineDef>,
);

export function isDoctrineId(val: unknown): val is DoctrineId {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(DOCTRINE_MAP, val);
}

export const CLASS_SYNERGY_TAGS: Readonly<Record<RpgClassId, readonly EquipmentTag[]>> = {
  iron_vanguard: ['defensa', 'dash'],
  sigil_acolyte: ['rayo', 'fuego'],
  abyss_stalker: ['critico', 'sigilo'],
  plague_alchemist: ['veneno', 'defensa'],
  chrono_warden: ['rebote', 'escarcha'],
};

export const BRANCH_SYNERGY_TAGS: Readonly<Record<SpecBranchId, readonly EquipmentTag[]>> = {
  vanguard_bastion: ['defensa'],
  vanguard_breaker: ['fuego'],
  vanguard_siege: ['rebote'],
  acolyte_pyro: ['fuego'],
  acolyte_cryo: ['escarcha'],
  acolyte_volt: ['rayo'],
  stalker_shadow: ['dash'],
  stalker_executioner: ['critico'],
  stalker_hematic: ['sigilo'],
  alchemist_apothecary: ['defensa'],
  alchemist_blight: ['veneno'],
  alchemist_mutagen: ['fuego'],
  chrono_stasis: ['escarcha'],
  chrono_orbital: ['rebote'],
  chrono_rift: ['rayo'],
};

export const RELIC_TAG_TO_EQUIPMENT_TAG: Readonly<Record<RelicTag, EquipmentTag>> = {
  fire: 'fuego',
  poison: 'veneno',
  frost: 'escarcha',
  chain: 'rayo',
  bounce: 'rebote',
  split: 'rebote',
  crit: 'critico',
  dash: 'dash',
  glass: 'sigilo',
  vampiric: 'sigilo',
  orbit: 'defensa',
  explosive: 'fuego',
};
