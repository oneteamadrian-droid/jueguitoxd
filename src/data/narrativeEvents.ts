/**
 * Grimdark narrative sanctuary/encounter events with 2-3 moral/tactical decisions
 * and deterministic mechanical consequences.
 * Pure static data (zero DOM or simulation side effects).
 */

export type NarrativeEventId =
  | 'blood_altar'
  | 'cursed_merchant'
  | 'chained_prisoner'
  | 'forgotten_forge';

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
  readonly triggerAmbush?: boolean;
}

export interface NarrativeChoiceDef {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly buffText: string;
  readonly nerfText: string;
  readonly goldCost?: number;
  readonly minHp?: number;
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
    prompt: 'Una losa de basalto pulsa con runas coaguladas. Exige un tributo para despertar una reliquia sellada.',
    accentColor: '#d92638',
    glyph: '🩸',
    choices: [
      {
        id: 'blood-altar-tithe',
        title: 'Entregar Sangre Vital',
        summary: 'Cedes 1 Corazón máximo para arrancar una reliquia Épica y 32 AU del cáliz.',
        buffText: 'Reliquia Épica garantizada + 32 AU',
        nerfText: '-1 Corazón máximo (mín. 2)',
        minHp: 2,
        glyph: '◈',
        accentColor: '#c084fc',
        effect: { maxHpDelta: -1, goldDelta: 32, grantRelicRarity: 'epic' },
      },
      {
        id: 'blood-altar-cut',
        title: 'Corte Superficial',
        summary: 'Derramas 1 Corazón actual para recargar tu espíritu y recibir una reliquia Rara.',
        buffText: 'Reliquia Rara + +20 Maná máximo',
        nerfText: '-1 Corazón actual',
        minHp: 2,
        glyph: '🩸',
        accentColor: '#38bdf8',
        effect: { hpDelta: -1, maxManaDelta: 20, grantRelicRarity: 'rare' },
      },
      {
        id: 'blood-altar-desecrate',
        title: 'Profanar el Altar',
        summary: 'Rompes las ofrendas de oro y absorbes la ira del templo.',
        buffText: '+28 AU al instante',
        nerfText: '+1 Maldición (enemigos más veloces)',
        glyph: '✹',
        accentColor: '#c9973e',
        effect: { goldDelta: 28, curseDelta: 1 },
      },
    ],
  },
  {
    id: 'cursed_merchant',
    title: 'Mercader Maldito',
    eyebrow: 'EVENTO // CONTRABANDO',
    prompt: 'Un buhonero vendado despliega reliquias robadas de la Catedral sobre un sudario negro.',
    accentColor: '#c9973e',
    glyph: '⚖',
    choices: [
      {
        id: 'merchant-bargain',
        title: 'Comprar Reliquia Sellada',
        summary: 'Pagas 28 AU por una reliquia Épica marcada con estigma.',
        buffText: 'Reliquia Épica por precio reducido',
        nerfText: '-28 AU · +1 Maldición',
        goldCost: 28,
        glyph: '✦',
        accentColor: '#c084fc',
        effect: { grantRelicRarity: 'epic', curseDelta: 1 },
      },
      {
        id: 'merchant-barter',
        title: 'Vender Reliquia Común',
        summary: 'Entregas 1 reliquia común a cambio de oro líquido y sutura rápida.',
        buffText: '+42 AU y +1 Corazón restaurado',
        nerfText: 'Consume 1 reliquia Común (si posees)',
        glyph: '✧',
        accentColor: '#2ea893',
        effect: { hpDelta: 1, sacrificeCommonForGold: 42 },
      },
      {
        id: 'merchant-rob',
        title: 'Asaltar el Carromato',
        summary: 'Arrancas una reliquia Maldita de sus manos; la guardia espectral despierta.',
        buffText: 'Reliquia Maldita gratis + 22 AU',
        nerfText: 'Invoca una emboscada hostil en la sala',
        glyph: '⚔',
        accentColor: '#d92638',
        effect: { grantRelicRarity: 'cursed', goldDelta: 22, triggerAmbush: true },
      },
    ],
  },
  {
    id: 'chained_prisoner',
    title: 'Prisionero Encadenado',
    eyebrow: 'EVENTO // CRIPTA',
    prompt: 'Un centinela caído yace encadenado a un pilar rúnico. Susurra secretos de forja y poder.',
    accentColor: '#2ea893',
    glyph: '⛓',
    choices: [
      {
        id: 'prisoner-free',
        title: 'Romper las Cadenas',
        summary: 'Gastas 22 AU en explosivos de brecha para liberarlo; te entrega su reliquia.',
        buffText: 'Reliquia Rara garantizada + curación +1 HP',
        nerfText: '-22 AU',
        goldCost: 22,
        glyph: '◎',
        accentColor: '#2ea893',
        effect: { grantRelicRarity: 'rare', hpDelta: 1 },
      },
      {
        id: 'prisoner-siphon',
        title: 'Drenar su Sigilo',
        summary: 'Extraes la energía residual de sus cadenas para sobrecargar tu arsenal.',
        buffText: '+35 Maná máx. y mejora +1 nivel tu arma activa',
        nerfText: '+1 Maldición',
        glyph: '⚡',
        accentColor: '#a855f7',
        effect: { maxManaDelta: 35, upgradeActiveWeapon: true, curseDelta: 1 },
      },
      {
        id: 'prisoner-leave',
        title: 'Dejarlo en Silencio',
        summary: 'Recoges las monedas caídas junto al pilar y sigues tu camino.',
        buffText: '+16 AU y +1 Corazón restaurado',
        nerfText: 'Sin reliquia adicional',
        glyph: '◇',
        accentColor: '#94a3b8',
        effect: { goldDelta: 16, hpDelta: 1 },
      },
    ],
  },
  {
    id: 'forgotten_forge',
    title: 'Yunque de Escoria Viva',
    eyebrow: 'EVENTO // FORJA',
    prompt: 'Un yunque aún ardiente late con metal líquido. Puedes templar tu arma o extraer una reliquia.',
    accentColor: '#c26c38',
    glyph: '⚒',
    choices: [
      {
        id: 'forge-temper',
        title: 'Templado de Sangre',
        summary: 'Sufres quemaduras (-1 HP) para elevar tu arma activa y ganar cadencia.',
        buffText: '+1 Nivel de Forja arma activa y +12% cadencia',
        nerfText: '-1 Corazón actual',
        minHp: 2,
        glyph: '⚒',
        accentColor: '#fb923c',
        effect: { hpDelta: -1, upgradeActiveWeapon: true, fireRatePct: 0.12 },
      },
      {
        id: 'forge-quench',
        title: 'Extraer Núcleo Rúnico',
        summary: 'Enfrías el crisol y recuperas una reliquia Rara intacta.',
        buffText: 'Reliquia Rara garantizada',
        nerfText: '-18 AU en reactivos',
        goldCost: 18,
        glyph: '❄',
        accentColor: '#38bdf8',
        effect: { grantRelicRarity: 'rare' },
      },
      {
        id: 'forge-salvage',
        title: 'Saquear Lingotes',
        summary: 'Desmontas el yunque con calma para asegurar fondos.',
        buffText: '+24 AU limpios',
        nerfText: 'Sin mejora directa',
        glyph: '✧',
        accentColor: '#c9973e',
        effect: { goldDelta: 24 },
      },
    ],
  },
];

export const NARRATIVE_EVENT_MAP: Readonly<Record<NarrativeEventId, NarrativeEventDef>> = {
  blood_altar: NARRATIVE_EVENTS[0],
  cursed_merchant: NARRATIVE_EVENTS[1],
  chained_prisoner: NARRATIVE_EVENTS[2],
  forgotten_forge: NARRATIVE_EVENTS[3],
};
