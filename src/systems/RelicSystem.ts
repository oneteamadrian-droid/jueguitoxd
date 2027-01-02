import { avoidDangerHue } from '../data/visualPalette';
import { capCritChance, capCritMultiplier, PROC_AND_CADENCE_CAPS } from '../core/combat/combatCaps';
import { invalidatePlayerStatCache } from '../core/combat/playerStatCache';
import { tickProcCooldowns } from '../core/combat/procExecutionContext';
import { recordCodexDiscovery } from '../core/codex';
import type { EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import {
  computeActiveTagSynergies,
  RELIC_MAP,
  TAG_SYNERGY_MAP,
  type RelicId,
  type TagSynergyId,
} from '../data/relics';
import { sharersOf } from './localCoop';
import { getExpandedRelicStats } from './relicExpandedHooks';
import { evaluatePlayerSynergies, markPlayerSynergiesDirty } from './synergyEvaluator';
import {
  buildRelicDraftOptions,
  getSkipGoldReward,
  isBuildDefiningRelic,
  isFlatStatRelic,
  skipUpgradeForGold,
  type RelicDraftTier,
} from './relics/relicDraft';
import {
  dispatchRelicAcquire,
  dispatchRelicTick,
  queryRelicCritMultiplierBonus,
  queryRelicStatModifiers,
} from './relics/relicHookRegistry';
import { getOrbitalOrbCount, getOrbitalOrbPosition } from './relics/relicMobilityAndOrbitHooks';
import {
  beginRelicTick,
  canSpawnRelicProjectile,
  countActiveProjectiles,
  getRelicCount,
  hasTagSynergy,
  MAX_CHAIN_ARCS,
  MAX_ORBITAL_ORBS,
  MAX_RELIC_PROCS_PER_TICK,
  MAX_RELIC_PROJECTILES_CAP,
  MAX_STATUS_ZONES,
  RELIC_BANNER_DURATION_SEC,
  spawnChainArc,
  spawnStatusZoneCapped,
  tryConsumeRelicProc,
} from './relics/relicPrimitives';

export {
  beginRelicTick,
  buildRelicDraftOptions,
  canSpawnRelicProjectile,
  countActiveProjectiles,
  getOrbitalOrbCount,
  getOrbitalOrbPosition,
  getRelicCount,
  getSkipGoldReward,
  hasTagSynergy,
  isBuildDefiningRelic,
  isFlatStatRelic,
  MAX_CHAIN_ARCS,
  MAX_ORBITAL_ORBS,
  MAX_RELIC_PROCS_PER_TICK,
  MAX_RELIC_PROJECTILES_CAP,
  MAX_STATUS_ZONES,
  RELIC_BANNER_DURATION_SEC,
  skipUpgradeForGold,
  spawnChainArc,
  spawnStatusZoneCapped,
  tryConsumeRelicProc,
  type RelicDraftTier,
};

// =========================================================================
// STAT & MODIFIER QUERIES (PURE, ZERO SIDE-EFFECTS)
// =========================================================================

export function getRelicDamageMultiplier(player: PlayerEntity): number {
  return 1 + queryRelicStatModifiers(player).damageBonus;
}

export function getRelicDamageTakenBonus(player: PlayerEntity): number {
  return (
    queryRelicStatModifiers(player).extraDamageTaken +
    getExpandedRelicStats(player).damageTakenDelta +
    (player.buildSnapshot?.extraDamageTaken ?? 0)
  );
}

export function getRelicCritChance(player: PlayerEntity): number {
  const build = player.buildSnapshot;
  let chance =
    queryRelicStatModifiers(player).critChanceBonus +
    getExpandedRelicStats(player).critChance +
    (build?.critChanceBonus ?? player.rpgBonuses?.critChanceBonus ?? 0);
  if (player.relicTempCritTimer > 0) chance += RELIC_MAP.crimson_fang.params.tempCritBonus;
  if ((player.rpgPostDashCritTimer ?? 0) > 0 && build?.activeSpecializations.some((s) => s.id === 'abyss_predator')) {
    chance += 0.14;
  }
  return capCritChance(chance);
}

export function getRelicCritMultiplier(player: PlayerEntity, enemy: EnemyEntity): number {
  let mult =
    player.stats.reflexCritMultiplier +
    getExpandedRelicStats(player).critMult +
    (player.buildSnapshot?.critMultBonus ?? 0) +
    queryRelicCritMultiplierBonus(player, enemy);
  if (hasTagSynergy(player, 'executioner')) {
    mult += TAG_SYNERGY_MAP.executioner.params.critMultBonus;
  }
  return capCritMultiplier(mult);
}

export function getEffectiveDashCooldown(player: PlayerEntity): number {
  const mult =
    (hasTagSynergy(player, 'phantom_sprinter') ? TAG_SYNERGY_MAP.phantom_sprinter.params.dashCooldownMult : 1) *
    getExpandedRelicStats(player).dashCdMult *
    (player.buildSnapshot?.dashCooldownMult ?? 1);
  return Math.max(0.32, player.stats.dashCooldown * mult);
}

export function getEffectiveFireCooldown(player: PlayerEntity, baseCooldown: number): number {
  const rpgRate = player.buildSnapshot?.fireRatePct ?? player.rpgBonuses?.fireRatePct ?? 0;
  const rateFactor = 1 / Math.max(0.5, 1 + getExpandedRelicStats(player).fireRatePct + rpgRate);
  const frenzy = player.relicFrenzyTimer > 0 ? RELIC_MAP.room_echo.params.frenzyCooldownMult : 1;
  return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, baseCooldown * rateFactor * frenzy);
}

