import { ARENA_CONFIG, PET_CONFIGS } from '../config';
import {
  describeRoomProgress,
  generateBonusRoomLayout,
  generateRoomLayout,
  oppositeDirection,
} from '../RoomGenerator';
import { sanitizeAppearance, saveCharacterAppearance } from '../character';
import type {
  CharacterAppearance,
  ExitDirection,
  FloorDecalKind,
  ResolvedAesthetic,
  RoomNpcKind,
} from '../types';
import type { World } from '../World';
import { ACT1_FOOTLOCKER_TEXTS } from '../../data/act1Footlocker';
import { migrateAestheticStyle } from '../../data/aesthetics';
import { createInitialEconomyState, ECONOMY_BALANCE } from '../../data/balance';
import { FEEL } from '../../data/feel';
import { rollWeightedWeaponDrop } from '../../data/weapons';
import { createRngStreams } from '../../engine/rngStreams';
import { SeededRng } from '../../engine/SeededRng';
import { createPickup } from '../../entities/Pickup';
import { resetEncounterReviveCaps } from '../../systems/coopSynergyAndRescue';
import { resetCampingTracker } from '../../systems/enemyAI/enemyAITactics';
import { refillPlayerMedkits, resetMedkitsForRun } from '../../systems/medkitSystem';
import { activatePendingRoomEcho } from '../../systems/relicMobilityHooks';
import { onEquipmentRoomEnter } from '../../systems/rpg/equipmentCombatHooks';
import { enterRoomWithSquadAlly } from '../../systems/squadAllySystem';
import { resetPlayerCombatCommitment } from '../../systems/weapons/combatCommitmentAndParry';
import { resetProcExecutionContext } from '../combat/procExecutionContext';
import { transitionStageRoomByDoor } from '../expedition/stageRoomPersistence';
import { computeRpgDerivedBonuses } from '../rpg/rpgCharacter';
import { rollWeaponItemInstance } from '../rpg/rpgItemization';
import { getCachedRpgProfile } from '../rpg/rpgPersistence';
import { isAct1SupplyFootlocker } from './act1SupplyFootlocker';
import { placeRouteDoorsForRoom, type PhysicalRouteDoor } from './runDoors';
import {
  createInitialWorldRoute,
  generateActRouteGraph,
  getFactionAffinityForBiome,
  rollNarrativeLandmark,
  type ActRouteNode,
} from './runMap';
import { resetTransientRunStore } from './runStateStore';
import { rollValidatedSecretWallForRoom } from './secretRooms';
import { petKindForStage } from './worldPersistence';
import { getVfxRng } from './worldVfx';

const MAX_FLOOR_DECALS = FEEL.particles.maxFloorDecals;

// ===============================================================================================
// Route graph, door transitions & room decoration
// ===============================================================================================

export function initActGraphForStage(world: World, stageNumber: number): void {
  const graph = generateActRouteGraph(world.seed, stageNumber, world.route.biomeOverrideIndex ?? undefined);
  world.route.actGraph = graph;
  world.route.currentNodeId = graph.startNodeId;
  world.route.visitedNodeIds = [graph.startNodeId];
  world.route.pendingNodeId = null;
  if (!world.route.biomeHistory.some((entry) => entry.stage === stageNumber)) {
    world.route.biomeHistory.push({
      stage: stageNumber,
      biomeId: graph.biomeId,
      biomeName: graph.biomeName,
      factionAffinity: getFactionAffinityForBiome(graph.biomeId),
    });
  }
}

