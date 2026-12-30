/**
 * Los Diques, the last room: the gates open again and what follows you comes in with the water. It cannot be killed.
 * It is outrun, dodged or shut behind a sluice (`docs/design/DIRECCION.md`, "Lo que te sigue").
 */
export const BRINE_ROOM_ID = 'diques_l4_compuertas';

export const BRINE_RULES = {
  /** It starts when somebody is this far in, in cells, and warns first. */
  startCol: 5,
  warningSec: 1.5,
  /** Front of the water, px per second. */
  waterSpeed: 175,
  /** Faster than you. It starts beside the door, a moment after the water. */
  chaserDelaySec: 0.3,
  chaserSpeed: 400,
  repathSec: 0.2,
  /** Your dash, after a stop that can be seen. */
  dashFromPx: 250,
  dashTellSec: 0.38,
  dashSec: 0.2,
  dashSpeed: 760,
  dashEverySec: 3.4,
  touchPx: 34,
  restSec: 1.7,
  staggerSec: 0.55,
  staggerGapSec: 1.6,
  shotPx: 30,
  /** A shut sluice holds this long. The last one holds for good. */
  sluiceHoldSec: 5.5,
  knockEverySec: 1.7,
  /** In the water you walk slower; far behind its front it burns. */
  wadeSpeed: 0.74,
  deepPx: 330,
  burnEverySec: 1.3,
} as const;

export const BRINE_LINES = {
  warning: 'Las compuertas se abren solas. El agua entra por donde has venido.',
  comes: 'Algo corre con el agua. Lleva tu uniforme.',
  comesShot: 'Algo corre con el agua. Ya le disparaste una vez. No va a parar por eso.',
  shut: ['La hoja cae. Al otro lado golpean con la mano abierta.', 'Otra hoja abajo. Golpea donde tienes la mano.', 'La última cae del todo. Los golpes paran.'],
  gives: 'La hoja cede.',
  over: 'Se ha quedado al otro lado, quieto, con el agua por la cintura. Te mira cerrar la mano.',
} as const;
