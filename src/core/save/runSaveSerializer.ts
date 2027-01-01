/**
 * Deterministic Run Suspend-Save Serializer:
 * - `captureRunSuspendSave(world, session)` builds a detached JSON-safe `RunSuspendSaveV1`
 *   (runtime store, stage graph, per-room persistence, current room, solo player, RNG states).
 * - `applyRunSuspendSave(world, save, session)` rebuilds a clean World baseline, rehydrates the
 *   snapshot, restores every PRNG stream and invalidates `PlayerStatCache`.
 * Co-op (host / guest / multi-seat) is never eligible. Headless (zero DOM, zero Math.random).
 */
import { DEFAULT_CAMPAIGN_ACT_ID } from '../../data/campaignActs';
import { restoreRngStates, captureRngStates } from '../../engine/rngStreams';
import { resumeCentinelaSectors } from '../../systems/bastionCentinelaZone';
import { rehydrateWorldRegionRoomFromSave } from '../../systems/worldRegionRuntime';
import { getCodexSnapshot, recordCodexDiscovery } from '../codex';
import { invalidatePlayerStatCache } from '../combat/playerStatCache';
import { computeBuildCombatSnapshot } from '../rpg/rpgBuilds';
import { evaluatePlayerSynergies } from '../../systems/synergyEvaluator';
import { createDefaultDecisionWorldState } from '../../systems/decisionNodeRuntime';
import { createDefaultFactionWorldState } from '../../systems/factionWorldState';
import { captureCrucibleSavePayload, restoreCrucibleSavePayload } from '../../systems/crucibleRuntime';
import { placeCompanions } from '../../systems/companions';
import { sanitizeCompanionRunState } from '../../systems/companionTypes';
import { repositionSquadAllyAtSpawn, sanitizeSquadAllyRunState } from '../../systems/squadAllySystem';
import { getPlayerAmmo, sanitizeAmmoBySlot } from '../../systems/ammo';
import { sanitizeMedkitBySlot } from '../../systems/medkitSystem';
import { sanitizeFallenEchoRunState } from '../../systems/fallenEchoSystem';
import { sanitizeAct1RoomsRunState, serializeAct1RoomsRunState } from '../../systems/act1RoomsSystem';
import { sanitizeStoryRoomsRunState, serializeStoryRoomsRunState } from '../../systems/storyRoomPersistence';
import { sanitizeTruceRunState } from '../../systems/truceState';
import { sanitizeReyesRunState } from '../../systems/reyesState';
import { hasReyesFallen, placeReyes } from '../../systems/reyesSystem';
import { sanitizeYharaRunState } from '../../systems/yharaState';
import { sanitizeRpgProfile } from '../rpg/rpgPersistence';
import type { ClassSkillModifiers } from '../rpg/rpgClasses';
import type { PlayerEntity } from '../types';
import type { World } from '../World';
import { findSafeArenaPosition } from '../world/worldGeometry';
import { initAmbientMotes } from '../world/worldRoomLifecycle';
import { resetRunSessionDraft, type RunSessionState } from '../world/runStateStore';
import { clearRunSuspendSave } from './runSaveStorage';
import { isRoomPacified, resolveEnemyFaction, sanitizeRisingCorpses } from '../../systems/corpseRising';
import { sanitizeMareaMoraleOnResume } from '../../systems/mareaMorale';
import { sanitizeRoomLamps } from '../../systems/roomLamps';
import { sanitizeDuelists } from '../../systems/duelRoom';
import { sanitizeStalkers } from '../../systems/stalkRoom';
import { sanitizeEchoNamesRunState } from '../../systems/echoNamesSystem';
import {
  RUN_SAVE_SCHEMA_VERSION,
  type RunCheckpointReason,
  type RunSavePreview,
  type RunSaveStorageLike,
  type RunSaveWorldState,
  type RunSuspendSaveV1,
  type SerializedPlayerState,
} from './runSaveTypes';

const jsonClone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Solo-only guard: never write or load suspend-saves for co-op hosts, guests or multi-seat squads. */
export function isSoloRunSaveContext(world: World): boolean {
  return world.netRole === 'solo' && world.multiplayerMode === 'solo' && world.players.length <= 1;
}