export function resolveDoorTransition(
  world: World,
  nextStage: number,
  nextRoomInStage: number,
  chosenDoorId?: string,
): {
  chosenDoor: PhysicalRouteDoor | undefined;
  exitDirection: ExitDirection;
  targetNode: ActRouteNode | undefined;
  forcedNpc: RoomNpcKind | undefined;
} {
  const doors = world.room.routeDoors ?? [];
  const chosenDoor = chosenDoorId ? doors.find((d) => d.id === chosenDoorId) ?? doors[0] : doors[0];
  const exitDirection: ExitDirection = chosenDoor?.direction ?? world.room.exitGate.direction;

  world.doorVote = null;
  world.selectedRouteDoorId = null;

  if (chosenDoor?.biomeForkIndex !== undefined) {
    world.route.biomeOverrideIndex = chosenDoor.biomeForkIndex;
    if (!world.route.biomeHistory.some((b) => b.stage === nextStage)) {
      world.route.biomeHistory.push({
        stage: nextStage,
        biomeId: world.room.biomeId,
        biomeName: chosenDoor.biomeForkName ?? chosenDoor.label,
        factionAffinity: chosenDoor.factionAffinity ?? 'sigil_conclave',
      });
    }
  }

  let targetNode: ActRouteNode | undefined;
  let forcedNpc: RoomNpcKind | undefined;

  if (nextStage !== world.room.floorNumber || !world.route.actGraph || chosenDoor?.biomeForkIndex !== undefined) {
    initActGraphForStage(world, nextStage);
    targetNode = world.route.actGraph?.nodeMap[world.route.currentNodeId];
  } else {
    const graph = world.route.actGraph;
    if (nextRoomInStage >= ARENA_CONFIG.roomsPerStage) {
      targetNode = graph.nodeMap[graph.bossNodeId];
    } else if (chosenDoor && graph.nodeMap[chosenDoor.targetNodeId]) {
      targetNode = graph.nodeMap[chosenDoor.targetNodeId];
    } else {
      const cur = graph.nodeMap[world.route.currentNodeId];
      const fallbackId = cur?.nextNodeIds[0];
      targetNode = fallbackId ? graph.nodeMap[fallbackId] : undefined;
    }

    if (targetNode) {
      world.route.currentNodeId = targetNode.id;
      if (!world.route.visitedNodeIds.includes(targetNode.id)) {
        world.route.visitedNodeIds.push(targetNode.id);
      }
      if (targetNode.kind === 'shop') forcedNpc = 'healer';
      else if (targetNode.kind === 'blacksmith') forcedNpc = 'blacksmith';
    }
  }

  return { chosenDoor, exitDirection, targetNode, forcedNpc };
}

