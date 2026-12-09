import type { UpgradeOption, WeaponId } from '../core/types';
import { ECONOMY_BALANCE } from './balance';
import { WEAPON_LIST } from './weapons';

/**
 * Reliquias Generales de Etapa:
 * NINGUNA está atada a un arma específica — todas funcionan con cualquier combinación
 * de las 2 armas que lleve el jugador y alteran mecánicas reales de combate.
 */
export const STAGE_PERK_POOL: readonly UpgradeOption[] = [
  {
    id: 'ricochet-prism',
    title: 'Rebote Balístico',
    tag: 'Balística',
    summary: 'Todos tus proyectiles rebotan en muros y pilares (+2 rebotes) ganando +25% daño por cada rebote.',
    reactionHint: 'Se combina con Prisma Divisor y cualquier arma equipada',
    effect: { kind: 'stage_perk', targetId: 'ricochet-prism' },
  },
  {
    id: 'splitter-core',
    title: 'Prisma Divisor',
    tag: 'Sinergia',
    summary: 'Al impactar a un enemigo, tus proyectiles se dividen en 2 esquirlas angulares perforantes.',
    reactionHint: 'Las esquirlas heredan estados de Hielo, Veneno y Rayo',
    effect: { kind: 'stage_perk', targetId: 'splitter-core' },
  },
  {
    id: 'cryo-chamber',
    title: 'Munición Criogénica',
    tag: 'Elemental',
    summary: 'Todos tus ataques congelan enemigos (ralentización extrema). Recibes +20 Maná máximo.',
    reactionHint: 'Reacción: Hielo + Rayo = CHOQUE TÉRMICO expansivo',
    effect: { kind: 'stage_perk', targetId: 'cryo-chamber' },
  },
  {
    id: 'venom-glands',
    title: 'Veneno Corrosivo',
    tag: 'Elemental',
    summary: 'Tus impactos infectan con toxina corrosiva que derrite vida y escudos con el tiempo.',
    reactionHint: 'Reacción: Veneno + Rayo = EXPLOSIÓN ÁCIDA en área',
    effect: { kind: 'stage_perk', targetId: 'venom-glands' },
  },
  {
    id: 'voltaic-coil',
    title: 'Bobina Voltaica',
    tag: 'Elemental',
    summary: 'Tus ataques descargan arcos eléctricos hacia enemigos cercanos y detonan reacciones elementales.',
    reactionHint: 'Detona enemigos Congelados o Envenenados con cualquier arma',
    effect: { kind: 'stage_perk', targetId: 'voltaic-coil' },
  },
  {
    id: 'phantom-slash',
    title: 'Filo Espectral',
    tag: 'Espada',
    summary: 'Tu corte cuerpo a cuerpo proyecta una onda perforante que recupera Maná al golpear.',
    reactionHint: 'Aumenta +20px el alcance seguro del corte (siempre disponible)',
    effect: { kind: 'stage_perk', targetId: 'phantom-slash' },
  },
  {
    id: 'volatile-kills',
    title: 'Carga Volátil',
    tag: 'Sinergia',
    summary: 'Los enemigos eliminados explotan en metralla letal que daña a sus aliados y detona barriles.',
    reactionHint: 'Funciona con cualquier arma o baja cuerpo a cuerpo',
    effect: { kind: 'stage_perk', targetId: 'volatile-kills' },
  },
  {
    id: 'blood-siphon',
    title: 'Sifón Carmesí',
    tag: 'Sangre',
    summary: 'Cada 5 bajas restaura 1 Corazón y reduce el enfriamiento de tu Dash y Pulso de Ruptura.',
    reactionHint: 'Sustento agresivo universal para runs con Maldiciones',
    effect: { kind: 'stage_perk', targetId: 'blood-siphon' },
  },
];

export const UPGRADE_POOL = STAGE_PERK_POOL;

/**
 * Pactos de Sacrificio (Altar Oscuro): generales, aplican a toda la build.
 */
