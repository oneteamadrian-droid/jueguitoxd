/**
 * Build Identity Pillar:
 * - 10 rule-bending Run Fantasies (2/3/5 tiers + audiovisual Peak Moment)
 * - 8 Cross-Fantasy Catalysts (Duo-style hybrid rules unlocked at tier 2+2)
 * - Canonical tag mappings from Relics, Classes, Branches, Doctrines, and Runes
 * Pure static data + types (zero DOM, zero simulation side effects).
 */
import { PEAK_MOMENT_CONFIG, SYNERGY_TIER_THRESHOLDS } from './synergyBalance';
export {
  BRANCH_FANTASY_TAGS,
  CLASS_FANTASY_TAGS,
  DOCTRINE_FANTASY_TAGS,
  EQUIPMENT_TAG_TO_FANTASY,
  RELIC_ID_FANTASY_OVERRIDES,
  RELIC_TAG_TO_FANTASY,
  resolveRelicFantasyTags,
  resolveRuneFantasyTag,
  RUNE_FANTASY_OVERRIDES,
} from './runFantasyMappings';

export type RunFantasyId =
  | 'parry_riposte'
  | 'overheat_vent'
  | 'mp_cycle'
  | 'ricochet_artillery'
  | 'dash_assassin'
  | 'guard_counter'
  | 'status_conduit'
  | 'blood_vampiric'
  | 'crit_execute'
  | 'zone_deployable';

export type RunFantasyTier = 0 | (typeof SYNERGY_TIER_THRESHOLDS)[number];

export type CatalystId =
  | 'thermal_riposte'
  | 'phase_shatter'
  | 'arcane_conduit'
  | 'crimson_verdict'
  | 'aegis_turret_grid'
  | 'voltaic_ambush'
  | 'slag_artillery'
  | 'sanguine_parry';

export interface RunFantasyTierRule {
  readonly tier: (typeof SYNERGY_TIER_THRESHOLDS)[number];
  readonly title: string;
  readonly summary: string;
}

export interface RunFantasyDef {
  readonly id: RunFantasyId;
  readonly name: string;
  readonly shortLabel: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly peakName: string;
  readonly peakSummary: string;
  readonly peakDurationSec: number;
  readonly peakChargesRequired: number;
  readonly tiers: readonly [RunFantasyTierRule, RunFantasyTierRule, RunFantasyTierRule];
}

export interface CatalystDef {
  readonly id: CatalystId;
  readonly name: string;
  readonly shortLabel: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly pair: readonly [RunFantasyId, RunFantasyId];
  readonly ruleSummary: string;
}

export const ALL_RUN_FANTASY_IDS: readonly RunFantasyId[] = [
  'parry_riposte',
  'overheat_vent',
  'mp_cycle',
  'ricochet_artillery',
  'dash_assassin',
  'guard_counter',
  'status_conduit',
  'blood_vampiric',
  'crit_execute',
  'zone_deployable',
] as const;

