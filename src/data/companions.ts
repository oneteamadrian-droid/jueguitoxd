/**
 * Who walks with you after Act 1: Nadir, Hermano Anhel and Goran Leal. Each one does something nobody else does and costs
 * something you would rather keep. Pure static data: the rules run in `systems/companions.ts`.
 */
import type { StoryFactId } from '../core/types';

export const COMPANION_IDS = ['nadir', 'anhel', 'goran_leal'] as const;
export type CompanionId = (typeof COMPANION_IDS)[number];

export const isCompanionId = (v: unknown): v is CompanionId => (COMPANION_IDS as readonly unknown[]).includes(v);

export interface CompanionDef {
  readonly id: CompanionId;
  /** Who it is for `storyLinePlayer.ts`. */
  readonly speaker: string;
  readonly name: string;
  readonly callsign: string;
  readonly joinedFact: StoryFactId;
  /** Acts whose map this one walks. Act 5 belongs to its endings. */
  readonly regions: readonly string[];
  readonly radius: number;
  readonly followPx: number;
}

const ACT2 = 'crucible_region_1';
const ACT3 = 'voltaic_sanctum_2';
export const COMPANION_CHOICE_REGION = 'cenizasAct4';

export const COMPANIONS: Readonly<Record<CompanionId, CompanionDef>> = {
  nadir: {
    id: 'nadir', speaker: 'nadir', name: 'Nadir', callsign: 'NADIR', joinedFact: 'act2.nadir.joined',
    regions: [ACT2, ACT3, COMPANION_CHOICE_REGION], radius: 14, followPx: 62,
  },
  anhel: {
    id: 'anhel', speaker: 'anhel', name: 'Hermano Anhel', callsign: 'ANHEL', joinedFact: 'act3.anhel.joined',
    regions: [ACT3, COMPANION_CHOICE_REGION], radius: 14, followPx: 58,
  },
  goran_leal: {
    id: 'goran_leal', speaker: 'leal', name: 'Goran Leal', callsign: 'LEAL', joinedFact: 'act4.leal.spared',
    regions: [COMPANION_CHOICE_REGION], radius: 14, followPx: 54,
  },
};

export const COMPANION_RULES = {
  /** In the same room. In Act 4 the third one waits in the refuges. */
  maxInField: 2,
  /** Seconds between two looks at the way to walk. */
  pathEverySec: 0.25,
  walkSpeedPx: 340,
  /** With no way to you for this long, they are beside you again. */
  lostSec: 1.5,
  tracerSec: 0.09,
  /** Somebody this close to touching them, or a mark on the floor, makes them step aside. */
  handsPx: 44,
  stepAsidePx: 110,
  sightMarginPx: 5,
  /** With less than this share of its life a boss is left to whoever came for it. */
  bossShareLeft: 0.25,
} as const;

/** Nadir: «Fallo una de cada nueve. Llevo ocho.» She shoots with your rounds. */
export const NADIR_RULES = {
  shotEverySec: 1.9,
  shotRangePx: 640,
  shotDamage: 20,
  missEvery: 9,
  /** Rounds of your reserve each shot takes, by calibre. She does not carry explosives. */
  reserveCost: { light: 3, heavy: 1 } as const,
  /** What she takes from somebody who carries no rounds at all. */
  manaCost: 6,
  /** Her place: near whoever she covers, or across the room when you finished Lía. */
  nearReachPx: 300,
  farFromPx: 400,
  foeGapPx: 170,
  /** What she would rather walk than stand with nothing at her side, or under the rain. */
  bareCostPx: 260,
  wetCostPx: 420,
  /** And how much farther she goes for each one she would see from there. */
  sightWorthPx: 90,
  /** With nobody in sight for this long the place is no good. */
  blindSec: 1.5,
  lookAgainSec: 0.5,
} as const;

/** Anhel does not shoot. He stands behind you with the lantern up, and the Noise goes to the light. */
export const ANHEL_RULES = {
  lanternPx: 330,
  /** How far the beating of a body is seen from him. */
  beatReachPx: 620,
  /** An enemy of the Noise prefers him up to this many times the distance to you. */
  lureRatio: 1.5,
  lurePx: 560,
} as const;

/** Leal shoots little and badly: «Con la mano mala». He shares his filter (`data/corrosiveRain.ts`) and charges for it. */
export const LEAL_RULES = {
  shotEverySec: 3.4,
  shotRangePx: 420,
  shotDamage: 16,
  hitsOneOf: 3,
  tollMedkits: 1,
} as const;

/** Names Anhel has in his list, for the bodies nobody else can name. The two hundred and twelfth is not there. */
export const ANHEL_LIST: readonly string[] = [
  'Irune Sáez', 'Oto Lamas', 'Bruna Téllez', 'Ismael Cod', 'Petra Vidal', 'Lázaro Mena', 'Nuria Olier', 'Tomás Brea',
  'Celia Arnau', 'Hugo Sastre', 'Dalia Ferro', 'Andrés Pino', 'Rosa Quint', 'Mateo Luna', 'Ilda Ramos', 'Simón Cruz',
];

export type CompanionCue = 'wounded' | 'retired' | 'return';

interface CompanionVoice extends Readonly<Record<CompanionCue, string>> {
  readonly [line: string]: string;
}

/** Everything they say with you. Each of these is heard once in an outing, except the three of their wounds. */
export const COMPANION_LINES: Readonly<Record<CompanionId, CompanionVoice>> = {
  nadir: {
    wounded: 'Me han dado. Estadísticamente, ya tocaba.',
    retired: 'Me voy andando. Andando, que conste.',
    return: 'Cosida. Sigo fallando una de cada nueve.',
    eight: 'Fallo una de cada nueve. Llevo ocho.',
    dry: 'Te queda el último cargador. Ese no lo toco.',
    spent: 'Te falta el aire. Ese tiro no te lo pido.',
    near: 'Desde aquí te veo la nuca. Es una nuca con futuro.',
    far: 'Yo me pongo allí.',
    descent: 'Yo me quedo en la trampilla. Alguien tiene que no moverse de aquí.',
  },
  anhel: {
    wounded: 'Perdón. Se me ha caído la luz un momento.',
    retired: 'Sigan ustedes. Yo voy despacio, estoy acostumbrado.',
    return: 'Buenas noches. O días. Ya puedo con el farol.',
    named: 'He dicho su nombre bien. Creo que lo he dicho bien.',
    beat: 'Ese todavía late. Mírele la cara antes.',
    unlit: 'Podemos recordar sin verlos.',
    rain: 'Los de ala ancha quitan la lluvia. Yo prefiero oírla.',
  },
  goran_leal: {
    wounded: 'La pierna también la tengo mala. Ahora.',
    retired: 'Ya deserté de tres ejércitos. Este me lo perdona.',
    return: 'He vuelto. No se lo cuentes a nadie.',
    filter: 'Cerca de mí respiras la mitad. Lejos, es cosa tuya.',
    toll: 'Un botiquín por refugio. Lo llamo peaje porque suena a carretera.',
    unpaid: 'Sin botiquín no salgo. Te espero en el próximo.',
    hired: 'Trato hecho. Camina pegado a mí.',
  },
};

/** What the marks of a refuge say. */
export const COMPANION_MARKS = {
  swap: (comes: string, stays: string): string => `Que venga ${comes} y espere ${stays}`,
  join: (comes: string): string => `Que venga ${comes}`,
  toll: ' · un botiquín',
  noMedkit: 'no te queda botiquín',
} as const;
