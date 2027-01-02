import {
  AESTHETIC_THEMES,
  BASE_PLAYER_STATS,
  BIOME_PALETTES,
  ENGINE_CONFIG,
  getCoopScaling,
} from '../config';
import type {
  BossHudInfo,
  GamePhase,
  HudHeroStats,
  HudRelicEntry,
  HudSnapshot,
  HudTagSynergyEntry,
  RoomMutatorHudInfo,
  SquadMemberHud,
  Vec2,
  WeaponId,
} from '../types';
import type { World } from '../World';
import { ARENA_BOSS_MAP } from '../../data/arenaBosses';
import { getBossConfig } from '../../data/bosses';
import { ROOM_MUTATOR_MAP } from '../../data/encounters';
import { NARRATIVE_EVENT_MAP } from '../../data/narrativeEvents';
import { computeActiveTagSynergies, countRelicTags, getRelicDef, TAG_SYNERGY_MAP } from '../../data/relics';
import { isHiddenInDark } from '../../data/stalkRoom';
import { WEAPON_META_MAP } from '../../data/weapons';
import { getActiveAct1LetterState } from '../../systems/act1RoomsSystem';
import { buildHudWeaponAmmo } from '../../systems/ammo';
import { getPendingDoorRewardLabel } from '../../systems/combatDoorRewards';
import { buildHudDecisionSnapshot } from '../../systems/decisionHudSnapshot';
import { isWaveringEchoInReach } from '../../systems/echoWavering';
import { getActiveArenaBossState } from '../../systems/enemyAI/arenaBossAI';
import { isLocalCoop } from '../../systems/localCoop';
import { getPlayerMedkitState } from '../../systems/medkitSystem';
import { buildDialVoiceHud } from '../../systems/radioDial';
import {
  getEffectiveDashCooldown,
  getExtraBouncesFromRelics,
  getExtraPierceFromRelics,
  getRelicCount,
  getRelicCritChance,
  getRelicDamageTakenBonus,
  getSkipGoldReward,
  hasTagSynergy,
} from '../../systems/RelicSystem';
import {
  countCommonRelicStacks,
  getExpandedRelicStats,
  hasAnchorRule,
} from '../../systems/relicExpandedHooks';
import { getSomaticFearSignals } from '../../systems/somaticFearSystem';
import { getSquadSacrificeDamageBonusPct } from '../../systems/squadAllySystem';
import { isStoryInteractInReach } from '../../systems/story/storyBeatDriver';
import { buildStoryVoiceHud } from '../../systems/story/storyLinePlayer';
import { getStoryRoomInteractPrompt } from '../../systems/storyRoomSystem';
import { buildHudRunSynergySnapshot } from '../../systems/synergyEvaluator';
import {
  getEffectiveWeaponBaseCooldown,
  getEffectiveWeaponBaseDamage,
  getWeaponCooldown,
} from '../../systems/weapons/weaponStats';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { buildStageMinimapSnapshot } from '../expedition/stageRoomBuilder';
import { buildHudCityHubSnapshot } from '../hub/cityHubState';
import { buildHudActRouteSnapshot, buildHudRpgSnapshot } from '../rpg/rpgHudBuilder';
import { WORLD_WAYPOINTS } from '../save/worldSaveTypes';
import { getOpenedDoors } from '../worldRegion/regionMarks';
import { isAct1SupplyFootlocker } from './act1SupplyFootlocker';
import { computeEffectivePlayerDamageMultiplier } from './balanceScaling';
import { isNearNarrativeLandmark } from './worldEvents';

// ===============================================================================================
// HUD Snapshot sections (boss, mutator, relics/stats, minimap, world region)
// ===============================================================================================

