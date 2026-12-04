/**
 * Static RPG Playable Classes & Specialization Branches Catalog (Phase 4.5):
 * - 5 Playable Classes with distinct mechanical identity, starting weapon from the 32-weapon arsenal,
 *   attribute/faction affinity, passive trait, and Level-1 Active Class Skill [Q].
 * - 15 Specialization Branches (3 per class), each defining a distinct combat fantasy.
 * Pure static data (zero DOM or runtime side effects).
 */
import type { WeaponId } from '../core/types';
import type { RpgAttributeId, RpgFactionId } from './rpgCore';

export type RpgClassId =
  | 'iron_vanguard'
  | 'sigil_acolyte'
  | 'abyss_stalker'
  | 'plague_alchemist'
  | 'chrono_warden';

export type SpecBranchId =
  | 'vanguard_bastion'
  | 'vanguard_breaker'
  | 'vanguard_siege'
  | 'acolyte_pyro'
  | 'acolyte_cryo'
  | 'acolyte_volt'
  | 'stalker_shadow'
  | 'stalker_executioner'
  | 'stalker_hematic'
  | 'alchemist_apothecary'
  | 'alchemist_blight'
  | 'alchemist_mutagen'
  | 'chrono_stasis'
  | 'chrono_orbital'
  | 'chrono_rift';

export interface ClassActiveSkillMeta {
  readonly id: string;
  readonly name: string;
  readonly shortLabel: string;
  readonly cooldownSec: number;
  readonly manaCost: number;
  readonly summary: string;
  readonly accentColor: string;
}

export interface RpgClassDef {
  readonly id: RpgClassId;
  readonly name: string;
  readonly shortName: string;
  readonly title: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly secondaryColor: string;
  readonly startingWeapon: WeaponId;
  readonly secondaryHintWeapon: WeaponId;
  readonly primaryAttrs: readonly [RpgAttributeId, RpgAttributeId];
  readonly factionAffinity: RpgFactionId;
  readonly passiveName: string;
  readonly passiveSummary: string;
  readonly activeSkill: ClassActiveSkillMeta;
  readonly branches: readonly [SpecBranchId, SpecBranchId, SpecBranchId];
}

export interface RpgSpecBranchDef {
  readonly id: SpecBranchId;
  readonly classId: RpgClassId;
  readonly name: string;
  readonly archetype: string;
  readonly fantasy: string;
  readonly glyph: string;
  readonly accentColor: string;
}

export const DEFAULT_RPG_CLASS_ID: RpgClassId = 'abyss_stalker';

export const CLASS_IDS: readonly RpgClassId[] = [
  'iron_vanguard',
  'sigil_acolyte',
  'abyss_stalker',
  'plague_alchemist',
  'chrono_warden',
];