export function decorateRoomWithRouteAndSecrets(world: World, targetNode?: ActRouteNode): void {
  const room = world.room;
  const graph = world.route.actGraph;

  if (targetNode && !room.isBossRoom && !room.isBonusRoom) {
    room.routeNodeId = targetNode.id;
    if (targetNode.kind === 'elite') {
      if (room.floorNumber >= 2 || room.roomInStage === 3) {
        room.isEliteRoom = true;
      }
      room.riskSkulls = Math.max(room.riskSkulls ?? 1, targetNode.riskSkulls) as 0 | 1 | 2 | 3;
    }
    if ((targetNode.kind === 'event' || targetNode.kind === 'sanctuary') && !room.narrativeLandmark) {
      room.narrativeLandmark = rollNarrativeLandmark(
        world.seed,
        room.floorNumber * 17 + room.roomNumber,
        room.width,
        room.height,
        [room.playerSpawn, ...(room.npc ? [{ x: room.npc.x, y: room.npc.y }] : [])],
        [...room.wallBlocks, ...room.obstacles],
        true,
      );
    }
    if (targetNode.rewardKind === 'weapon' && !room.weaponDrop) {
      const wRng = new SeededRng(`${world.seed}:nodeweapon:${room.roomNumber}`);
      const wId = rollWeightedWeaponDrop(wRng, room.floorNumber, world.player?.unlockedWeapons ?? ['flick'], 'pedestal');
      room.weaponDrop = {
        weaponId: wId,
        x: Math.round(room.width * 0.5),
        y: Math.round(room.height * 0.42),
        radius: 24,
        collected: false,
      };
    }
    if (targetNode.rewardKind === 'heal') {
      world.pickups.push(
        createPickup(world.allocId(), 'vitality', room.playerSpawn.x + 48, room.playerSpawn.y - 24, 0, 0, 1),
      );
    }
  } else if (graph) {
    room.routeNodeId = room.isBossRoom ? graph.bossNodeId : world.route.currentNodeId;
  }

  // Roll deterministic RPG itemization affixes/rarity onto room weapon pedestals
  if (room.weaponDrop && !room.weaponDrop.rolledItem) {
    const itemRng = new SeededRng(`${world.seed}:pedestal_item:${room.roomNumber}:${room.weaponDrop.weaponId}`);
    const bonuses = computeRpgDerivedBonuses(world.rpgProfile);
    room.weaponDrop.rolledItem = rollWeaponItemInstance(
      itemRng,
      room.weaponDrop.weaponId,
      room.floorNumber,
      world.rpgProfile.attributes.luck,
      bonuses.lootRarityShift,
      'Pedestal',
    );
  }

  // Place 1-3 BFS-validated physical route doors on distinct walls
  if (graph && !room.isBonusRoom) {
    const curNode = graph.nodeMap[room.routeNodeId ?? world.route.currentNodeId] ?? graph.nodeMap[graph.startNodeId];
    let nextNodes: ActRouteNode[] = [];
    if (room.isBossRoom) {
      nextNodes = [graph.nodeMap[graph.startNodeId]];
    } else if (room.roomInStage >= ARENA_CONFIG.roomsPerStage - 1) {
      nextNodes = [graph.nodeMap[graph.bossNodeId]];
    } else {
      const rawNext = curNode.nextNodeIds
        .map((id) => graph.nodeMap[id])
        .filter((n): n is ActRouteNode => Boolean(n && n.kind !== 'boss'));
      if (rawNext.length >= 2) {
        nextNodes = rawNext.slice(0, 3);
      } else {
        const unvisited = graph.nodes.filter(
          (n) => n.kind !== 'boss' && n.kind !== 'start' && !world.route.visitedNodeIds.includes(n.id),
        );
        const merged = [...rawNext, ...unvisited.filter((u) => !rawNext.some((r) => r.id === u.id))];
        nextNodes = merged.length > 0 ? merged.slice(0, 2) : [graph.nodeMap[graph.bossNodeId]];
      }
    }
    const doors = placeRouteDoorsForRoom(room, nextNodes);
    room.routeDoors = doors;
    if (doors.length > 0) {
      room.exitGate.direction = doors[0].direction;
      room.exitGate.x = doors[0].x;
      room.exitGate.y = doors[0].y;
      room.exitGate.width = doors[0].width;
      room.exitGate.height = doors[0].height;
    }
  }

  // Guarantee >= 1 cracked secret wall per biome (never in boss/bonus rooms), non-overlapping doors/cutouts
  if (!room.isBossRoom && !room.isBonusRoom) {
    const bonuses = computeRpgDerivedBonuses(world.rpgProfile);
    const occupied = (room.routeDoors ?? []).map((d) => d.direction);
    room.secretWall = rollValidatedSecretWallForRoom({
      runSeed: world.seed,
      stageNumber: room.floorNumber,
      roomNumber: room.roomNumber,
      roomInStage: room.roomInStage,
      isBossRoom: room.isBossRoom,
      isBonusRoom: room.isBonusRoom,
      entryDirection: room.entryDirection,
      occupiedDirections: occupied.length > 0 ? occupied : [room.exitGate.direction],
      width: room.width,
      height: room.height,
      wall: ARENA_CONFIG.wallThickness,
      wallBlocks: room.wallBlocks,
      extraChanceBonus: bonuses.secretChanceBonus,
    });
  } else {
    room.secretWall = null;
  }
}

// ===============================================================================================
// Run reset, room transitions & transient room state
// ===============================================================================================

export function setCharacterAppearance(world: World, next: CharacterAppearance): void {
  world.appearance = sanitizeAppearance(next);
  // Weapon parts count from the moment they are fitted. In co-op the seat keeps what the lobby agreed.
  // It is player 1 who changes, whoever is acting: the second one on this machine keeps their own.
  if (world.netRole === 'solo') world.getLocalPlayer().appearance = world.appearance;
  saveCharacterAppearance(world.appearance);
}

export function resolveAesthetic(world: World): ResolvedAesthetic {
  return migrateAestheticStyle(world.room.resolvedAesthetic);
}