function computeActiveWeaponDamageRatio(world: World): number {
  const s = world.player.stats;
  const w: WeaponId = world.player.activeWeapon;
  if (w === 'sniper') return s.sniperDamage / Math.max(1, BASE_PLAYER_STATS.sniperDamage);
  if (w === 'rocket') return s.rocketDamage / Math.max(1, BASE_PLAYER_STATS.rocketDamage);
  if (w === 'shotgun') return s.shotgunDamage / Math.max(1, BASE_PLAYER_STATS.shotgunDamage);
  if (w === 'plasma') return s.plasmaDamage / Math.max(1, BASE_PLAYER_STATS.plasmaDamage);
  if (w === 'stinger') return s.stingerDamage / Math.max(1, BASE_PLAYER_STATS.stingerDamage);
  if (w === 'flick') return s.flickDamage / Math.max(1, BASE_PLAYER_STATS.flickDamage);
  return getEffectiveWeaponBaseDamage(world.player, w) / Math.max(1, WEAPON_META_MAP[w].damage);
}

export function buildBossHudInfo(world: World): BossHudInfo | null {
  const livingBoss = world.getLivingBoss();
  const bossCfg = livingBoss ? getBossConfig(livingBoss.bossArchetype, world.room.biomeIndex) : null;
  const activeArenaBoss = getActiveArenaBossState(world);
  const arenaBossDef =
    activeArenaBoss && livingBoss && activeArenaBoss.bossEntityId === livingBoss.id
      ? ARENA_BOSS_MAP[activeArenaBoss.bossId]
      : null;
  if (!livingBoss || !bossCfg) return null;
  return {
    archetype: bossCfg.id,
    name: livingBoss.bossName ?? arenaBossDef?.name ?? bossCfg.name,
    subtitle: arenaBossDef?.title ?? bossCfg.title,
    biomeId: world.room.biomeId,
    accentColor: arenaBossDef?.accentColor ?? bossCfg.accentColor,
    sigilColor: arenaBossDef?.sigilColor ?? bossCfg.sigilColor,
    hp: Math.round(livingBoss.hp),
    maxHp: Math.round(livingBoss.maxHp),
    shield: Math.round(livingBoss.shield),
    maxShield: Math.round(livingBoss.maxShield),
    phase: livingBoss.bossPhase,
    phaseTransitioning: livingBoss.phaseTransitionTimer > 0,
    phaseFlash: world.encounter.bossPhaseFlashTimer > 0,
    taunt: world.encounter.bossTauntTimer > 0 && world.encounter.bossTaunt ? world.encounter.bossTaunt : null,
  };
}

export function buildRoomMutatorHudInfo(world: World): RoomMutatorHudInfo | null {
  const mutatorId = world.room.mutator ?? 'none';
  if (world.room.isBossRoom || world.room.isBonusRoom || mutatorId === 'none') return null;
  return {
    id: mutatorId,
    name: ROOM_MUTATOR_MAP[mutatorId].name,
    shortDesc: ROOM_MUTATOR_MAP[mutatorId].shortDesc,
    rewardLabel: [getPendingDoorRewardLabel(world), ROOM_MUTATOR_MAP[mutatorId].rewardLabel]
      .filter(Boolean)
      .join(' · '),
    accentColor: ROOM_MUTATOR_MAP[mutatorId].accentColor,
    icon: ROOM_MUTATOR_MAP[mutatorId].icon,
    showBanner: world.encounter.mutatorBannerTimer > 0,
    wave: mutatorId === 'ambush_waves' ? world.encounter.ambushWave : undefined,
    totalWaves: mutatorId === 'ambush_waves' ? world.encounter.ambushTotalWaves : undefined,
  };
}