/** A checkpoint can only be captured during an active solo stage-graph expedition or WorldRegion. */
export function isRunSaveEligible(world: World): boolean {
  return (
    isSoloRunSaveContext(world) &&
    (world.runtime.stageGraph !== null || world.runtime.worldRegion !== null) &&
    world.players.length === 1
  );
}

export function serializePlayerState(player: PlayerEntity): SerializedPlayerState {
  const { classSkillMods, ...rest } = player;
  const plain = jsonClone(rest) as SerializedPlayerState;
  if (classSkillMods) {
    const { flags, ...mods } = classSkillMods;
    plain.classSkillMods = { ...jsonClone(mods), flags: [...flags].sort() };
  }
  return plain;
}

export function deserializePlayerState(data: SerializedPlayerState): PlayerEntity {
  const { classSkillMods, ...rest } = jsonClone(data);
  const player: PlayerEntity = { ...rest, faction: 'pacto' };
  if (classSkillMods) {
    const { flags, ...mods } = classSkillMods;
    const restored: ClassSkillModifiers = { ...mods, flags: new Set<string>(flags) };
    player.classSkillMods = restored;
  }
  return player;
}

function isCurrentRoomHostile(world: World): boolean {
  return !world.room.exitGate.unlocked && !isRoomPacified(world);
}

export function buildRunSavePreview(world: World, session: RunSessionState): RunSavePreview | null {
  const graph = world.runtime.stageGraph;
  const wr = world.runtime.worldRegion;
  if (!graph && !wr) return null;
  return {
    actId: graph ? graph.actId : (world.runtime.campaignCtx?.actId ?? DEFAULT_CAMPAIGN_ACT_ID),
    stageIndex: graph ? graph.stageIndex : (world.runtime.campaignCtx?.inCampaignExpedition ? 2 : 1),
    roomNodeId: graph ? graph.currentNodeId : wr!.activeSectorId,
    classId: world.player.classId ?? world.rpgProfile.selectedClassId ?? null,
    level: Math.max(1, Math.floor(world.rpgProfile.level || 1)),
    runSeconds: Math.max(0, Math.floor(session.runSeconds)),
    roomHostile: isCurrentRoomHostile(world),
  };
}

function captureWorldState(world: World): RunSaveWorldState {
  return {
    runtime: world.runtime,
    room: world.room,
    enemies: world.enemies,
    pickups: world.pickups,
    hazards: world.hazards,
    biomeTraps: world.biomeTraps,
    pet: world.pet,
    encounter: world.encounter,
    economy: world.economy,
    route: world.route,
    rpgProfile: world.rpgProfile,
    player: serializePlayerState(world.player),
    score: world.score,
    shards: world.shards,
    curses: world.curses,
    rerollCountInModal: world.rerollCountInModal,
    combo: world.combo,
    comboDecayTimer: world.comboDecayTimer,
    shotsFired: world.shotsFired,
    shotsHit: world.shotsHit,
    reflexCrits: world.reflexCrits,
    reactionSamples: world.reactionSamples,
    appliedUpgrades: world.appliedUpgrades,
    upgradeChoices: world.upgradeChoices,
    upgradeMode: world.upgradeMode,
    bossWeaponOffer: world.bossWeaponOffer,
    pendingWeaponOffer: world.pendingWeaponOffer,
    pendingAdvanceAfterWeaponSwap: world.pendingAdvanceAfterWeaponSwap,
    pendingNextRoomNumber: world.pendingNextRoomNumber,
    room1RelicDraftOffered: world.room1RelicDraftOffered,
    pendingRelicDraft: world.pendingRelicDraft,
    roomElapsedTime: world.roomElapsedTime,
    roomClearAnnounced: world.roomClearAnnounced,
    classRoomGoldTransmuted: world.classRoomGoldTransmuted,
  };
}

/**
 * Captures a detached checkpoint (deep JSON copy). Returns `null` outside an eligible solo expedition.
 * `nowMs` is metadata only and never feeds the simulation.
 */
