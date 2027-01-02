/**
 * What a guest is told before something that belongs to Tres (`docs/archive/ENTREGA_COOPERATIVO.md`). The story is for
 * one person: a soldier of the squad sees it all and does not decide it.
 */
export const LEAD_LINES = {
  answer: 'Eso lo contesta Tres.',
  road: 'Se lo dices a Tres. El camino lo marca Tres.',
  map: 'El mapa lo firma Tres.',
  board: 'En el tablón firma Tres.',
  report: 'Ese informe lo corrige Tres, o nadie.',
  stash: 'El alijo sale del bolsillo de Tres.',
  scene: 'Esperas. Es Tres quien está escuchando.',
  bed7: 'Mara te aparta con la mano. Está mirando a Tres.',
} as const;

export type LeadMatter = keyof typeof LEAD_LINES;

/** What Tres reads when somebody of the squad asks for the road. */
export const asksForHome = (name: string): string => `${name} quiere volver a Amarra.`;
export const asksForPlace = (name: string, place: string): string => `${name} propone ir a ${place}.`;
export const asksToGoOn = (name: string): string => `${name} quiere seguir camino.`;