export const CLASS_CATALOG: readonly RpgClassDef[] = [
  {
    id: 'iron_vanguard',
    name: 'Vanguardia Férrea',
    shortName: 'VANGUARDIA',
    title: 'Baluarte Blindado de la Forja',
    glyph: '⛨',
    accentColor: '#f59e0b',
    secondaryColor: '#c26c38',
    startingWeapon: 'shotgun',
    secondaryHintWeapon: 'rust_cleaver',
    primaryAttrs: ['strength', 'vigor'],
    factionAffinity: 'iron_forge',
    passiveName: 'Armadura Reactiva',
    passiveSummary:
      'Embestir (Dash) o golpear en melee genera empuje que fractura defensas (+20% daño recibido) y carga mitigación reactiva.',
    activeSkill: {
      id: 'seismic_aegis',
      name: 'Égida Sísmica',
      shortLabel: 'Égida',
      cooldownSec: 7.5,
      manaCost: 22,
      summary:
        'Anillo hexagonal de acero (190 px) que aturde y empuja enemigos, bloquea proyectiles 0.45 s y otorga 1 Escudo Férreo.',
      accentColor: '#f59e0b',
    },
    branches: ['vanguard_bastion', 'vanguard_breaker', 'vanguard_siege'],
  },
  {
    id: 'sigil_acolyte',
    name: 'Acólito del Sigilo',
    shortName: 'ACÓLITO',
    title: 'Geómetra Elemental del Cónclave',
    glyph: '❖',
    accentColor: '#a855f7',
    secondaryColor: '#c084fc',
    startingWeapon: 'plasma',
    secondaryHintWeapon: 'tesla_staff',
    primaryAttrs: ['intellect', 'luck'],
    factionAffinity: 'sigil_conclave',
    passiveName: 'Resonancia Arcana',
    passiveSummary:
      'Aplicar estados elementales o detonar reacciones regenera +9 MP y potencia reacciones subsiguientes (+12% poder elemental).',
    activeSkill: {
      id: 'convergence_seal',
      name: 'Sello de Convergencia',
      shortLabel: 'Sello',
      cooldownSec: 6.8,
      manaCost: 24,
      summary:
        'Traza un sigilo geométrico en el cursor que detona a los 0.45 s aplicando daño elemental, Marca y arcos en cadena.',
      accentColor: '#c084fc',
    },
    branches: ['acolyte_pyro', 'acolyte_cryo', 'acolyte_volt'],
  },
  {
    id: 'abyss_stalker',
    name: 'Acechador del Abismo',
    shortName: 'ACECHADOR',
    title: 'Depredador Letal de los Carroñeros',
    glyph: '✦',
    accentColor: '#38bdf8',
    secondaryColor: '#d92638',
    startingWeapon: 'flick',
    secondaryHintWeapon: 'sawblade',
    primaryAttrs: ['dexterity', 'luck'],
    factionAffinity: 'abyss_scavengers',
    passiveName: 'Paso Depredador',
    passiveSummary:
      'Tras hacer Dash o golpear desde flanco, tu siguiente disparo recibe crítico potenciado (+28% prob.) y ráfaga de velocidad.',
    activeSkill: {
      id: 'blade_step',
      name: 'Paso de Cuchilla',
      shortLabel: 'Cuchilla',
      cooldownSec: 6.2,
      manaCost: 18,
      summary:
        'Blink cortante (230 px) con 0.28 s de invulnerabilidad; atraviesa enemigos aplicando Sangrado + Marca y deja un eco letal.',
      accentColor: '#38bdf8',
    },
    branches: ['stalker_shadow', 'stalker_executioner', 'stalker_hematic'],
  },
  {
    id: 'plague_alchemist',
    name: 'Alquimista de Plaga',
    shortName: 'ALQUIMISTA',
    title: 'Catalizador Mutagénico del Crisol',
    glyph: '☣',
    accentColor: '#84cc16',
    secondaryColor: '#2ea893',
    startingWeapon: 'acid_lobber',
    secondaryHintWeapon: 'stinger',
    primaryAttrs: ['vigor', 'intellect'],
    factionAffinity: 'abyss_scavengers',
    passiveName: 'Catalizador Tóxico',
    passiveSummary:
      'Los enemigos envenenados reciben +15% daño de todo el escuadrón; abatir objetivos infectados libera esporas corrosivas.',
    activeSkill: {
      id: 'volatile_alembic',
      name: 'Alambique Volátil',
      shortLabel: 'Alambique',
      cooldownSec: 7.0,
      manaCost: 22,
      summary:
        'Lanza un frasco alquímico (145 px) que corroe y envenena enemigos, detona estados elementales y acelera/sana aliados.',
      accentColor: '#84cc16',
    },
    branches: ['alchemist_apothecary', 'alchemist_blight', 'alchemist_mutagen'],
  },
  {
    id: 'chrono_warden',
    name: 'Custodio del Nexo',
    shortName: 'CUSTODIO',
    title: 'Arquitecto Cronal de Órbitas',
    glyph: '⧖',
    accentColor: '#22d3ee',
    secondaryColor: '#fde047',
    startingWeapon: 'chakram',
    secondaryHintWeapon: 'prism_matrix',
    primaryAttrs: ['intellect', 'dexterity'],
    factionAffinity: 'sigil_conclave',
    passiveName: 'Dilatación Temporal',
    passiveSummary:
      'Proyectiles con rebote, retorno o perforación ganan +15% daño y reducen el enfriamiento de [Q]/[C] en impactos múltiples.',
    activeSkill: {
      id: 'stasis_dome',
      name: 'Cúpula de Éxtasis',
      shortLabel: 'Éxtasis',
      cooldownSec: 7.8,
      manaCost: 24,
      summary:
        'Crea un campo temporal (165 px, 2.6 s) que ralentiza enemigos 70%, marca objetivos y acelera la cadencia del equipo.',
      accentColor: '#22d3ee',
    },
    branches: ['chrono_stasis', 'chrono_orbital', 'chrono_rift'],
  },
];

export const CLASS_MAP: Readonly<Record<RpgClassId, RpgClassDef>> = CLASS_CATALOG.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<RpgClassId, RpgClassDef>,
);

