/**
 * What each room is made of, and what other places got into it. The first look of a room is its own; its
 * other three shapes (`regionLayouts.ts`) each bring a different place in, so the next outing changes more than walls.
 */
import { floorMark, makeLook, type BreachText, type RoomLook } from './regionThemes';

const ROOMS: Readonly<Record<string, RoomLook>> = {
  // Act 1: from the bunker at the back to the last thing the Pact built
  bastion_r1_casamata_sur: makeLook('bastion', 'halves', { patches: ['tile', 'plate'], path: 'plate', sign: 'CASAMATA', marks: [floorMark('number', [16, 11], undefined, 'R1'), floorMark('drain', [9, 5]), floorMark('cables', [2, 3], [19, 13])] }),
  bastion_b1_puerta_dique: makeLook('port', 'nave', { ground: 'mud', path: 'concrete', patches: ['seabed', 'ash'], face: 'concrete', top: 'roof', edge: 'wire', sign: 'DIQUE', marks: [floorMark('ruts', [1, 7], [24, 9]), floorMark('footprints', [2, 14], [21, 4]), floorMark('crater', [17, 14])] }),
  bastion_s1_trinchera_norte: makeLook('bastion', 'bands', { ground: 'mud', patches: ['concrete', 'mud'], face: 'corrugated', sign: 'TRAMO I', marks: [floorMark('crater', [17, 4]), floorMark('crater', [5, 12]), floorMark('cables', [2, 2], [21, 5])] }),
  bastion_b2_patio_municion: makeLook('bastion', 'cross'),
  bastion_s2_conducto_aceite: makeLook('bastion', 'nave', { ground: 'plate', path: 'concrete', patches: ['plate', 'mud'], face: 'ironwall', decor: ['pipe', 'gauge', 'pipe', 'vent'], edge: 'pipes', sign: 'ACEITE', marks: [floorMark('drain', [6, 11]), floorMark('drain', [17, 5]), floorMark('cables', [2, 13], [21, 10])] }),
  bastion_r2_puesto_relevo: makeLook('hospital', 'plaza', { ground: 'concrete', path: 'tile', patches: ['mud', 'tile'], edge: 'bags', sign: 'RELEVO', marks: [floorMark('ruts', [10, 1], [11, 15]), floorMark('number', [4, 12], undefined, 'R2')] }),
  bastion_b3_galeria_pistones: makeLook('bastion', 'cross', { ground: 'plate', path: 'concrete', patches: ['slag', 'plate'], face: 'ironwall', pit: 'melt', edge: 'pipes', decor: ['gauge', 'pipe', 'chain', 'vent'], sign: 'PISTONES', marks: [floorMark('rails', [2, 14], [10, 14]), floorMark('cables', [16, 2], [26, 14])] }),
  bastion_s3_pasarela_compuerta: makeLook('vanguard', 'bands', { sign: 'COMPUERTA', marks: [floorMark('drain', [6, 11]), floorMark('drain', [18, 5]), floorMark('ruts', [2, 8], [22, 7])] }),
  bastion_b4_antesala_monolito: makeLook('vanguard', 'nave', { ground: 'concrete', path: 'armor', patches: ['plate', 'mud'], sign: 'ANTESALA', marks: [floorMark('ruts', [2, 9], [20, 8]), floorMark('cables', [2, 13], [20, 3])] }),
  bastion_b4_nucleo_monolito: makeLook('vanguard', 'ring', { patches: ['slag', 'plate'], edge: 'pipes', decor: ['hatch', 'gauge', 'junction'], marks: [floorMark('drain', [14, 10]), floorMark('cables', [2, 2], [12, 9]), floorMark('cables', [25, 17], [16, 11])] }),
  // Act 2: Namar's foundry under the wall, the homes of its people and what they found below
  outpost_gate: makeLook('foundry', 'plaza', { ground: 'mud', path: 'firebrick', patches: ['plate', 'ash'], sign: 'NAMAR', marks: [floorMark('rails', [1, 11], [23, 11])] }),
  // The founders' row: brick because they baked their own houses
  ruined_courtyard: makeLook('civil', 'halves', { ground: 'mud', path: 'firebrick', patches: ['parquet', 'ash'], face: 'brick', trim: 'concrete', decor: ['boards', 'boards', 'pipe'], marks: [floorMark('crater', [17, 9]), floorMark('rails', [14, 1], [14, 18]), floorMark('cables', [3, 14], [20, 17])] }),
  sunken_aqueduct: makeLook('aqueduct', 'nave', { marks: [floorMark('drain', [5, 5]), floorMark('drain', [22, 14])] }),
  foundry_watch: makeLook('foundry', 'cross', { ground: 'plate', path: 'firebrick', sign: 'COLADA 4', marks: [floorMark('rails', [12, 13], [12, 17]), floorMark('cables', [2, 2], [23, 3])] }),
  slag_crossroads: makeLook('foundry', 'ring', { patches: ['slag', 'slag'], marks: [floorMark('rails', [1, 5], [28, 5]), floorMark('crater', [6, 11])] }),
  flooded_catacomb_entry: makeLook('ancient', 'cross', { pit: 'flood', path: 'ashlar', patches: ['mud', 'ashlar'], decor: ['niche', 'moss', 'niche'], litter: ['reeds', 'stones'], marks: [] }),
  obsidian_bridge: makeLook('foundry', 'bands', { ground: 'slag', patches: ['firebrick', 'slag'], decor: ['chain', 'furnace', 'pipe'], marks: [floorMark('cables', [2, 14], [28, 13])] }),
  crucible_sanctum: makeLook('foundry', 'plaza', { ground: 'basalt', path: 'firebrick', patches: ['plate', 'slag'], decor: ['furnace', 'chain'], sign: 'CRISOL', marks: [floorMark('rails', [1, 9], [25, 9]), floorMark('cables', [3, 14], [22, 14])] }),
  architect_forge_arena: makeLook('foundry', 'ring', { decor: ['furnace', 'gauge', 'furnace', 'chain'], sign: 'HORNADA', marks: [floorMark('rails', [1, 12], [30, 12]), floorMark('drain', [16, 12])] }),
  // The loading shaft: each floor older and hotter than the one above, down to the first stone Namar put
  descenso_p1: makeLook('foundry', 'halves', { ground: 'plate', path: 'firebrick', patches: ['ash', 'concrete'], face: 'corrugated', decor: ['chain', 'hatch', 'pipe', 'chain'], sign: 'CARGA', marks: [floorMark('rails', [1, 7], [22, 7]), floorMark('number', [19, 12], undefined, '1')] }),
  descenso_p2: makeLook('foundry', 'nave', { ground: 'ash', path: 'plate', patches: ['slag', 'ash'], face: 'ironwall', decor: ['pipe', 'vent', 'chain', 'pipe'], litter: ['rubble', 'scrap', 'shoes'], sign: 'CARBONERA', marks: [floorMark('rails', [2, 4], [25, 4]), floorMark('ruts', [4, 11], [23, 12]), floorMark('number', [21, 13], undefined, '2')] }),
  descenso_p3: makeLook('foundry', 'plaza', { ground: 'firebrick', path: 'plate', patches: ['ash', 'slag'], face: 'brick', decor: ['chain', 'gauge', 'chain', 'vent'], litter: ['shoes', 'rubble', 'shoes', 'belts'], sign: 'PESAJE', marks: [floorMark('inlay', [12, 8]), floorMark('drain', [6, 12]), floorMark('drain', [18, 5]), floorMark('number', [20, 14], undefined, '3')] }),
  // The line: two hundred metres of people who kept their place
  descenso_p4: makeLook('ancient', 'nave', { ground: 'basalt', path: 'firebrick', patches: ['ash', 'ash'], face: 'brick', trim: 'basalt', decor: ['niche', 'niche', 'chain'], litter: ['shoes', 'letters', 'shoes', 'suitcase'], marks: [floorMark('footprints', [2, 5], [41, 6]), floorMark('footprints', [3, 7], [40, 5])] }),
  descenso_fogon: makeLook('foundry', 'plaza', { ground: 'firebrick', path: 'firebrick', patches: ['ash', 'ash'], face: 'brick', decor: [], litter: ['rubble', 'scrap', 'rubble'], marks: [] }),
  // Act 3: glass hanging over the frost, a ward that froze and the plant underneath
  sanctum_threshold: makeLook('citadel', 'plaza', { marks: [floorMark('inlay', [12, 8])] }),
  capacitor_nave: makeLook('citadel', 'nave', { ground: 'pane', path: 'frost', patches: ['frost', 'shard'], marks: [floorMark('cables', [2, 3], [21, 4])] }),
  phase_cloister: makeLook('citadel', 'ring', { patches: ['shard', 'pane'], marks: [floorMark('inlay', [14, 10])] }),
  // The room of the forty-one beds
  relay_overlook: makeLook('citadel', 'cross', { path: 'tile', patches: ['tile', 'frost'], face: 'tilewall', cover: 'hospital', decor: ['triage', 'frost_window', 'needles'], litter: ['bandages', 'drift', 'shoes'], marks: [floorMark('footprints', [12, 15], [12, 2])] }),
  static_promenade: makeLook('citadel', 'bands', { patches: ['pane', 'shard'], marks: [floorMark('footprints', [3, 18], [25, 3])] }),
  clockwork_vault_entry: makeLook('ancient', 'plaza', { path: 'plate', patches: ['frost', 'basalt'], decor: ['niche', 'gauge', 'chain'], pit: 'frostvoid', marks: [floorMark('cables', [2, 4], [21, 12])] }),
  resonator_causeway: makeLook('citadel', 'nave', { patches: ['shard', 'frost'], marks: [floorMark('footprints', [4, 13], [24, 14])] }),
  sovereign_spire_arena: makeLook('citadel', 'ring', { ground: 'pane', path: 'frost', marks: [floorMark('inlay', [17, 12])] }),
  // Act 4: the Salinar under the rain
  cenizas_r1_tercer_poste: makeLook('salinar', 'cross', { sign: 'SALINAR 9 KM', marks: [floorMark('ruts', [1, 8], [21, 8]), floorMark('rows', [2, 11])] }),
  cenizas_l1_trinchera_caidos: makeLook('salinar', 'bands', { ground: 'mud', path: 'corrugated', patches: ['ash', 'furrow'], face: 'corrugated', top: 'mud', edge: 'bags', cover: 'war', decor: ['wire', 'triage'], litter: ['bags', 'shoes', 'letters', 'husks'], marks: [floorMark('crater', [5, 4]), floorMark('crater', [20, 13]), floorMark('crater', [21, 4])] }),
  cenizas_l2_refineria_plagada: makeLook('works', 'halves', { patches: ['mud', 'ash'], sign: 'REFINERÍA', marks: [floorMark('drain', [6, 8]), floorMark('cables', [10, 2], [24, 7]), floorMark('rails', [2, 16], [22, 16])] }),
  cenizas_l3_bastion_ceniza: makeLook('vanguard', 'plaza', { ground: 'ash', path: 'asphalt', patches: ['mud', 'armor'], face: 'concrete', edge: 'bags', sign: 'KM 9', marks: [floorMark('crater', [17, 13]), floorMark('ruts', [1, 8], [25, 8])] }),
  // A barn: the farmers put the boards down so the carts would not sink
  cenizas_r2_puesto_lluvia: makeLook('salinar', 'plaza', { ground: 'mud', path: 'plank', patches: ['furrow', 'ash'], marks: [floorMark('ruts', [10, 1], [10, 15]), floorMark('rows', [15, 11])], materialReason: 'a barn: the farmers put the boards down' }),
  cenizas_l4_crater_eclipse: makeLook('salinar', 'ring', { ground: 'ash', path: 'slag', patches: ['furrow', 'mud'], marks: [floorMark('crater', [13, 9]), floorMark('crater', [6, 14]), floorMark('crater', [20, 5])] }),
  // The town hall of the Salinar, with everything a town pays for
  cenizas_l5_tribunal: makeLook('civil', 'nave', { ground: 'marble', path: 'marble', patches: ['ash', 'mud'], face: 'brick', decor: ['boards', 'portrait', 'window'], litter: ['letters', 'letters', 'rubble', 'shoes'], sign: 'TRIBUNAL', marks: [floorMark('inlay', [13, 12]), floorMark('crater', [5, 14])] }),
  cenizas_l6_deposito: makeLook('works', 'cross', { ground: 'concrete', path: 'asphalt', patches: ['plate', 'ash'], cover: 'war', sign: 'DEPÓSITO', marks: [floorMark('rails', [1, 16], [27, 16]), floorMark('ruts', [13, 1], [13, 19]), floorMark('number', [20, 3], undefined, '9')] }),
  // Act 5: somebody else's house at dinner time
  trono_r1_antesala: makeLook('house', 'plaza', { marks: [floorMark('rug', [11, 9], [6, 4])] }),
  trono_l1_puente_convergencia: makeLook('house', 'nave', { ground: 'marble', path: 'carpet', patches: ['parquet', 'marble'], marks: [floorMark('inlay', [13, 13])] }),
  trono_l2_salon_juramentos: makeLook('house', 'ring', { ground: 'marble', path: 'parquet', patches: ['marble', 'parquet'], marks: [floorMark('rug', [13, 9], [8, 6])] }),
  trono_l3_atrio_vacio: makeLook('house', 'cross', { ground: 'parquet', path: 'marble', patches: ['parquet', 'marble'], decor: ['clock', 'portrait', 'clock', 'home_window'], marks: [floorMark('inlay', [13, 9])] }),
  trono_l4_umbral_marga: makeLook('house', 'halves', { ground: 'parquet', path: 'carpet', patches: ['marble', 'parquet'], marks: [floorMark('rug', [7, 6], [6, 4]), floorMark('rug', [19, 6], [6, 4])] }),
  trono_l5_la_mesa: makeLook('house', 'plaza', { path: 'parquet', ground: 'parquet', patches: ['marble', 'marble'], cover: 'table', litter: ['letters', 'plates'], marks: [floorMark('rug', [14, 10], [16, 9])] }),
  // Los Diques: the sea that was let in on purpose, and what it did to its own side
  diques_r1_caseta: makeLook('port', 'plaza', { ground: 'concrete', path: 'plate', patches: ['mud', 'seabed'], edge: 'pipes', decor: ['gauge', 'pipe', 'window', 'pipe'], sign: 'COMPUERTAS', marks: [floorMark('drain', [15, 10]), floorMark('ruts', [1, 7], [18, 7])] }),
  diques_l1_monumento: makeLook('aqueduct', 'nave', { ground: 'ashlar', path: 'marble', patches: ['seabed', 'mud'], litter: ['stones', 'shoes', 'letters', 'reeds'], marks: [floorMark('inlay', [13, 5]), floorMark('footprints', [3, 8], [22, 8])] }),
  diques_l2_lavanderia: makeLook('hospital', 'bands', { ground: 'tile', path: 'seabed', patches: ['tile', 'mud'], decor: ['pipe', 'window', 'pipe', 'gauge'], litter: ['shoes', 'bandages', 'letters', 'shoes'], pit: 'flood', sign: 'LAVANDERÍA', marks: [floorMark('drain', [12, 8]), floorMark('drain', [6, 12]), floorMark('cables', [2, 2], [21, 4])] }),
  diques_l3_casco: makeLook('port', 'halves', { patches: ['hull', 'mud'], litter: ['nets', 'scrap', 'shoes', 'belts'], sign: 'S. ELMO', marks: [floorMark('crater', [14, 15]), floorMark('ruts', [4, 2], [4, 16]), floorMark('footprints', [24, 3], [24, 14])] }),
  diques_l4_compuertas: makeLook('works', 'nave', { ground: 'seabed', path: 'concrete', patches: ['mud', 'seabed'], face: 'ironwall', edge: 'pipes', cover: 'port', decor: ['chain', 'gauge', 'pipe', 'grille'], litter: ['nets', 'stones', 'reeds', 'shoes'], sign: 'N 11', marks: [floorMark('drain', [8, 9]), floorMark('number', [20, 14], undefined, '1'), floorMark('number', [33, 3], undefined, '2'), floorMark('number', [46, 14], undefined, '3')] }),
  // Puerto Cal: everything that burns was burnt
  cal_r1_apeadero: makeLook('works', 'plaza', { ground: 'concrete', path: 'tile', patches: ['ash', 'mud'], face: 'concrete', sign: 'PUERTO CAL', litter: ['suitcase', 'letters', 'shoes', 'husks'], marks: [floorMark('rails', [1, 12], [18, 12]), floorMark('rug', [9, 7], [3, 2])] }),
  cal_l1_calle_mayor: makeLook('civil', 'nave', { ground: 'cobble', path: 'ash', patches: ['ash', 'cobble'], face: 'brick', edge: 'stones', pit: 'trench', decor: ['boards', 'window', 'boards', 'pipe'], sign: 'CALLE MAYOR', marks: [floorMark('crater', [17, 11]), floorMark('crater', [8, 5]), floorMark('rails', [1, 8], [28, 8])] }),
  cal_l2_cafe: makeLook('civil', 'plaza', { ground: 'tile', path: 'tile', patches: ['ash', 'tile'], decor: ['portrait', 'clock', 'boards', 'window'], litter: ['letters', 'plates', 'rubble'], sign: 'CAFÉ', marks: [floorMark('rows', [4, 3]), floorMark('footprints', [10, 12], [11, 4])] }),
  cal_l3_casas: makeLook('civil', 'cross', { ground: 'ash', path: 'parquet', patches: ['parquet', 'ash'], decor: ['boards', 'boards', 'home_window', 'boards'], litter: ['rubble', 'plates', 'rubble', 'shoes'], marks: [floorMark('crater', [13, 9]), floorMark('crater', [21, 13]), floorMark('rug', [4, 5], [3, 2])] }),
  cal_l4_plaza: makeLook('civil', 'ring', { ground: 'cobble', path: 'cobble', patches: ['ash', 'ash'], face: 'brick', edge: 'stones', pit: 'night', decor: ['window', 'boards', 'clock', 'window'], litter: ['rubble', 'shoes', 'letters'], marks: [floorMark('crater', [15, 11]), floorMark('inlay', [15, 5]), floorMark('ruts', [1, 11], [28, 11])] }),
  // Pozo Once: a mine, then what the mine found, then what was listening
  pozo_r1_bocamina: makeLook('bastion', 'halves', { ground: 'mud', path: 'concrete', patches: ['ash', 'concrete'], face: 'corrugated', pit: 'night', sign: 'POZO 11', litter: ['tarp', 'shoes', 'scrap', 'rubble'], marks: [floorMark('rails', [1, 9], [18, 6]), floorMark('ruts', [2, 2], [9, 12])] }),
  pozo_l1_galeria: makeLook('bastion', 'nave', { ground: 'basalt', path: 'mud', patches: ['mud', 'ash'], top: 'basalt', face: 'corrugated', edge: 'stones', pit: 'night', decor: ['pipe', 'junction', 'boards'], litter: ['rubble', 'stones', 'scrap', 'shoes'], marks: [floorMark('rails', [1, 6], [30, 9]), floorMark('cables', [2, 2], [29, 3])] }),
  pozo_l2_osario: makeLook('ancient', 'bands', { ground: 'ash', path: 'basalt', patches: ['basalt', 'ash'], litter: ['stones', 'shoes', 'stones', 'rubble'], marks: [floorMark('footprints', [2, 9], [17, 15])] }),
  pozo_l3_cuerdas: makeLook('ancient', 'ring', { path: 'ash', patches: ['ash', 'ash'], marks: [floorMark('cables', [11, 2], [11, 17]), floorMark('crater', [18, 13])] }),
  pozo_l4_maquina: makeLook('ancient', 'plaza', { ground: 'basalt', path: 'marble', patches: ['basalt', 'ash'], litter: ['stones'], marks: [floorMark('inlay', [14, 9])] }),
  // Only for whoever chose the route. La línea: the best the Pact had, left where it stood
  ruta2_linea: makeLook('vanguard', 'plaza', { ground: 'concrete', path: 'armor', patches: ['slag', 'plate'], sign: 'POSICIÓN 4', marks: [floorMark('cables', [12, 3], [21, 13]), floorMark('crater', [5, 9]), floorMark('ruts', [1, 7], [20, 14])] }),
  ruta3_linea: makeLook('vanguard', 'cross', { path: 'frost', patches: ['frost', 'concrete'], litter: ['belts', 'drift', 'letters', 'bags'], sign: 'RELEVO 0', marks: [floorMark('footprints', [5, 2], [18, 13]), floorMark('number', [12, 7], undefined, '0')] }),
  ruta4_linea: makeLook('bastion', 'nave', { ground: 'ash', path: 'corrugated', patches: ['mud', 'furrow'], face: 'corrugated', edge: 'bags', sign: 'COTA 64', marks: [floorMark('crater', [4, 12]), floorMark('crater', [20, 5]), floorMark('cables', [2, 2], [21, 14])] }),
  ruta5_linea: makeLook('bastion', 'bands', { ground: 'mud', path: 'plate', patches: ['concrete', 'ash'], edge: 'wire', cover: 'front', sign: 'AQUÍ', marks: [floorMark('crater', [4, 11]), floorMark('crater', [19, 11]), floorMark('ruts', [4, 14], [19, 14])] }),
  // La orilla: somebody lives here and is not in
  ruta2_orilla: makeLook('civil', 'plaza', { ground: 'tile', path: 'parquet', patches: ['parquet', 'tile'], face: 'brick', decor: ['shelf', 'portrait', 'pipe', 'shelf'], litter: ['shoes', 'plates'], marks: [floorMark('rug', [12, 5], [4, 3])] }),
  ruta3_orilla: makeLook('port', 'nave', { ground: 'hull', path: 'plate', patches: ['hull', 'seabed'], litter: ['nets', 'shoes'], decor: ['porthole', 'chain', 'porthole'], sign: 'LA PACIENCIA', marks: [floorMark('rug', [6, 6], [4, 2])] }),
  ruta4_orilla: makeLook('civil', 'halves', { ground: 'parquet', path: 'plank', patches: ['tile', 'parquet'], face: 'wallpaper', decor: ['shelf', 'home_window', 'clock', 'shelf'], litter: ['plates', 'toy', 'shoes'], marks: [floorMark('rug', [12, 5], [5, 3])] }),
  ruta5_orilla: makeLook('civil', 'cross', { ground: 'parquet', path: 'carpet', patches: ['parquet', 'tile'], decor: ['portrait', 'home_window', 'shelf'], litter: ['toy', 'letters'], marks: [floorMark('rug', [5, 6], [4, 3])] }),
  // El umbral: rooms made for two, with nobody left to share them
  ruta2_umbral: makeLook('ancient', 'cross', { patches: ['ash', 'slag'], marks: [floorMark('inlay', [10, 7])] }),
  ruta3_umbral: makeLook('ancient', 'bands', { path: 'frost', patches: ['frost', 'basalt'], decor: ['niche', 'gauge', 'niche'], pit: 'frostvoid', marks: [floorMark('inlay', [7, 7])] }),
  ruta4_umbral: makeLook('ancient', 'nave', { ground: 'ash', path: 'basalt', patches: ['basalt', 'mud'], litter: ['stones', 'husks'], marks: [floorMark('inlay', [16, 6])] }),
  ruta5_umbral: makeLook('ancient', 'plaza', { path: 'marble', patches: ['marble', 'basalt'], decor: ['niche', 'portrait', 'niche'], marks: [floorMark('inlay', [10, 7])] }),
  // The way out
  sector_a: makeLook('bastion', 'plaza', { ground: 'mud', path: 'corrugated', patches: ['concrete', 'ash'], pit: 'flood', marks: [floorMark('ruts', [1, 8], [23, 8])] }),
  sector_b: makeLook('foundry', 'halves', { ground: 'concrete', path: 'firebrick', patches: ['mud', 'slag'], marks: [floorMark('crater', [20, 10])] }),
  sector_c: makeLook('aqueduct', 'cross', { path: 'concrete', patches: ['mud', 'ashlar'], pit: 'night', marks: [floorMark('drain', [4, 9])] }),
};