export function buildHudRelicAndStatsSnapshot(world: World): {
  relics: HudRelicEntry[];
  tagSynergies: HudTagSynergyEntry[];
  relicBanner: HudSnapshot['relicBanner'];
  heroStats: HudHeroStats;
  commonStacks: number;
} {
  const relics: HudRelicEntry[] = world.player.relicOrder
    .map((id): HudRelicEntry | null => {
      const stacks = getRelicCount(world.player, id);
      if (stacks <= 0) return null;
      const def = getRelicDef(id);
      if (!def) return null;
      return {
        id,
        name: def.name,
        shortDesc: def.shortDesc,
        rarity: def.rarity,
        tags: def.tags,
        glyph: def.glyph,
        accentColor: def.accentColor,
        stacks,
        isAnchor: def.isAnchor,
      };
    })
    .filter((entry): entry is HudRelicEntry => entry !== null);

  const tagSynergies: HudTagSynergyEntry[] = computeActiveTagSynergies(world.player.relics).map((syn) => ({
    id: syn.id,
    name: syn.name,
    requirementLabel: syn.requirementLabel,
    shortDesc: syn.shortDesc,
    glyph: syn.glyph,
    accentColor: syn.accentColor,
    tier: syn.tier,
  }));

  const relicBanner = world.relicBanner
    ? {
        title: world.relicBanner.title,
        subtitle: world.relicBanner.subtitle,
        accentColor: world.relicBanner.accentColor,
        kind: world.relicBanner.kind,
      }
    : null;

  const commonStacks = countCommonRelicStacks(world.player);
  const expandedStats = getExpandedRelicStats(world.player);
  const buildSnap = world.player.buildSnapshot;
  const effectiveDmgMult =
    computeActiveWeaponDamageRatio(world) *
    computeEffectivePlayerDamageMultiplier(world.player, getSquadSacrificeDamageBonusPct(world));
  const executionerCritBonus = hasTagSynergy(world.player, 'executioner')
    ? TAG_SYNERGY_MAP.executioner.params.critMultBonus
    : 0;

  const heroStats: HudHeroStats = {
    damageMultPct: Math.round(effectiveDmgMult * 100),
    critChancePct: Math.round(getRelicCritChance(world.player) * 100),
    critMult: Number(
      (
        world.player.stats.reflexCritMultiplier +
        expandedStats.critMult +
        executionerCritBonus +
        (buildSnap?.critMultBonus ?? 0)
      ).toFixed(2),
    ),
    moveSpeed: Math.round(
      world.player.stats.moveSpeed * (1 + expandedStats.moveSpeedPct + (buildSnap?.moveSpeedPct ?? 0)),
    ),
    fireRatePct: Math.round((1 + expandedStats.fireRatePct + (buildSnap?.fireRatePct ?? 0)) * 100),
    dashCooldownSec: Number(getEffectiveDashCooldown(world.player).toFixed(2)),
    abilityCooldownSec: Number(
      (world.player.stats.abilityCooldown * (buildSnap?.abilityCooldownMult ?? 1)).toFixed(1),
    ),
    pierceCount: world.player.stats.pierceCount + getExtraPierceFromRelics(world.player),
    ricochetCount: world.player.synergies.ricochet + getExtraBouncesFromRelics(world.player),
    manaRegen: Number(world.player.stats.manaRegen.toFixed(1)),
    extraDamageTaken: getRelicDamageTakenBonus(world.player),
    hasManaShield: hasAnchorRule(world.player, 'mana_shield'),
    tagCounts: countRelicTags(world.player.relics),
  };

  return { relics, tagSynergies, relicBanner, heroStats, commonStacks };
}

