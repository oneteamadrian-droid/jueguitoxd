/**
 * Echo Names: the echoes that are still someone. Six Resonante names live on lost plates; the ones of
 * your own people are always known because you left them behind. Each recognition line is the true memory that lets one rest.
 * Pure static data (zero DOM, zero simulation imports).
 */
import { SQUAD_ALLY_MAP, type FallenAllyId } from './squadAllies';

export const RESONANTE_NAME_IDS = [
  'rosa_uran',
  'tomas_beltran',
  'nuria_paz',
  'elias_moncada',
  'sami_orta',
  'vera_lund',
] as const;
export type ResonanteNameId = (typeof RESONANTE_NAME_IDS)[number];
/** Act 1 room names: they live behind a door or a decision, never on a Resonante. */
export const ACT1_ROOM_NAME_IDS = ['lia_estevez'] as const;
export type Act1RoomNameId = (typeof ACT1_ROOM_NAME_IDS)[number];
export type EchoNameId = ResonanteNameId | FallenAllyId | Act1RoomNameId;

export interface EchoNameDef {
  readonly id: EchoNameId;
  readonly name: string;
  readonly recognition: string;
}

export const ECHO_NAMES: Readonly<Record<EchoNameId, EchoNameDef>> = {
  rosa_uran: { id: 'rosa_uran', name: 'Rosa Urán', recognition: 'Guardabas tu azúcar para los demás.' },
  tomas_beltran: { id: 'tomas_beltran', name: 'Tomás Beltrán', recognition: 'Contabas los escalones en voz alta.' },
  nuria_paz: { id: 'nuria_paz', name: 'Nuria Paz', recognition: 'Silbabas antes de entrar, para no asustar.' },
  elias_moncada: { id: 'elias_moncada', name: 'Elías Moncada', recognition: 'Llevabas una carta que nunca cerraste.' },
  sami_orta: { id: 'sami_orta', name: 'Sami Orta', recognition: 'Dormías con las botas puestas.' },
  vera_lund: { id: 'vera_lund', name: 'Vera Lund', recognition: 'Le hablabas a la radio apagada.' },
  ilsa: { id: 'ilsa', name: SQUAD_ALLY_MAP.ilsa.name, recognition: 'Leí tu carta entera. La silla sigue en la ventana.' },
  teo: { id: 'teo', name: SQUAD_ALLY_MAP.teo.name, recognition: 'Ibas el dos y nunca esperaste tu turno.' },
  nadir: { id: 'nadir', name: 'Nadir', recognition: 'Esta vez no bajaste de la torre.' },
  anhel: { id: 'anhel', name: 'Hermano Anhel', recognition: 'El doscientos doce puede quedarse vacío.' },
  lia_estevez: { id: 'lia_estevez', name: 'Lía Estévez', recognition: 'Esa noche te tocaba la puerta, y la abriste.' },
};

export const ECHO_NAME_LIST: readonly EchoNameDef[] = Object.values(ECHO_NAMES);

export function isEchoNameId(value: unknown): value is EchoNameId {
  return typeof value === 'string' && Object.hasOwn(ECHO_NAMES, value);
}

export const ECHO_NAME_RULES = {
  /** Chance that clearing a combat room reveals a plate (at most one per run). */
  plateDropChance: 0.3,
  platePickupPx: 34,
  waverSec: 4.0,
  waverGraceSec: 0.5,
  recognizeSec: 1.2,
  recognizeRangePx: 90,
  recognizeHealFraction: 0.2,
  reviveHpFraction: 0.25,
} as const;
