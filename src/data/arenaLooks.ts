/**
 * What the rooms of a run are made of, one look for each architectural theme. They share materials, walls and objects
 * with the connected maps (`regionThemes.ts`), so both kinds of room belong to the same place of the story.
 */
import type { RoomVisualTheme } from '../core/types';
import { floorMark as mark, makeLook, type RoomLook } from './regionThemes';

export const ARENA_LOOKS: Readonly<Record<RoomVisualTheme, RoomLook>> = {
  // Act 1: the wall
  tech_server_vault: makeLook('bastion', 'ring', { ground: 'plate', path: 'concrete', patches: ['cobble', 'plate'], face: 'ironwall', edge: 'pipes', decor: ['gauge', 'pipe', 'vent', 'window'], litter: ['scrap', 'shells', 'letters'], marks: [mark('cables', [3, 3], [19, 12]), mark('drain', [6, 10])] }),
  tech_maintenance_bay: makeLook('bastion', 'halves', { ground: 'concrete', path: 'cobble', patches: ['plank', 'plate'], decor: ['pipe', 'chain', 'window', 'vent'], litter: ['scrap', 'rubble', 'tarp', 'shells'], marks: [mark('rails', [2, 11], [22, 11]), mark('drain', [15, 4]), mark('number', [6, 4], undefined, '9')] }),
  tech_reactor_gallery: makeLook('bastion', 'nave', { ground: 'cobble', path: 'plate', patches: ['concrete', 'plate'], decor: ['window', 'gauge', 'pipe'], marks: [mark('cables', [2, 2], [21, 5]), mark('inlay', [11, 7])] }),
  tech_outskirts_gate: makeLook('bastion', 'bands', { ground: 'mud', path: 'cobble', patches: ['plank', 'ash'], decor: ['window', 'boards', 'wire'], litter: ['bags', 'shells', 'rubble', 'shoes'], marks: [mark('ruts', [1, 7], [22, 8]), mark('crater', [17, 11]), mark('crater', [6, 4])] }),
  // Act 2: Namar's foundry
  lava_basalt_bridge: makeLook('foundry', 'bands', { ground: 'cobble', path: 'plate', patches: ['firebrick', 'slag'], decor: ['chain', 'pipe', 'furnace'], marks: [mark('cables', [2, 3], [21, 10])] }),
  lava_sunken_forge: makeLook('foundry', 'plaza', { ground: 'firebrick', path: 'plate', patches: ['slag', 'firebrick'], marks: [mark('rails', [2, 11], [22, 11]), mark('drain', [5, 4])] }),
  lava_magma_chamber: makeLook('foundry', 'ring', { ground: 'slag', path: 'firebrick', patches: ['slag', 'plate'], decor: ['furnace', 'furnace', 'gauge'], marks: [mark('crater', [18, 4])] }),
  lava_slag_foundry: makeLook('foundry', 'halves', { ground: 'plate', path: 'firebrick', patches: ['slag', 'cobble'], marks: [mark('rails', [2, 3], [22, 3]), mark('ruts', [2, 9], [21, 10])] }),
  // Act 3: glass over the frost
  ice_fractured_glacier: makeLook('citadel', 'bands', { ground: 'frost', path: 'pane', patches: ['shard', 'frost'], marks: [mark('footprints', [3, 12], [20, 3])] }),
  ice_prismatic_gallery: makeLook('citadel', 'nave', { ground: 'pane', path: 'frost', patches: ['shard', 'pane'], marks: [mark('inlay', [11, 7])] }),
  ice_frozen_vault: makeLook('citadel', 'plaza', { ground: 'plate', path: 'pane', patches: ['frost', 'frost'], decor: ['clock', 'needles', 'frost_window'], marks: [mark('cables', [2, 3], [20, 11])] }),
  ice_cryo_observatory: makeLook('citadel', 'ring', { ground: 'frost', path: 'pane', patches: ['pane', 'frost'], marks: [mark('inlay', [11, 7])] }),
  // Act 4: the Salinar
  toxic_spore_nursery: makeLook('salinar', 'cross', { marks: [mark('rows', [3, 3]), mark('rows', [14, 10]), mark('ruts', [2, 7], [21, 7])] }),
  toxic_corrosive_drain: makeLook('works', 'nave', { ground: 'asphalt', path: 'plate', patches: ['mud', 'ash'], marks: [mark('drain', [5, 4]), mark('drain', [17, 10]), mark('cables', [2, 12], [21, 9])] }),
  toxic_fallen_greenhouse: makeLook('salinar', 'halves', { ground: 'mud', path: 'plank', patches: ['furrow', 'ash'], face: 'plank', decor: ['boards', 'wire'], litter: ['suitcase', 'husks', 'toy', 'shoes'], marks: [mark('rows', [2, 9]), mark('footprints', [3, 4], [20, 11])] }),
  toxic_sludge_cistern: makeLook('works', 'ring', { ground: 'cobble', path: 'asphalt', patches: ['mud', 'plate'], marks: [mark('crater', [17, 4]), mark('drain', [6, 11])] }),
  // Act 5: the house at the end
  void_astral_observatory: makeLook('namar', 'plaza', { ground: 'marble', path: 'parquet', decor: ['clock', 'home_window', 'portrait'], marks: [mark('inlay', [11, 7])] }),
  void_suspended_rift: makeLook('namar', 'halves', { ground: 'parquet', path: 'marble', patches: ['carpet', 'parquet'], marks: [mark('rug', [6, 5], [5, 4])] }),
  void_monolith_threshold: makeLook('namar', 'nave', { ground: 'marble', path: 'carpet', patches: ['parquet', 'marble'], marks: [mark('inlay', [5, 10])] }),
  void_eclipse_nave: makeLook('namar', 'cross', { ground: 'parquet', path: 'parquet', patches: ['marble', 'parquet'], decor: ['portrait', 'portrait', 'clock', 'shelf'], marks: [mark('rug', [11, 7], [10, 6])] }),
  // A pause on the way
  sanctuary_courtyard: makeLook('aqueduct', 'plaza', { ground: 'cobble', path: 'plank', patches: ['furrow', 'cobble'], face: 'plank', trim: 'plank', decor: ['home_window', 'shelf', 'moss'], litter: ['reeds', 'letters', 'stones'], marks: [mark('rug', [11, 7], [5, 4])] }),
};
