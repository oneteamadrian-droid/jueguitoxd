import type { AestheticThemeConfig } from '../../core/config';
import type { RoomLayout } from '../../core/types';
import { areRoomLampsOut } from '../../data/roomLight';

export type RoomLightingMood = 'bright_atrium' | 'balanced' | 'dramatic';

/**
 * Pure deterministic lighting mood per room/biome (zero RNG mutations).
 * Produces cohesive macro-scale biome variation: luminous clean atriums and labs
 * in Ice/Tech/Sanctuary, warm balanced workfloors in Foundry/Toxic/Elite chambers,
 * and deep chiaroscuro drama reserved for Bosses, Void Cathedrals, and cursed ambushes.
 */
export function resolveRoomLightingMood(room: RoomLayout): RoomLightingMood {
  if (!room.isBossRoom && !room.isBonusRoom && room.lightKind) {
    if (room.lightKind === 'penumbra') return 'balanced';
    if (room.lightKind === 'clara') return 'bright_atrium';
    return areRoomLampsOut(room) ? 'dramatic' : 'bright_atrium';
  }
  if (
    room.isBossRoom ||
    room.biomeId === 'void' ||
    room.mutator === 'ambush_waves' ||
    room.mutator === 'cursed_bounty'
  ) {
    return 'dramatic';
  }
  if (room.isBonusRoom) {
    return 'bright_atrium';
  }
  if (room.biomeId === 'ice') {
    return room.isEliteRoom ? 'balanced' : 'bright_atrium';
  }
  if (room.biomeId === 'tech') {
    return room.isEliteRoom ? 'balanced' : 'bright_atrium';
  }
  if (room.biomeId === 'toxic') {
    return room.isEliteRoom ? 'balanced' : room.roomNumber % 2 === 1 ? 'bright_atrium' : 'balanced';
  }
  // Lava foundry: warm hearth illumination (balanced, never pitch-black except Boss)
  return 'balanced';
}

/**
 * Distinguishes rooms that deliberately carry occult/cathedral iconography
 * from sober industrial, glacial-lab, foundry, or bio-containment sectors.
 */
export function isOccultRoomStyle(room: RoomLayout, _theme: AestheticThemeConfig): boolean {
  return room.biomeId === 'void' || room.isBossRoom;
}
