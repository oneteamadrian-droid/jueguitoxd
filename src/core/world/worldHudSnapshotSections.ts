import { BASE_PLAYER_STATS } from '../config';
import type {
  BossHudInfo,
  HudHeroStats,
  HudRelicEntry,
  HudSnapshot,
  HudTagSynergyEntry,
  RoomMutatorHudInfo,
  WeaponId,
} from '../types';
import type { World } from '../World';
import { ARENA_BOSS_MAP } from '../../data/arenaBosses';
import { getBossConfig } from '../../data/bosses';
import { ROOM_MUTATOR_MAP } from '../../data/encounters';
import { computeActiveTagSynergies, countRelicTags, getRelicDef, TAG_SYNERGY_MAP } from '../../data/relics';
import { isHiddenInDark } from '../../data/stalkRoom';
import { WEAPON_META_MAP } from '../../data/weapons';
import { getPendingDoorRewardLabel } from '../../systems/combatDoorRewards';
import { getActiveArenaBossState } from '../../systems/enemyAI/arenaBossAI';
import {
  getEffectiveDashCooldown,
  getExtraBouncesFromRelics,
  getExtraPierceFromRelics,
  getRelicCount,
  getRelicCritChance,
  getRelicDamageTakenBonus,
  hasTagSynergy,
} from '../../systems/RelicSystem';
import {
  countCommonRelicStacks,
  getExpandedRelicStats,
  hasAnchorRule,
} from '../../systems/relicExpandedHooks';
import { getSquadSacrificeDamageBonusPct } from '../../systems/squadAllySystem';
import { getEffectiveWeaponBaseDamage } from '../../systems/weapons/weaponStats';
import { getOpenedDoors } from '../worldRegion/regionMarks';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { WORLD_WAYPOINTS } from '../save/worldSaveTypes';
import { computeEffectivePlayerDamageMultiplier } from './balanceScaling';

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

export function buildHudWorldRegionSnapshot(world: World): HudSnapshot['worldRegion'] {
  const ctx = getActiveWorldRegion(world);
  if (!ctx) return undefined;
  const { region, sector, state } = ctx;
  const local = world.getLocalPlayer();
  const atWaypoint = WORLD_WAYPOINTS.some(
    (wp) => wp.regionId === region.regionId && wp.sectorId === sector.id && Math.hypot(local.x - wp.x, local.y - wp.y) <= 180,
  );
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
    atWaypoint,
  };
}
