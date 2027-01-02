/**
 * The two minutes of Act 4 in which somebody who walks with you can be lost (`docs/archive/ENTREGA_ECOS.md`): Nadir on the
 * tower of the Deposito and Anhel in the place of the sergeant. Words and numbers; the rules run in
 * `systems/towerBreak.ts` and `systems/anhelStand.ts`. Nobody is lost anywhere else.
 */

/** Asking for somebody's life is not done in passing, and [E] is also what you fight with. */
export const ASK_FOR_A_LIFE_SEC = 3;

/** Her tower: the fourth assault hits one of its legs while she is up. */
export const TOWER_BREAK = {
  /** Kael sends everybody: from this assault on, whoever is up there is on a tower that burns. */
  fromAssault: 4,
  /** After his order, and after what she has to say about it. */
  afterSec: 5,
  standsSec: 25,
  /** Enemies at its foot bring it down sooner, each of them by this share, three at most. */
  footPx: 150,
  footShare: 0.3,
  footMax: 3,
  /** Seconds at the foot before she believes that somebody relieves her: what you did to Lía, and to the nine. */
  reliefSec: { rested: 3, unknown: 5, finished: 8 },
  watchReliefSec: -1,
  /** Once she has come down, or once nobody is left, it still takes this long to fall. */
  lastSec: 2.6,
  fallPx: 118,
  fallDamage: 1,
  fallNoiseDamage: 90,
  /** Asked to hold on she fires twice as fast, misses nothing and spends her own rounds. */
  askedCadence: 0.5,
} as const;

export const TOWER_LINES = {
  /** They had taken her behind the line with a bandage on. */
  everybody: 'Todos, ha dicho. Yo también sé contar.',
  hit: 'Le han dado a una pata de la torre. Cruje, y Nadir no mira abajo.',
  kael: 'Nadir, baje de ahí. Es una orden.',
  stays: 'Si bajo, que sea porque me relevan.',
  relieve: 'Relevarla',
  doubts: 'Relevarla: va a tardar en creerte',
  knows: 'Relevarla: sabe lo que hiciste con Lía',
  ask: 'Pedirle que aguante ahí arriba',
  relieved: 'Relevada. Apúntalo, que nadie se lo va a creer.',
  kaelRelieves: 'Nadir. Ya está. Queda relevada.',
  asked: 'Vale. Esta vez no bajo.',
  nobodyBelow: 'La torre se dobla por la pata que le faltaba.',
  last: 'Nueve de nueve. Mala señal.',
  falls: 'Cae con la torre. El último disparo sale cuando ya no hay suelo.',
  after: 'Nadie dice nada por la radio. Kael deja el canal abierto.',
  ruin: 'De la torre quedan dos patas y la escalera.',
} as const;

/** His list: eight names with the lantern up, in the hole of the sergeant. */
export const ANHEL_STAND = {
  calmSec: 1.2,
  walkMaxSec: 5,
  /** A soldier whose memory you found he says at once. The others he has to look for. */
  knownSec: 3.8,
  unknownSec: 6.2,
  /** The dead of the crater get up in groups, far from you and never more than these at once. */
  groupEverySec: 7,
  group: 3,
  maxAlive: 6,
  riseFromPx: 300,
  riseToPx: 520,
  playerGapPx: 210,
  /** They go to the light from anywhere in the room, before they go to you. */
  lureRatio: 1.9,
  /** He puts the lantern out only for somebody who has let this many rest. */
  trustRested: 3,
  /** They walk into the light, and then there is no light. */
  farewellSec: 3.4,
  gift: 1,
} as const;

export const ANHEL_LINES = {
  starts: 'Sigan ustedes. Alguien tiene que decirlos.',
  place: 'Anhel se pone en el hueco del sargento y levanta el farol. En el cráter, la tierra se mueve.',
  /** His own count: it is the only measure of how much is left. */
  number: ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho'],
  known: (number: string, name: string, memory: string): string => `${number}, ${name}. ${memory}`,
  unknown: (number: string, name: string): string => `${number}... ${name}. Creo que lo he dicho bien.`,
  done: 'Ocho. El doscientos doce lo dejo en blanco. Que se note que falta alguien.',
  dim: 'Que apague el farol',
  dimLocked: (left: number): string => (left === 1 ? 'no te cree: falta uno que descanse' : `no te cree: faltan ${left} que descansen`),
  dimmed: 'Sin luz, entonces. A ver si me acuerdo.',
  leave: 'Que se quede con ellos',
  left: 'Lleve usted el botiquín. Aquí ya no hace falta. Yo los entretengo.',
  last: 'Doscientos doce, Anhel. Así no queda hueco.',
  out: 'El farol se apaga. En el cráter no se mueve nadie.',
  gone: 'Detrás de ti la luz aguanta un poco más. Después no.',
  ruin: 'Un farol apagado, de pie, en el sitio del sargento.',
} as const;

/** Things that go with the outing: region marks. */
export const LANTERN_OUT_MARK = 'anhel:sin_luz';
export const DEAD_AT_REST_MARK = 'deposito:sin_muertos';
