/**
 * The notebook of Sergeant Reyes, on its nail in Amarra (`docs/lore/CODEX.md`, "Cuaderno de Reyes (Hub)"): the six
 * pages, the texts around them and every number. The misspellings are meant. Pure static data.
 */
import type { StoryFactId } from '../core/types';

export const REPORT_CORRECTED_FACT_ID = 'act1.reyes.report.corrected' as const satisfies StoryFactId;

export const REYES_NOTEBOOK_RULES = {
  /** Loose from the first visit. After that, one more per expedition. */
  firstPages: 2,
  /** How long the last page is alone before the red pencil is offered. */
  pencilDelayMs: 1200,
  strokeFirstMs: 400,
  strokeEveryMs: 550,
} as const;

export interface NotebookCorrection {
  readonly wrong: string;
  readonly right: string;
}

export interface NotebookLine {
  /** `ink` is whoever wrote the report. `red` is Reyes. */
  readonly hand: 'ink' | 'red';
  readonly parts: readonly (string | NotebookCorrection)[];
}

export type NotebookPageId = 'cover' | 'kael_report' | 'teo_report' | 'ilsa_report' | 'week_faults' | 'first_report';

export interface NotebookPage {
  readonly id: NotebookPageId;
  readonly heading: string;
  readonly lines: readonly NotebookLine[];
}

/** In the order they come loose. */
export const REYES_NOTEBOOK_PAGES: readonly NotebookPage[] = [
  {
    id: 'cover',
    heading: 'Cuaderno de Amparo Reyes',
    lines: [
      { hand: 'red', parts: ['Si lo encuentras, devuélvelo. Si lo abres, trae lápiz.'] },
      { hand: 'red', parts: ['Un parte dice quién, dónde y a qué hora. El miedo va en otra hoja.'] },
    ],
  },
  {
    // The only page that starts without its corrections: the player makes them.
    id: 'kael_report',
    heading: 'Hoja suelta, letra de Kael. Sin corregir',
    lines: [
      { hand: 'ink', parts: ['Sargento Amparo Reyes. ', { wrong: 'Cayo', right: 'Cayó' }, ' en la trinchera a las 18:40.'] },
      { hand: 'ink', parts: ['No ', { wrong: 'habia', right: 'había' }, ' ', { wrong: 'medico', right: 'médico' }, '.'] },
      { hand: 'ink', parts: ['Enseñaba a leer.'] },
      { hand: 'ink', parts: ['Dejo el ', { wrong: 'lapiz', right: 'lápiz' }, ' con el cuaderno.'] },
    ],
  },
  {
    id: 'teo_report',
    heading: 'Parte de Teo',
    lines: [
      { hand: 'ink', parts: ['Puestas tres cargas en la trinchera del Dique.'] },
      { hand: 'ink', parts: ['Dos ', { wrong: 'an', right: 'han' }, ' funcionado. La tercera, ', { wrong: 'haya', right: 'allá' }, ' ella.'] },
      { hand: 'ink', parts: ['Entra una taberna en un zapador y pide dos vasos.'] },
      { hand: 'red', parts: ['Es al revés, Teo. Y no es un parte.'] },
    ],
  },
  {
    id: 'ilsa_report',
    heading: 'Parte de Ilsa',
    lines: [
      { hand: 'ink', parts: ['Turno de cuatro a ocho. Sin novedad.'] },
      { hand: 'ink', parts: ['El escudo pesa ', { wrong: 'mas', right: 'más' }, ' que ayer.'] },
      { hand: 'ink', parts: [{ wrong: 'Hecho', right: 'Echo' }, ' de menos el pan caliente.'] },
      { hand: 'red', parts: ['Sin hache, Ilsa. Lo demás díselo a tu hija, no a mí.'] },
    ],
  },
  {
    id: 'week_faults',
    heading: 'Faltas de la semana',
    lines: [
      { hand: 'red', parts: ['Teo: once.'] },
      { hand: 'red', parts: ['Ilsa: dos.'] },
      { hand: 'red', parts: ['El comandante: ninguna. Me preocupa.'] },
      { hand: 'red', parts: ['Tres: tres. Ya es puntería.'] },
    ],
  },
  {
    id: 'first_report',
    heading: 'Tu primer parte',
    lines: [
      { hand: 'ink', parts: ['Salimos seis a por agua. ', { wrong: 'Bolvimos', right: 'Volvimos' }, ' tres.'] },
      { hand: 'ink', parts: ['El agua ', { wrong: 'esta', right: 'está' }, ' repartida.'] },
      { hand: 'ink', parts: ['No hay ', { wrong: 'nobedad', right: 'novedad' }, '.'] },
      { hand: 'red', parts: ['¿No hay? ¿Quiénes faltan?'] },
      { hand: 'ink', parts: ['Faltan Aurelio Bosch, Carmina Ledo y Simón Prat.'] },
      { hand: 'red', parts: ['Mejor. Repítelo.'] },
    ],
  },
];

export const KAEL_REPORT_INDEX = REYES_NOTEBOOK_PAGES.findIndex((page) => page.id === 'kael_report');

export const REYES_NOTEBOOK_TEXTS = {
  title: 'Cuaderno de Reyes',
  eyebrow: 'COLGADO DE UN CLAVO, BAJO LA LUZ',
  /** Heading of Kael's report once it has been corrected. */
  kaelCorrectedHeading: 'Hoja suelta, letra de Kael',
  previous: 'Hoja anterior',
  next: 'Pasar hoja',
  stuck: 'Las demás hojas siguen pegadas por el barro.',
  pencil: 'Coger el lápiz rojo',
} as const;

export function countCorrections(page: NotebookPage): number {
  return page.lines.reduce((sum, line) => sum + line.parts.filter((part) => typeof part !== 'string').length, 0);
}