export function getExtraBouncesFromRelics(player: PlayerEntity): number {
  return (
    queryRelicStatModifiers(player).extraBounces +
    getExpandedRelicStats(player).extraBounces +
    (player.buildSnapshot?.extraBounces ?? 0)
  );
}

export function getExtraPierceFromRelics(player: PlayerEntity): number {
  return (
    queryRelicStatModifiers(player).extraPierce +
    getExpandedRelicStats(player).extraPierce +
    (player.buildSnapshot?.extraPierce ?? 0)
  );
}

export function getGoldMultiplierFromRelics(player: PlayerEntity): number {
  return (
    1 +
    queryRelicStatModifiers(player).goldBonus +
    getExpandedRelicStats(player).goldBonusPct +
    (player.buildSnapshot?.goldBonusPct ?? player.rpgBonuses?.goldBonusPct ?? 0)
  );
}

// =========================================================================
// RELIC ACQUISITION & BANNER FEEDBACK
// =========================================================================

/** Two on one machine carry the same relics: after player 1 gives some away, the other one does too. */
export function shareRelicsOf(world: World, from: PlayerEntity): void {
  for (const p of sharersOf(world, from)) {
    if (p === from) continue;
    p.relics = { ...from.relics };
    p.relicOrder = [...from.relicOrder];
    invalidatePlayerStatCache(p, 'all');
    markPlayerSynergiesDirty(world, p.slot);
  }
}

/** On one machine it is for both. The one who found it goes last: theirs is the banner. */
export function grantRelic(world: World, player: PlayerEntity, relicId: RelicId): {
  stacks: number;
  activatedSynergies: TagSynergyId[];
} {
  if (!RELIC_MAP[relicId]) return { stacks: 0, activatedSynergies: [] };
  for (const p of sharersOf(world, player)) if (p !== player) giveRelic(world, p, relicId);
  return giveRelic(world, player, relicId);
}

