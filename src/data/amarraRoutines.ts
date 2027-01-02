/**
 * The day of Amarra (`src/core/hub/hubRoutine.ts`): where each neighbour is in every beat of it, and what two of them
 * say when they meet. Voices: `docs/lore/CHARACTERS.md`. Nobody talks to the player here; it is heard in passing.
 */
import type { StoryFactId } from '../core/narrative/storyFacts';

/** Who appears in the day. The first five walk by `HUB_NPCS`; Brun, Mara and Ilsa stay where they work and are visited. */
export type NeighbourId =
  | 'npc_korvus' | 'npc_vex' | 'npc_orin' | 'npc_seren' | 'npc_kael' | 'teo' | 'candela' | 'mara' | 'brun' | 'ilsa';

export type RoutinePlaceId =
  | 'forge' | 'forge_guest' | 'board' | 'board_guest' | 'map' | 'map_guest' | 'dummy' | 'dummy_guest' | 'gate'
  | 'bench' | 'east' | 'east_guest' | 'beds_guest' | 'wall_guest' | 'kids_guest' | 'beds' | 'wall' | 'kids';

export const ROUTINE_BEAT_SEC = 32;
export const ROUTINE_WALK_SPEED = 62;

/** One place per beat. Everybody is at their post at least half of the day: the stations are theirs. */
export const NEIGHBOUR_DAYS: Readonly<Record<NeighbourId, readonly RoutinePlaceId[]>> = {
  npc_korvus: ['forge', 'beds_guest', 'forge', 'forge', 'forge', 'forge'],
  npc_vex: ['map_guest', 'board', 'board', 'board', 'board', 'board'],
  npc_orin: ['map', 'map', 'map', 'forge_guest', 'map', 'dummy_guest'],
  npc_seren: ['dummy', 'dummy', 'dummy', 'board_guest', 'dummy', 'dummy'],
  npc_kael: ['gate', 'gate', 'wall_guest', 'gate', 'kids_guest', 'gate'],
  teo: ['bench', 'east_guest', 'bench', 'bench', 'bench', 'forge_guest'],
  candela: ['east', 'east', 'beds_guest', 'east', 'east', 'east'],
  mara: ['beds', 'beds', 'beds', 'beds', 'beds', 'beds'],
  brun: ['wall', 'wall', 'wall', 'wall', 'wall', 'wall'],
  ilsa: ['kids', 'kids', 'kids', 'kids', 'kids', 'kids'],
};

export interface OverheardLine {
  /** 0 is the first of `between`, 1 the second. */
  readonly who: 0 | 1;
  readonly text: string;
}

export interface OverheardTalk {
  readonly id: string;
  readonly between: readonly [NeighbourId, NeighbourId];
  readonly requires?: readonly StoryFactId[];
  readonly forbids?: readonly StoryFactId[];
  readonly lines: readonly OverheardLine[];
}

