import { ARENA_CONFIG } from '../core/config';
import { getActiveStageGraph, getCurrentStageNode, onStageRoomCleared } from '../core/expedition/stageRoomPersistence';
import { computeBuildCombatSnapshot } from '../core/rpg/rpgBuilds';
import {
  castDoorVote,
  createDoorVoteState,
  findSteppedRouteDoor,
  placeRouteDoorsForRoom,
  tickDoorVote,
} from '../core/world/runDoors';
import { getBiomeForkChoices, shouldOfferBiomeForkAfterBoss } from '../core/world/runMap';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import { ENCOUNTER_CONSTANTS } from '../data/encounters';
import { ACT_COMPLETE_TARGET_ID, EXPEDITION_STAGES_PER_ACT, formatShortActStage, STAGE_ADVANCE_TARGET_ID } from '../data/expeditionStages';
import type { PlayerEntity } from '../core/types';
import { deliverDoorReward } from './combatDoorRewards';
import { spawnAmbushSecondWave } from './encounterHooks';
import { onRoomClearedRelics } from './relicMobilityHooks';
import { onEquipmentRoomClear } from './rpg/equipmentCombatHooks';
import { isOrbOrRestHealingBlocked } from './decisionNodeEffects';
import { isRoomPacified } from './corpseRising';
import { tickWagerAltar } from './decisionNodeRuntime';
import { doorOpeners, forgetLocalGate, holdLocalGate, isLocalCoop, isOnlineSquad } from './localCoop';
import { maybeDropNamePlate } from './echoNamesSystem';
import { tickFactionWorldRuntime } from './factionWorldState';
import { hasPendingCombatWaves, updateDynamicWaveDirector } from './waveDirector';
import { profileOf } from '../core/rpg/squadLoadout';

export interface ProgressionOutcome {
  advanceDirectRoom: boolean;
  enterUpgradeDraft: boolean;
  triggerGameOver: boolean;
}

