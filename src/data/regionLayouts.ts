/**
 * Hand-made floor plans of every connected room, a different one each outing (`docs/design/DIRECCION.md`, "Variabilidad").
 * The plan drawn in the LDtk map is always one more option. Doors, levers, nodes and hidden walls never move.
 *
 * A plan is a list of stamps `<kind>x,y,w,h` in cells, painted in order over the empty room:
 * W wall, O pit, B bridge, C cover, V live conduit, P phase gate, E open floor.
 */
import { CHANNEL_PLANS } from './interludes';

export interface RegionLayoutPlan {
  readonly id: string;
  readonly stamps: string;
  /** The stamps go over the room of the map instead of an empty one. */
  readonly overMap?: true;
}

const plan = (id: string, stamps: string): RegionLayoutPlan => ({ id, stamps });
const around = (id: string, stamps: string): RegionLayoutPlan => ({ id, stamps, overMap: true });

export const REGION_LAYOUTS: Readonly<Record<string, readonly RegionLayoutPlan[]>> = {
  // ---- Act 1
  // Refuges change their walls, never what they are for: the bench, the radio and the beds stay where they were.
  bastion_r1_casamata_sur: [
    plan('literas', 'W6,1,1,3 W6,6,1,4 W15,10,1,5 C2,5,3,1 C2,8,3,1 C17,12,3,1'),
    plan('casamata_partida', 'W1,9,7,1 W14,5,1,4 W14,11,1,4 C7,3,2,1 C16,12,3,1 C3,5,2,1'),
    plan('almacen', 'W9,6,1,4 W5,4,5,1 W15,10,4,1 C3,7,2,2 C13,12,3,1 C17,4,2,1'),
  ],
  bastion_b1_puerta_dique: [
    plan('esclusa', 'W9,1,1,6 W9,12,1,5 W16,1,1,6 W16,12,1,5 C12,5,2,1 C12,13,2,1 C5,5,1,2 C20,13,1,2'),
    plan('dique_roto', 'O10,1,5,6 B10,3,5,2 O13,12,5,5 B13,14,5,1 C7,7,1,2 C18,8,1,2 C9,12,2,1'),
    plan('barricadas', 'W5,5,3,1 W18,13,3,1 C10,3,1,3 C15,6,1,3 C9,11,1,3 C14,12,1,3 W12,8,2,2'),
  ],
  // The trench, its wagon and the crane are the room. What changes is everything around them.
  bastion_b2_patio_municion: [
    around('muelle_cerrado', 'W9,3,2,1 W15,3,2,1 E13,5,1,1 C10,4,2,1 C15,4,2,1 W4,7,2,1 W21,6,1,3 E9,12,1,1 C10,12,3,1 C15,14,3,1 W19,11,2,1'),
    around('muros_caidos', 'E2,3,2,1 E22,3,2,1 W3,6,2,2 W20,11,3,2 C6,10,2,1 C12,11,2,1 E16,12,1,1 C16,5,1,2 C20,5,2,1'),
    around('carga_volcada', 'C5,6,1,2 C9,11,3,1 C13,11,1,2 C19,7,1,3 W14,12,3,1 E11,4,1,1 C11,5,3,1 W5,12,2,1'),
  ],
  bastion_r2_puesto_relevo: [
    plan('dos_cuartos', 'W7,1,1,4 W7,11,1,4 W14,1,1,4 W14,11,1,4 C3,4,2,1 C17,4,2,1 C3,12,3,1'),
    plan('mesa_larga', 'C5,5,4,1 C13,5,4,1 W5,11,4,1 W1,4,3,1 W18,11,3,1 C8,13,1,1'),
    plan('puesto_hundido', 'W4,4,3,2 W15,4,3,2 W4,11,2,2 C13,10,1,2 C8,5,1,1 C18,12,2,1'),
  ],
  bastion_b3_galeria_pistones: [
    plan('dos_fosos', 'O9,3,2,5 O16,8,2,6 B9,5,2,1 B16,11,2,1 C6,10,2,1 C13,4,1,2 C12,12,2,1 W12,7,2,2'),
    plan('pistones_en_fila', 'W8,4,2,2 W14,4,2,2 W8,10,2,2 W14,10,2,2 C11,5,2,1 C11,11,2,1 C18,8,1,2'),
    plan('gran_foso', 'O10,5,6,7 B10,8,6,1 B12,5,2,7 C7,6,1,2 C18,10,1,2 C4,4,3,1'),
  ],
  bastion_b4_antesala_monolito: [
    plan('losas', 'W5,5,3,1 W14,5,3,1 W5,11,3,1 W14,11,3,1 C10,13,3,1'),
    plan('garganta', 'W4,4,1,3 W4,10,1,4 W17,1,1,6 W17,10,1,4 C7,6,2,1 C13,10,2,1'),
    plan('muro_partido', 'W6,6,4,1 W13,6,3,1 W6,10,3,1 W12,10,4,1 C2,13,3,1 C17,3,2,1'),
  ],
  bastion_b4_nucleo_monolito: [
    plan('columnas_altas', 'C6,4,2,2 C13,3,2,2 C20,4,2,2 C6,14,2,2 C13,15,2,2 C20,14,2,1'),
    plan('esquinas_rotas', 'W1,1,4,3 W23,1,4,3 W1,16,4,3 W23,17,4,2 C8,6,1,3 C19,6,1,3 C8,12,1,3 C19,12,1,3'),
    plan('parapetos', 'C9,4,3,1 C16,4,3,1 C9,15,3,1 C16,15,3,1 C6,8,1,3 C20,12,1,2 W1,5,2,2 W25,4,2,2'),
  ],
  bastion_s1_trinchera_norte: [
    plan('zigzag', 'W6,1,2,5 W6,10,2,5 W15,5,2,6 C10,7,2,1 C10,11,2,1'),
    plan('derrumbe', 'W1,1,5,4 W18,1,5,3 W1,12,6,3 W9,8,3,3 C14,6,1,3 C15,11,2,1'),
    plan('crater', 'O9,6,5,4 C7,5,1,2 C15,9,1,2 W18,5,2,3 W4,11,3,2'),
  ],
  bastion_s2_conducto_aceite: [
    plan('doble_nave', 'W8,3,1,6 W14,1,1,6 W15,11,1,4 C4,9,2,1 C17,5,2,1 C11,6,1,2'),
    plan('tuberia_rota', 'O8,7,3,5 O14,3,4,3 C11,8,2,1 C17,10,1,2 W1,12,5,3'),
    plan('camaras', 'W9,1,2,4 W9,8,2,3 W16,1,2,4 W16,11,2,4 C5,10,2,2 C12,6,2,1'),
  ],
  bastion_s3_pasarela_compuerta: [
    plan('embudo', 'W7,1,1,5 W16,1,1,5 W8,10,1,5 W16,10,1,5 C11,7,3,1'),
    plan('foso', 'O7,5,11,2 B11,5,3,2 O7,10,3,3 O15,10,3,3 C5,6,1,2 C18,10,1,2'),
    plan('garganta', 'W1,1,6,4 W17,1,6,4 W6,12,3,3 W16,12,3,3 C9,7,1,3 C15,7,1,3'),
  ],
  // ---- Act 2
  outpost_gate: [
    plan('garitas', 'W5,4,3,2 W15,4,3,2 W5,11,3,2 W16,11,3,2 C11,7,2,1'),
    plan('zanja', 'O4,6,4,1 O16,6,4,1 B9,6,6,3 C5,11,3,1 C16,11,3,1 W1,3,4,2'),
    plan('muralla_abierta', 'W8,1,1,5 W8,10,1,5 W15,1,1,5 W15,10,1,5 C4,5,2,1 C18,10,2,1'),
  ],
  slag_crossroads: [
    plan('montones', 'W6,4,3,2 W20,4,3,2 W5,11,2,3 W20,10,2,3 C11,7,2,1 C17,8,2,1 C12,16,3,1'),
    plan('canales', 'O5,8,7,2 O18,8,6,2 B7,8,2,2 B20,8,2,2 O11,14,8,2 B14,14,2,2 C8,5,2,1 C21,5,2,1 C9,18,2,1'),
    plan('cruce_estrecho', 'W5,1,6,4 W19,1,6,4 W5,13,2,5 W12,17,8,2 C9,9,1,2 C20,8,1,2 C13,13,3,1'),
  ],
  flooded_catacomb_entry: [
    plan('nichos', 'W1,5,5,1 W18,5,5,1 W1,9,5,1 W18,9,5,1 O8,7,8,3 B11,7,2,3 C9,12,2,1 C14,12,1,1'),
    plan('pozas', 'O3,3,4,4 O17,3,4,4 O3,11,4,4 O17,11,4,4 O10,7,4,3 B11,7,2,3 C8,6,1,2 C15,10,1,2'),
    plan('osario', 'W7,5,2,2 W15,5,2,2 W7,10,2,2 W15,10,2,2 O10,8,4,1 C3,8,2,1 C19,8,2,1'),
  ],
  obsidian_bridge: [
    plan('puente_partido', 'O6,2,7,5 O14,2,7,5 O6,9,17,3 B6,4,15,1 B14,9,2,3 C9,7,2,1 C17,8,2,1'),
    plan('pasarelas', 'O5,3,18,9 B5,5,18,1 B5,9,18,1 B9,3,2,9 B18,3,2,9 B14,9,2,3 C10,7,1,1'),
    plan('islas', 'O6,2,4,11 O12,2,3,11 O18,2,4,11 B6,7,17,2 B6,3,16,1 C10,5,2,1 C16,10,1,2 C15,4,2,1'),
  ],
  crucible_sanctum: [
    plan('nave', 'W7,3,1,4 W7,11,1,4 W19,2,1,2 W19,15,1,2 B11,8,4,2 C10,5,1,1 C15,12,2,1'),
    plan('capillas', 'W5,8,4,1 W14,3,1,4 W14,11,1,5 C9,13,2,1 C20,11,2,1 C8,4,1,2'),
    plan('horno_roto', 'O9,11,4,3 O20,2,3,3 B9,12,4,1 W6,7,2,2 C10,6,2,1 C17,8,1,2'),
  ],
  // The boss needs the middle of the hall and its four pillars.
  architect_forge_arena: [
    plan('pilares_juntos', 'C10,8,1,2 C21,8,1,2 C10,14,1,2 C21,14,1,2 W1,1,4,3 W27,1,4,3 W27,19,4,4'),
    plan('canal_de_colada', 'C8,6,2,1 C22,6,2,1 C8,16,2,1 C22,16,2,1 O2,8,2,7 O28,8,2,7'),
    plan('naves', 'C9,5,1,2 C22,5,1,2 C9,16,1,2 C22,16,1,2 W5,9,1,5 W26,9,1,5 C15,20,1,2'),
  ],
  ruined_courtyard: [
    plan('manzana', 'W6,4,5,1 W6,5,1,4 W10,6,1,3 W17,12,5,1 W21,13,1,4 W17,14,1,3 C8,14,3,1 C17,7,2,1'),
    plan('patio_hundido', 'O8,7,12,6 B13,7,2,6 B8,9,12,2 C6,5,2,1 C20,14,2,1'),
    plan('calles', 'W5,3,4,3 W12,7,4,3 W5,13,4,4 W19,13,4,4 C10,11,2,1 C17,11,2,1 C10,4,1,2'),
  ],
  sunken_aqueduct: [
    plan('canal_mayor', 'O5,8,18,4 B8,8,2,4 B18,8,2,4 C11,6,2,1 C15,13,2,1'),
    plan('cisternas', 'O5,5,5,4 O18,5,4,4 O10,10,8,3 B13,10,2,3 C7,11,2,1 C20,14,2,1'),
    plan('acueducto_partido', 'W8,1,1,6 W20,1,1,6 O9,9,10,5 B9,11,10,1 B14,9,1,5 C5,8,2,1 C21,13,2,1'),
  ],
  foundry_watch: [
    plan('canales_de_colada', 'O6,4,5,2 O16,4,3,2 O5,11,16,2 B12,11,3,2 C9,8,2,1 C16,8,2,1'),
    plan('hornos', 'W7,4,3,3 W16,4,3,3 W7,11,3,3 W16,11,3,3 C12,8,2,1'),
    plan('gran_cuba', 'O9,6,8,6 B9,8,8,2 W18,12,2,4 C7,5,1,2 C7,12,1,2'),
  ],
  // ---- Act 3
  sanctum_threshold: [
    plan('dos_umbrales', 'W5,3,1,4 W18,3,1,4 W5,11,1,4 W18,10,1,4 V9,6,6,1 B10,8,4,1'),
    plan('escalinata', 'W8,5,3,1 W14,5,3,1 W8,10,2,1 W15,10,2,1 V4,12,5,1 V15,12,5,1 C4,4,2,1'),
    plan('atrio', 'C5,4,2,2 C17,4,2,2 C5,11,2,2 C17,11,2,2 V7,8,4,1 V14,8,3,1'),
  ],
  static_promenade: [
    plan('columnas', 'W6,5,2,2 W12,6,2,2 W18,6,2,2 W23,5,2,2 V6,12,8,1 V17,12,7,1 W8,15,2,2 W19,16,2,2 C14,17,2,1'),
    plan('avenida', 'V5,8,18,1 V5,13,18,1 P10,8,1,1 P19,8,1,1 P10,13,1,1 P19,13,1,1 C7,5,2,1 C21,5,2,1 C7,17,2,1 C18,17,2,1 W1,1,4,4'),
    plan('laberinto', 'P8,4,1,6 P21,4,1,6 V11,7,8,1 V11,14,8,1 W5,11,3,1 W22,11,3,1 C12,17,3,1 C18,17,2,1 C14,5,1,1'),
  ],
  clockwork_vault_entry: [
    plan('engranaje', 'W10,8,4,2 V7,6,1,6 V16,6,1,6 P9,5,2,1 P13,5,2,1 P9,12,6,1 C4,8,1,2 C19,8,1,2'),
    plan('doble_reja', 'P4,6,16,1 P4,11,16,1 C9,8,2,1 C13,9,2,1 V3,8,1,2 V20,8,1,2'),
    plan('contrapesos', 'W4,4,2,3 W18,4,2,3 W4,11,2,3 W18,11,2,3 V8,7,8,1 V8,11,8,1 C11,9,2,1'),
  ],
  resonator_causeway: [
    plan('tres_pasos', 'O3,5,4,6 O9,5,4,3 O17,5,5,6 B3,7,4,2 B17,8,5,1 V8,10,4,1 C8,4,1,1 C10,12,2,1'),
    plan('calzada_rota', 'O4,4,8,3 O16,4,7,3 O4,9,8,2 O17,9,6,2 V4,7,8,1 V17,7,6,1 C7,8,2,1 C19,8,1,1 B8,4,2,3'),
    plan('diapasones', 'W5,4,1,4 W9,4,1,4 W18,4,1,4 V6,6,3,1 V11,10,8,1 C5,10,2,1 C20,10,2,1'),
  ],
  sovereign_spire_arena: [
    plan('anillo', 'V6,5,1,12 V26,5,1,12 V10,4,5,1 V19,4,5,1 V10,17,5,1 V19,17,5,1 P6,10,1,2 P26,10,1,2'),
    plan('radios', 'V5,4,6,1 V22,4,6,1 V5,16,6,1 V22,16,6,1 C9,7,1,2 C23,7,1,2 C9,13,1,2 C23,13,1,2 W1,1,3,3 W30,1,3,3'),
    plan('contrafuertes', 'W5,6,1,3 W5,13,1,3 W27,6,1,3 W27,13,1,3 V9,3,1,5 V23,3,1,5 V9,14,1,5 V23,14,1,5'),
  ],
  capacitor_nave: [
    plan('tres_naves', 'V6,8,16,1 V6,12,16,1 W8,3,1,4 W8,14,1,4 W18,14,1,4 C10,10,2,1 C17,10,2,1'),
    plan('columnata', 'W7,5,2,2 W18,5,2,2 W7,14,2,2 W19,14,2,2 V13,6,1,8 V10,10,8,1 C5,8,1,2 C21,11,1,2'),
    plan('rieles', 'V8,5,1,10 V19,6,1,9 W10,8,3,1 W15,12,3,1 C13,10,2,1 C5,13,2,1'),
  ],
  phase_cloister: [
    plan('galeria', 'P6,7,16,1 P6,12,16,1 W13,9,2,2 C10,9,2,1 C17,10,2,1'),
    plan('claustro', 'W8,5,2,2 W18,5,2,2 W8,12,2,2 W18,12,2,2 P10,6,3,1 P15,6,3,1 P10,13,3,1 P15,13,3,1 P8,7,1,5 P19,7,1,5 C13,9,2,1'),
    plan('tres_celdas', 'P7,5,1,9 P13,6,1,8 P20,5,1,9 C10,8,1,2 C16,10,1,2 W3,4,2,2'),
  ],
  relay_overlook: [
    plan('balcon', 'O5,11,16,2 B12,11,3,2 V5,10,16,1 W8,3,1,4 C10,7,2,1 C16,6,2,1'),
    plan('pasarelas', 'O9,5,3,8 O16,5,2,8 B9,8,3,2 B16,8,2,2 V13,6,1,6 C6,12,2,1 C19,12,1,2'),
    plan('casetas', 'W7,4,1,4 W18,3,1,3 W7,11,1,4 W18,11,1,4 V9,9,8,1 O11,5,4,2 C10,11,2,1'),
  ],
  // ---- Act 4
  cenizas_r1_tercer_poste: [
    plan('cocina', 'W7,1,1,4 W7,7,1,3 W14,10,1,5 C2,4,3,1 C16,13,3,1 C17,4,2,1'),
    plan('techo_caido', 'W1,1,5,3 W14,4,4,1 W8,6,1,1 W5,7,2,1 C3,9,2,1 C14,12,2,1 C18,12,2,1'),
    plan('dormitorio', 'C3,5,3,1 C3,8,3,1 C14,5,3,1 W9,5,1,3 W13,10,4,1 C16,12,3,1'),
  ],
  cenizas_l2_refineria_plagada: [
    plan('depositos', 'W6,6,3,2 W16,4,3,2 W6,12,3,2 W11,10,3,2 C13,7,2,1 C20,8,1,2 C14,13,2,1'),
    plan('tuberias', 'W5,7,10,1 W17,7,4,1 W4,12,7,1 W13,12,4,1 C8,9,2,1 C15,10,2,1 C19,10,1,2'),
    plan('balsa', 'O9,6,8,3 O9,10,8,3 C6,7,1,2 C19,6,1,3 C7,12,1,2 W3,14,4,2'),
  ],
  cenizas_r2_puesto_lluvia: [
    plan('lonas', 'W5,5,1,2 W16,5,1,2 C7,5,3,1 C13,5,2,1 W8,11,1,3 C14,11,3,1'),
    plan('charco', 'O4,4,4,2 O14,10,4,2 C15,5,3,1 W1,11,3,1 C7,12,2,1 W18,4,3,1'),
    plan('sala_partida', 'W14,1,1,5 W14,10,1,5 W7,1,1,5 C3,5,2,1 C17,12,3,1 C9,10,2,1'),
  ],
  cenizas_l5_tribunal: [
    plan('estrado', 'W7,6,4,1 W15,6,4,1 C9,9,1,2 C16,9,1,2 C12,8,2,1 W5,14,3,2 W18,14,3,2'),
    plan('bancos', 'C6,7,4,1 C15,7,4,1 C6,10,4,1 C15,10,4,1 W4,3,2,2 W20,3,2,2 C12,12,1,1'),
    plan('archivo', 'W7,4,1,4 W18,4,1,4 W9,11,1,4 W16,11,1,4 W12,7,2,1 C5,9,1,1 C20,7,2,1'),
  ],
  cenizas_l6_deposito: [
    plan('estantes', 'W7,4,1,4 W7,12,1,4 W12,6,1,3 W12,11,1,3 W18,4,1,4 W18,12,1,4 C9,9,2,1 C15,9,2,1'),
    plan('zanja_abierta', 'O8,7,5,2 O16,7,5,2 O8,12,5,2 O16,12,5,2 C6,5,2,1 C20,5,2,1 C14,8,1,1 C14,13,1,1 C5,14,2,1'),
    plan('montones', 'W6,5,2,2 W12,4,2,2 W19,5,3,1 W6,13,2,2 W19,14,3,1 C10,9,1,2 C17,8,1,2 C15,13,2,1'),
  ],
  cenizas_l1_trinchera_caidos: [
    plan('zigzag', 'W6,1,2,7 W11,7,2,5 W17,1,2,7 C8,12,2,1 C15,10,2,1 C20,5,2,1'),
    plan('embudos', 'O6,4,4,3 O16,11,4,3 O11,8,4,2 C9,11,2,1 C15,6,2,1'),
    plan('dos_lineas', 'W5,6,7,1 W14,11,7,1 C8,8,3,1 C15,8,3,1 C17,14,2,1 C5,12,3,1'),
  ],
  cenizas_l3_bastion_ceniza: [
    plan('casa_abierta', 'W9,6,8,1 W9,7,1,2 W16,7,1,2 W9,11,3,1 W15,11,2,1 C12,9,2,1 C19,12,2,1'),
    plan('muros_caidos', 'W1,14,6,3 W19,13,6,4 W11,1,4,4 C9,8,1,3 C16,8,1,3 C12,7,3,1'),
    plan('zanja', 'O9,6,8,2 B12,6,2,2 O8,11,3,2 O16,11,3,2 C6,8,1,2 C19,8,1,2'),
  ],
  cenizas_l4_crater_eclipse: [
    plan('el_hoyo', 'O9,6,8,7 B9,9,8,1 C7,5,2,1 C18,6,1,2 C6,12,2,1'),
    plan('ruina', 'W7,5,1,4 W8,5,3,1 W15,5,4,1 W8,12,4,1 C12,8,2,2 C15,11,2,1'),
    plan('racimo', 'O6,4,3,3 O16,5,3,2 O10,10,4,3 C8,8,2,1 C14,7,2,1 W3,13,3,2'),
  ],
  // ---- Act 5
  trono_r1_antesala: [
    plan('recibidor', 'W6,1,1,4 W15,10,1,5 C2,5,3,1 C16,5,3,1 C17,12,2,1 W6,7,1,2'),
    plan('salita', 'C4,5,2,2 C15,4,3,1 W8,5,1,2 W13,5,1,2 C16,12,3,1 W1,14,4,1'),
    plan('pasillo', 'W1,6,7,1 W14,6,4,1 W14,10,3,1 C3,3,3,1 C16,3,3,1 C6,9,1,1 C17,13,2,1'),
  ],
  trono_l3_atrio_vacio: [
    plan('campanario', 'W7,4,1,3 W18,4,1,3 W7,13,1,3 W18,15,1,2 C9,8,1,2 C16,8,1,2'),
    plan('vacio', 'O5,5,3,3 O18,5,3,3 O6,13,3,3 O20,14,3,2 C10,6,1,1 C15,6,1,1 C9,11,2,1 C15,11,2,1'),
    plan('columnata', 'C6,5,1,2 C9,5,1,2 C16,5,1,2 C19,5,1,2 C6,14,1,2 C9,12,1,1 C16,12,1,1 W1,1,3,3 W22,1,3,3'),
  ],
  trono_l4_umbral_marga: [
    plan('biombos', 'W9,2,1,4 W16,2,1,4 W9,12,1,3 W16,12,1,3 C11,7,1,1 C14,7,1,1 C5,11,2,1 C19,7,2,1'),
    plan('comedor', 'C10,6,2,1 C14,6,2,1 C10,11,2,1 C14,11,2,1 W3,7,3,1 W20,11,3,1 W12,2,2,2'),
    plan('umbral_doble', 'W7,7,3,1 W16,7,3,1 W8,11,2,1 W16,11,3,1 C12,4,2,1 C5,14,1,1 C20,14,2,1'),
  ],
  // The table never moves. The house around it does.
  trono_l5_la_mesa: [
    plan('comedor_cerrado', 'C11,9,8,2 W6,3,1,4 W21,3,1,4 W6,13,1,4 C11,4,2,1 C17,4,2,1 C12,15,2,1'),
    plan('aparadores', 'C11,9,8,2 C8,5,1,3 C21,5,1,2 C8,12,1,3 C12,2,6,1 C12,17,5,1 W1,1,3,3 W24,1,3,3'),
    plan('casa_rota', 'C11,9,8,2 O4,3,4,3 O22,3,3,3 O5,14,4,3 W14,1,2,3 W14,16,2,3 C10,6,1,1 C19,6,1,1'),
  ],
  trono_l1_puente_convergencia: [
    plan('dos_puentes', 'O9,6,8,8 B9,8,8,1 B9,11,8,1 C7,7,1,2 C18,10,1,2'),
    plan('crucero', 'O6,1,3,6 O6,12,3,5 O17,1,3,6 O17,12,3,5 W12,12,2,2 C11,8,1,2 C14,10,1,2'),
    plan('fosos', 'O5,6,16,2 B7,6,2,2 B17,6,2,2 O5,12,16,2 B12,12,2,2 C10,9,2,1 C15,10,2,1'),
  ],
  trono_l2_salon_juramentos: [
    plan('bancadas', 'W7,6,3,1 W16,6,3,1 W7,11,3,1 W16,11,3,1 C12,8,3,1 C5,13,2,1'),
    plan('naves', 'W6,1,1,5 W18,1,1,6 W18,12,1,5 W6,12,1,5 C10,6,2,1 C14,10,3,1'),
    plan('pilares', 'W9,6,2,2 W15,6,2,2 W12,9,2,2 W8,12,2,2 W17,12,2,2 C5,6,1,2 C20,5,2,1'),
  ],
  // ---- Between acts. Los Diques
  diques_r1_caseta: [
    plan('sacos_dentro', 'W13,1,1,3 C4,3,1,1 C3,10,3,1 C14,10,2,1 C8,2,2,1'),
    plan('techo_caido', 'W5,2,3,1 W1,10,5,3 C13,3,2,2 C14,10,1,2'),
    plan('dos_piezas', 'W8,9,1,4 W14,1,1,4 C3,10,3,1 C11,11,3,1 C5,2,1,2'),
  ],
  diques_l1_monumento: [
    plan('losa_partida', 'O10,10,6,4 B12,10,2,4 C5,4,2,1 C19,4,2,1 W3,12,3,2 W20,12,3,2'),
    plan('explanada', 'C7,5,1,2 C18,5,1,2 C7,11,3,1 C16,11,3,1 W1,1,3,3 W22,1,3,3'),
    plan('agua_por_medio', 'O4,11,18,3 B12,11,2,3 C8,7,2,1 C16,7,2,1 W5,1,2,3 W19,1,2,3'),
  ],
  diques_l2_lavanderia: [
    plan('calderas', 'W8,4,2,2 W14,4,2,2 W8,10,2,2 W14,10,2,2 C11,4,2,1 C11,11,2,1 C19,7,1,2'),
    plan('tendederos', 'C5,3,1,3 C9,3,1,3 C13,3,1,3 C17,3,1,3 C7,10,1,3 C11,10,1,3 C15,10,1,3 C19,10,1,3'),
    plan('suelo_hundido', 'O8,5,7,5 B11,5,1,5 C5,3,2,1 C17,3,2,1 C5,12,2,1 C17,11,2,1 W20,1,3,3'),
  ],
  diques_l3_casco: [
    plan('de_costado', 'W5,5,12,1 W10,12,12,1 C7,8,2,1 C18,8,2,1 C13,9,2,1 C14,14,2,1 C22,4,1,2'),
    plan('tres_trozos', 'W5,5,3,4 W12,9,4,3 W20,4,3,3 C9,13,2,1 C18,13,2,1 C9,7,1,2 O4,13,3,3 O21,12,3,3'),
    plan('quilla', 'O6,8,16,3 B9,8,2,3 B17,8,2,3 W4,5,1,2 W23,12,1,3 C12,5,3,1 C12,13,3,1 C6,13,2,1'),
  ],
  diques_l4_compuertas: [
    plan('a_contramano', CHANNEL_PLANS.contrario),
    plan('derrumbe', CHANNEL_PLANS.derrumbe),
    plan('islas', CHANNEL_PLANS.islas),
  ],
  // ---- Puerto Cal
  cal_r1_apeadero: [
    plan('via_muerta', 'O5,11,10,2 C5,3,2,1 C12,3,2,1 W15,1,1,4'),
    plan('taquilla', 'W6,1,1,3 W13,9,1,4 C3,10,2,1 C15,3,2,1 C8,10,2,1'),
    plan('banco_corrido', 'C6,3,6,1 C5,10,6,1 W14,10,3,3 W14,1,3,3'),
  ],
  cal_l1_calle_mayor: [
    plan('barricada', 'W5,1,3,3 W14,1,3,4 W5,12,3,3 W14,11,3,4 C10,5,1,6 C24,5,1,2 C24,10,1,2'),
    plan('fachadas_caidas', 'W8,1,6,4 W4,11,5,4 W16,10,6,5 C6,6,2,1 C15,7,2,1 C24,4,1,3'),
    plan('zanja', 'O9,6,2,9 B9,8,2,2 O17,1,2,8 B17,6,2,2 C5,4,2,1 C13,11,2,1 C22,11,2,1 C13,4,1,2'),
  ],
  cal_l2_cafe: [
    plan('sin_barra', 'C3,3,1,2 C7,6,2,1 C13,6,2,1 C18,3,1,2 W1,10,4,3 W17,10,4,3'),
    plan('escenario', 'W4,3,3,2 W15,3,3,2 C5,8,1,2 C16,8,1,2 C10,7,2,1'),
    plan('techo_abajo', 'W1,1,6,3 W15,1,6,4 C4,7,2,1 C12,8,1,2 C17,8,2,1'),
  ],
  cal_l3_casas: [
    plan('patio_interior', 'W5,4,5,1 W5,4,1,4 W15,4,6,1 W20,4,1,4 W5,13,5,1 W15,13,6,1 C12,8,2,2'),
    plan('pared_medianera', 'W12,1,1,7 W12,11,1,6 W5,5,4,1 W16,5,5,1 W5,12,4,1 W16,12,5,1 C14,3,2,1'),
    plan('agujero_de_obus', 'O9,6,7,6 B12,6,1,6 W4,3,3,1 W18,3,4,1 W4,14,3,1 W18,14,4,1'),
  ],
  cal_l4_plaza: [
    plan('fuente_seca', 'O8,9,2,4 O20,9,2,4 W5,6,1,3 W24,6,1,3 W5,14,1,3 W24,14,1,3 C10,6,1,2 C19,6,1,2 C10,15,1,2 C19,15,1,2'),
    plan('soportales', 'W7,4,3,1 W20,4,3,1 W7,17,3,1 W20,17,3,1 C6,8,1,2 C23,8,1,2 C6,13,1,2 C23,13,1,2 C12,6,2,1 C16,15,2,1'),
    plan('mercado', 'C8,6,3,1 C19,6,3,1 C8,9,3,1 C19,12,3,1 C8,15,3,1 C19,15,3,1 W4,4,2,2 W24,4,2,2 W4,16,2,2 W24,16,2,2'),
  ],
  // ---- Pozo Once
  pozo_r1_bocamina: [
    plan('castillete', 'W7,2,2,2 W14,9,2,4 C4,10,1,2 C11,3,2,1'),
    plan('vagonetas', 'C6,3,2,1 C9,3,2,1 C6,10,2,1 C13,10,2,1 W15,1,1,3'),
    plan('entibado_roto', 'W1,1,4,3 W12,9,4,4 C7,10,2,1 C7,2,1,2'),
  ],
  pozo_l1_galeria: [
    plan('tres_curvas', 'W6,5,1,7 W12,1,1,7 W19,5,1,7 W25,1,1,6 C9,3,2,1 C15,10,2,1 C22,3,1,2'),
    plan('pilares', 'W6,3,2,2 W12,8,2,2 W12,3,2,2 W18,7,2,2 W18,3,2,2 W24,3,2,3 C6,9,2,1 C23,10,2,1'),
    plan('hundimiento', 'W5,1,6,3 W8,9,8,3 W15,1,5,4 W21,8,4,4 C6,6,1,2 C18,7,2,1 C24,3,2,1'),
  ],
  pozo_l2_osario: [
    plan('naves', 'W5,4,1,10 W10,2,1,9 W15,7,1,9 W21,3,1,9 O12,13,2,3'),
    plan('nichos', 'W4,4,3,1 W10,4,3,1 W16,4,3,1 W22,4,3,1 W4,12,3,1 W10,12,3,1 W20,12,3,1 W13,8,2,2'),
    plan('desplome', 'W4,3,4,2 W13,2,3,5 W21,5,3,4 W5,12,5,2 O12,10,4,3 B13,10,1,3 W21,13,3,2'),
  ],
  pozo_l3_cuerdas: [
    plan('garganta', 'O5,6,12,8 B8,6,1,8 B13,6,1,8 W2,15,3,2 W17,2,3,2 W3,4,1,2'),
    plan('media_luna', 'O4,7,9,8 B7,7,1,8 W15,5,3,2 W16,10,2,3 W3,3,2,1 W3,17,3,1'),
    plan('pasarelas', 'O6,5,10,10 B6,9,10,1 B10,5,2,10 W2,2,2,2 W18,6,2,2 W2,15,2,2'),
  ],
  pozo_l4_maquina: [
    plan('corazon', 'W5,3,2,3 W21,3,2,3 W5,12,2,3 W21,12,2,3 O9,13,3,3 O16,13,3,3 C10,4,1,2 C17,4,1,2'),
    plan('costillas', 'W5,2,1,4 W9,2,1,3 W18,2,1,3 W22,2,1,4 W5,12,1,4 W9,13,1,3 W18,13,1,3 W22,12,1,4'),
    plan('orillas', 'O2,2,4,4 O22,2,4,4 O2,13,6,3 O20,13,6,3 W9,4,1,1 W18,4,1,1 W10,12,1,2 W17,12,1,2'),
  ],
};
