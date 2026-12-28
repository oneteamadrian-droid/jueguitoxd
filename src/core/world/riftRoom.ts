/** The one place that says whether the Rift is present in this room: bodies, lamps, radio and reload all ask here. */
import { isPeacefulStageNodeKind } from '../../data/expeditionStages';
import { CORPSE_RULES } from '../../data/levantados';
import type { World } from '../World';

function isSafeOrBossRoom(world: World): boolean {
  if (world.room.isBossRoom || world.room.isBonusRoom) return true;
  if (world.runtime.cityHub || world.runtime.campaignCtx?.isHubMode) return true;
  const graph = world.runtime.stageGraph;
  const node = graph?.nodes[graph.currentNodeId];
  return node !== undefined && isPeacefulStageNodeKind(node.kind);
}

export function isRiftPresentInRoom(world: World): boolean {
  if (isSafeOrBossRoom(world)) return false;
  const { roomNumber, mutator, biomeId } = world.room;
  const { firstRiftRoom, riftRoomPeriod } = CORPSE_RULES;
  if (roomNumber >= firstRiftRoom && (roomNumber - firstRiftRoom) % riftRoomPeriod === 0) return true;
  if ((world.runtime.crucible?.riftPressure ?? 0) > 0) return true;
  if (mutator === 'cursed_bounty' || biomeId === 'void') return true;
  return world.enemies.some((e) => e.echoName !== undefined || e.fallenEchoAllyId !== undefined);
}