export function resetRun(
  world: World,
  newSeed?: string,
  ambientOnly = false,
  startingRoom = 1,
  startInBonusRoom = false,
  forcedNpc?: RoomNpcKind,
  startWithTwoWeapons = false,
): void {
  if (newSeed && newSeed.trim().length > 0) {
    const cleanSeed = newSeed.trim().toUpperCase();
    world.seed = cleanSeed.startsWith('DAILY-') || cleanSeed.startsWith('CRU-')
      ? cleanSeed.slice(0, 20)
      : cleanSeed.slice(0, 12);
  }
  world.rng = new SeededRng(world.seed);
  world.rngs = createRngStreams(world.rng);
  resetTransientRunStore(world.runtime);
  world.rpgProfile = getCachedRpgProfile();
  world.rpgLevelUpBanner = null;
  world.doorVote = null;
  world.selectedRouteDoorId = null;
  world.score = 0;
  world.shards = startInBonusRoom || forcedNpc ? ECONOMY_BALANCE.sandboxStartingGold : ECONOMY_BALANCE.startingGold;
  world.economy = createInitialEconomyState();
  world.route = createInitialWorldRoute();
  world.curses = 0;
  world.rerollCountInModal = 0;
  world.combo = 1.0;
  world.comboDecayTimer = 0;
  world.shotsFired = 0;
  world.shotsHit = 0;
  world.reflexCrits = 0;
  world.reactionSamples = [];
  world.appliedUpgrades = [];
  world.upgradeChoices = [];
  world.upgradeMode = 'stage_perk';
  world.bossWeaponOffer = null;
  world.pendingWeaponOffer = null;
  world.pendingAdvanceAfterWeaponSwap = false;
  world.activeAttackTokens = 0;
  world.defeatBeatTimer = 0;
  world.defeatReason = '';
  world.bossIntroTimer = 0;
  world.gashaponMessage = '';
  world.gashaponMessageTimer = 0;
  world.lowManaTextCooldown = 0;
  world.room1RelicDraftOffered = false;
  world.pendingRelicDraft = false;
  world.relicBanner = null;

  world.projectiles.clear();
  world.particles.clear();
  world.floatingTexts.clear();
  world.pickups = [];
  world.floorDecals = [];
  world.statusZones = [];
  world.mortarTelegraphs = [];
  world.bossBeams = [];
  world.classSkillZones = [];
  world.classRoomGoldTransmuted = 0;
  world.turrets = [];
  world.beamFlashes = [];
  world.chainArcs = [];
  world.slashes = [];
  world.shockwaves = [];
  world.encounter = {
    bossTaunt: '',
    bossTauntTimer: 0,
    bossPhaseFlashTimer: 0,
    mutatorBannerTimer: 0,
    ambushWave: 1,
    ambushTotalWaves: 1,
    ambushDelayTimer: 0,
  };

  const safeRoom = Math.max(1, Math.floor(startingRoom));
  const startStage = describeRoomProgress(safeRoom).stageNumber;
  initActGraphForStage(world, startStage);

  if (startInBonusRoom) {
    const nextStage = Math.max(2, startStage + 1);
    world.pendingNextRoomNumber = safeRoom + 1;
    world.room = generateBonusRoomLayout(world.seed, safeRoom, nextStage, 'south');
    world.initPlayers();
    resetMedkitsForRun(world);
    if (startWithTwoWeapons) {
      for (const p of world.players) p.unlockedWeapons = ['flick', 'shotgun'];
    }
    world.spawnRoomHazards();
    world.spawnRoomTraps();
    initAmbientMotes(world);
    world.enemies = [];
    world.roomElapsedTime = 0;
    world.roomClearAnnounced = true;
    world.syncStagePet(nextStage);
    return;
  }

  world.room = generateRoomLayout(world.seed, safeRoom, 'south', forcedNpc);
  world.pendingNextRoomNumber = safeRoom + 1;
  world.initPlayers();
  resetMedkitsForRun(world);
  if (startWithTwoWeapons) {
    for (const p of world.players) p.unlockedWeapons = ['flick', 'shotgun'];
  }
  remapDuplicateWeaponDrop(world);
  decorateRoomWithRouteAndSecrets(world);
  world.spawnRoomHazards();
  world.spawnRoomTraps();
  initAmbientMotes(world);
  world.spawnRoomEnemies(safeRoom, ambientOnly);
  if (!ambientOnly) onEquipmentRoomEnter(world);
  world.syncStagePet(ambientOnly ? 1 : world.room.floorNumber);
}

function remapDuplicateWeaponDrop(world: World): void {
  const drop = world.room.weaponDrop;
  if (!drop) return;
  if (world.player.unlockedWeapons.includes(drop.weaponId)) {
    drop.weaponId = rollWeightedWeaponDrop(
      world.rngs.loot,
      world.room.floorNumber,
      world.player.unlockedWeapons,
      'pedestal',
    );
  }
}

