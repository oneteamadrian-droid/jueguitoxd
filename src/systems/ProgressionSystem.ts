import { ARENA_CONFIG } from '../core/config';
import type { World } from '../core/World';

export interface ProgressionOutcome {
  enterUpgradeDraft: boolean;
  triggerGameOver: boolean;
}

/**
 * Monitors room clear condition, unlocks the North exit portal, detects when the
 * player enters the portal to draft an upgrade, and handles defeat beat timing.
 */
export function updateProgressionSystem(world: World, dt: number): ProgressionOutcome {
  world.roomElapsedTime += dt;

  // Brief final beat on player defeat before showing Game Over modal
  if (world.player.hp <= 0) {
    world.defeatBeatTimer -= dt;
    if (world.defeatBeatTimer <= 0) {
      return { enterUpgradeDraft: false, triggerGameOver: true };
    }
    return { enterUpgradeDraft: false, triggerGameOver: false };
  }

  // Unlock North Exit Gate once all enemies have finished dying
  if (!world.room.exitGate.unlocked && world.livingEnemyCount() === 0) {
    world.room.exitGate.unlocked = true;
    if (!world.roomClearAnnounced) {
      world.roomClearAnnounced = true;
      const clearBonus = world.room.isBossRoom ? 1200 * world.room.floorNumber : 250 * world.room.roomNumber;
      world.addScore(clearBonus);
      world.spawnFloatingText(
        world.room.exitGate.x + world.room.exitGate.width * 0.5,
        ARENA_CONFIG.wallThickness + 34,
        world.room.isBossRoom ? 'STAGE CLEAR · PORTAL OPEN' : 'PORTAL OPEN',
        world.room.isBossRoom ? '#fde047' : '#10b981',
        world.room.isBossRoom ? 1.25 : 1.15,
      );
      world.bus.emit('roomCleared', {
        roomNumber: world.room.roomNumber,
        floorNumber: world.room.floorNumber,
        isBossRoom: world.room.isBossRoom,
      });
    }
  }

  // Check if player stepped into the unlocked North Exit Portal
  if (world.room.exitGate.unlocked) {
    const gate = world.room.exitGate;
    const p = world.player;
    const inGateX = p.x > gate.x + 8 && p.x < gate.x + gate.width - 8;
    const inGateY = p.y < ARENA_CONFIG.wallThickness + p.radius + 8;
    if (inGateX && inGateY) {
      world.rollUpgradeChoices();
      return { enterUpgradeDraft: true, triggerGameOver: false };
    }
  }

  return { enterUpgradeDraft: false, triggerGameOver: false };
}
