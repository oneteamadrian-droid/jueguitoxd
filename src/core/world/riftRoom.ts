/**
 * The one place that says whether the Rift is present in this room: bodies, lamps, radio and reload all ask here.
 * Also exposes the Rift pre-warning state (reversed rain, lamp double-beat, hushed radio) read by audio/light/radio.
 */
import { isPeacefulStageNodeKind } from '../../data/expeditionStages';
import { CORPSE_RULES } from '../../data/levantados';
import {
  BASTION_REGION_ID,
  getActiveBastionSectorOwner,
  hasAdjacentGrietaSector,
  isBastionRefugeSector,
} from '../../systems/frontStateSystem';
import { getRoomInfection } from '../../systems/infectionState';
import type { World } from '../World';

export interface RiftPreWarningState {
  /** True when the current room carries the Rift or a Bastión threshold borders a Grieta sector. */
  readonly active: boolean;
  /** Audio consumer cue: reversed rain pulse (`AudioEngine.playReversedRainPulse`). */
  readonly reversedRain: boolean;
  /** Lighting consumer cue: lamps beat in two rapid pulses (`riftLightCues.readRiftEntryPulse`). */
  readonly lampDoubleBeat: boolean;
  /** Radio/ally consumer cue: allies and comms lower their voice. */
  readonly hushedRadio: boolean;
  /** Normalized cue intensity: `1.0` inside an active Rift room, `0.55` at a threshold, `0` when clear. */
  readonly intensity: number;
}

const NO_RIFT_WARNING: RiftPreWarningState = {
  active: false,
  reversedRain: false,
  lampDoubleBeat: false,
  hushedRadio: false,
  intensity: 0,
};

function isSafeOrBossRoom(world: World): boolean {
  if (world.room.isBossRoom || world.room.isBonusRoom) return true;
  if (world.runtime.cityHub || world.runtime.campaignCtx?.isHubMode) return true;
  const wr = world.runtime.worldRegion;
  if (wr?.regionId === BASTION_REGION_ID && isBastionRefugeSector(wr.activeSectorId)) {
    return true;
  }
  const graph = world.runtime.stageGraph;
  const node = graph?.nodes[graph.currentNodeId];
  return node !== undefined && isPeacefulStageNodeKind(node.kind);
}

export function isRiftPresentInRoom(world: World): boolean {
  if (isSafeOrBossRoom(world)) return false;

  const wr = world.runtime.worldRegion;
  if (wr?.regionId === BASTION_REGION_ID) {
    if (getActiveBastionSectorOwner(world) === 'grieta') return true;
    if ((world.runtime.crucible?.riftPressure ?? 0) > 0) return true;
    if (world.room.mutator === 'cursed_bounty' || world.room.biomeId === 'void') return true;
    return world.enemies.some((e) => e.echoName !== undefined || e.fallenEchoAllyId !== undefined);
  }

  if (getRoomInfection(world).carriesRift) return true;
  const { roomNumber, mutator, biomeId } = world.room;
  const { firstRiftRoom, riftRoomPeriod } = CORPSE_RULES;
  if (roomNumber >= firstRiftRoom && (roomNumber - firstRiftRoom) % riftRoomPeriod === 0) return true;
  if ((world.runtime.crucible?.riftPressure ?? 0) > 0) return true;
  if (mutator === 'cursed_bounty' || biomeId === 'void') return true;
  return world.enemies.some((e) => e.echoName !== undefined || e.fallenEchoAllyId !== undefined);
}

/** True when Rift pre-warning cues (reversed rain, double-beat lamps, hushed radio) should be active. */
export function isRiftPreWarningActive(world: World): boolean {
  if (isSafeOrBossRoom(world)) return false;
  if (isRiftPresentInRoom(world)) return true;
  if (world.runtime.riftPreWarning) return true;
  return hasAdjacentGrietaSector(world);
}

/** Structured pre-warning cue state consumed by lighting, audio (`playReversedRainPulse`), and radio. */
export function getRiftPreWarningState(world: World): RiftPreWarningState {
  if (isSafeOrBossRoom(world)) return NO_RIFT_WARNING;
  if (isRiftPresentInRoom(world)) {
    return {
      active: true,
      reversedRain: true,
      lampDoubleBeat: true,
      hushedRadio: true,
      intensity: 1,
    };
  }
  if (world.runtime.riftPreWarning || hasAdjacentGrietaSector(world)) {
    return {
      active: true,
      reversedRain: true,
      lampDoubleBeat: true,
      hushedRadio: true,
      intensity: 0.55,
    };
  }
  return NO_RIFT_WARNING;
}