/** One for each of the other shapes of the room. The munitions yard is painted by hand and stays whole. */
const BREACHES: Readonly<Record<string, readonly [BreachText, BreachText, BreachText]>> = {
  // The front is close: wards that moved in one night, a school with a bunker in it, armour that came to die here
  bastion_r1_casamata_sur: ['hospital:e:45', 'civil:w:38', 'vanguard:n:42'],
  bastion_b1_puerta_dique: ['vanguard:e:45', 'bastion:w:50', 'port:s:48'],
  bastion_s1_trinchera_norte: ['civil:e:42', 'hospital:w:40', 'vanguard:n:45'],
  bastion_s2_conducto_aceite: ['port:s:42', 'vanguard:e:46', 'hospital:w:38'],
  bastion_r2_puesto_relevo: ['civil:n:42', 'bastion:e:46', 'port:w:40'],
  bastion_b3_galeria_pistones: ['foundry:e:50', 'vanguard:w:40', 'port:n:40'],
  bastion_s3_pasarela_compuerta: ['port:w:48', 'bastion:e:44', 'hospital:n:38'],
  bastion_b4_antesala_monolito: ['hospital:w:40', 'ancient:e:42', 'civil:s:38'],
  bastion_b4_nucleo_monolito: ['ancient:n:40', 'port:e:36', 'foundry:s:40'],
  // The deeper they dug the less of it was theirs
  outpost_gate: ['bastion:w:46', 'civil:e:42', 'hospital:n:40'],
  ruined_courtyard: ['foundry:e:48', 'hospital:w:44', 'vanguard:n:40'],
  sunken_aqueduct: ['ancient:e:48', 'port:w:44', 'civil:n:36'],
  foundry_watch: ['vanguard:w:42', 'ancient:s:40', 'civil:e:38'],
  slag_crossroads: ['ancient:n:42', 'bastion:w:44', 'hospital:e:38'],
  flooded_catacomb_entry: ['aqueduct:w:50', 'port:e:42', 'hospital:s:40'],
  obsidian_bridge: ['ancient:e:48', 'aqueduct:w:42', 'vanguard:s:38'],
  crucible_sanctum: ['ancient:s:44', 'aqueduct:e:40', 'civil:w:36'],
  architect_forge_arena: ['ancient:e:44', 'bastion:w:42', 'civil:n:34'],
  // The glass grew over whatever was there
  sanctum_threshold: ['vanguard:w:44', 'hospital:e:42', 'ancient:n:40'],
  capacitor_nave: ['ancient:e:46', 'vanguard:w:40', 'port:s:38'],
  phase_cloister: ['hospital:n:42', 'civil:e:40', 'ancient:w:44'],
  relay_overlook: ['hospital:s:48', 'vanguard:e:42', 'ancient:w:40'],
  static_promenade: ['civil:w:44', 'ancient:s:42', 'bastion:e:44'],
  clockwork_vault_entry: ['citadel:e:48', 'foundry:w:42', 'vanguard:n:38'],
  resonator_causeway: ['ancient:w:46', 'port:e:42', 'hospital:n:36'],
  sovereign_spire_arena: ['civil:e:40', 'ancient:s:42', 'vanguard:w:38'],
  // Fields, and the war that crossed them on its way home
  cenizas_r1_tercer_poste: ['civil:e:42', 'bastion:n:42', 'works:w:44'],
  cenizas_l1_trinchera_caidos: ['hospital:e:44', 'civil:w:42', 'vanguard:n:42'],
  cenizas_l2_refineria_plagada: ['port:w:46', 'salinar:e:48', 'ancient:s:38'],
  cenizas_l3_bastion_ceniza: ['civil:s:44', 'hospital:w:42', 'salinar:e:46'],
  cenizas_r2_puesto_lluvia: ['civil:w:46', 'hospital:n:42', 'works:e:42'],
  cenizas_l4_crater_eclipse: ['ancient:e:46', 'civil:n:40', 'vanguard:w:42'],
  cenizas_l5_tribunal: ['bastion:e:46', 'salinar:w:42', 'hospital:s:42'],
  cenizas_l6_deposito: ['vanguard:e:46', 'port:w:44', 'salinar:n:42'],
  // The house is perfect. What it was made from shows through the cracks
  trono_r1_antesala: ['bastion:e:34', 'hospital:w:34', 'ancient:n:32'],
  trono_l1_puente_convergencia: ['port:s:38', 'vanguard:e:36', 'foundry:w:34'],
  trono_l2_salon_juramentos: ['hospital:e:36', 'citadel:n:36', 'bastion:w:36'],
  trono_l3_atrio_vacio: ['ancient:w:40', 'salinar:e:38', 'port:n:34'],
  trono_l4_umbral_marga: ['salinar:w:40', 'ancient:e:40', 'hospital:s:36'],
  trono_l5_la_mesa: ['ancient:n:28', 'vanguard:s:28', 'foundry:n:28'],
  // The brine carried whole rooms from one side of the line to the other
  diques_r1_caseta: ['bastion:w:44', 'civil:e:40', 'aqueduct:n:42'],
  diques_l1_monumento: ['port:s:46', 'bastion:e:42', 'civil:w:36'],
  diques_l2_lavanderia: ['civil:e:46', 'port:w:46', 'bastion:n:40'],
  diques_l3_casco: ['hospital:e:44', 'vanguard:w:46', 'aqueduct:s:42'],
  diques_l4_compuertas: ['aqueduct:e:48', 'vanguard:w:42', 'port:s:46'],
  // Whoever held the street last left their walls in it
  cal_r1_apeadero: ['civil:e:46', 'port:w:42', 'bastion:n:42'],
  cal_l1_calle_mayor: ['bastion:w:46', 'port:e:44', 'hospital:n:40'],
  cal_l2_cafe: ['bastion:e:42', 'hospital:w:44', 'works:n:38'],
  cal_l3_casas: ['port:e:44', 'bastion:w:44', 'hospital:s:42'],
  cal_l4_plaza: ['bastion:n:40', 'port:s:44', 'vanguard:e:42'],
  // The mine and what it broke into are never cut at the same place
  pozo_r1_bocamina: ['works:w:46', 'ancient:e:42', 'civil:n:36'],
  pozo_l1_galeria: ['ancient:e:50', 'works:w:44', 'hospital:n:34'],
  pozo_l2_osario: ['bastion:w:42', 'works:n:38', 'hospital:e:36'],
  pozo_l3_cuerdas: ['foundry:n:36', 'bastion:e:42', 'port:w:36'],
  pozo_l4_maquina: ['house:s:30', 'bastion:w:36', 'citadel:e:36'],
  sector_a: ['port:e:46', 'civil:w:40', 'vanguard:n:42'],
  sector_b: ['ancient:w:42', 'bastion:e:44', 'port:s:40'],
  sector_c: ['civil:w:40', 'citadel:e:44', 'vanguard:n:40'],
};

/** A room without its own entry takes the look of the wall, so a new map is never a bare grid. */
export function getRoomLook(sectorId: string): RoomLook {
  return ROOMS[sectorId] ?? ROOMS.bastion_s1_trinchera_norte;
}

export function hasOwnRoomLook(sectorId: string): boolean {
  return sectorId in ROOMS;
}

/** What got into the room in each of its shapes. Shape 0 is the room as it was built. */
export function getRoomBreach(sectorId: string, shape: number): BreachText | null {
  return BREACHES[sectorId]?.[shape - 1] ?? null;
}