function giveRelic(world: World, player: PlayerEntity, relicId: RelicId): {
  stacks: number;
  activatedSynergies: TagSynergyId[];
} {
  const def = RELIC_MAP[relicId];
  const prevSynergyIds = new Set(computeActiveTagSynergies(player.relics).map((s) => s.id));
  const current = getRelicCount(player, relicId);
  const nextStacks = Math.min(def.maxStacks, current + 1);

  player.relics[relicId] = nextStacks;
  invalidatePlayerStatCache(player, 'all');
  markPlayerSynergiesDirty(world, player.slot);
  if (!player.relicOrder.includes(relicId)) {
    player.relicOrder.push(relicId);
  }
  if (nextStacks > current) {
    dispatchRelicAcquire(player, def);
  }
  recordCodexDiscovery('relics', relicId);

  const newlyActivated = computeActiveTagSynergies(player.relics).filter((s) => !prevSynergyIds.has(s.id));

  world.spawnParticles(player.x, player.y, avoidDangerHue(def.accentColor), 18, 220, [2.2, 4.8]);
  world.spawnShockwave(player.x, player.y, 76, avoidDangerHue(def.accentColor), 0.28);

  if (newlyActivated.length > 0) {
    const primarySyn = newlyActivated[newlyActivated.length - 1];
    const tierTag = primarySyn.tier === 3 ? 'ASCENSIÓN' : primarySyn.tier === 2 ? 'BUILD' : 'SINERGIA';
    world.relicBanner = {
      title: `¡${tierTag}: ${primarySyn.name.toUpperCase()}!`,
      subtitle: `${primarySyn.requirementLabel} · ${primarySyn.shortDesc}`,
      accentColor: primarySyn.accentColor,
      kind: 'synergy',
      life: RELIC_BANNER_DURATION_SEC,
      maxLife: RELIC_BANNER_DURATION_SEC,
    };
    world.spawnFloatingText(
      player.x,
      player.y - 44,
      `¡${tierTag}: ${primarySyn.name.toUpperCase()}!`,
      primarySyn.accentColor,
      'callout',
      1.18,
    );
  } else {
    world.relicBanner = {
      title: `${def.glyph} ${def.name}${nextStacks > 1 ? ` x${nextStacks}` : ''}`,
      subtitle: def.shortDesc,
      accentColor: def.accentColor,
      kind: 'relic',
      life: RELIC_BANNER_DURATION_SEC,
      maxLife: RELIC_BANNER_DURATION_SEC,
    };
    world.spawnFloatingText(
      player.x,
      player.y - 36,
      `${def.glyph} ${def.name.toUpperCase()}`,
      def.accentColor,
      'callout',
      1.04,
    );
  }

  world.bus.emit('relicAcquired', {
    relicId,
    name: def.name,
    rarity: def.rarity,
    stacks: nextStacks,
    slot: player.slot,
  });
  evaluatePlayerSynergies(world, player, { recordCodex: true, announceChanges: true });

  for (let i = 0; i < newlyActivated.length; i++) {
    recordCodexDiscovery('synergies', newlyActivated[i].id);
    world.bus.emit('synergyActivated', {
      synergyId: newlyActivated[i].id,
      name: newlyActivated[i].name,
      slot: player.slot,
    });
  }

  return {
    stacks: nextStacks,
    activatedSynergies: newlyActivated.map((s) => s.id),
  };
}

// =========================================================================
// PER-TICK RELIC SIMULATION (COOLDOWN DECAY & REGISTERED TICK HOOKS)
// =========================================================================

export function updateRelicSystem(world: World, dt: number): void {
  for (let pi = 0; pi < world.players.length; pi++) {
    const player = world.players[pi];

    if (player.relicFrenzyTimer > 0) {
      player.relicFrenzyTimer = Math.max(0, player.relicFrenzyTimer - dt);
    }
    if (player.relicTempCritTimer > 0) {
      player.relicTempCritTimer = Math.max(0, player.relicTempCritTimer - dt);
    }

    tickProcCooldowns(world.runtime.procContext, player.slot, dt, 'relic:');
    for (const key of Object.keys(player.relicProcCooldowns)) {
      const next = player.relicProcCooldowns[key] - dt;
      if (next <= 0) {
        delete player.relicProcCooldowns[key];
      } else {
        player.relicProcCooldowns[key] = next;
      }
    }

    for (const eid of Object.keys(player.relicOrbHitTimers)) {
      const id = Number(eid);
      const next = player.relicOrbHitTimers[id] - dt;
      if (next <= 0) {
        delete player.relicOrbHitTimers[id];
      } else {
        player.relicOrbHitTimers[id] = next;
      }
    }

    if (player.hp <= 0) continue;
    dispatchRelicTick(world, player, dt);
  }
}