export function captureRunSuspendSave(
  world: World,
  session: RunSessionState,
  reason: RunCheckpointReason,
  nowMs: number = Date.now(),
): RunSuspendSaveV1 | null {
  if (!isRunSaveEligible(world)) return null;
  const preview = buildRunSavePreview(world, session);
  if (!preview) return null;
  const codex = getCodexSnapshot();
  const save: RunSuspendSaveV1 = {
    schemaVersion: RUN_SAVE_SCHEMA_VERSION,
    savedAt: Math.floor(nowMs),
    reason,
    preview,
    seed: world.seed,
    rngStates: { root: world.rng.getState(), ...captureRngStates(world.rngs) },
    session: { ...session, draftQueue: [], draftActive: false, draftIsBoss: false, draftIsMidRun: false, modalSecondsLeft: 0 },
    world: captureWorldState(world),
    codexDiscoveries: {
      fantasies: [...codex.fantasies],
      catalysts: [...codex.catalysts],
      peakMoments: [...codex.peakMoments],
      enemies: [...codex.enemies],
      affixes: [...codex.affixes],
    },
    ...(world.runtime.worldRegion
      ? {
          activeRegionId: world.runtime.worldRegion.regionId,
          ...(world.runtime.worldRegion.layoutSeed ? { layoutSeed: world.runtime.worldRegion.layoutSeed } : {}),
          activeSectorId: world.runtime.worldRegion.activeSectorId,
          clearedZoneIds: [...world.runtime.worldRegion.clearedZoneIds],
          ...(world.runtime.worldRegion.marks ? { regionMarks: [...world.runtime.worldRegion.marks] } : {}),
          unlockedShortcuts: [...world.runtime.worldRegion.unlockedShortcuts],
        }
      : {}),
    ...(world.runtime.decisions
      ? {
          activePacts: world.runtime.decisions.activePacts.map((p) => ({ ...p })),
          activeRiskPact: world.runtime.decisions.activeRiskPact ? { ...world.runtime.decisions.activeRiskPact } : null,
          forgeUsesBySlot: Object.fromEntries(
            Object.entries(world.runtime.decisions.forgeStateBySlot).map(([slot, fs]) => [
              Number(slot),
              { visitId: fs.visitId, usesRemaining: fs.usesRemaining, totalOpsUsed: fs.totalOpsUsed },
            ]),
          ),
          resolvedEventIds: [...world.runtime.decisions.resolvedEventIds],
        }
      : {}),
    ...(world.runtime.factionWorld ? { factionWorldFlags: { ...world.runtime.factionWorld } } : {}),
    ...(world.runtime.crucible ? { crucibleEndgame: captureCrucibleSavePayload(world) } : {}),
    ...(world.runtime.squadAlly ? { squadAlly: jsonClone(world.runtime.squadAlly) } : {}),
    ...(world.runtime.fallenEcho ? { fallenEcho: jsonClone(world.runtime.fallenEcho) } : {}),
    ...(world.runtime.act1Rooms ? { act1Rooms: jsonClone(serializeAct1RoomsRunState(world.runtime.act1Rooms)) } : {}),
    ...(world.runtime.storyRooms ? { storyRooms: jsonClone(serializeStoryRoomsRunState(world.runtime.storyRooms)) } : {}),
  };
  return jsonClone(save);
}

function clearEphemeralPools(world: World): void {
  world.projectiles.clear();
  world.particles.clear();
  world.floatingTexts.clear();
  world.enemyGrid.clear();
  world.floorDecals = [];
  world.statusZones = [];
  world.mortarTelegraphs = [];
  world.bossBeams = [];
  world.classSkillZones = [];
  world.turrets = [];
  world.beamFlashes = [];
  world.chainArcs = [];
  world.slashes = [];
  world.shockwaves = [];
  world.muzzleFlashes = [];
  world.dashGhosts = [];
  world.relicBanner = null;
  world.rpgLevelUpBanner = null;
  world.doorVote = null;
  world.selectedRouteDoorId = null;
  world.activeAttackTokens = 0;
  world.defeatBeatTimer = 0;
  world.defeatReason = '';
  world.bossIntroTimer = 0;
}

