/**
 * Static RPG Playable Classes & Specialization Branches Catalog (Phase 4.5):
 * - 5 Playable Classes with distinct mechanical identity, starting weapon from the 32-weapon arsenal,
 *   attribute/faction affinity, passive trait, and Level-1 Active Class Skill [Q].
 * - 15 Specialization Branches (3 per class), each defining a distinct combat fantasy.
 * Pure static data (zero DOM or runtime side effects).
 */
import type { WeaponId } from '../core/types';
import { TRADE_HEX } from './visualPalette';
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
  /** Who teaches it in Amarra. */
  readonly master: { readonly name: string; readonly line: string };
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
    name: 'Zapa',
    shortName: 'ZAPA',
    title: 'Abre paso y tapa huecos',
    glyph: '▤',
    accentColor: TRADE_HEX.iron_vanguard,
    secondaryColor: '#c26c38',
    startingWeapon: 'shotgun',
    secondaryHintWeapon: 'rust_cleaver',
    primaryAttrs: ['strength', 'vigor'],
    factionAffinity: 'iron_forge',
    passiveName: 'Chapa y barro',
    passiveSummary: 'Correr contra alguien o golpear cuerpo a cuerpo le abre la guardia (recibe +20 % de daño) y te carga una placa.',
    activeSkill: {
      id: 'seismic_aegis',
      name: 'Golpe de zapa',
      shortLabel: 'Zapa',
      cooldownSec: 7.5,
      manaCost: 22,
      summary: 'Golpe en el suelo (190 px) que aturde, empuja y para balas 0,45 s. Deja un parapeto 7 s: aguanta 12 disparos y al romperse salta en esquirlas.',
      accentColor: TRADE_HEX.iron_vanguard,
    },
    master: { name: 'Teo', line: 'Donde caves, ahí vives. Cava bien.' },
    branches: ['vanguard_bastion', 'vanguard_breaker', 'vanguard_siege'],
  },
  {
    id: 'sigil_acolyte',
    name: 'Radio',
    shortName: 'RADIO',
    title: 'Pide fuego y señala',
    glyph: '⌁',
    accentColor: TRADE_HEX.sigil_acolyte,
    secondaryColor: '#c084fc',
    startingWeapon: 'plasma',
    secondaryHintWeapon: 'tesla_staff',
    primaryAttrs: ['intellect', 'luck'],
    factionAffinity: 'sigil_conclave',
    passiveName: 'Línea abierta',
    passiveSummary: 'Quemar, helar o electrizar, o provocar una reacción, devuelve +9 MP y mejora la siguiente (+12 % elemental).',
    activeSkill: {
      id: 'convergence_seal',
      name: 'Fuego pedido',
      shortLabel: 'Fuego',
      cooldownSec: 6.8,
      manaCost: 24,
      summary: 'Das las coordenadas: a los 0,45 s cae la descarga, que daña, señala y salta en cadena. La baliza se queda 8 s y sigue señalando a quien pase.',
      accentColor: TRADE_HEX.sigil_acolyte,
    },
    master: { name: 'Orin', line: 'Yo solo digo dónde. Lo demás viene de arriba.' },
    branches: ['acolyte_pyro', 'acolyte_cryo', 'acolyte_volt'],
  },
  {
    id: 'abyss_stalker',
    name: 'Rastreo',
    shortName: 'RASTREO',
    title: 'Entra, corta y no está',
    glyph: '⋎',
    accentColor: TRADE_HEX.abyss_stalker,
    secondaryColor: '#d92638',
    startingWeapon: 'flick',
    secondaryHintWeapon: 'sawblade',
    primaryAttrs: ['dexterity', 'luck'],
    factionAffinity: 'abyss_scavengers',
    passiveName: 'Pisar donde no miran',
    passiveSummary: 'Tras correr o golpear de lado, el siguiente disparo tiene +28 % de crítico y te mueves más rápido.',
    activeSkill: {
      id: 'blade_step',
      name: 'Paso corto',
      shortLabel: 'Paso',
      cooldownSec: 6.2,
      manaCost: 18,
      summary: 'Cruzas 225 px de un tajo sin que te toquen: sangra y queda señalado lo que atraviesas. Donde estabas queda un cepo 10 s: sujeta y hiere al primero que pise.',
      accentColor: TRADE_HEX.abyss_stalker,
    },
    master: { name: 'Kael', line: 'Mira el suelo. El suelo no miente.' },
    branches: ['stalker_shadow', 'stalker_executioner', 'stalker_hematic'],
  },
  {
    id: 'plague_alchemist',
    name: 'Sanidad',
    shortName: 'SANIDAD',
    title: 'Cura a unos, entierra a otros',
    glyph: '✚',
    accentColor: TRADE_HEX.plague_alchemist,
    secondaryColor: '#2ea893',
    startingWeapon: 'acid_lobber',
    secondaryHintWeapon: 'stinger',
    primaryAttrs: ['vigor', 'intellect'],
    factionAffinity: 'abyss_scavengers',
    passiveName: 'Mano de enfermería',
    passiveSummary: 'Lo envenenado recibe +15 % de daño de todo el grupo. Al caer, suelta polvo que corroe.',
    activeSkill: {
      id: 'volatile_alembic',
      name: 'Bote de cal',
      shortLabel: 'Cal',
      cooldownSec: 7.0,
      manaCost: 22,
      summary: 'Lanzas un bote (145 px) que corroe, envenena y ayuda a los tuyos. La cal se queda 9 s: quien caiga encima no vuelve a levantarse.',
      accentColor: TRADE_HEX.plague_alchemist,
    },
    master: { name: 'Mara', line: 'La cal no es para los vivos. Que no te tiemble la mano.' },
    branches: ['alchemist_apothecary', 'alchemist_blight', 'alchemist_mutagen'],
  },
  {
    id: 'chrono_warden',
    name: 'Relojería',
    shortName: 'RELOJERÍA',
    title: 'Cuenta por los demás',
    glyph: '◷',
    accentColor: TRADE_HEX.chrono_warden,
    secondaryColor: '#fde047',
    startingWeapon: 'chakram',
    secondaryHintWeapon: 'prism_matrix',
    primaryAttrs: ['intellect', 'dexterity'],
    factionAffinity: 'sigil_conclave',
    passiveName: 'Buen pulso',
    passiveSummary: 'Lo que rebota, vuelve o atraviesa hace +15 % de daño, y acertar varias veces acorta [Q] y [C].',
    activeSkill: {
      id: 'stasis_dome',
      name: 'Parada',
      shortLabel: 'Parada',
      cooldownSec: 7.8,
      manaCost: 24,
      summary: 'Clavas estacas con cable (165 px, 2,6 s): lo de dentro va a un tercio y queda señalado; los tuyos disparan más rápido. En el centro queda una carga que revienta a los 3,5 s.',
      accentColor: TRADE_HEX.chrono_warden,
    },
    master: { name: 'Korvus', line: 'Todo lo que hace tictac acaba igual.' },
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
  {
    id: 'vanguard_bastion',
    classId: 'iron_vanguard',
    name: 'Contrafuerte',
    archetype: 'Aguantar y devolver',
    fantasy: 'Cada golpe parado vuelve a quien lo dio.',
    glyph: '⛨',
    accentColor: '#fbbf24',
  },
  {
    id: 'vanguard_breaker',
    classId: 'iron_vanguard',
    name: 'Barrena',
    archetype: 'Romper lo que no cede',
    fantasy: 'Parte corazas y corta a los grandes a media embestida.',
    glyph: '⚒',
    accentColor: '#f97316',
  },
  {
    id: 'vanguard_siege',
    classId: 'iron_vanguard',
    name: 'Batería',
    archetype: 'Fuego desde el parapeto',
    fantasy: 'Explosivos y torretas que cubren tu hueco.',
    glyph: '◎',
    accentColor: '#ef4444',
  },
  {
    id: 'acolyte_pyro',
    classId: 'sigil_acolyte',
    name: 'Fósforo',
    archetype: 'Prender y dejar arder',
    fantasy: 'El fuego pasa de uno a otro y acaba en estallido.',
    glyph: '🔥',
    accentColor: '#f97316',
  },
  {
    id: 'acolyte_cryo',
    classId: 'sigil_acolyte',
    name: 'Escarcha',
    archetype: 'Parar el avance',
    fantasy: 'Hiela a tiempo y rompe lo helado.',
    glyph: '❄',
    accentColor: '#38bdf8',
  },
  {
    id: 'acolyte_volt',
    classId: 'sigil_acolyte',
    name: 'Alta tensión',
    archetype: 'Cargar la línea',
    fantasy: 'Descargas que saltan y devuelven energía.',
    glyph: '⚡',
    accentColor: '#c084fc',
  },
  {
    id: 'stalker_shadow',
    classId: 'abyss_stalker',
    name: 'Sin ruido',
    archetype: 'Entrar y salir',
    fantasy: 'Carreras seguidas, tajos dobles y golpes por la espalda.',
    glyph: '◈',
    accentColor: '#38bdf8',
  },
  {
    id: 'stalker_executioner',
    classId: 'abyss_stalker',
    name: 'Tiro único',
    archetype: 'Señalar y rematar',
    fantasy: 'Un blanco, una fila, una bala.',
    glyph: '⌖',
    accentColor: '#fde047',
  },
  {
    id: 'stalker_hematic',
    classId: 'abyss_stalker',
    name: 'Rastro de sangre',
    archetype: 'Cazar herido',
    fantasy: 'Cuanto peor estás tú, peor lo pasan ellos.',
    glyph: '🩸',
    accentColor: '#d92638',
  },
  {
    id: 'alchemist_apothecary',
    classId: 'plague_alchemist',
    name: 'Botiquín',
    archetype: 'Que lleguen vivos',
    fantasy: 'Sostiene al grupo y levanta antes a quien cae.',
    glyph: '✚',
    accentColor: '#2ea893',
  },
  {
    id: 'alchemist_blight',
    classId: 'plague_alchemist',
    name: 'Cal viva',
    archetype: 'Que no se levanten',
    fantasy: 'Deshace escudos y contagia al caer.',
    glyph: '☣',
    accentColor: '#84cc16',
  },
  {
    id: 'alchemist_mutagen',
    classId: 'plague_alchemist',
    name: 'Mezcla mala',
    archetype: 'Juntar lo que no se junta',
    fantasy: 'Reacciones en cadena, y algo de oro entre los restos.',
    glyph: '⚗',
    accentColor: '#eab308',
  },
  {
    id: 'chrono_stasis',
    classId: 'chrono_warden',
    name: 'Cuerda parada',
    archetype: 'Ganar segundos',
    fantasy: 'Para las balas y hunde a lo que quedó dentro.',
    glyph: '⧖',
    accentColor: '#22d3ee',
  },
  {
    id: 'chrono_orbital',
    classId: 'chrono_warden',
    name: 'Rueda dentada',
    archetype: 'Que vuelva',
    fantasy: 'Más rebotes y discos que giran contigo.',
    glyph: '◎',
    accentColor: '#fde047',
  },
  {
    id: 'chrono_rift',
    classId: 'chrono_warden',
    name: 'Ancla',
    archetype: 'Dejarlo montado',
    fantasy: 'Torretas y máquinas que trabajan contigo y con los tuyos.',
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
