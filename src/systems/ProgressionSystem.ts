import { ARENA_CONFIG } from '../core/config';
import type { World } from '../core/World';
import { ENCOUNTER_CONSTANTS } from '../data/encounters';
import { spawnAmbushSecondWave, spawnEliteHuntClearReward } from './encounterHooks';
import { onRoomClearedRelics } from './relicMobilityHooks';

export interface ProgressionOutcome {
  advanceDirectRoom: boolean;
  enterUpgradeDraft: boolean;
  triggerGameOver: boolean;
}

/**
 * Monitors room completion, 3-wave Bonus Challenge escalation,
 * Ambush Wave rooms, directional exit gates (N/S/E/W), and Stage Perk / Boss Reward modals.
 */
export function updateProgressionSystem(world: World, dt: number): ProgressionOutcome {
  world.roomElapsedTime += dt;

  if (world.allPlayersDown()) {
    world.defeatBeatTimer -= dt;
    if (world.defeatBeatTimer <= 0) {
      return { advanceDirectRoom: false, enterUpgradeDraft: false, triggerGameOver: true };
    }
    return { advanceDirectRoom: false, enterUpgradeDraft: false, triggerGameOver: false };
  }

  // Handle optional 3-Wave Challenge inside the Bonus Sanctuary
  const obelisk = world.room.challengeObelisk;
  if (world.room.isBonusRoom && obelisk && obelisk.state === 'active') {
    if (world.livingEnemyCount() === 0) {
      if (obelisk.currentWave < obelisk.totalWaves) {
        obelisk.waveDelayTimer += dt;
        if (obelisk.waveDelayTimer >= 0.85) {
          obelisk.waveDelayTimer = 0;
          obelisk.currentWave += 1;
          world.spawnChallengeWave(obelisk.currentWave);
          world.spawnFloatingText(
            obelisk.x,
            obelisk.y - 54,
            `DESAFÍO · OLEADA ${obelisk.currentWave}/${obelisk.totalWaves}`,
            '#f43f5e',
            1.2,
          );
        }
      } else {
        world.completeChallengeReward();
        world.bus.emit('roomCleared', {
          roomNumber: world.room.roomNumber,
          floorNumber: world.room.floorNumber,
          isBossRoom: false,
        });
      }
    }
  }

  // Handle Ambush Waves mutator (2 short consecutive waves before unlocking exit)
  const ambushPending =
    !world.room.isBonusRoom &&
    !world.room.isBossRoom &&
    world.room.mutator === 'ambush_waves' &&
    world.encounter.ambushWave < world.encounter.ambushTotalWaves;

  if (ambushPending && !world.room.exitGate.unlocked && world.livingEnemyCount() === 0) {
    world.encounter.ambushDelayTimer += dt;
    if (world.encounter.ambushDelayTimer >= ENCOUNTER_CONSTANTS.ambushWaveDelaySec) {
      world.encounter.ambushDelayTimer = 0;
      world.encounter.ambushWave = 2;
      spawnAmbushSecondWave(world);
    }
    return { advanceDirectRoom: false, enterUpgradeDraft: false, triggerGameOver: false };
  }

  // Unlock exit gate once all enemies are defeated in standard combat rooms
  if (!world.room.isBonusRoom && !world.room.exitGate.unlocked && world.livingEnemyCount() === 0) {
    world.room.exitGate.unlocked = true;
    if (!world.roomClearAnnounced) {
      world.roomClearAnnounced = true;
      const clearBonus = world.room.isBossRoom ? 1200 * world.room.floorNumber : 250 * world.room.roomNumber;
      world.addScore(clearBonus);

      const gate = world.room.exitGate;
      const labelX =
        gate.direction === 'east'
          ? world.room.width - ARENA_CONFIG.wallThickness - 90
          : gate.direction === 'west'
            ? ARENA_CONFIG.wallThickness + 90
            : gate.x + gate.width * 0.5;
      const labelY =
        gate.direction === 'south'
          ? world.room.height - ARENA_CONFIG.wallThickness - 36
          : gate.direction === 'north'
            ? ARENA_CONFIG.wallThickness + 36
            : gate.y + gate.height * 0.5;

      const isStageEnd = world.room.roomInStage === world.room.roomsInCurrentStage;
      const banner = world.room.isBossRoom
        ? '¡JEFE DERROTADO! · PUERTA ABIERTA'
        : isStageEnd
          ? '¡ETAPA COMPLETA! · ELIGE RELIQUIA'
          : 'PUERTA ABIERTA';

      world.spawnFloatingText(
        labelX,
        labelY,
        banner,
        world.room.isBossRoom ? '#fde047' : isStageEnd ? '#f5b942' : '#34d399',
        world.room.isBossRoom ? 1.25 : 1.12,
      );

      if (world.room.npc && world.room.npc.usesLeft > 0) {
        const npcLabel = world.room.npc.kind === 'blacksmith' ? 'HERRERO DISPONIBLE' : 'CURANDERO DISPONIBLE';
        const npcColor = world.room.npc.kind === 'blacksmith' ? '#fb923c' : '#34d399';
        world.spawnFloatingText(world.room.npc.x, world.room.npc.y - 46, npcLabel, npcColor, 1.0);
      }
      if (world.room.weaponDrop && !world.room.weaponDrop.collected) {
        world.spawnFloatingText(world.room.weaponDrop.x, world.room.weaponDrop.y - 42, '¡ARMA DISPONIBLE!', '#fde047', 1.05);
      }

      onRoomClearedRelics(world);
      if (world.room.roomNumber === 1 && !world.room1RelicDraftOffered) {
        world.room1RelicDraftOffered = true;
        world.pendingRelicDraft = true;
      }

      if (world.room.mutator === 'ambush_waves' && !world.encounter.ambushRewardGranted) {
        world.encounter.ambushRewardGranted = true;
        world.pendingRelicDraft = true;
        world.spawnFloatingText(
          world.room.width * 0.5,
          world.room.height * 0.5 - 32,
          '⚔ EMBOSCADA SUPERADA · RELIQUIA EXTRA',
          '#fbbf24',
          1.18,
        );
      } else if (world.room.mutator === 'elite_hunt') {
        spawnEliteHuntClearReward(world);
      }

      world.bus.emit('roomCleared', {
        roomNumber: world.room.roomNumber,
        floorNumber: world.room.floorNumber,
        isBossRoom: world.room.isBossRoom,
      });
    }
  }

  // Check if player stepped into the unlocked directional exit gate
  if (world.room.exitGate.unlocked) {
    const gate = world.room.exitGate;
    const wall = ARENA_CONFIG.wallThickness;

    // Any living squad member stepping into the open gate carries the whole team through.
    let enteredGate = false;
    for (const p of world.livingPlayers()) {
      if (gate.direction === 'north') {
        enteredGate = p.x > gate.x + 8 && p.x < gate.x + gate.width - 8 && p.y < wall + p.radius + 6;
      } else if (gate.direction === 'south') {
        enteredGate =
          p.x > gate.x + 8 && p.x < gate.x + gate.width - 8 && p.y > world.room.height - wall - p.radius - 6;
      } else if (gate.direction === 'east') {
        enteredGate =
          p.y > gate.y + 8 && p.y < gate.y + gate.height - 8 && p.x > world.room.width - wall - p.radius - 6;
      } else {
        enteredGate = p.y > gate.y + 8 && p.y < gate.y + gate.height - 8 && p.x < wall + p.radius + 6;
      }
      if (enteredGate) break;
    }

    if (enteredGate) {
      if (world.room.isBonusRoom) {
        return { advanceDirectRoom: true, enterUpgradeDraft: false, triggerGameOver: false };
      }

      const isStageEnd = world.room.roomInStage >= world.room.roomsInCurrentStage;
      if (isStageEnd) {
        world.rollStagePerks(world.room.isBossRoom);
        return { advanceDirectRoom: false, enterUpgradeDraft: true, triggerGameOver: false };
      }

      return { advanceDirectRoom: true, enterUpgradeDraft: false, triggerGameOver: false };
    }
  }

  return { advanceDirectRoom: false, enterUpgradeDraft: false, triggerGameOver: false };
}