export const CURSED_PACT_POOL: readonly UpgradeOption[] = [
  {
    id: 'pact-glass-cannon',
    title: 'Pacto de la Guadaña',
    tag: 'Pacto Oscuro',
    isCursed: true,
    curseCost: 1,
    summary: 'Sacrificas sangre máxima para desatar daño letal y proyectiles perforantes en todo tu arsenal.',
    buffText: '+45% daño general, +1 perforación y +1 Rebote',
    nerfText: '-1 Corazón máximo (mín. 2) · +1 Maldición',
    effect: { kind: 'cursed_pact', targetId: 'pact-glass-cannon' },
  },
  {
    id: 'pact-storm-protocol',
    title: 'Pacto del Relámpago Negro',
    tag: 'Pacto Oscuro',
    isCursed: true,
    curseCost: 1,
    summary: 'Imbuye todos tus ataques con cadena eléctrica y división inmediata.',
    buffText: 'Activa Bobina Voltaica + Prisma Divisor + 40 Maná',
    nerfText: 'Armas cuestan +28% Maná · +1 Maldición',
    effect: { kind: 'cursed_pact', targetId: 'pact-storm-protocol' },
  },
  {
    id: 'pact-frenzy',
    title: 'Pacto del Frenesí Carmesí',
    tag: 'Pacto Oscuro',
    isCursed: true,
    curseCost: 1,
    summary: 'Cadencia acelerada universal y recarga veloz de tu Pulso de Ruptura.',
    buffText: '+30% cadencia general, Filo Espectral y -35% CD Pulso',
    nerfText: 'Los enemigos se mueven +16% más rápido · +1 Maldición',
    effect: { kind: 'cursed_pact', targetId: 'pact-frenzy' },
  },
  {
    id: 'pact-colossus',
    title: 'Pacto del Juggernaut',
    tag: 'Pacto Oscuro',
    isCursed: true,
    curseCost: 1,
    summary: 'Carcasa blindada y explosiones en baja a cambio de velocidad de desplazamiento.',
    buffText: '+3 Corazones máximos, curación total y Carga Volátil',
    nerfText: '-14% velocidad de movimiento · +1 Maldición',
    effect: { kind: 'cursed_pact', targetId: 'pact-colossus' },
  },
];

export interface BlacksmithWeaponOfferSpec {
  idPrefix: string;
  titleSuffix: string;
  summary: string;
  costOffset: number;
}

export const BLACKSMITH_FORGE_PRICING = {
  baseCost: ECONOMY_BALANCE.blacksmithBaseCost,
  costPerLevel: ECONOMY_BALANCE.blacksmithLevelStep,
  overclockBaseCost: ECONOMY_BALANCE.blacksmithOverclockBase,
  maxOffers: 3,
} as const;

const BASE_BLACKSMITH_OFFERS: Partial<Record<WeaponId, BlacksmithWeaponOfferSpec>> = {
  flick: {
    idPrefix: 'forge-flick-cadence',
    titleSuffix: 'Cañón Acelerado',
    summary: 'Aumenta +22% la cadencia y +220 vel. de proyectil exclusivamente para Pulso Táctico.',
    costOffset: 0,
  },
  shotgun: {
    idPrefix: 'forge-shotgun-choke',
    titleSuffix: 'Boca Estriada',
    summary: 'Añade +2 perdigones por disparo y +25% daño exclusivamente a la Escopeta de Metralla.',
    costOffset: 0,
  },
  sniper: {
    idPrefix: 'forge-sniper-rail',
    titleSuffix: 'Bobina Rompe-Escudos',
    summary: '+30% daño de Rifle Riel, -18% recarga y daño x2 contra escudos de energía.',
    costOffset: 0,
  },
  plasma: {
    idPrefix: 'forge-plasma-tesla',
    titleSuffix: 'Bifurcación Tesla',
    summary: '+2 saltos de rayo adicionales y +28% daño exclusivamente para el Arco Voltaico.',
    costOffset: 0,
  },
  rocket: {
    idPrefix: 'forge-rocket-warhead',
    titleSuffix: 'Ojiva Blindada',
    summary: '+30% daño explosivo, +28px radio y elimina el daño propio del Lanzacohetes.',
    costOffset: 0,
  },
  stinger: {
    idPrefix: 'forge-stinger-compound',
    titleSuffix: 'Aguijones Compuestos',
    summary: 'Reduce las cargas para detonar a 4 aguijones y +26% daño explosivo de supercombinación.',
    costOffset: 0,
  },
};

