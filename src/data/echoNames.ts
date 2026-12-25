/**
 * Echo Names: the echoes that are still someone. Six Resonante names live on lost plates; Ilsa and Teo are
 * always known because the squad left them behind. Each recognition line is the true memory that lets one rest.
 * Pure static data (zero DOM, zero simulation imports).
 */
import { SQUAD_ALLY_MAP, type SquadAllyId } from './squadAllies';

export const RESONANTE_NAME_IDS = [
  'rosa_uran',
  'tomas_beltran',
  'nuria_paz',
  'elias_moncada',
  'sami_orta',
  'vera_lund',
] as const;
export type ResonanteNameId = (typeof RESONANTE_NAME_IDS)[number];
export type EchoNameId = ResonanteNameId | SquadAllyId;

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
  ilsa: { id: 'ilsa', name: SQUAD_ALLY_MAP.ilsa.name, recognition: 'Siempre contabas primero.' },
  teo: { id: 'teo', name: SQUAD_ALLY_MAP.teo.name, recognition: 'Ibas el dos y nunca esperaste tu turno.' },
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
