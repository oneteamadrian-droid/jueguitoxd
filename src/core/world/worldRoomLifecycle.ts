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
import { createInitialEconomyState, ECONOMY_BALANCE } from '../../data/balance';
import { migrateAestheticStyle } from '../../data/aesthetics';
import { FEEL } from '../../data/feel';
import { rollWeightedWeaponDrop } from '../../data/weapons';
import { createRngStreams } from '../../engine/rngStreams';
import { SeededRng } from '../../engine/SeededRng';
import { resetProcExecutionContext } from '../combat/procExecutionContext';
import { resetCampingTracker } from '../../systems/enemyAI/enemyAITactics';
import { resetPlayerCombatCommitment } from '../../systems/weapons/combatCommitmentAndParry';
import { activatePendingRoomEcho } from '../../systems/relicMobilityHooks';
import { onEquipmentRoomEnter } from '../../systems/rpg/equipmentCombatHooks';
import { getCachedRpgProfile } from '../rpg/rpgPersistence';
import { isAct1SupplyFootlocker } from './act1SupplyFootlocker';
import { createInitialWorldRoute } from './runMap';
import { resetTransientRunStore } from './runStateStore';
import { decorateRoomWithRouteAndSecrets, initActGraphForStage, resolveDoorTransition } from './routeRoomSetup';
import { transitionStageRoomByDoor } from '../expedition/stageRoomPersistence';
import { petKindForStage } from './worldPersistence';
import { resetEncounterReviveCaps } from '../../systems/coopSynergyAndRescue';
import { refillPlayerMedkits, resetMedkitsForRun } from '../../systems/medkitSystem';
import { enterRoomWithSquadAlly } from '../../systems/squadAllySystem';
import { getVfxRng } from './worldVfx';

const MAX_FLOOR_DECALS = FEEL.particles.maxFloorDecals;

export function setCharacterAppearance(world: World, next: CharacterAppearance): void {
  world.appearance = sanitizeAppearance(next);
  // Weapon parts count from the moment they are fitted. In co-op the seat keeps what the lobby agreed.
  if (world.netRole === 'solo') world.player.appearance = world.appearance;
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
