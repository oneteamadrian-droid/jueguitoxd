/**
 * Act 1 recorded rooms ("La noche del Bastión"): the woman at the door (Lía), Brun's call for help,
 * the battery switches behind the third exit of the gate, and Ilsa's letter.
 * Closed texts from order 6; every number lives here. Pure static data (zero DOM, zero simulation imports).
 */
import type { SquadAllyId } from './squadAllies';

export type Act1PropKind = 'lia_door' | 'battery_switch' | 'ilsa_letter' | 'storeroom';

export const ACT1_ROOM_RULES = {
  /** Lía's door shows up in the 2nd or 3rd combat room of Stage 1-1, picked by the seed. */
  liaRoomChoices: [2, 3] as const,
  liaVoiceIntervalSec: 4,
  liaVoiceRepeats: 3,
  /** Standing next to a prop with no enemy alive (Lía aside) for this long uses it. */
  doorOpenSec: 1.0,
  batterySwitchSec: 1.5,
  storeroomSec: 1.2,
  propReachPx: 46,
  /** Battery switches: one in combat rooms 1-3 of Stage 1-1, one in rooms 1-2 of Stage 1-2. */
  batteryStage1Rooms: 3,
  batteryStage2Rooms: 2,
  switchesNeeded: 2,
  /** After the batteries go dark, every combat room until the end of Stage 1-3 brings one more elite. */
  batteriesExtraElites: 1,
  batteriesExtraUntilStage: 3,
  /** The storeroom ambush wakes when anyone comes this close. */
  lureTriggerPx: 90,
  lureExtraEnemies: 2,
  /** Seconds the letter text stays on screen. */
  letterReadSec: 7,
} as const;

export const ACT1_TEXTS = {
  liaVoice: 'Ábreme. Ya vienen. Ábreme.',
  liaSpeakerLabel: 'LÍA',
  /** Shown over Lía when someone tries to recognize her without her plate. */
  liaRefuses: 'No te conozco.',
  /** Shown over Ilsa's echo when someone tries to recognize her without having read her letter. */
  ilsaRefuses: 'No es eso.',
  ilsaLetter: [
    'Mila: aquí la sopa sabe a lata y tengo frío en los pies.',
    'Extraño el pan de maíz que se te quema.',
    'Cuando cierren la puerta vuelvo. Guárdame la silla de la ventana.',
  ] as const,
  gateCloseCost: (ally: string) => `La evacuación se salva. ${ally} queda fuera.`,
  gateHoldCost: (ally: string) => `${ally} sigue contigo. Se pierden civiles.`,
  gateBatteriesLabel: 'Apagar las baterías',
  gateBatteriesCost: (ally: string) => `${ally} y la evacuación se salvan. Pelearás sin la cobertura de las baterías.`,
  batteryCut: 'BATERÍA CORTADA',
  storeroom: 'ALMACÉN',
} as const;

/** True when the ally's echo may rest: Ilsa only once her letter was read. Teo always may. */
export function allyEchoNeedsFact(allyId: SquadAllyId): 'act1.ilsa.letter.read' | null {
  return allyId === 'ilsa' ? 'act1.ilsa.letter.read' : null;
}
