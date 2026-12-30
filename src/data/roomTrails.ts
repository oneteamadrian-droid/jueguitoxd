/**
 * One person per act, followed from room to room by what they left behind (`docs/design/ENTREGA_3_SALAS.md`). Three
 * scenes and then them. Whoever read the three knows the name and says it; whoever did not, does not.
 * What each scene shows is in `src/renderer/figures/props/trailProps.ts`, by person and number.
 */
import type { LitterKind } from './regionThemes';

export type TrailPersonId = 'cocinera' | 'farolero' | 'maestra' | 'camillero' | 'violin';

export interface TrailScene {
  readonly sectorId: string;
  readonly label: string;
  readonly lines: readonly string[];
  /** What was already lying around, from the middle of the scene. */
  readonly around: readonly (readonly [kind: LitterKind, dx: number, dy: number])[];
}

export interface RoomTrail {
  readonly id: TrailPersonId;
  readonly regionId: string;
  readonly scenes: readonly [TrailScene, TrailScene, TrailScene];
  readonly last: TrailScene & {
    /** With the three scenes found. */
    readonly known: readonly string[];
  };
}

const NOBODY_KNOWS = 'No sabes cómo se llama. Dos golpes, y sigues.';

export const ROOM_TRAILS: readonly RoomTrail[] = [
  {
    id: 'cocinera', regionId: 'bastionAct1',
    scenes: [
      { sectorId: 'bastion_b1_puerta_dique', label: 'Una olla en el suelo', around: [['plates', 74, 18]], lines: ['Doce cuencos en fila. Once tienen cuchara.', 'En la olla, a tiza: «Basilia. No tocar. Quema.»'] },
      { sectorId: 'bastion_s1_trinchera_norte', label: 'Un delantal en la alambrada', around: [['bandages', -70, 22]], lines: ['El delantal está atado a la altura de un brazo.', 'Tiraron de alguien con él. Hay botas marcadas a los dos lados.'] },
      { sectorId: 'bastion_s2_conducto_aceite', label: 'Un cucharón en la tubería', around: [['scrap', 72, 20]], lines: ['El cucharón está doblado de golpear la tubería.', 'Debajo, a tiza, once rayas. Once contestaron.'] },
    ],
    last: {
      sectorId: 'bastion_b3_galeria_pistones', label: 'Una mujer junto a su olla', around: [['plates', 78, 20]],
      lines: ['Está sentada con un cuenco lleno y una cuchara nueva.', NOBODY_KNOWS],
      known: ['Basilia Crespo. Trajo a once y volvió a por el que no tenía cuchara.', 'Quemaba. Se la comieron igual.', 'En el bolsillo llevaba una cura sin abrir. Es vuestra.'],
    },
  },
  {
    id: 'farolero', regionId: 'crucible_region_1',
    scenes: [
      { sectorId: 'ruined_courtyard', label: 'Una pértiga de farolero', around: [['shards', -66, 24]], lines: ['Una pértiga con gancho, para farolas que ya no están.', 'En el mango: «Evaristo Nogal. Calles 1 a 40.»'] },
      { sectorId: 'slag_crossroads', label: 'Cuarenta cerillas', around: [['ingots', 74, 14]], lines: ['Cuarenta cerillas gastadas, en línea recta.', 'Las encendió una a una para ver si el suelo aguantaba.'] },
      { sectorId: 'sunken_aqueduct', label: 'Una lámpara atada muy abajo', around: [['toy', 70, 26]], lines: ['Está atada a la altura de los ojos de un niño.', '«Si ves esta, vas bien. Papá.»'] },
    ],
    last: {
      sectorId: 'flooded_catacomb_entry', label: 'Un hombre con una lámpara', around: [['shoes', 72, 24]],
      lines: ['La lámpara que tiene en las manos sigue encendida.', NOBODY_KNOWS],
      known: ['Evaristo Nogal. Encendió cuarenta, y una más por si venía su hija.', 'A su lado hay un vaso de leche, vacío. Llegó.', 'En la caja de cerillas guardaba una cura. Es vuestra.'],
    },
  },
  {
    id: 'maestra', regionId: 'voltaic_sanctum_2',
    scenes: [
      { sectorId: 'capacitor_nave', label: 'Una cuerda con nudos', around: [['toy', -72, 20]], lines: ['Veintitrés nudos. Cada nudo, una mano pequeña.', 'La etiqueta dice: «Irene Cobos. Clase de los pequeños.»'] },
      { sectorId: 'static_promenade', label: 'Una lista mojada', around: [['letters', 68, 20]], lines: ['Veintitrés nombres, y una raya al lado de cada uno.', 'Contó en cada puerta. Aquí también le salieron todos.'] },
      { sectorId: 'phase_cloister', label: 'Una rayuela', around: [['toy', 84, 10]], lines: ['Una rayuela de tiza. Está pisada hasta la última casilla.', 'Jugaron mientras ella buscaba la salida.'] },
    ],
    last: {
      sectorId: 'clockwork_vault_entry', label: 'Una mujer contra una puerta', around: [['letters', -74, 22]],
      lines: ['Sujeta con la espalda una puerta que ya está abierta.', NOBODY_KNOWS],
      known: ['Irene Cobos. Sujetó la puerta hasta contar veintitrés.', 'Está escrito a tiza en la madera. Lo subrayó dos veces.', 'En la cartera quedaba una cura. Es vuestra.'],
    },
  },
  {
    id: 'camillero', regionId: 'cenizasAct4',
    scenes: [
      { sectorId: 'cenizas_l1_trinchera_caidos', label: 'Una camilla con las correas cortadas', around: [['bandages', 78, 18]], lines: ['Las correas están cortadas con prisa, por dentro.', 'En la lona, cosido: «Mateo Rincón. Segunda ambulancia.»'] },
      { sectorId: 'cenizas_l2_refineria_plagada', label: 'Siete vendas tendidas', around: [['bandages', -74, 22]], lines: ['Siete vendas, de la más limpia a la más usada.', 'Las lavó aquí y volvió a empezar por la primera.'] },
      { sectorId: 'cenizas_l3_bastion_ceniza', label: 'Dos cantimploras', around: [['belts', 70, 20]], lines: ['Una está llena. Alguien rayó en ella: «para él».', 'La otra lleva vacía mucho más tiempo.'] },
    ],
    last: {
      sectorId: 'cenizas_l4_crater_eclipse', label: 'Un camillero en su camilla', around: [['bags', -80, 20]],
      lines: ['Alguien lo tapó con una guerrera del otro ejército.', NOBODY_KNOWS],
      known: ['Mateo Rincón. Cargó tres días con un hombre y no le preguntó el bando.', 'El hombre siguió a pie. Le dejó puesta su guerrera.', 'Bajo la lona quedaba una cura. Es vuestra.'],
    },
  },
  {
    id: 'violin', regionId: 'tronoAct5',
    scenes: [
      { sectorId: 'trono_l1_puente_convergencia', label: 'Un atril en el puente', around: [['letters', 66, 20]], lines: ['La partitura tiene barro por una sola cara.', 'En la portada: «Celia Montiel. Violín segundo.»'] },
      { sectorId: 'trono_l2_salon_juramentos', label: 'Cuatro cajas en semicírculo', around: [['letters', -76, 24]], lines: ['Tres tienen polvo. En la cuarta se sentó alguien.', 'Tocó sola los cuatro papeles.'] },
      { sectorId: 'trono_l3_atrio_vacio', label: 'Una funda de violín', around: [['suitcase', 78, 16]], lines: ['Está forrada con la manga de un uniforme.', '«El segundo sostiene. No se nota hasta que falta.»'] },
    ],
    last: {
      sectorId: 'trono_l4_umbral_marga', label: 'Una mujer con un violín', around: [['letters', 74, 22]],
      lines: ['Tiene el arco en la mano y la barbilla sobre el violín.', NOBODY_KNOWS],
      known: ['Celia Montiel. Tocó para que los de atrás no oyeran los pasos.', 'La segunda voz estaba bien. Era lo que quería saber.', 'En la funda guardaba una cura. Es vuestra.'],
    },
  },
];
