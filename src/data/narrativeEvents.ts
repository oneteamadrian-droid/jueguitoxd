/**
 * 8 Grimdark Narrative Sanctuary/Route Events (`?` rooms) with:
 * - Concise 2-3 line grimdark prose
 * - At least one real RPG Attribute Check option ([FUE/DES/INT/VIG/SUE >= N]) per event
 * - Real 3-Faction Reputation consequences (raising one can lower another)
 * Pure static data (zero DOM or simulation side effects).
 */
import type { RpgAttributeId, RpgFactionId } from './rpgCore';

export type NarrativeEventId =
  | 'blood_altar'
  | 'cursed_merchant'
  | 'chained_prisoner'
  | 'forgotten_forge'
  | 'sigil_reliquary'
  | 'abyss_smuggler_cache'
  | 'iron_oath_monolith'
  | 'whispering_dice_shrine';

export interface NarrativeAttributeCheck {
  readonly attr: RpgAttributeId;
  readonly min: number;
}

export interface NarrativeChoiceEffect {
  readonly hpDelta?: number;
  readonly maxHpDelta?: number;
  readonly goldDelta?: number;
  readonly curseDelta?: number;
  readonly maxManaDelta?: number;
  readonly fireRatePct?: number;
  readonly grantRelicRarity?: 'rare' | 'epic' | 'cursed';
  readonly sacrificeCommonForGold?: number;
  readonly upgradeActiveWeapon?: boolean;
  readonly evolveActiveWeapon?: boolean;
  readonly triggerAmbush?: boolean;
  readonly bonusXp?: number;
  readonly factionDeltas?: Readonly<Partial<Record<RpgFactionId, number>>>;
}

export interface NarrativeChoiceDef {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly buffText: string;
  readonly nerfText: string;
  readonly goldCost?: number;
  readonly minHp?: number;
  readonly attributeCheck?: NarrativeAttributeCheck;
  readonly glyph: string;
  readonly accentColor: string;
  readonly effect: NarrativeChoiceEffect;
}

export interface NarrativeEventDef {
  readonly id: NarrativeEventId;
  readonly title: string;
  readonly eyebrow: string;
  readonly prompt: string;
  readonly accentColor: string;
  readonly glyph: string;
  readonly choices: readonly NarrativeChoiceDef[];
}