export function syncStagePet(world: World, stageNumber: number): void {
  const kind = petKindForStage(stageNumber);
  if (!kind) {
    world.pet = null;
    return;
  }
  const meta = PET_CONFIGS[kind];
  const spawnX = world.room.playerSpawn.x - 42;
  const spawnY = world.room.playerSpawn.y + 12;
  if (world.pet && world.pet.kind === kind) {
    world.pet.x = spawnX;
    world.pet.y = spawnY;
    world.pet.prevX = spawnX;
    world.pet.prevY = spawnY;
    world.pet.vx = 0;
    world.pet.vy = 0;
    return;
  }
  world.pet = {
    kind,
    name: meta.name,
    abilityLabel: meta.abilityLabel,
    x: spawnX,
    y: spawnY,
    prevX: spawnX,
    prevY: spawnY,
    vx: 0,
    vy: 0,
    radius: 13,
    facing: 0,
    actionCooldown: 0.4,
    manaTickTimer: 0,
    healUsedThisStage: false,
    bobPhase: 0,
  };
}

export function clearTransientRoomState(world: World): void {
  world.projectiles.clear();
  world.pickups = [];
  world.floorDecals = [];
  world.statusZones = [];
  world.mortarTelegraphs = [];
  world.bossBeams = [];
  world.classSkillZones = [];
  world.classRoomGoldTransmuted = 0;
  world.turrets = [];
  world.beamFlashes = [];
  world.chainArcs = [];
  world.slashes = [];
  world.shockwaves = [];
  world.muzzleFlashes = [];
  world.dashGhosts = [];
  world.activeAttackTokens = 0;
  world.roomElapsedTime = 0;
  world.runtime.risingCorpses = [];
  world.runtime.mareaMorale = null;
  world.runtime.trickleHealsBySlot = {};
  if (world.runtime.fallenEcho) world.runtime.fallenEcho.pendingCharges = [];
  if (world.runtime.echoNames) world.runtime.echoNames.plate = null;
  resetProcExecutionContext(world.runtime.procContext);
  world.gashaponMessage = '';
  world.gashaponMessageTimer = 0;
  world.encounter = {
    bossTaunt: '',
    bossTauntTimer: 0,
    bossPhaseFlashTimer: 0,
    mutatorBannerTimer: 0,
    ambushWave: 1,
    ambushTotalWaves: 1,
    ambushDelayTimer: 0,
  };
}

export function initAmbientMotes(world: World): void {
  const wall = ARENA_CONFIG.wallThickness;
  const count = 28; // fixed pool <= 32, zero per-frame allocations
  const moteRng = new SeededRng(`${world.seed}:motes:${world.room.roomNumber}:${world.room.biomeId}`);
  world.ambientMotes.length = 0;
  for (let i = 0; i < count; i++) {
    world.ambientMotes.push({
      x: wall + moteRng.next() * (world.room.width - wall * 2),
      y: wall + moteRng.next() * (world.room.height - wall * 2),
      vx: (moteRng.next() - 0.5) * 16,
      vy: -8 - moteRng.next() * 14,
      size: 1.4 + moteRng.next() * 2.2,
      alpha: 0.26 + moteRng.next() * 0.44,
      phase: moteRng.next() * Math.PI * 2,
    });
  }
}

export function addFloorDecal(
  world: World,
  x: number,
  y: number,
  kind: FloorDecalKind,
  color: string,
  radius = 18,
  alpha = 0.42,
): void {
  if (world.floorDecals.length >= MAX_FLOOR_DECALS) {
    world.floorDecals.shift();
  }
  world.floorDecals.push({
    x,
    y,
    radius,
    rotation: getVfxRng(world).range(0, Math.PI * 2),
    kind,
    color,
    alpha,
  });
}

function placePlayerAtSpawn(world: World): void {
  const n = world.players.length;
  for (let i = 0; i < n; i++) {
    const p = world.players[i];
    const off = world.getSpawnOffset(i, n);
    p.x = world.room.playerSpawn.x + off.x;
    p.y = world.room.playerSpawn.y + off.y;
    p.prevX = p.x;
    p.prevY = p.y;
    p.vx = 0;
    p.vy = 0;
    p.invulnTimer = 0.85;
    p.freezeTimer = 0;
    p.poisonTimer = 0;
    p.poisonExposure = 0;
    p.trackingActive = false;
    p.trackingLockedEnemyId = null;
    p.roomCombatHealsUsed = 0;
    resetCampingTracker(p, world);
    resetPlayerCombatCommitment(p, world);
    p.lastHeavyHitTime = -10;
    if (p.hp <= 0 && n > 1) {
      p.hp = Math.max(1, Math.ceil(p.maxHp * 0.5));
      p.trailHp = p.hp;
      p.downed = false;
      p.reviveProgress = 0;
    }
  }
  resetEncounterReviveCaps(world);

  if (world.pet) {
    const lead = world.players[0] ?? world.player;
    world.pet.x = lead.x - 42;
    world.pet.y = lead.y + 12;
    world.pet.prevX = world.pet.x;
    world.pet.prevY = world.pet.y;
    world.pet.vx = 0;
    world.pet.vy = 0;
  }
  enterRoomWithSquadAlly(world);
}

