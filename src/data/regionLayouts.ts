/**
 * Hand-made floor plans of the rooms that change between outings (`docs/design/DIRECCION.md`, "Variabilidad").
 * The plan drawn in the LDtk map is always one more option. Doors, levers, nodes and hidden walls never move.
 *
 * A plan is a list of stamps `<kind>x,y,w,h` in cells, painted in order over the empty room:
 * W wall, O pit, B bridge, C cover, V live conduit, P phase gate.
 */
export interface RegionLayoutPlan {
  readonly id: string;
  readonly stamps: string;
}

const plan = (id: string, stamps: string): RegionLayoutPlan => ({ id, stamps });

export const REGION_LAYOUTS: Readonly<Record<string, readonly RegionLayoutPlan[]>> = {
  // ---- Act 1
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
};