export function buildHudMinimapSnapshot(world: World): HudSnapshot['minimap'] {
  return {
    roomWidth: world.room.width,
    roomHeight: world.room.height,
    wallBlocks: world.room.wallBlocks,
    obstacles: world.room.obstacles,
    exitUnlocked: world.room.exitGate.unlocked,
    exitDirection: world.room.exitGate.direction,
    exitX: world.room.exitGate.x,
    exitY: world.room.exitGate.y,
    exitWidth: world.room.exitGate.width,
    exitHeight: world.room.exitGate.height,
    playerX: Math.round(world.player.x),
    playerY: Math.round(world.player.y),
    players: world.players.map((p) => ({
      slot: p.slot,
      x: Math.round(p.x),
      y: Math.round(p.y),
      color: p.appearance.visorColor,
      downed: p.hp <= 0,
    })),
    enemies: world.enemies
      .filter((e) => !e.dying && !isHiddenInDark(e))
      .map((e) => ({
        x: Math.round(e.x),
        y: Math.round(e.y),
        isBoss: e.isBoss,
        isElite: e.isElite,
      })),
    hazards: world.hazards
      .filter((h) => !h.detonated)
      .map((h) => ({ x: Math.round(h.x), y: Math.round(h.y), kind: h.kind })),
    bonusAltarPos:
      world.room.bonusAltar && !world.room.bonusAltar.used
        ? { x: world.room.bonusAltar.x, y: world.room.bonusAltar.y }
        : null,
    gashaponPos:
      world.room.gashapon && !world.room.gashapon.exploded && world.room.gashapon.usesLeft > 0
        ? { x: world.room.gashapon.x, y: world.room.gashapon.y }
        : null,
    challengeObeliskPos:
      world.room.challengeObelisk && world.room.challengeObelisk.state === 'idle'
        ? { x: world.room.challengeObelisk.x, y: world.room.challengeObelisk.y }
        : null,
    npc:
      world.room.npc && world.room.npc.usesLeft > 0
        ? { x: world.room.npc.x, y: world.room.npc.y, kind: world.room.npc.kind }
        : null,
    weaponDrop:
      world.room.weaponDrop && !world.room.weaponDrop.collected
        ? { x: world.room.weaponDrop.x, y: world.room.weaponDrop.y }
        : null,
    routeDoors: (world.room.routeDoors ?? []).map((d) => ({
      x: d.x,
      y: d.y,
      width: d.width,
      height: d.height,
      accentColor: d.accentColor,
      glyph: d.glyph,
      riskSkulls: d.riskSkulls,
    })),
    secretWallOpened: Boolean(world.room.secretWall?.opened),
  };
}

/** Next to a travel point, from which the map takes you to another. */
export function isAtWaypoint(world: World, who: Vec2): boolean {
  const here = world.runtime.worldRegion;
  return Boolean(here) && WORLD_WAYPOINTS.some(
    (wp) => wp.regionId === here!.regionId && wp.sectorId === here!.activeSectorId && Math.hypot(who.x - wp.x, who.y - wp.y) <= 180,
  );
}

export function buildHudWorldRegionSnapshot(world: World): HudSnapshot['worldRegion'] {
  const ctx = getActiveWorldRegion(world);
  if (!ctx) return undefined;
  const { region, sector, state } = ctx;
  return {
    regionId: region.regionId,
    regionTitle: region.title,
    activeSectorId: sector.id,
    sectorName: sector.name,
    subBiomeName: sector.subBiomeName ?? region.title,
    ambientColor: sector.ambientColor ?? '#fb923c',
    unlockedShortcuts: [...state.unlockedShortcuts, ...getOpenedDoors(state)],
    clearedZoneIds: [...state.clearedZoneIds],
    discoveredSecrets: [...(state.discoveredSecrets ?? [])],
    atWaypoint: isAtWaypoint(world, world.getLocalPlayer()),
  };
}

// ===============================================================================================
// Unified HUD Snapshot builder
// ===============================================================================================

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
    storyVoice: buildStoryVoiceHud(world, boss) ?? buildDialVoiceHud(world),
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
        ...(isLocalCoop(world) && p.slot !== world.localSlot ? { ammo: buildHudWeaponAmmo(world, p)[p.activeWeapon], medkits: getPlayerMedkitState(world, p).charges } : {}),
      }),
    ),
    minimap: buildHudMinimapSnapshot(world),
    decisions: buildHudDecisionSnapshot(world),
    worldRegion: buildHudWorldRegionSnapshot(world),
  };
}