/** Hostile room: put the solo player back on the safe door-entry spawn (enemies are restored as captured). */
function placePlayerForResume(world: World, hostile: boolean): void {
  const p = world.player;
  if (hostile) {
    const spawn = world.room.playerSpawn;
    const safe = findSafeArenaPosition(world.room, spawn.x, spawn.y, p.radius, spawn);
    p.x = safe.x;
    p.y = safe.y;
    p.invulnTimer = Math.max(p.invulnTimer, 0.85);
  }
  p.prevX = p.x;
  p.prevY = p.y;
  p.vx = 0;
  p.vy = 0;
  p.downed = false;
  p.reviveProgress = 0;
  if (world.pet) {
    world.pet.prevX = world.pet.x;
    world.pet.prevY = world.pet.y;
  }
  if (hostile) placeReyes(world);
  if (hostile) placeCompanions(world);
  if (world.runtime.squadAlly?.activeAlly) {
    if (hostile) {
      repositionSquadAllyAtSpawn(world);
    } else {
      world.runtime.squadAlly.activeAlly.prevX = world.runtime.squadAlly.activeAlly.x;
      world.runtime.squadAlly.activeAlly.prevY = world.runtime.squadAlly.activeAlly.y;
    }
  }
}

/** Rebuilds `world` from a validated checkpoint. Caller must have validated `save` (see runSaveStorage). */
export function applyRunSuspendSave(world: World, save: RunSuspendSaveV1, session?: RunSessionState): void {
  const data = jsonClone(save.world);
  world.squadRoster = [];
  world.localSlot = 0;
  world.netRole = 'solo';
  world.multiplayerMode = 'solo';
  world.roomCode = null;
  world.resetRun(save.seed, false, 1);
  clearEphemeralPools(world);

  world.runtime = data.runtime;
  if (!world.runtime.synergyBySlot) world.runtime.synergyBySlot = {};
  // Runs saved before #118 have neither of these, and runs saved before counted ammo have no `ammoBySlot`.
  if (!world.runtime.movementFeelBySlot) world.runtime.movementFeelBySlot = {};
  if (!world.runtime.activeReloadBySlot) world.runtime.activeReloadBySlot = {};
  world.runtime.ammoBySlot = sanitizeAmmoBySlot(world.runtime.ammoBySlot);
  world.runtime.medkitBySlot = sanitizeMedkitBySlot(world.runtime.medkitBySlot);
  if (!world.runtime.trickleHealsBySlot) world.runtime.trickleHealsBySlot = {};
  if (world.runtime.somaticFear === undefined) world.runtime.somaticFear = null;
  // The floor of the shaft begins again, with what was carried into it.
  world.runtime.descent = null;
  // The water starts again with the room. What was saved of it has lost its clocks.
  world.runtime.brine = null;
  // So does whoever was standing at your side in it.
  world.runtime.line = null;
  if (world.runtime.act3NineMinutes === undefined) world.runtime.act3NineMinutes = null;
  if (world.runtime.combatHabitTracker === undefined) world.runtime.combatHabitTracker = null;
  world.runtime.risingCorpses = sanitizeRisingCorpses(world.runtime.risingCorpses);
  world.runtime.riftWarningSent = world.runtime.riftWarningSent === true;
  if (!world.runtime.decisions) world.runtime.decisions = createDefaultDecisionWorldState();
  if (!world.runtime.factionWorld) world.runtime.factionWorld = createDefaultFactionWorldState();
  if (save.activePacts) world.runtime.decisions.activePacts = jsonClone(save.activePacts);
  if (save.activeRiskPact !== undefined) world.runtime.decisions.activeRiskPact = jsonClone(save.activeRiskPact);
  if (save.resolvedEventIds) world.runtime.decisions.resolvedEventIds = [...save.resolvedEventIds];
  if (save.forgeUsesBySlot) {
    for (const [k, v] of Object.entries(save.forgeUsesBySlot)) {
      const slot = Number(k);
      const cur = world.runtime.decisions.forgeStateBySlot[slot];
      world.runtime.decisions.forgeStateBySlot[slot] = {
        visitId: v.visitId,
        usesRemaining: v.usesRemaining,
        totalOpsUsed: v.totalOpsUsed,
        weaponTagOverride: cur?.weaponTagOverride ?? {},
        modulator: cur?.modulator ?? null,
        pendingMeltDraft: cur?.pendingMeltDraft ?? null,
      };
    }
  }
  if (save.factionWorldFlags) world.runtime.factionWorld = { ...createDefaultFactionWorldState(), ...save.factionWorldFlags };
  if (save.crucibleEndgame) restoreCrucibleSavePayload(world, save.crucibleEndgame);
  world.runtime.squadAlly = sanitizeSquadAllyRunState(
    save.squadAlly !== undefined ? save.squadAlly : world.runtime.squadAlly,
  );
  world.runtime.companions = sanitizeCompanionRunState(world.runtime.companions);
  world.runtime.fallenEcho = sanitizeFallenEchoRunState(
    save.fallenEcho !== undefined ? save.fallenEcho : world.runtime.fallenEcho,
  );
  world.runtime.echoNames = sanitizeEchoNamesRunState(world.runtime.echoNames);
  const activeStage = data.runtime.stageGraph?.stageIndex ?? data.room.floorNumber;
  const activeNodeId = data.route.currentNodeId || data.runtime.stageGraph?.currentNodeId || data.room.routeNodeId || '';
  world.runtime.act1Rooms = sanitizeAct1RoomsRunState(
    save.act1Rooms !== undefined ? save.act1Rooms : world.runtime.act1Rooms,
    world.seed,
    {
      width: data.room.width,
      height: data.room.height,
      activeRoomKey: activeNodeId ? `${activeStage}:${activeNodeId}` : null,
    },
  );
  world.runtime.storyRooms = sanitizeStoryRoomsRunState(
    save.storyRooms !== undefined ? save.storyRooms : world.runtime.storyRooms,
    {
      width: data.room.width,
      height: data.room.height,
      activeRoomKey: activeNodeId ? `${activeStage}:${activeNodeId}` : null,
    },
  );
  if (save.activeRegionId && save.activeSectorId) {
    const prevWr = world.runtime.worldRegion;
    world.runtime.worldRegion = {
      regionId: save.activeRegionId,
      ...(save.layoutSeed ? { layoutSeed: save.layoutSeed } : {}),
      activeSectorId: save.activeSectorId,
      activeSpawnId: prevWr?.activeSpawnId ?? 'hub_entry',
      brokenCoverBySector: prevWr?.brokenCoverBySector ?? {},
      crackedCoverBySector: prevWr?.crackedCoverBySector ?? {},
      clearedZoneIds: save.clearedZoneIds ? [...save.clearedZoneIds] : (prevWr?.clearedZoneIds ?? []),
      triggeredZoneIds: save.clearedZoneIds ? [...save.clearedZoneIds] : (prevWr?.triggeredZoneIds ?? []),
      activeEncounterZoneId: null,
      unlockedShortcuts: save.unlockedShortcuts ? [...save.unlockedShortcuts] : (prevWr?.unlockedShortcuts ?? []),
      usedInteractableIds: prevWr?.usedInteractableIds ?? [],
      gateTransition: null,
      ...(save.regionMarks ? { marks: [...save.regionMarks] } : {}),
      ...(prevWr?.act2RouteId ? { act2RouteId: prevWr.act2RouteId } : {}),
      ...(prevWr?.act2OpeningTitle ? { act2OpeningTitle: prevWr.act2OpeningTitle } : {}),
      ...(prevWr?.act3RouteId ? { act3RouteId: prevWr.act3RouteId } : {}),
      ...(prevWr?.act3ConfidantId ? { act3ConfidantId: prevWr.act3ConfidantId } : {}),
      ...(prevWr?.act4RouteId ? { act4RouteId: prevWr.act4RouteId } : {}),
      ...(prevWr?.act4OpeningTitle ? { act4OpeningTitle: prevWr.act4OpeningTitle } : {}),
      ...(prevWr?.act4DepositoAlliesCount !== undefined ? { act4DepositoAlliesCount: prevWr.act4DepositoAlliesCount } : {}),
      ...(prevWr?.act5RouteId ? { act5RouteId: prevWr.act5RouteId } : {}),
      ...(prevWr?.act5AntesalaSurvivorCount !== undefined ? { act5AntesalaSurvivorCount: prevWr.act5AntesalaSurvivorCount } : {}),
    };
  }
  world.room = data.room;
  if (world.runtime.worldRegion) {
    rehydrateWorldRegionRoomFromSave(world);
  }
  world.enemies = data.enemies;
  // Runs saved before the three sides have no `faction` on anybody.
  for (const e of world.enemies) e.faction = resolveEnemyFaction(e);
  sanitizeMareaMoraleOnResume(world);
  sanitizeRoomLamps(world.room, world.enemies);
  sanitizeStalkers(world);
  sanitizeDuelists(world);
  world.runtime.truce = sanitizeTruceRunState(world.runtime.truce, world.enemies);
  world.runtime.reyes = sanitizeReyesRunState(world.runtime.reyes, {
    enemies: world.enemies,
    corpses: world.runtime.risingCorpses,
    truce: world.runtime.truce,
    hasFallen: hasReyesFallen(),
  });
  world.runtime.yhara = sanitizeYharaRunState(world.runtime.yhara, world.runtime.truce);
  world.pickups = data.pickups;
  world.hazards = data.hazards;
  world.biomeTraps = data.biomeTraps;
  world.pet = data.pet;
  world.encounter = data.encounter;
  world.economy = data.economy;
  world.route = data.route;
  world.rpgProfile = sanitizeRpgProfile(data.rpgProfile);
  world.score = data.score;
  world.shards = data.shards;
  world.curses = data.curses;
  world.rerollCountInModal = data.rerollCountInModal;
  world.combo = data.combo;
  world.comboDecayTimer = data.comboDecayTimer;
  world.shotsFired = data.shotsFired;
  world.shotsHit = data.shotsHit;
  world.reflexCrits = data.reflexCrits;
  world.reactionSamples = data.reactionSamples;
  world.appliedUpgrades = data.appliedUpgrades;
  world.upgradeChoices = data.upgradeChoices;
  world.upgradeMode = data.upgradeMode;
  world.bossWeaponOffer = data.bossWeaponOffer;
  world.pendingWeaponOffer = data.pendingWeaponOffer;
  world.pendingAdvanceAfterWeaponSwap = data.pendingAdvanceAfterWeaponSwap;
  world.pendingNextRoomNumber = data.pendingNextRoomNumber;
  world.room1RelicDraftOffered = data.room1RelicDraftOffered;
  world.pendingRelicDraft = data.pendingRelicDraft;
  world.roomElapsedTime = data.roomElapsedTime;
  world.roomClearAnnounced = data.roomClearAnnounced;
  world.classRoomGoldTransmuted = data.classRoomGoldTransmuted;

  const player = deserializePlayerState(data.player);
  world.players = [player];
  world.player = player;
  world.localSlot = player.slot;
  world.modalOwnerSlot = player.slot;
  getPlayerAmmo(world, player);
  initAmbientMotes(world);

  world.rng.setState(save.rngStates.root);
  restoreRngStates(world.rngs, save.rngStates);
  if (save.codexDiscoveries) {
    for (const fId of save.codexDiscoveries.fantasies) recordCodexDiscovery('fantasies', fId);
    for (const cId of save.codexDiscoveries.catalysts) recordCodexDiscovery('catalysts', cId);
    for (const pId of save.codexDiscoveries.peakMoments) recordCodexDiscovery('peakMoments', pId);
    if (save.codexDiscoveries.enemies) {
      for (const eId of save.codexDiscoveries.enemies) recordCodexDiscovery('enemies', eId);
    }
    if (save.codexDiscoveries.affixes) {
      for (const aId of save.codexDiscoveries.affixes) recordCodexDiscovery('affixes', aId);
    }
  }
  invalidatePlayerStatCache(player, 'all');
  // JSON does not keep its `specialRules` Set: dashing or picking up gold would throw.
  player.buildSnapshot = computeBuildCombatSnapshot(player, world.rpgProfile);
  evaluatePlayerSynergies(world, player, { recordCodex: true, force: true });
  placePlayerForResume(world, isCurrentRoomHostile(world));
  resumeCentinelaSectors(world);

  if (session) {
    Object.assign(session, save.session);
    resetRunSessionDraft(session);
    session.draftIsBoss = false;
    session.modalSecondsLeft = 0;
  }
}

/** Headless EventBus hook: automatically clears solo suspend-save when a run transitions to `gameover`. */
export function bindRunSaveAutoClear(
  world: World,
  storage?: RunSaveStorageLike | null,
): () => void {
  return world.bus.on('phaseChanged', ({ to }) => {
    if (to === 'gameover' && isSoloRunSaveContext(world)) {
      clearRunSuspendSave(storage);
    }
  });
}