export const RUN_FANTASY_CATALOG: readonly RunFantasyDef[] = [
  {
    id: 'parry_riposte',
    name: 'Hoja de Contragolpe',
    shortLabel: 'PARRY',
    glyph: '⚔',
    accentColor: '#fde047',
    peakName: 'Égida del Duelista',
    peakSummary: 'Anillo áureo de deflexión radial: cada parada libera rayos de contraataque y recorta enfriamientos.',
    peakDurationSec: PEAK_MOMENT_CONFIG.defaultDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.parry_riposte,
    tiers: [
      {
        tier: 2,
        title: 'Ventana de Filo',
        summary: 'Reflejar una bala abre 1.8s de Contragolpe: tu próximo ataque rompe escudos y proyecta una estocada reflejada.',
      },
      {
        tier: 3,
        title: 'Eco de Parada',
        summary: 'Cada parry exitoso dispara automáticamente 2 ondas cortantes laterales perforantes.',
      },
      {
        tier: 5,
        title: 'Égida del Duelista',
        summary: 'MOMENTO CUMBRE: tras 3 parries o tajos decisivos, activas 4.5s de aura de deflexión y arcos de contragolpe.',
      },
    ],
  },
  {
    id: 'overheat_vent',
    name: 'Crisol Térmico',
    shortLabel: 'CALOR',
    glyph: '♨',
    accentColor: '#f97316',
    peakName: 'Supernova de Escoria',
    peakSummary: 'Sobrecarga termal de 5s: anula el recargo de MP por calor y cada purga siembra llamas solares.',
    peakDurationSec: PEAK_MOMENT_CONFIG.extendedDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.overheat_vent,
    tiers: [
      {
        tier: 2,
        title: 'Purga Térmica',
        summary: 'Soltar gatillo o hacer Dash con calor >= 55% purga el arma y expulsa una onda ígnea de 132px.',
      },
      {
        tier: 3,
        title: 'Ignición de Horno',
        summary: 'Disparar con calor >= 55% incinera objetivos y detona micro-erupciones ígneas al impactar.',
      },
      {
        tier: 5,
        title: 'Supernova de Escoria',
        summary: 'MOMENTO CUMBRE: tras 3 purgas térmicas, desatas 5s de sobrecarga solar sin penalización térmica.',
      },
    ],
  },
  {
    id: 'mp_cycle',
    name: 'Ciclo Arcano',
    shortLabel: 'CICLO MP',
    glyph: '◈',
    accentColor: '#38bdf8',
    peakName: 'Singularidad de Maná',
    peakSummary: 'Fluidez arcana de 5s: atrae energía, acelera habilidades y añade ecos arcanos perforantes.',
    peakDurationSec: PEAK_MOMENT_CONFIG.extendedDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.mp_cycle,
    tiers: [
      {
        tier: 2,
        title: 'Sifón de Flujo',
        summary: 'Bajar de 38% MP y recargar sobre 68% MP (o usar [Q]/[C]) arma Sobretensión: próximo tiro a 0 MP y perforante.',
      },
      {
        tier: 3,
        title: 'Cascada de Maná',
        summary: 'Completar un ciclo o gastar >= 18 MP descarga un arco arcano que recupera +10 MP al impactar.',
      },
      {
        tier: 5,
        title: 'Singularidad de Maná',
        summary: 'MOMENTO CUMBRE: tras 2 ciclos de MP, desatas 5s de pulsos arcanos con recorte de enfriamientos.',
      },
    ],
  },
  {
    id: 'ricochet_artillery',
    name: 'Artillería de Rebote',
    shortLabel: 'REBOTE',
    glyph: '↺',
    accentColor: '#facc15',
    peakName: 'Lluvia Balística',
    peakSummary: 'Tormenta fractal de 4.5s: salva radial de 8 proyectiles rebotantes dorados que reorientan impactos.',
    peakDurationSec: PEAK_MOMENT_CONFIG.defaultDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.ricochet_artillery,
    tiers: [
      {
        tier: 2,
        title: 'Ángulo Letal',
        summary: 'Rebotar un proyectil en muro u obstáculo libera una esquirla secundaria redirigida hacia un objetivo cercano.',
      },
      {
        tier: 3,
        title: 'Salva de Muro',
        summary: 'Cada 2.º rebote o detonación explosiva despliega 2 proyectiles rebotantes adicionales.',
      },
      {
        tier: 5,
        title: 'Lluvia Balística',
        summary: 'MOMENTO CUMBRE: tras 6 rebotes/explosiones, estallas en 4.5s de descargas rebotantes radiales.',
      },
    ],
  },
  {
    id: 'dash_assassin',
    name: 'Asesino de Fase',
    shortLabel: 'FASE',
    glyph: '»',
    accentColor: '#22d3ee',
    peakName: 'Eclipse Cinético',
    peakSummary: 'Paso de sombra de 4.5s: clones de fase estallan al esquivar y cada baja reinicia el Dash.',
    peakDurationSec: PEAK_MOMENT_CONFIG.defaultDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.dash_assassin,
    tiers: [
      {
        tier: 2,
        title: 'Estela de Emboscada',
        summary: 'Hacer Dash marca al enemigo más cercano y convierte tu próximo ataque (1.4s) en golpe rompescudos.',
      },
      {
        tier: 3,
        title: 'Cuchilla Fantasma',
        summary: 'Al hacer Dash, tu estela dispara 2 agujas espectrales guiadas al blanco marcado.',
      },
      {
        tier: 5,
        title: 'Eclipse Cinético',
        summary: 'MOMENTO CUMBRE: tras 3 dashes tácticos, activas 4.5s de reinicio de Dash por baja (máx. 3 cada 4s) y ráfagas espectrales.',
      },
    ],
  },
  {
    id: 'guard_counter',
    name: 'Bastión Reactivo',
    shortLabel: 'BASTIÓN',
    glyph: '⛨',
    accentColor: '#2ea893',
    peakName: 'Fortaleza Inquebrantable',
    peakSummary: 'Domo cinético de 3.5s (14s ICD): absorbe hasta 12 balas estándar lanzando arcos de choque; los ataques pesados de 2 HP atraviesan el domo.',
    peakDurationSec: PEAK_MOMENT_CONFIG.guardDomeDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.guard_counter,
    tiers: [
      {
        tier: 2,
        title: 'Escudo de Choque',
        summary: 'Bloquear o recibir daño emite una onda sísmica (144px) que empuja amenazas y aplica Fractura 3.5s.',
      },
      {
        tier: 3,
        title: 'Muro Vengador',
        summary: 'Impactar objetivos Fracturados dispara un pulso de represalia y recorta 0.6s el CD de [Q]/[C].',
      },
      {
        tier: 5,
        title: 'Fortaleza Inquebrantable',
        summary: 'MOMENTO CUMBRE: domo antibalas de 3.5s (14s ICD, máx. 12 balas con arco de choque); los golpes pesados de 2 HP aún exigen parry o esquiva.',
      },
    ],
  },
  {
    id: 'status_conduit',
    name: 'Conducto Elemental',
    shortLabel: 'ESTADOS',
    glyph: '☣',
    accentColor: '#a855f7',
    peakName: 'Cataclismo Elemental',
    peakSummary: 'Prisma tri-elemental de 5s: irradia pulsos alternos de Escarcha, Veneno y Choque Térmico.',
    peakDurationSec: PEAK_MOMENT_CONFIG.extendedDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.status_conduit,
    tiers: [
      {
        tier: 2,
        title: 'Catalizador Cruzado',
        summary: 'Impactar un enemigo con Hielo, Veneno o Quemadura con otro efecto detona reacción elemental inmediata.',
      },
      {
        tier: 3,
        title: 'Contagio Reactivo',
        summary: 'Reacciones elementales y bajas infectadas saltan un rayo conductor que propaga estados a 2 enemigos.',
      },
      {
        tier: 5,
        title: 'Cataclismo Elemental',
        summary: 'MOMENTO CUMBRE: tras 3 reacciones o contagios, desatas 5s de pulsos elementales encadenados.',
      },
    ],
  },
  {
    id: 'blood_vampiric',
    name: 'Pacto Carmesí',
    shortLabel: 'SANGRE',
    glyph: '🩸',
    accentColor: '#e11d48',
    peakName: 'Ascensión Carmesí',
    peakSummary: 'Trance sanguíneo de 5s: aura pulsátil arterial y espinas de sangre radiales en cada baja.',
    peakDurationSec: PEAK_MOMENT_CONFIG.extendedDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.blood_vampiric,
    tiers: [
      {
        tier: 2,
        title: 'Frenesí Arterial',
        summary: 'Sacrificar HP o combatir a <= 50% HP hace que tus ataques inflijan Sangrado que drena esencia.',
      },
      {
        tier: 3,
        title: 'Estallido Hemático',
        summary: 'Abatir un objetivo Sangrando detona una nova carmesí y carga curación vital (sujeta a tope de sala).',
      },
      {
        tier: 5,
        title: 'Ascensión Carmesí',
        summary: 'MOMENTO CUMBRE: tras 4 bajas o sacrificios hemáticos, activas 5s de nova arterial continua y espinas de sangre.',
      },
    ],
  },
  {
    id: 'crit_execute',
    name: 'Veredicto Letal',
    shortLabel: 'VEREDICTO',
    glyph: '⌖',
    accentColor: '#f59e0b',
    peakName: 'Juicio Absoluto',
    peakSummary: 'Hora de ejecución de 4.5s: hiper-reflejo garantizado y pilares dorados de sentencia al abatir.',
    peakDurationSec: PEAK_MOMENT_CONFIG.defaultDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.crit_execute,
    tiers: [
      {
        tier: 2,
        title: 'Sentencia Directa',
        summary: 'Críticos contra objetivos <= 25% HP ejecutan a enemigos normales (Fractura a jefes) y devuelven +12 MP.',
      },
      {
        tier: 3,
        title: 'Eco de Veredicto',
        summary: 'Cada golpe crítico invoca un corte de sentencia adicional y transfiere Marca al objetivo cercano.',
      },
      {
        tier: 5,
        title: 'Juicio Absoluto',
        summary: 'MOMENTO CUMBRE: tras 4 críticos en sala, desatas 4.5s de críticos de reflejo y pilares de veredicto.',
      },
    ],
  },
  {
    id: 'zone_deployable',
    name: 'Ingeniero de Campo',
    shortLabel: 'CAMPO',
    glyph: '⬢',
    accentColor: '#10b981',
    peakName: 'Protocolo Colmena',
    peakSummary: 'Sobrecarga de campo de 5s: tus torretas y zonas duplican pulso y trazan arcos de plasma entre sí.',
    peakDurationSec: PEAK_MOMENT_CONFIG.extendedDurationSec,
    peakChargesRequired: PEAK_MOMENT_CONFIG.chargesRequired.zone_deployable,
    tiers: [
      {
        tier: 2,
        title: 'Red de Despliegue',
        summary: 'A <= 160px de tu torreta o zona desplegada, tus proyectiles ganan +1 perforación y cada tiro acelera la torreta +25% por 1.5s.',
      },
      {
        tier: 3,
        title: 'Sobrecarga de Nodo',
        summary: 'Desplegar o disparar junto a una torreta/zona activa un pulso sincronizado de 90px en todos tus nodos.',
      },
      {
        tier: 5,
        title: 'Protocolo Colmena',
        summary: 'MOMENTO CUMBRE: tras 3 sobrecargas de nodo, activas 5s de arcos de plasma enlazados entre despliegues.',
      },
    ],
  },
] as const;