function resolveGateEntryOutcome(world: World, chosenDoorId?: string): ProgressionOutcome {
  if (chosenDoorId) world.selectedRouteDoorId = chosenDoorId;
  world.doorVote = null;
  if (world.runtime.stageGraph) {
    const doors = world.room.routeDoors ?? [];
    const targetDoor = chosenDoorId ? doors.find((d) => d.id === chosenDoorId) ?? doors[0] : doors[0];
    if (targetDoor?.targetNodeId === STAGE_ADVANCE_TARGET_ID) {
      world.rollStagePerks(world.room.isBossRoom);
      return { advanceDirectRoom: false, enterUpgradeDraft: true, triggerGameOver: false };
    }
    if (targetDoor?.targetNodeId === ACT_COMPLETE_TARGET_ID) {
      return { advanceDirectRoom: false, enterUpgradeDraft: true, triggerGameOver: false };
    }
    return { advanceDirectRoom: true, enterUpgradeDraft: false, triggerGameOver: false };
  }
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

/**
 * Monitors room completion, 3-wave Bonus Challenge escalation,
 * Ambush Wave rooms, multi-door route exits, Biome Fork portals, co-op 8s door voting,
 * and Stage Perk / Boss Reward modals.
 */
export function updateProgressionSystem(world: World, dt: number): ProgressionOutcome {
  world.roomElapsedTime += dt;
  tickFactionWorldRuntime(world, dt);
  tickWagerAltar(world, dt);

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
    if (isRoomPacified(world)) {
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
            '#fbbf24',
            'warning',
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

  if (
    world.room.isBonusRoom &&
    (!obelisk || obelisk.state !== 'active') &&
    !world.room.exitGate.unlocked &&
    isRoomPacified(world)
  ) {
    world.room.exitGate.unlocked = true;
    world.spawnFloatingText(
      world.room.width * 0.5,
      world.room.height * 0.35,
      'EMBOSCADA SUPERADA · SALIDA ABIERTA',
      '#34d399',
      'callout',
      1.14,
    );
  }

  // Handle Ambush Waves mutator (2 short consecutive waves before unlocking exit)
  const ambushPending =
    !world.room.isBonusRoom &&
    !world.room.isBossRoom &&
    world.room.mutator === 'ambush_waves' &&
    world.encounter.ambushWave < world.encounter.ambushTotalWaves;

  if (ambushPending && !world.room.exitGate.unlocked && isRoomPacified(world)) {
    world.encounter.ambushDelayTimer += dt;
    if (world.encounter.ambushDelayTimer >= ENCOUNTER_CONSTANTS.ambushWaveDelaySec) {
      world.encounter.ambushDelayTimer = 0;
      world.encounter.ambushWave = 2;
      spawnAmbushSecondWave(world);
    }
    return { advanceDirectRoom: false, enterUpgradeDraft: false, triggerGameOver: false };
  }

  // Dynamic Multi-Wave Combat Director (triggers reinforcements mid-fight with 0.9s telegraphs)
  if (!world.room.isBonusRoom && !world.room.isBossRoom && !world.room.exitGate.unlocked) {
    updateDynamicWaveDirector(world, dt);
  }

  // Unlock exit doors once all waves and living enemies are defeated in standard combat rooms
  if (
    !world.room.isBonusRoom &&
    !world.room.exitGate.unlocked &&
    !hasPendingCombatWaves(world) &&
    isRoomPacified(world)
  ) {
    world.room.exitGate.unlocked = true;
    if (!world.roomClearAnnounced) {
      world.roomClearAnnounced = true;
      const clearBonus = world.room.isBossRoom ? 1200 * world.room.floorNumber : 250 * world.room.roomNumber;
      world.addScore(clearBonus);

      onStageRoomCleared(world);

      // Post-Boss #2 and Boss #4: open 2 physical Biome Fork Portals (legacy non-stage-graph runs only)
      if (!world.runtime.stageGraph && world.room.isBossRoom && shouldOfferBiomeForkAfterBoss(world.route.bossesDefeated)) {
        const forks = getBiomeForkChoices(world.seed, world.route.bossesDefeated, world.room.biomeId);
        const portals = placeRouteDoorsForRoom(world.room, [], forks);
        world.room.routeDoors = portals;
        if (portals.length > 0) {
          world.room.exitGate.direction = portals[0].direction;
          world.room.exitGate.x = portals[0].x;
          world.room.exitGate.y = portals[0].y;
          world.room.exitGate.width = portals[0].width;
          world.room.exitGate.height = portals[0].height;
        }
      }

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

      const stageGraph = getActiveStageGraph(world);
      const stageNode = getCurrentStageNode(world);
      const isStageEnd = stageNode ? stageNode.isStageExit : world.room.roomInStage === world.room.roomsInCurrentStage;
      const doorCount = world.room.routeDoors?.length ?? 1;
      const banner =
        stageGraph && stageNode?.isStageExit && stageGraph.stageIndex < EXPEDITION_STAGES_PER_ACT
          ? `¡ETAPA ${formatShortActStage(stageGraph.actOrder, stageGraph.stageIndex)} COMPLETA! · PORTAL ABIERTO`
          : world.room.isBossRoom
            ? !stageGraph && shouldOfferBiomeForkAfterBoss(world.route.bossesDefeated)
              ? '¡JEFE DERROTADO! · ELIGE PORTAL DE BIOMA'
              : '¡JEFE DERROTADO! · PUERTA ABIERTA'
            : isStageEnd
              ? '¡ETAPA COMPLETA! · ELIGE RELIQUIA'
              : doorCount >= 2
                ? `PUERTAS ABIERTAS (${doorCount} SALAS)`
                : 'PUERTA ABIERTA';

      world.spawnFloatingText(
        labelX,
        labelY,
        banner,
        world.room.isBossRoom ? '#fde047' : isStageEnd ? '#f5b942' : '#34d399',
        'callout',
        world.room.isBossRoom ? 1.25 : 1.12,
      );

      if (world.room.npc && world.room.npc.usesLeft > 0) {
        const npcLabel = world.room.npc.kind === 'blacksmith' ? 'HERRERO DISPONIBLE' : 'CURANDERO DISPONIBLE';
        const npcColor = world.room.npc.kind === 'blacksmith' ? '#fb923c' : '#34d399';
        world.spawnFloatingText(world.room.npc.x, world.room.npc.y - 46, npcLabel, npcColor, 'callout', 1.0);
      }
      if (world.room.weaponDrop && !world.room.weaponDrop.collected) {
        world.spawnFloatingText(world.room.weaponDrop.x, world.room.weaponDrop.y - 42, '¡ARMA DISPONIBLE!', '#fde047', 'callout', 1.05);
      }

      onRoomClearedRelics(world);
      onEquipmentRoomClear(world);
      if (!world.room.isBossRoom) {
        const spot = findSafeArenaPosition(world.room, world.room.width * 0.5, world.room.height * 0.5);
        maybeDropNamePlate(world, `room:${world.room.floorNumber}:${world.room.roomNumber}`, spot.x, spot.y);
      }

      // Refresh RPG build snapshots & trigger Superviviente Férreo room-clear sustain
      for (const sp of world.players) {
        sp.buildSnapshot = computeBuildCombatSnapshot(sp, profileOf(world, sp));
        if (
          !isOrbOrRestHealingBlocked(world) &&
          sp.hp > 0 &&
          sp.hp <= Math.floor(sp.maxHp * 0.5) &&
          world.room.roomNumber % 2 === 0 &&
          sp.buildSnapshot.activeSpecializations.some((s) => s.id === 'iron_survivor')
        ) {
          sp.hp = Math.min(sp.maxHp, sp.hp + 1);
          sp.trailHp = Math.max(sp.trailHp, sp.hp);
          world.spawnFloatingText(sp.x, sp.y - 32, '+1 HP (FÉRREO)', '#2ea893', 'reward', 1.0);
        }
      }

      const isFirstExpeditionCombatRoom = Boolean(
        stageGraph &&
          stageGraph.stageIndex === 1 &&
          stageNode &&
          stageNode.id === stageGraph.startNodeId &&
          !world.room.isBossRoom &&
          !world.room.isBonusRoom,
      );
      if (isFirstExpeditionCombatRoom && !world.room1RelicDraftOffered) {
        world.room1RelicDraftOffered = true;
        world.pendingRelicDraft = true;
        world.spawnFloatingText(
          world.room.width * 0.5,
          world.room.height * 0.5 - 32,
          '✦ RELIQUIA DE INICIO · DEFINE TU BUILD',
          '#c084fc',
          'callout',
          1.18,
        );
      }

      if (world.room.encounterSynergyName === 'Guardián del Sector') {
        world.pendingRelicDraft = true;
        world.spawnFloatingText(world.room.width * 0.5, world.room.height * 0.5 - 32, '★ GUARDIÁN ABATIDO · RELIQUIA', '#c084fc', 'callout', 1.16);
      }


      world.bus.emit('roomCleared', {
        roomNumber: world.room.roomNumber,
        floorNumber: world.room.floorNumber,
        isBossRoom: world.room.isBossRoom,
      });
    }
  }

  deliverDoorReward(world);

  // Check unlocked exit doors & co-op 8-second door voting
  if (world.room.exitGate.unlocked) {
    const living = world.livingPlayers();
    const livingSlots = living.map((p) => p.slot);
    const openers = doorOpeners(world, living);
    const routeDoors = world.room.routeDoors ?? [];

    // Tick active co-op door vote countdown or finalize an already-resolved unanimous vote
    if (world.doorVote) {
      if (world.doorVote.active) {
        const tickRes = tickDoorVote(world.doorVote, dt);
        if (tickRes.resolvedDoorId) {
          return resolveGateEntryOutcome(world, tickRes.resolvedDoorId);
        }
      } else if (world.doorVote.resolvedDoorId) {
        return resolveGateEntryOutcome(world, world.doorVote.resolvedDoorId);
      }
    }

    if (routeDoors.length > 0 && (!world.room.isBonusRoom || Boolean(world.runtime.stageGraph))) {
      const stepped = findSteppedRouteDoor(
        openers,
        routeDoors,
        world.room.width,
        world.room.height,
        ARENA_CONFIG.wallThickness,
      );
      if (stepped) {
        if (isLocalCoop(world)) {
          const inIt = living.every((p) => findSteppedRouteDoor([p], [stepped.door], world.room.width, world.room.height, ARENA_CONFIG.wallThickness));
          if (holdLocalGate(world, stepped.door.id, inIt, dt)) return resolveGateEntryOutcome(world, stepped.door.id);
          return { advanceDirectRoom: false, enterUpgradeDraft: false, triggerGameOver: false };
        }
        if (isOnlineSquad(world) && routeDoors.length >= 2) {
          if (!world.doorVote || !world.doorVote.active) {
            world.doorVote = createDoorVoteState(
              routeDoors.map((d) => d.id),
              0,
            );
          }
          const voteRes = castDoorVote(world.doorVote, stepped.slot, stepped.door.id, livingSlots);
          if (voteRes.resolvedDoorId) {
            return resolveGateEntryOutcome(world, voteRes.resolvedDoorId);
          }
        } else {
          return resolveGateEntryOutcome(world, stepped.door.id);
        }
      }
    }

    // Legacy single-gate fallback (Bonus rooms & headless tests positioning directly on exitGate)
    const gate = world.room.exitGate;
    const wall = ARENA_CONFIG.wallThickness;
    const entered = (p: PlayerEntity): boolean => {
      if (gate.direction === 'north') {
        return p.x > gate.x + 8 && p.x < gate.x + gate.width - 8 && p.y < wall + p.radius + 6;
      } else if (gate.direction === 'south') {
        return p.x > gate.x + 8 && p.x < gate.x + gate.width - 8 && p.y > world.room.height - wall - p.radius - 6;
      } else if (gate.direction === 'east') {
        return p.y > gate.y + 8 && p.y < gate.y + gate.height - 8 && p.x > world.room.width - wall - p.radius - 6;
      } else {
        return p.y > gate.y + 8 && p.y < gate.y + gate.height - 8 && p.x < wall + p.radius + 6;
      }
    };
    if (openers.some(entered)) {
      if (!isLocalCoop(world) || holdLocalGate(world, 'exit', living.every(entered), dt)) return resolveGateEntryOutcome(world, routeDoors[0]?.id);
    } else {
      forgetLocalGate(world);
    }
  }

  return { advanceDirectRoom: false, enterUpgradeDraft: false, triggerGameOver: false };
}