export const NARRATIVE_EVENTS: readonly NarrativeEventDef[] = [
  {
    id: 'blood_altar',
    title: 'Altar de Sangre Seca',
    eyebrow: 'EVENTO // SACRIFICIO',
    prompt:
      'Una losa de basalto pulsa con runas coaguladas bajo bóvedas rotas. Los acólitos del Cónclave exigen tributo antes de abrir el cáliz sellado.',
    accentColor: '#d92638',
    glyph: '🩸',
    choices: [
      {
        id: 'blood-altar-tithe',
        title: 'Entregar Sangre Vital',
        summary: 'Cedes 1 Corazón máximo para arrancar una reliquia Épica y 32 AU del cáliz.',
        buffText: 'Reliquia Épica + 32 AU · +14 Cónclave',
        nerfText: '-1 Corazón máximo (mín. 2) · -8 Forja',
        minHp: 2,
        glyph: '◈',
        accentColor: '#c084fc',
        effect: { maxHpDelta: -1, goldDelta: 32, grantRelicRarity: 'epic', factionDeltas: { sigil_conclave: 14, iron_forge: -8 } },
      },
      {
        id: 'blood-altar-endure',
        title: 'Soportar el Estigma Ritual',
        summary: 'Resistes la hemorragia con pura constitución y extraes la reliquia sin perder vida máxima.',
        buffText: 'Reliquia Rara + +20 Maná máx. · +12 Cónclave',
        nerfText: '-1 Corazón actual (sin pérdida de HP máx.)',
        minHp: 2,
        attributeCheck: { attr: 'vigor', min: 3 },
        glyph: '✚',
        accentColor: '#2ea893',
        effect: { hpDelta: -1, maxManaDelta: 20, grantRelicRarity: 'rare', bonusXp: 25, factionDeltas: { sigil_conclave: 12, abyss_scavengers: -6 } },
      },
      {
        id: 'blood-altar-desecrate',
        title: 'Profanar el Altar',
        summary: 'Rompes las ofrendas de oro a golpes de hierro y absorbes la ira del templo.',
        buffText: '+28 AU · +10 Carroñeros',
        nerfText: '+1 Maldición · -12 Cónclave',
        glyph: '✹',
        accentColor: '#c9973e',
        effect: { goldDelta: 28, curseDelta: 1, factionDeltas: { abyss_scavengers: 10, sigil_conclave: -12 } },
      },
    ],
  },
  {
    id: 'cursed_merchant',
    title: 'Mercader Maldito',
    eyebrow: 'EVENTO // CONTRABANDO',
    prompt:
      'Un buhonero vendado despliega reliquias robadas de la Catedral sobre un sudario negro. Sus ojos perciben si sabes leer un trato trucado.',
    accentColor: '#c9973e',
    glyph: '⚖',
    choices: [
      {
        id: 'merchant-bargain',
        title: 'Comprar Reliquia Sellada',
        summary: 'Pagas 28 AU por una reliquia Épica marcada con estigma.',
        buffText: 'Reliquia Épica · +14 Carroñeros',
        nerfText: '-28 AU · +1 Maldición · -8 Cónclave',
        goldCost: 28,
        glyph: '✦',
        accentColor: '#c084fc',
        effect: { grantRelicRarity: 'epic', curseDelta: 1, factionDeltas: { abyss_scavengers: 14, sigil_conclave: -8 } },
      },
      {
        id: 'merchant-rigged-deal',
        title: 'Detectar el Truco y Regatear',
        summary: 'Descubres el doble fondo del carro y le arrancas una reliquia Rara limpia + oro.',
        buffText: 'Reliquia Rara gratis + 22 AU · +12 Carroñeros',
        nerfText: '-6 Forja (rumores de contrabando)',
        attributeCheck: { attr: 'luck', min: 3 },
        glyph: '✧',
        accentColor: '#c9973e',
        effect: { grantRelicRarity: 'rare', goldDelta: 22, bonusXp: 25, factionDeltas: { abyss_scavengers: 12, iron_forge: -6 } },
      },
      {
        id: 'merchant-rob',
        title: 'Asaltar el Carromato',
        summary: 'Arrancas una reliquia Maldita de sus manos; la guardia espectral despierta.',
        buffText: 'Reliquia Maldita gratis + 22 AU · +10 Forja',
        nerfText: 'Emboscada hostil · -16 Carroñeros',
        glyph: '⚔',
        accentColor: '#d92638',
        effect: { grantRelicRarity: 'cursed', goldDelta: 22, triggerAmbush: true, factionDeltas: { iron_forge: 10, abyss_scavengers: -16 } },
      },
    ],
  },
  {
    id: 'chained_prisoner',
    title: 'Prisionero Encadenado',
    eyebrow: 'EVENTO // CRIPTA',
    prompt:
      'Un centinela de la Forja yace encadenado a un pilar rúnico con grilletes templados. Susurra secretos de temple si logras quebrantar el hierro.',
    accentColor: '#2ea893',
    glyph: '⛓',
    choices: [
      {
        id: 'prisoner-snap-chains',
        title: 'Quebrar Grilletes a Fuerza Bruta',
        summary: 'Arrancas los eslabones sin gastar oro ni explosivos; te entrega su sello de forja.',
        buffText: 'Reliquia Rara + +1 HP + +18 AU · +16 Forja',
        nerfText: '-8 Carroñeros',
        attributeCheck: { attr: 'strength', min: 3 },
        glyph: '⚒',
        accentColor: '#f97316',
        effect: { grantRelicRarity: 'rare', hpDelta: 1, goldDelta: 18, bonusXp: 30, factionDeltas: { iron_forge: 16, abyss_scavengers: -8 } },
      },
      {
        id: 'prisoner-siphon',
        title: 'Drenar su Sigilo',
        summary: 'Extraes la energía residual de sus cadenas para sobrecargar tu arsenal.',
        buffText: '+35 Maná máx. + mejora arma activa · +12 Cónclave',
        nerfText: '+1 Maldición · -12 Forja',
        glyph: '⚡',
        accentColor: '#a855f7',
        effect: { maxManaDelta: 35, upgradeActiveWeapon: true, curseDelta: 1, factionDeltas: { sigil_conclave: 12, iron_forge: -12 } },
      },
      {
        id: 'prisoner-leave',
        title: 'Recoger Suministros y Seguir',
        summary: 'Tomas las monedas caídas junto al pilar y suturas heridas leves.',
        buffText: '+16 AU y +1 Corazón restaurado',
        nerfText: 'Sin reliquia ni afinidad mayor',
        glyph: '◇',
        accentColor: '#94a3b8',
        effect: { goldDelta: 16, hpDelta: 1, factionDeltas: { abyss_scavengers: 4 } },
      },
    ],
  },
  {
    id: 'forgotten_forge',
    title: 'Yunque de Escoria Viva',
    eyebrow: 'EVENTO // FORJA',
    prompt:
      'Un yunque aún ardiente late con metal líquido bajo una chimenea derrumbada. Su boca exige precisión marcial o sacrificio para templar acero.',
    accentColor: '#c26c38',
    glyph: '⚒',
    choices: [
      {
        id: 'forge-master-hammer',
        title: 'Templado Maestro a Martillo',
        summary: 'Dominas el metal incandescente sin quemarte, elevando tu arma activa al límite.',
        buffText: '+1 Nivel de Forja + +12% cadencia + Evolución si aplica · +16 Forja',
        nerfText: '-8 Cónclave (herejía mecánica)',
        attributeCheck: { attr: 'strength', min: 4 },
        glyph: '⚒',
        accentColor: '#fb923c',
        effect: { upgradeActiveWeapon: true, evolveActiveWeapon: true, fireRatePct: 0.12, bonusXp: 30, factionDeltas: { iron_forge: 16, sigil_conclave: -8 } },
      },
      {
        id: 'forge-quench',
        title: 'Extraer Núcleo Rúnico',
        summary: 'Enfrías el crisol con reactivos para recuperar una reliquia Rara intacta.',
        buffText: 'Reliquia Rara garantizada · +10 Cónclave',
        nerfText: '-18 AU · -6 Forja',
        goldCost: 18,
        glyph: '❄',
        accentColor: '#38bdf8',
        effect: { grantRelicRarity: 'rare', factionDeltas: { sigil_conclave: 10, iron_forge: -6 } },
      },
      {
        id: 'forge-salvage',
        title: 'Saquear Lingotes',
        summary: 'Desmontas el yunque con calma para asegurar fondos inmediatos.',
        buffText: '+24 AU limpios · +8 Carroñeros',
        nerfText: '-6 Forja',
        glyph: '✧',
        accentColor: '#c9973e',
        effect: { goldDelta: 24, factionDeltas: { abyss_scavengers: 8, iron_forge: -6 } },
      },
    ],
  },
  {
    id: 'sigil_reliquary',
    title: 'Relicario del Cónclave',
    eyebrow: 'EVENTO // ARCANO',
    prompt:
      'Tres anillos de latón giran sobre un relicario sellado con cifrado octogonal. Un error disparará su defensa, pero descifrarlo abre el archivo arcano.',
    accentColor: '#a855f7',
    glyph: '❖',
    choices: [
      {
        id: 'reliquary-decrypt',
        title: 'Descifrar el Sigilo Octogonal',
        summary: 'Alineas los anillos con cálculo arcano perfecto y abres la cámara interior.',
        buffText: 'Reliquia Épica + +25 Maná máx. · +18 Cónclave',
        nerfText: '-8 Carroñeros',
        attributeCheck: { attr: 'intellect', min: 4 },
        glyph: '❖',
        accentColor: '#c084fc',
        effect: { grantRelicRarity: 'epic', maxManaDelta: 25, bonusXp: 35, factionDeltas: { sigil_conclave: 18, abyss_scavengers: -8 } },
      },
      {
        id: 'reliquary-channel',
        title: 'Drenar Condensador',
        summary: 'Absorbes la carga superficial sin abrir el sello principal.',
        buffText: '+20 Maná máx. + +1 Corazón · +8 Cónclave',
        nerfText: 'Sin reliquia',
        glyph: '◈',
        accentColor: '#38bdf8',
        effect: { maxManaDelta: 20, hpDelta: 1, factionDeltas: { sigil_conclave: 8 } },
      },
      {
        id: 'reliquary-smash',
        title: 'Reventar el Relicario',
        summary: 'Fracturas la carcasa por chatarra rúnica a riesgo de activar la alarma.',
        buffText: '+34 AU + Reliquia Rara · +10 Forja',
        nerfText: '+1 Maldición · -14 Cónclave',
        glyph: '✹',
        accentColor: '#d92638',
        effect: { goldDelta: 34, grantRelicRarity: 'rare', curseDelta: 1, factionDeltas: { iron_forge: 10, sigil_conclave: -14 } },
      },
    ],
  },
  {
    id: 'abyss_smuggler_cache',
    title: 'Alijo de Contrabandistas',
    eyebrow: 'EVENTO // TRAMPA',
    prompt:
      'Bajo una rejilla oxidada brilla un cofre de los Carroñeros rodeado de cables tensores. Un pulso firme puede desarmar el mecanismo sin detonarlo.',
    accentColor: '#38bdf8',
    glyph: '⚡',
    choices: [
      {
        id: 'cache-disarm',
        title: 'Desarmar Trampa con Precisión',
        summary: 'Cortas el disparador en décimas de segundo y aseguras el cargamento intacto.',
        buffText: '+36 AU + +10% cadencia + Reliquia Rara · +16 Carroñeros',
        nerfText: '-8 Forja',
        attributeCheck: { attr: 'dexterity', min: 4 },
        glyph: '⚡',
        accentColor: '#38bdf8',
        effect: { goldDelta: 36, fireRatePct: 0.1, grantRelicRarity: 'rare', bonusXp: 35, factionDeltas: { abyss_scavengers: 16, iron_forge: -8 } },
      },
      {
        id: 'cache-force',
        title: 'Forzar la Tapa a Distancia',
        summary: 'Activas la trampa con metralla: rescatas parte del botín a costa de heridas.',
        buffText: '+28 AU · +6 Carroñeros',
        nerfText: '-1 Corazón actual',
        minHp: 2,
        glyph: '✹',
        accentColor: '#f97316',
        effect: { hpDelta: -1, goldDelta: 28, factionDeltas: { abyss_scavengers: 6 } },
      },
      {
        id: 'cache-report',
        title: 'Requisar para la Forja',
        summary: 'Sellas el contrabando y extraes un módulo de munición limpia.',
        buffText: '+1 Nivel arma activa · +12 Forja',
        nerfText: '-12 Carroñeros',
        glyph: '⚒',
        accentColor: '#c26c38',
        effect: { upgradeActiveWeapon: true, factionDeltas: { iron_forge: 12, abyss_scavengers: -12 } },
      },
    ],
  },
  {
    id: 'iron_oath_monolith',
    title: 'Monolito del Juramento Férreo',
    eyebrow: 'EVENTO // JURAMENTO',
    prompt:
      'Una estela de acero al rojo exige apoyar la mano desnuda para jurar lealtad a la Forja. Quien resiste el ardor recibe temple inmortal.',
    accentColor: '#f97316',
    glyph: '⛨',
    choices: [
      {
        id: 'monolith-endure',
        title: 'Soportar el Hierro al Rojo',
        summary: 'Aguantas la marca candente sin flaquear y sellas el juramento de resistencia.',
        buffText: '+1 Corazón máximo + +1 HP + +20 AU · +18 Forja',
        nerfText: '-10 Cónclave',
        attributeCheck: { attr: 'vigor', min: 4 },
        glyph: '✚',
        accentColor: '#2ea893',
        effect: { maxHpDelta: 1, hpDelta: 1, goldDelta: 20, bonusXp: 35, factionDeltas: { iron_forge: 18, sigil_conclave: -10 } },
      },
      {
        id: 'monolith-tithe',
        title: 'Ofrendar Oro en la Base',
        summary: 'Depositas 20 AU de escoria para recibir una bendición de combate rápida.',
        buffText: '+10% cadencia + +1 HP · +10 Forja',
        nerfText: '-20 AU',
        goldCost: 20,
        glyph: '⚒',
        accentColor: '#c9973e',
        effect: { fireRatePct: 0.1, hpDelta: 1, factionDeltas: { iron_forge: 10 } },
      },
      {
        id: 'monolith-erode',
        title: 'Borrado Sigilista',
        summary: 'Sobrescribes las runas del monolito con un glifo del Cónclave.',
        buffText: 'Reliquia Rara + +20 Maná máx. · +14 Cónclave',
        nerfText: '-14 Forja',
        glyph: '❖',
        accentColor: '#a855f7',
        effect: { grantRelicRarity: 'rare', maxManaDelta: 20, factionDeltas: { sigil_conclave: 14, iron_forge: -14 } },
      },
    ],
  },
  {
    id: 'whispering_dice_shrine',
    title: 'Santuario del Dado Susurrante',
    eyebrow: 'EVENTO // AZAR',
    prompt:
      'Un cubo de hueso gira suspendido sobre humo dorado. Los Carroñeros dicen que solo los afortunados salen con reliquias intactas.',
    accentColor: '#eab308',
    glyph: '✦',
    choices: [
      {
        id: 'dice-rig-wager',
        title: 'Cargar el Dado del Destino',
        summary: 'Tu instinto manipula la caída del hueso para cobrar el premio mayor sin maldición.',
        buffText: 'Reliquia Épica + +35 AU · +18 Carroñeros',
        nerfText: '-10 Cónclave',
        attributeCheck: { attr: 'luck', min: 4 },
        glyph: '✦',
        accentColor: '#fde047',
        effect: { grantRelicRarity: 'epic', goldDelta: 35, bonusXp: 35, factionDeltas: { abyss_scavengers: 18, sigil_conclave: -10 } },
      },
      {
        id: 'dice-barter-common',
        title: 'Apostar Reliquia Común',
        summary: 'Arrojas una reliquia común al humo para liquidarla en oro y curación.',
        buffText: '+42 AU y +1 Corazón · +8 Carroñeros',
        nerfText: 'Consume 1 reliquia Común (si posees)',
        glyph: '✧',
        accentColor: '#2ea893',
        effect: { hpDelta: 1, sacrificeCommonForGold: 42, factionDeltas: { abyss_scavengers: 8 } },
      },
      {
        id: 'dice-dark-roll',
        title: 'Tirada Maldita',
        summary: 'Aceptas la apuesta oscura del abismo por poder inmediato.',
        buffText: 'Reliquia Maldita + +24 AU · +12 Carroñeros',
        nerfText: '+1 Maldición · -10 Forja',
        glyph: '☠',
        accentColor: '#d92638',
        effect: { grantRelicRarity: 'cursed', goldDelta: 24, curseDelta: 1, factionDeltas: { abyss_scavengers: 12, iron_forge: -10 } },
      },
    ],
  },
];

export const NARRATIVE_EVENT_MAP: Readonly<Record<NarrativeEventId, NarrativeEventDef>> = {
  blood_altar: NARRATIVE_EVENTS[0],
  cursed_merchant: NARRATIVE_EVENTS[1],
  chained_prisoner: NARRATIVE_EVENTS[2],
  forgotten_forge: NARRATIVE_EVENTS[3],
  sigil_reliquary: NARRATIVE_EVENTS[4],
  abyss_smuggler_cache: NARRATIVE_EVENTS[5],
  iron_oath_monolith: NARRATIVE_EVENTS[6],
  whispering_dice_shrine: NARRATIVE_EVENTS[7],
};