/** Of the talks that fit a pair, the first one wins: what has happened goes before what is always true. */
export const OVERHEARD_TALKS: readonly OverheardTalk[] = [
  {
    id: 'vex_orin_sleeps',
    between: ['npc_vex', 'npc_orin'],
    requires: ['act3.nera.rested'],
    lines: [
      { who: 0, text: 'Anoche no contestó a las tres.' },
      { who: 1, text: 'Dormía.' },
      { who: 0, text: 'No es una queja, Orin.' },
      { who: 1, text: 'Ya. A mí también me extraña.' },
    ],
  },
  {
    id: 'vex_orin_warehouse',
    between: ['npc_vex', 'npc_orin'],
    lines: [
      { who: 1, text: 'Tengo que volver a medir el almacén.' },
      { who: 0, text: 'Lo midió ayer.' },
      { who: 1, text: 'Ayer llovía.' },
      { who: 0, text: 'Dentro, Orin. Lo midió por dentro.' },
    ],
  },
  {
    id: 'korvus_mara_silence',
    between: ['npc_korvus', 'mara'],
    requires: ['act2.forge.doused'],
    lines: [
      { who: 1, text: '¿Duerme mejor desde que apagaron el horno?' },
      { who: 0, text: 'Hay silencio.' },
      { who: 1, text: 'No le he preguntado eso.' },
      { who: 0, text: 'Es largo. El silencio. Es muy largo.' },
    ],
  },
  {
    id: 'korvus_mara_hand',
    between: ['npc_korvus', 'mara'],
    lines: [
      { who: 1, text: 'Enséñeme esa mano.' },
      { who: 0, text: 'Está bien.' },
      { who: 1, text: 'Le falta una uña.' },
      { who: 0, text: 'Por eso. Ya no molesta.' },
    ],
  },
  {
    id: 'teo_candela_tin',
    between: ['teo', 'candela'],
    lines: [
      { who: 0, text: 'Señora Candela, ¿le sobra un bote de hojalata?' },
      { who: 1, text: '¿Para qué?' },
      { who: 0, text: 'Para nada que haga ruido.' },
      { who: 1, text: 'Entonces te sirve uno de cartón.' },
    ],
  },
  {
    id: 'candela_mara_sheets_left',
    between: ['candela', 'mara'],
    requires: ['act1.gate.preserved'],
    lines: [
      { who: 0, text: 'Traigo sábanas. Veintitrés. En mi calle ya no hacen falta.' },
      { who: 1, text: 'Siéntese un momento, Candela.' },
      { who: 0, text: 'Si me siento, las cuento otra vez.' },
    ],
  },
  {
    id: 'candela_mara_sheets',
    between: ['candela', 'mara'],
    lines: [
      { who: 0, text: 'Traigo sábanas limpias.' },
      { who: 1, text: 'Ya trajo ayer. Seis.' },
      { who: 0, text: 'Seis, sí. Y conté siete camas.' },
      { who: 1, text: 'Déjelas ahí. Gracias.' },
    ],
  },
  {
    id: 'kael_brun_blanket',
    between: ['npc_kael', 'brun'],
    lines: [
      { who: 1, text: 'Firme aquí, mi comandante.' },
      { who: 0, text: 'Es una manta, cabo.' },
      { who: 1, text: 'Una manta que consta.' },
      { who: 0, text: 'Deme el lápiz.' },
    ],
  },
  {
    id: 'orin_korvus_ruler',
    between: ['npc_orin', 'npc_korvus'],
    lines: [
      { who: 1, text: 'Esa regla está torcida. Tráela.' },
      { who: 0, text: 'No la toque. Ya sé cuánto hay que restarle.' },
      { who: 1, text: 'Treinta años haciendo cosas rectas para esto.' },
    ],
  },
  {
    id: 'seren_vex_silent',
    between: ['npc_seren', 'npc_vex'],
    requires: ['act3.seren.told'],
    forbids: ['act5.ishune.freed'],
    lines: [
      { who: 1, text: 'Buenos días, Seren.' },
      { who: 1, text: 'Le he guardado el contrato, por si quiere corregirlo.' },
      { who: 1, text: 'Bien. Cláusula primera: se puede no contestar.' },
    ],
  },
  {
    id: 'seren_vex_consent',
    between: ['npc_seren', 'npc_vex'],
    lines: [
      { who: 0, text: 'Aquí pone «cesión voluntaria».' },
      { who: 1, text: 'Es el término correcto.' },
      { who: 0, text: 'En mi lengua, para decir eso hacen falta dos personas.' },
      { who: 1, text: 'En la mía basta un sello. Lo sé. No me mire así.' },
    ],
  },
  {
    id: 'kael_ilsa_leg',
    between: ['npc_kael', 'ilsa'],
    lines: [
      { who: 0, text: 'Carga el peso en la pierna mala, escudera.' },
      { who: 1, text: 'La buena la guardo para volver a casa.' },
      { who: 0, text: 'Entendido. Siga.' },
    ],
  },
  {
    id: 'teo_korvus_fuse',
    between: ['teo', 'npc_korvus'],
    lines: [
      { who: 0, text: 'Maestro, ¿usted diría que esta mecha es larga?' },
      { who: 1, text: 'Eso es un cordón de bota.' },
      { who: 0, text: 'Pero largo.' },
      { who: 1, text: 'Fuera de mi forja.' },
    ],
  },
  {
    id: 'orin_seren_echo',
    between: ['npc_orin', 'npc_seren'],
    lines: [
      { who: 0, text: '¿Cómo se dice «eco» en namar?' },
      { who: 1, text: 'No se dice. Se espera a que conteste.' },
      { who: 0, text: '¿Y si no contesta?' },
      { who: 1, text: 'Entonces era una pared. Apúntela, que también sirve.' },
    ],
  },
];