export function getSanctuaryStationLabels(world: World): string[] {
  const labels: string[] = [];
  if (world.room.gashapon) {
    labels.push(isAct1SupplyFootlocker(world) ? ACT1_FOOTLOCKER_TEXTS.stationLabel : 'Gashapon');
  }
  if (world.room.bonusAltar) labels.push('Altar');
  if (world.room.challengeObelisk) labels.push('Obelisco');
  if (world.room.narrativeLandmark && !world.room.narrativeLandmark.used) labels.push('Evento');
  return labels;
}

export function loadBonusRoom(world: World): void {
  const entryDir = oppositeDirection(world.room.exitGate.direction);
  const completedRoom = world.room.roomNumber;
  const nextRoomNumber = completedRoom + 1;
  const nextProgress = describeRoomProgress(nextRoomNumber);

  world.pendingNextRoomNumber = nextRoomNumber;
  clearTransientRoomState(world);
  world.roomClearAnnounced = true;
  world.room = generateBonusRoomLayout(
    world.seed,
    completedRoom,
    nextProgress.stageNumber,
    entryDir,
    world.route.biomeOverrideIndex ?? undefined,
  );
  world.spawnRoomHazards();
  world.spawnRoomTraps();
  initAmbientMotes(world);
  world.enemies = [];
  world.syncStagePet(nextProgress.stageNumber);
  if (world.pet) world.pet.healUsedThisStage = false;
  placePlayerAtSpawn(world);
  for (const sp of world.players) {
    world.withPlayer(sp, () => world.restoreMana(Math.round(sp.maxMana * 0.45)));
    refillPlayerMedkits(world, sp, 1, 'refuge');
  }
  const stations = world.getSanctuaryStationLabels().join(' · ').toUpperCase();
  world.spawnFloatingText(
    world.room.width * 0.5,
    world.room.height * 0.5 - 82,
    `SANTUARIO BONUS · ${stations}`,
    '#fbbf24',
    'callout',
    1.05,
  );
}

export function loadNextCombatRoom(world: World, chosenDoorId?: string): void {
  if (world.runtime.stageGraph) {
    transitionStageRoomByDoor(world, chosenDoorId);
    return;
  }
  const prevStage = world.room.floorNumber;
  const nextRoomNumber = world.room.isBonusRoom ? world.pendingNextRoomNumber : world.room.roomNumber + 1;
  const nextProgress = describeRoomProgress(nextRoomNumber);
  const effectiveDoorId = chosenDoorId ?? world.selectedRouteDoorId ?? undefined;
  const transition = resolveDoorTransition(world, nextProgress.stageNumber, nextProgress.roomInStage, effectiveDoorId);
  const entryDir: ExitDirection = oppositeDirection(transition.exitDirection);

  clearTransientRoomState(world);
  world.roomClearAnnounced = false;
  world.room = generateRoomLayout(
    world.seed,
    nextRoomNumber,
    entryDir,
    transition.forcedNpc,
    world.route.biomeOverrideIndex ?? undefined,
  );
  world.pendingNextRoomNumber = nextRoomNumber + 1;
  remapDuplicateWeaponDrop(world);
  decorateRoomWithRouteAndSecrets(world, transition.targetNode);

  if (world.room.floorNumber !== prevStage || !world.pet) {
    world.syncStagePet(world.room.floorNumber);
    if (world.pet && world.room.floorNumber !== prevStage) {
      world.pet.healUsedThisStage = false;
    }
  }

  placePlayerAtSpawn(world);
  activatePendingRoomEcho(world);
  world.spawnRoomHazards();
  world.spawnRoomTraps();
  initAmbientMotes(world);
  world.spawnRoomEnemies(nextRoomNumber, false);
  onEquipmentRoomEnter(world);
}