export const SPEC_BRANCH_CATALOG: readonly RpgSpecBranchDef[] = [
  // Vanguardia Férrea
  {
    id: 'vanguard_bastion',
    classId: 'iron_vanguard',
    name: 'Bastión',
    archetype: 'Tanque de Represalia',
    fantasy: 'El muro que convierte cada bloqueo y parry en un contraataque devastador.',
    glyph: '⛨',
    accentColor: '#fbbf24',
  },
  {
    id: 'vanguard_breaker',
    classId: 'iron_vanguard',
    name: 'Demoledor',
    archetype: 'Demoledor de Armaduras',
    fantasy: 'Fractura defensas, interrumpe colosos y detona ondas sísmicas en melee.',
    glyph: '⚒',
    accentColor: '#f97316',
  },
  {
    id: 'vanguard_siege',
    classId: 'iron_vanguard',
    name: 'Artillero de Asedio',
    archetype: 'Ingeniero de Asedio',
    fantasy: 'Control territorial con explosivos, torretas y salvas coordinadas.',
    glyph: '◎',
    accentColor: '#ef4444',
  },
  // Acólito del Sigilo
  {
    id: 'acolyte_pyro',
    classId: 'sigil_acolyte',
    name: 'Piromante',
    archetype: 'Artífice de Combustión',
    fantasy: 'Propaga quemaduras y encadena explosiones térmicas sobre grupos.',
    glyph: '🔥',
    accentColor: '#f97316',
  },
  {
    id: 'acolyte_cryo',
    classId: 'sigil_acolyte',
    name: 'Crio-Arcano',
    archetype: 'Controlador Criogénico',
    fantasy: 'Domina el ritmo con congelación táctica y estallidos de escarcha.',
    glyph: '❄',
    accentColor: '#38bdf8',
  },
  {
    id: 'acolyte_volt',
    classId: 'sigil_acolyte',
    name: 'Tejedor Voltaico',
    archetype: 'Tormenta Eléctrica',
    fantasy: 'Prepara cadenas de rayos, sobrecargas de MP y tormentas dirigidas.',
    glyph: '⚡',
    accentColor: '#c084fc',
  },
  // Acechador del Abismo
  {
    id: 'stalker_shadow',
    classId: 'abyss_stalker',
    name: 'Sombra',
    archetype: 'Asesino de Ecos',
    fantasy: 'Encadena dashes, cortes fantasmas y emboscadas críticas fluidas.',
    glyph: '◈',
    accentColor: '#38bdf8',
  },
  {
    id: 'stalker_executioner',
    classId: 'abyss_stalker',
    name: 'Ejecutor',
    archetype: 'Francotirador Ejecutor',
    fantasy: 'Marca objetivos prioritarios, perfora filas y sentencia con precisión.',
    glyph: '⌖',
    accentColor: '#fde047',
  },
  {
    id: 'stalker_hematic',
    classId: 'abyss_stalker',
    name: 'Heraldo Hemático',
    archetype: 'Depredador Hemático',
    fantasy: 'Convierte riesgo vital, sangrado y pactos malditos en ventanas de poder.',
    glyph: '🩸',
    accentColor: '#d92638',
  },
  // Alquimista de Plaga
  {
    id: 'alchemist_apothecary',
    classId: 'plague_alchemist',
    name: 'Boticario de Combate',
    archetype: 'Soporte Alquímico',
    fantasy: 'Sostiene al escuadrón con zonas curativas, purga y reanimación veloz.',
    glyph: '✚',
    accentColor: '#2ea893',
  },
  {
    id: 'alchemist_blight',
    classId: 'plague_alchemist',
    name: 'Peste Corrosiva',
    archetype: 'Señor de la Plaga',
    fantasy: 'Disuelve escudos y contagia epidemias ácidas al abatir enemigos.',
    glyph: '☣',
    accentColor: '#84cc16',
  },
  {
    id: 'alchemist_mutagen',
    classId: 'plague_alchemist',
    name: 'Mutágeno Inestable',
    archetype: 'Alquimista Catalítico',
    fantasy: 'Detona reacciones químicas en cadena y transmuta caos en oro.',
    glyph: '⚗',
    accentColor: '#eab308',
  },
  // Custodio del Nexo
  {
    id: 'chrono_stasis',
    classId: 'chrono_warden',
    name: 'Cronomante',
    archetype: 'Señor del Tiempo',
    fantasy: 'Congela proyectiles hostiles e implota ventanas de estasis.',
    glyph: '⧖',
    accentColor: '#22d3ee',
  },
  {
    id: 'chrono_orbital',
    classId: 'chrono_warden',
    name: 'Tejedor de Órbitas',
    archetype: 'Maestro Geométrico',
    fantasy: 'Multiplica rebotes, chakrams de retorno y discos orbitales.',
    glyph: '◎',
    accentColor: '#fde047',
  },
  {
    id: 'chrono_rift',
    classId: 'chrono_warden',
    name: 'Arquitecto de Grietas',
    archetype: 'Invocador del Nexo',
    fantasy: 'Potencia torretas, anomalías autónomas y sinergias cooperativas.',
    glyph: '✧',
    accentColor: '#a855f7',
  },
];

export const SPEC_BRANCH_MAP: Readonly<Record<SpecBranchId, RpgSpecBranchDef>> =
  SPEC_BRANCH_CATALOG.reduce(
    (acc, b) => {
      acc[b.id] = b;
      return acc;
    },
    {} as Record<SpecBranchId, RpgSpecBranchDef>,
  );

export function isRpgClassId(val: unknown): val is RpgClassId {
  return (
    val === 'iron_vanguard' ||
    val === 'sigil_acolyte' ||
    val === 'abyss_stalker' ||
    val === 'plague_alchemist' ||
    val === 'chrono_warden'
  );
}

export function getBranchesForClass(classId: RpgClassId): RpgSpecBranchDef[] {
  return SPEC_BRANCH_CATALOG.filter((b) => b.classId === classId);
}