export const RUN_FANTASY_MAP: Readonly<Record<RunFantasyId, RunFantasyDef>> = RUN_FANTASY_CATALOG.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<RunFantasyId, RunFantasyDef>,
);

export const CATALYST_CATALOG: readonly CatalystDef[] = [
  {
    id: 'thermal_riposte',
    name: 'Onda de Contragolpe Térmico',
    shortLabel: 'PARRY+CALOR',
    glyph: '⚔♨',
    accentColor: '#fb923c',
    pair: ['parry_riposte', 'overheat_vent'],
    ruleSummary: 'Un Parry Perfecto purga todo el calor y desata una ola piroclástica de 170px que incinera enemigos.',
  },
  {
    id: 'phase_shatter',
    name: 'Rebote de Fase',
    shortLabel: 'FASE+REBOTE',
    glyph: '»↺',
    accentColor: '#fde047',
    pair: ['dash_assassin', 'ricochet_artillery'],
    ruleSummary: 'Hacer Dash divide hasta 4 proyectiles primarios activos en 2 esquirlas rebotantes derivadas (no re-divisibles).',
  },
  {
    id: 'arcane_conduit',
    name: 'Sobrecarga Elemental',
    shortLabel: 'MP+ESTADOS',
    glyph: '◈☣',
    accentColor: '#c084fc',
    pair: ['mp_cycle', 'status_conduit'],
    ruleSummary: 'Completar un ciclo de MP o activar [Q]/[C] detona estados elementales cercanos (260px) y devuelve +14 MP.',
  },
  {
    id: 'crimson_verdict',
    name: 'Sentencia de Sangre',
    shortLabel: 'SANGRE+CRÍT',
    glyph: '🩸⌖',
    accentColor: '#f43f5e',
    pair: ['blood_vampiric', 'crit_execute'],
    ruleSummary: 'Críticos contra objetivos Sangrantes o <= 45% HP aplican Fractura y cargan drenaje hemático extra.',
  },
  {
    id: 'aegis_turret_grid',
    name: 'Bastión Automatizado',
    shortLabel: 'BASTIÓN+CAMPO',
    glyph: '⛨⬢',
    accentColor: '#34d399',
    pair: ['guard_counter', 'zone_deployable'],
    ruleSummary: 'Bloquear o recibir impacto sobrecarga tus torretas y zonas con ondas de choque que despejan balas.',
  },
  {
    id: 'voltaic_ambush',
    name: 'Emboscada de Veredicto',
    shortLabel: 'FASE+CRÍT',
    glyph: '»⌖',
    accentColor: '#38bdf8',
    pair: ['dash_assassin', 'crit_execute'],
    ruleSummary: 'Tu primer impacto tras un Dash activa Hiper-Reflejo y encadena un rayo de sentencia al objetivo Marcado.',
  },
  {
    id: 'slag_artillery',
    name: 'Mortero de Escoria Viva',
    shortLabel: 'CALOR+CAMPO',
    glyph: '♨⬢',
    accentColor: '#ea580c',
    pair: ['overheat_vent', 'zone_deployable'],
    ruleSummary: 'Cada purga térmica siembra una zona de escoria ardiente que dispara chispas a objetivos cercanos.',
  },
  {
    id: 'sanguine_parry',
    name: 'Parada Sangrienta',
    shortLabel: 'PARRY+SANGRE',
    glyph: '⚔🩸',
    accentColor: '#e11d48',
    pair: ['parry_riposte', 'blood_vampiric'],
    ruleSummary: 'Un Parry Perfecto proyecta 3 agujas arteriales perforantes que infligen Sangrado y cargan robo vital.',
  },
] as const;

export const CATALYST_MAP: Readonly<Record<CatalystId, CatalystDef>> = CATALYST_CATALOG.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<CatalystId, CatalystDef>,
);

export function isRunFantasyId(value: unknown): value is RunFantasyId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(RUN_FANTASY_MAP, value);
}

export function isCatalystId(value: unknown): value is CatalystId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CATALYST_MAP, value);
}
