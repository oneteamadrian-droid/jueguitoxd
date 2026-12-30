/**
 * What the people of each route left in the rooms that were already there. A room keeps its floor, its walls and its
 * things: this only lies on top, against a wall, and nobody collides with it.
 */
import type { CampaignRouteId } from '../core/types';

export type RoomTraceKind = 'helmet_rifle' | 'ammo_nest' | 'field_radio' | 'bedding' | 'washing' | 'little_shoes' | 'name_wall' | 'two_chairs' | 'spent_candles';

export const ROUTE_TRACES: Readonly<Record<CampaignRouteId, readonly RoomTraceKind[]>> = {
  // They held here as long as they could
  la_linea: ['helmet_rifle', 'ammo_nest', 'field_radio'],
  // They slept here, washed here and left in a hurry
  la_orilla: ['bedding', 'washing', 'little_shoes'],
  // They waited here for somebody to answer
  el_umbral: ['name_wall', 'two_chairs', 'spent_candles'],
};
