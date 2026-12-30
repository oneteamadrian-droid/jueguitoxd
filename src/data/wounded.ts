/**
 * The wounded left behind by the war: how long helping takes and what they say. Nameless people of both armies. Nobody
 * thanks you with an object, and no line judges what you did. Never a child (`docs/design/DIRECCION.md`).
 */
export type WoundedSide = 'sahri' | 'pacto';

export const WOUNDED_RULES = {
  /** Share of the fighting rooms with somebody on the floor: about two per act. */
  roomChance: 0.36,
  reachPx: 74,
  /** They only speak when you are close enough to see their face. */
  callPx: 190,
  hitRadiusPx: 17,
  bandageSec: 2.8,
  staySec: 5.5,
  voiceSec: 3.6,
  /** Away from doors, levers and anything else that is used with the same key. */
  clearOfUsePx: 176,
} as const;

export const WOUNDED_PROMPTS = {
  bandage: 'Vendar (1 cura)',
  stay: 'Quedarte a su lado',
} as const;

export interface WoundedLines {
  readonly call: string;
  readonly tended: string;
  readonly kept: string;
}

export const WOUNDED_LINES: Readonly<Record<WoundedSide, readonly WoundedLines[]>> = {
  pacto: [
    { call: '¿Ya es el relevo?', tended: 'Aprieta más. Así.', kept: 'Dile que aguanté mi turno.' },
    { call: 'No siento la pierna. ¿Sigue ahí?', tended: 'No me digas si está. Tú aprieta.', kept: 'Ya no hace frío. Qué raro.' },
    { call: 'Baja la voz. Mi compañero se levantó hace un rato.', tended: 'Si vuelve, no le contestes.', kept: 'Si me levanto, no me dejes andar.' },
    { call: 'Oye. Oye. No pases de largo.', tended: 'Creí que ibas a pasar.', kept: 'Con que te quedes me vale.' },
  ],
  sahri: [
    { call: 'Respiro sola. Nunca había respirado sola.', tended: 'Otra vez. Contigo cuenta.', kept: 'Uno. Dos. Ahora los dos a la vez.' },
    { call: 'Tu lámpara no. La mano.', tended: 'No sabía que ustedes también tiemblan.', kept: 'Atrás de mí venía mi hermano. Si lo ves, baja el arma.' },
    { call: 'No me ates a los otros. Todavía no.', tended: 'La cuerda queda floja, entonces.', kept: 'Ya puedes atarme.' },
  ],
};
