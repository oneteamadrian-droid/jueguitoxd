import {
  AESTHETIC_THEMES,
  BIOME_PALETTES,
  ENGINE_CONFIG,
  getCoopScaling,
} from '../config';
import type {
  GamePhase,
  HudSnapshot,
  SquadMemberHud,
} from '../types';
import type { World } from '../World';
import { NARRATIVE_EVENT_MAP } from '../../data/narrativeEvents';
import { getSkipGoldReward } from '../../systems/RelicSystem';
import { buildHudWeaponAmmo } from '../../systems/ammo';
import { buildHudDecisionSnapshot } from '../../systems/decisionHudSnapshot';
import {
  getEffectiveWeaponBaseCooldown,
  getWeaponCooldown,
} from '../../systems/weapons/weaponStats';
import { buildHudCityHubSnapshot } from '../hub/cityHubState';
import { buildStageMinimapSnapshot } from '../expedition/stageRoomBuilder';
import { buildHudActRouteSnapshot, buildHudRpgSnapshot } from '../rpg/rpgHudBuilder';
import { isWaveringEchoInReach } from '../../systems/echoWavering';
import { getActiveAct1LetterState } from '../../systems/act1RoomsSystem';
import { getPlayerMedkitState } from '../../systems/medkitSystem';
import { getSomaticFearSignals } from '../../systems/somaticFearSystem';
import { getStoryRoomInteractPrompt } from '../../systems/storyRoomSystem';
import { buildHudRunSynergySnapshot } from '../../systems/synergyEvaluator';
import { isAct1SupplyFootlocker } from './act1SupplyFootlocker';
import { isNearNarrativeLandmark } from './worldEvents';
import {
  buildBossHudInfo,
  buildHudMinimapSnapshot,
  buildHudRelicAndStatsSnapshot,
  buildHudWorldRegionSnapshot,
  buildRoomMutatorHudInfo,
} from './worldHudSnapshotSections';
import { isStoryInteractInReach } from '../../systems/story/storyBeatDriver';
import { buildDialVoiceHud } from '../../systems/radioDial';
import { buildStoryVoiceHud } from '../../systems/story/storyLinePlayer';