export const BLACKSMITH_WEAPON_OFFERS: Record<WeaponId, BlacksmithWeaponOfferSpec> = WEAPON_LIST.reduce(
  (acc, w) => {
    acc[w.id] = BASE_BLACKSMITH_OFFERS[w.id] ?? {
      idPrefix: `forge-${w.id}-attachment`,
      titleSuffix: w.forgeAttachment,
      summary: `Mejora dedicada para ${w.label} (+24%×rareza de daño y ajuste táctico).`,
      costOffset: 0,
    };
    return acc;
  },
  {} as Record<WeaponId, BlacksmithWeaponOfferSpec>,
);

export const BLACKSMITH_SOLO_FLICK_OFFER: BlacksmithWeaponOfferSpec = {
  idPrefix: 'forge-flick-core',
  titleSuffix: 'Núcleo Sobrecalentado',
  summary: '+32% daño de Pulso Táctico y +5 Maná extra recuperado en cada acierto.',
  costOffset: 8,
};

const BASE_OVERCLOCK_MIN_CD: Partial<Record<WeaponId, number>> = {
  flick: 0.09,
  shotgun: 0.28,
  sniper: 0.35,
  plasma: 0.18,
  rocket: 0.42,
  stinger: 0.09,
};

export const BLACKSMITH_OVERCLOCK_MIN_COOLDOWN: Record<WeaponId, number> = WEAPON_LIST.reduce(
  (acc, w) => {
    acc[w.id] = BASE_OVERCLOCK_MIN_CD[w.id] ?? Math.max(0.06, +(w.cooldown * 0.55).toFixed(3));
    return acc;
  },
  {} as Record<WeaponId, number>,
);

export interface HealerServiceSpec {
  id: string;
  title: string;
  tag: 'Curación';
  serviceKey: NonNullable<UpgradeOption['serviceKey']>;
  goldCost: number;
  summary: string;
}

export const BLACKSMITH_SEALED_RELIC_SPEC = {
  id: 'blacksmith-sealed-relic',
  title: 'Reliquia Sellada (Rara / Épica)',
  tag: 'Reliquia' as const,
  serviceKey: 'sealed_relic' as const,
  glyph: '◈',
  accentColor: '#c9973e',
  summary: 'Rompe el sello de un cofre de contrabando para abrir de inmediato un draft garantizado de 3 Reliquias Raras o Épicas.',
} as const;

export const HEALER_SERVICES_CATALOG = {
  mend: {
    id: 'healer-mend',
    title: 'Sutura de Campo',
    tag: 'Curación',
    serviceKey: 'heal_hp',
    goldCost: ECONOMY_BALANCE.healerBaseCosts.mend,
    summary: 'Restaura +2 Corazones de vida y +45 Maná al instante.',
  },
  vitality: {
    id: 'healer-vitality',
    title: 'Elixir de Sangre Pura',
    tag: 'Curación',
    serviceKey: 'max_hp',
    goldCost: ECONOMY_BALANCE.healerBaseCosts.vitality,
    summary: 'Aumenta +1 Corazón Máximo de forma permanente y cura +2 Corazones.',
  },
  purify: {
    id: 'healer-purify',
    title: 'Purga de Maldición',
    tag: 'Curación',
    serviceKey: 'purify_curse',
    goldCost: ECONOMY_BALANCE.healerBaseCosts.purify,
    summary: 'Purifica 1 Maldición activa, restaura Vida Máxima comprometida (hasta la base) y cura +2 Corazones.',
  },
  manaTonic: {
    id: 'healer-mana-tonic',
    title: 'Destilado de Éter',
    tag: 'Curación',
    serviceKey: 'mana_tonic',
    goldCost: ECONOMY_BALANCE.healerBaseCosts.manaTonic,
    summary: 'Rellena tu Maná al 100%, otorga +20 Maná Máximo y +1.5 regeneración de Maná.',
  },
} as const satisfies Record<string, HealerServiceSpec>;