export function buildHudSnapshot(
  world: World,
  phase: GamePhase,
  muted: boolean,
  tickCount: number,
  musicMuted = false,
): HudSnapshot {
  const accuracyPct =
    world.shotsFired > 0 ? Math.min(100, Math.round((world.shotsHit / world.shotsFired) * 100)) : 100;
  const avgReactionMs =
    world.reactionSamples.length > 0
      ? Math.round(world.reactionSamples.reduce((a, b) => a + b, 0) / world.reactionSamples.length)
      : null;
  const dashReadyPct =
    world.player.stats.dashCooldown > 0
      ? Math.max(0, Math.min(1, 1 - world.player.dashCooldownTimer / world.player.stats.dashCooldown))
      : 1;
  const meleeReadyPct =
    world.player.stats.meleeCooldown > 0
      ? Math.max(0, Math.min(1, 1 - world.player.meleeCooldownTimer / world.player.stats.meleeCooldown))
      : 1;
  const abilityReadyPct =
    world.player.stats.abilityCooldown > 0
      ? Math.max(0, Math.min(1, 1 - world.player.abilityCooldownTimer / world.player.stats.abilityCooldown))
      : 1;

  const active = world.player.activeWeapon;
  const baseCd = Math.max(0.05, getEffectiveWeaponBaseCooldown(world.player, active));
  const weaponCooldownPct = Math.max(0, Math.min(1, 1 - getWeaponCooldown(world.player, active) / baseCd));
  const weaponChargePct = world.player.weaponCharging
    ? Math.max(0, Math.min(1, world.player.weaponCharge))
    : world.player.beamHeat > 0.02
      ? Math.max(0, Math.min(1, world.player.beamHeat))
      : 0;

  const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
  const activeAesthetic = world.resolveAesthetic();
  const aestheticTheme = AESTHETIC_THEMES[activeAesthetic];
  const boss = buildBossHudInfo(world);
  const roomMutator = buildRoomMutatorHudInfo(world);
  const obelisk = world.room.challengeObelisk;
  const { relics, tagSynergies, relicBanner, heroStats, commonStacks } = buildHudRelicAndStatsSnapshot(world);

  const nearNarrative = isNearNarrativeLandmark(world);
  const narrativeTitle =
    nearNarrative && world.room.narrativeLandmark
      ? NARRATIVE_EVENT_MAP[world.room.narrativeLandmark.eventId].title
      : null;

  const activeEv = world.route.activeEventId ? NARRATIVE_EVENT_MAP[world.route.activeEventId] : null;
  const activeNarrativeEvent = activeEv
    ? {
        id: activeEv.id,
        title: activeEv.title,
        eyebrow: activeEv.eyebrow,
        prompt: activeEv.prompt,
        glyph: activeEv.glyph,
        accentColor: activeEv.accentColor,
      }
    : null;

  return {
    phase,
    upgradeMode: world.upgradeMode,
    bossWeaponOffer: world.bossWeaponOffer,
    pendingWeaponOffer: world.pendingWeaponOffer,
    seed: world.seed,
    aestheticMode: world.aestheticMode,
    activeAesthetic,
    activeAestheticLabel: aestheticTheme.label,
    appearance: { ...world.appearance },
    hp: Math.round(world.player.hp),
    maxHp: Math.round(world.player.maxHp),
    trailHp: world.player.trailHp,
    mana: Math.round(world.player.mana),
    maxMana: Math.round(world.player.maxMana),
    lowManaFlash: world.player.lowManaFlashTimer > 0,
    dashReadyPct,
    meleeReadyPct,
    abilityReadyPct,
    hyperReflexActive: world.player.hyperReflexTimer > 0,
    unlockedWeapons: [...world.player.unlockedWeapons],
    activeWeapon: world.player.activeWeapon,
    weaponLevels: { ...world.player.weaponLevels },
    weaponAmmo: buildHudWeaponAmmo(world, world.player),
    weaponCooldownPct,
    weaponChargePct,
    activeSynergies: world.getActiveSynergyLabels(),
    relics,
    tagSynergies,
    runSynergies: buildHudRunSynergySnapshot(world, world.player),
    relicBanner,
    heroStats,
    skipRewardGold: getSkipGoldReward(world),
    canTransmuteCommons: world.room.isBonusRoom && commonStacks >= 3,
    commonRelicStacks: commonStacks,
    nearNarrativeEvent: nearNarrative,
    narrativeEventTitle: narrativeTitle,
    activeNarrativeEvent,
    rpg: buildHudRpgSnapshot(world, world.player),
    actRoute: buildHudActRouteSnapshot(world, world.player),
    stageMinimap: phase === 'hub' ? null : buildStageMinimapSnapshot(world),
    hub: phase === 'hub' ? buildHudCityHubSnapshot(world) : undefined,
    riskSkulls: world.room.riskSkulls ?? (world.room.isBossRoom ? 3 : world.room.isEliteRoom ? 2 : 1),
    secretWallFound: Boolean(world.room.secretWall?.opened),
    playerFrozen: world.player.freezeTimer > 0,
    playerPoisoned: world.player.poisonTimer > 0,
    pet: world.pet
      ? {
          kind: world.pet.kind,
          name: world.pet.name,
          abilityLabel: world.pet.abilityLabel,
        }
      : null,
    nearBonusAltar: world.isNearBonusAltar(),
    nearGashapon: world.isNearGashapon(),
    act1Footlocker: isAct1SupplyFootlocker(world),
    gashaponCost: world.room.gashapon?.cost ?? 45,
    gashaponUsesLeft: world.room.gashapon?.usesLeft ?? 0,
    nearChallengeObelisk: world.isNearChallengeObelisk(),
    challengeState: obelisk ? obelisk.state : 'none',
    challengeWave: obelisk ? obelisk.currentWave : 0,
    challengeTotalWaves: obelisk ? obelisk.totalWaves : 3,
    sanctuaryStations: world.getSanctuaryStationLabels(),
    nearNpc: world.isNearNpc() && world.room.npc ? world.room.npc.kind : null,
    npcUsesLeft: world.room.npc?.usesLeft ?? 0,
    nearWeaponDrop: world.isNearWeaponDrop() && world.room.weaponDrop ? world.room.weaponDrop.weaponId : null,
    nearWaveringEcho: isWaveringEchoInReach(world, world.getLocalPlayer()) || isStoryInteractInReach(world, world.getLocalPlayer()),
    storyVoice: buildDialVoiceHud(world) ?? buildStoryVoiceHud(world, boss),
    nearStoryPrompt: getStoryRoomInteractPrompt(world),
    act1Letter: getActiveAct1LetterState(world),
    gashaponMessage: world.gashaponMessage,
    score: Math.round(world.score),
    bestScore: Math.round(world.bestScore),
    shards: Math.round(world.shards),
    gold: Math.round(world.shards),
    curses: world.curses,
    rerollCost: world.getRerollCost(),
    combo: world.combo,
    roomNumber: world.room.roomNumber,
    floorNumber: world.room.floorNumber,
    roomInStage: world.room.roomInStage,
    roomsInCurrentStage: world.room.roomsInCurrentStage,
    biomeId: world.room.biomeId,
    biomeName: palette.name,
    biomeFusionLabel: palette.fusionLabel,
    roomShape: world.room.shape,
    exitDirection: world.room.exitGate.direction,
    isBossRoom: world.room.isBossRoom,
    isEliteRoom: world.room.isEliteRoom,
    isBonusRoom: world.room.isBonusRoom,
    roomMutator,
    boss,
    bossIntroTimer: world.bossIntroTimer,
    enemiesRemaining: world.livingEnemyCount() + world.runtime.risingCorpses.length + (world.encounter.pendingWaveTelegraphs?.length ?? 0),
    roomCleared: world.room.exitGate.unlocked,
    accuracyPct,
    avgReactionMs,
    reflexCrits: world.reflexCrits,
    trackingLocked: world.player.trackingLockedEnemyId !== null,
    muted,
    musicMuted,
    masterVolume: world.masterVolume,
    musicVolume: world.musicVolume,
    sfxVolume: world.sfxVolume,
    shakeScale: world.shakeScale,
    hitstopScale: world.hitstopScale,
    lowQualityLighting: world.lowQualityLighting,
    bloomQuality: world.bloomQuality,
    graphicsQuality: world.graphicsQuality,
    difficultyMode: world.difficultyMode,
    medkits: (() => {
      const m = getPlayerMedkitState(world, world.player);
      return {
        charges: m.charges,
        maxCharges: m.maxCharges,
        channeling: m.channeling,
        channelPct: m.channeling ? Math.min(1, m.channelElapsedSec / Math.max(0.1, m.channelDurationSec)) : 0,
      };
    })(),
    somaticFear: getSomaticFearSignals(world),
    fixedHz: ENGINE_CONFIG.fixedHz,
    tickCount,
    appliedUpgrades: [...world.appliedUpgrades],
    upgradeChoices: [...world.upgradeChoices],
    defeatReason: world.defeatReason,
    multiplayerMode: world.multiplayerMode,
    localPlayerSlot: world.localSlot,
    playerCount: world.playerCount,
    difficultyLabel: getCoopScaling(world.playerCount).label,
    difficultyHpPct: Math.round(getCoopScaling(world.playerCount).enemyHpMult * 100),
    roomCode: world.roomCode,
    isRemoteClient: world.netRole === 'client',
    modalOwnerSlot: world.modalOwnerSlot,
    modalOwnerName: world.getPlayerBySlot(world.modalOwnerSlot)?.name ?? '',
    modalSecondsLeft: 0,
    squad: world.players.map(
      (p): SquadMemberHud => ({
        slot: p.slot,
        name: p.name,
        hp: p.hp,
        maxHp: p.maxHp,
        mana: Math.round(p.mana),
        maxMana: p.maxMana,
        downed: p.hp <= 0,
        reviveProgress: p.reviveProgress,
        activeWeapon: p.activeWeapon,
        accentColor: p.appearance.visorColor,
        isLocal: p.slot === world.localSlot,
      }),
    ),
    minimap: buildHudMinimapSnapshot(world),
    decisions: buildHudDecisionSnapshot(world),
    worldRegion: buildHudWorldRegionSnapshot(world),
  };
}
