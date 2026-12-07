import { capCritChance, capCritMultiplier, clampOffensiveRelicIcd, PROC_AND_CADENCE_CAPS } from '../core/combat/combatCaps';
import { recordCodexDiscovery } from '../core/codex';
import type { EnemyEntity, PlayerEntity, StatusZoneEntity, UpgradeOption } from '../core/types';
import type { World } from '../core/World';
import { computeSkipGoldReward } from '../data/balance';
import {
  computeActiveTagSynergies,
  getRelicStacks,
  previewSynergiesIfAdded,
  RELIC_CATALOG,
  RELIC_MAP,
  TAG_SYNERGY_MAP,
  type RelicDefinition,
  type RelicId,
  type TagSynergyId,
} from '../data/relics';
import type { SeededRng } from '../engine/SeededRng';
import { applyExpandedRelicOnAcquire, getExpandedRelicStats } from './relicExpandedHooks';

/** Hard anti-lag ceiling: max relic procs allowed across a single 60 Hz simulation tick. */
export const MAX_RELIC_PROCS_PER_TICK = PROC_AND_CADENCE_CAPS.maxRelicProcsPerTick;
export const MAX_ORBITAL_ORBS = 5;
export const MAX_CHAIN_ARCS = PROC_AND_CADENCE_CAPS.maxChainArcs;
export const MAX_STATUS_ZONES = 16;
export const MAX_RELIC_PROJECTILES_CAP = PROC_AND_CADENCE_CAPS.maxRelicProjectilesCap;
export const RELIC_BANNER_DURATION_SEC = 2.4;

export function beginRelicTick(world: World): void {
  world.relicProcsThisTick = 0;
}

export function getRelicCount(player: PlayerEntity, id: RelicId): number {
  return getRelicStacks(player.relics, id);
}

export function hasTagSynergy(player: PlayerEntity, synergyId: TagSynergyId): boolean {
  const active = computeActiveTagSynergies(player.relics);
  for (let i = 0; i < active.length; i++) {
    if (active[i].id === synergyId) return true;
  }
  return false;
}

/**
 * Enforces both the global per-tick proc cap and per-relic anti-spam cooldown (60-100 ms).
 */
export function tryConsumeRelicProc(
  world: World,
  player: PlayerEntity,
  key: string,
  cooldownSec: number = PROC_AND_CADENCE_CAPS.minOffensiveRelicIcdSec,
): boolean {
  if (world.relicProcsThisTick >= MAX_RELIC_PROCS_PER_TICK) return false;
  const remaining = player.relicProcCooldowns[key] ?? 0;
  if (remaining > 0) return false;
  world.relicProcsThisTick += 1;
  player.relicProcCooldowns[key] = clampOffensiveRelicIcd(cooldownSec);
  return true;
}

export function countActiveProjectiles(world: World): number {
  let count = 0;
  world.projectiles.forEachActive(() => {
    count += 1;
  });
  return count;
}

export function canSpawnRelicProjectile(world: World): boolean {
  return countActiveProjectiles(world) < MAX_RELIC_PROJECTILES_CAP;
}

export function spawnStatusZoneCapped(
  world: World,
  params: Omit<StatusZoneEntity, 'id'>,
): StatusZoneEntity {
  while (world.statusZones.length >= MAX_STATUS_ZONES) {
    world.statusZones.shift();
  }
  const zone: StatusZoneEntity = {
    id: world.allocId(),
    ...params,
  };
  world.statusZones.push(zone);
  return zone;
}

export function spawnChainArc(
  world: World,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 3.2,
  maxLife = 0.2,
): void {
  if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
    return;
  }
  if (world.chainArcs.length >= MAX_CHAIN_ARCS) {
    world.chainArcs.shift();
  }
  world.chainArcs.push({ x1, y1, x2, y2, life: maxLife, maxLife, color, width });
}

// =========================================================================
// STAT & MODIFIER QUERIES (PURE, ZERO SIDE-EFFECTS)
// =========================================================================

export function getRelicDamageMultiplier(player: PlayerEntity): number {
  const glass = getRelicCount(player, 'glass_cannon');
  return 1 + glass * RELIC_MAP.glass_cannon.params.damageBonus;
}

export function getRelicDamageTakenBonus(player: PlayerEntity): number {
  const glass = getRelicCount(player, 'glass_cannon');
  return (
    glass * RELIC_MAP.glass_cannon.params.extraDamageTaken +
    getExpandedRelicStats(player).damageTakenDelta +
    (player.buildSnapshot?.extraDamageTaken ?? 0)
  );
}

export function getRelicCritChance(player: PlayerEntity): number {
  const glass = getRelicCount(player, 'glass_cannon');
  const build = player.buildSnapshot;
  let chance =
    glass * RELIC_MAP.glass_cannon.params.critChanceBonus +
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
    (player.buildSnapshot?.critMultBonus ?? 0);
  if (getRelicCount(player, 'brittle_frost') > 0 && enemy.freezeTimer > 0) {
    mult += RELIC_MAP.brittle_frost.params.critBonusVsFrozen;
  }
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
    getRelicCount(player, 'kinetic_ricochet') * RELIC_MAP.kinetic_ricochet.params.extraBounces +
    getExpandedRelicStats(player).extraBounces +
    (player.buildSnapshot?.extraBounces ?? 0)
  );
}

export function getExtraPierceFromRelics(player: PlayerEntity): number {
  return (
    getRelicCount(player, 'piercing_core') * RELIC_MAP.piercing_core.params.extraPierce +
    getExpandedRelicStats(player).extraPierce +
    (player.buildSnapshot?.extraPierce ?? 0)
  );
}

export function getGoldMultiplierFromRelics(player: PlayerEntity): number {
  return (
    1 +
    getRelicCount(player, 'midas_spark') * RELIC_MAP.midas_spark.params.goldBonus +
    getExpandedRelicStats(player).goldBonusPct +
    (player.buildSnapshot?.goldBonusPct ?? player.rpgBonuses?.goldBonusPct ?? 0)
  );
}

export function getOrbitalOrbCount(player: PlayerEntity): number {
  const stacks = getRelicCount(player, 'orbital_aegis');
  if (stacks <= 0) return 0;
  return Math.min(MAX_ORBITAL_ORBS, RELIC_MAP.orbital_aegis.params.baseOrbs + (stacks - 1));
}

export function getOrbitalOrbPosition(
  player: PlayerEntity,
  orbIndex: number,
  totalOrbs: number,
): { x: number; y: number } {
  const radius = RELIC_MAP.orbital_aegis.params.orbitRadius;
  const angle = player.relicOrbAngle + (orbIndex * Math.PI * 2) / Math.max(1, totalOrbs);
  return {
    x: player.x + Math.cos(angle) * radius,
    y: player.y + Math.sin(angle) * radius,
  };
}

// =========================================================================
// RELIC ACQUISITION, WEIGHTED DRAFT & SKIP FOR GOLD
// =========================================================================

export function grantRelic(world: World, player: PlayerEntity, relicId: RelicId): {
  stacks: number;
  activatedSynergies: TagSynergyId[];
} {
  const def = RELIC_MAP[relicId];
  if (!def) {
    return { stacks: 0, activatedSynergies: [] };
  }
  const prevSynergyIds = new Set(computeActiveTagSynergies(player.relics).map((s) => s.id));
  const current = getRelicCount(player, relicId);
  const nextStacks = Math.min(def.maxStacks, current + 1);

  player.relics[relicId] = nextStacks;
  if (!player.relicOrder.includes(relicId)) {
    player.relicOrder.push(relicId);
  }
  if (nextStacks > current) {
    applyExpandedRelicOnAcquire(player, def);
  }
  recordCodexDiscovery('relics', relicId);

  const newlyActivated = computeActiveTagSynergies(player.relics).filter((s) => !prevSynergyIds.has(s.id));

  world.spawnParticles(player.x, player.y, def.accentColor, 18, 220, [2.2, 4.8]);
  world.spawnShockwave(player.x, player.y, 76, def.accentColor, 0.28);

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

export function getSkipGoldReward(world: World): number {
  return computeSkipGoldReward(world.room.floorNumber);
}

export function skipUpgradeForGold(world: World): number {
  const reward = getSkipGoldReward(world);
  world.gold += reward;
  world.upgradeChoices = [];
  world.rerollCountInModal = 0;
  world.spawnParticles(world.player.x, world.player.y, '#fbbf24', 14, 190, [2, 4.2]);
  world.spawnFloatingText(world.player.x, world.player.y - 36, `+${reward} ORO (SALTADO)`, '#fbbf24', 1.05);
  return reward;
}

export type RelicDraftTier = 'standard' | 'boss_major' | 'rare_epic';

function getTierWeight(def: RelicDefinition, tier: RelicDraftTier, luckShift = 0): number {
  const rarityBoost =
    def.rarity === 'epic' ? 1 + luckShift * 1.4 : def.rarity === 'rare' ? 1 + luckShift * 0.9 : 1;
  if (tier === 'boss_major') {
    if (def.rarity === 'epic') return def.weight * 3.0 * rarityBoost;
    if (def.rarity === 'rare') return def.weight * 2.2 * rarityBoost;
    if (def.rarity === 'cursed') return def.weight * 1.4;
    return def.weight * 0.35;
  }
  if (tier === 'rare_epic') {
    if (def.rarity === 'epic') return def.weight * 2.1 * rarityBoost;
    if (def.rarity === 'rare') return def.weight * 1.7 * rarityBoost;
    return def.weight * 0.15;
  }
  return def.weight * rarityBoost;
}

function pickWeightedRelic(
  pool: RelicDefinition[],
  rng: SeededRng,
  tier: RelicDraftTier,
  luckShift = 0,
): RelicDefinition {
  let totalWeight = 0;
  for (let i = 0; i < pool.length; i++) {
    totalWeight += getTierWeight(pool[i], tier, luckShift);
  }
  let roll = rng.next() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    roll -= getTierWeight(pool[i], tier, luckShift);
    if (roll <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export function buildRelicDraftOptions(
  world: World,
  player: PlayerEntity,
  count: number,
  rng: SeededRng,
  excludeIds?: ReadonlySet<string>,
  tier: RelicDraftTier = 'standard',
): UpgradeOption[] {
  const eligible = RELIC_CATALOG.filter((def) => getRelicCount(player, def.id) < def.maxStacks);
  const tieredEligible =
    tier === 'rare_epic'
      ? eligible.filter((def) => def.rarity === 'rare' || def.rarity === 'epic')
      : eligible;
  const basePool = tieredEligible.length >= count ? tieredEligible : eligible;
  const preferred = excludeIds ? basePool.filter((def) => !excludeIds.has(def.id)) : basePool;
  const luckShift = player.rpgBonuses?.lootRarityShift ?? 0;

  const chosen: RelicDefinition[] = [];
  const chosenIds = new Set<RelicId>();

  const drawFrom = (source: RelicDefinition[]): void => {
    const remaining = source.filter((def) => !chosenIds.has(def.id));
    while (chosen.length < count && remaining.length > 0) {
      const picked = pickWeightedRelic(remaining, rng, tier, luckShift);
      chosen.push(picked);
      chosenIds.add(picked.id);
      const idx = remaining.indexOf(picked);
      if (idx >= 0) remaining.splice(idx, 1);
    }
  };

  drawFrom([...preferred]);
  if (chosen.length < count) {
    drawFrom([...basePool]);
  }
  if (chosen.length < count) {
    drawFrom([...eligible]);
  }

  return chosen.map((def): UpgradeOption => {
    const stacks = getRelicCount(player, def.id);
    const unlocks = previewSynergiesIfAdded(player.relics, def.id).map((s) => s.name);
    return {
      id: def.id,
      title: def.name,
      tag: def.isAnchor ? 'Ancla' : 'Reliquia',
      summary: def.shortDesc,
      buffText: def.buffText,
      nerfText: def.nerfText,
      isCursed: def.rarity === 'cursed' || Boolean(def.isAnchor && def.nerfText),
      isAnchor: def.isAnchor,
      relicId: def.id,
      rarity: def.rarity,
      relicTags: def.tags,
      currentStacks: stacks,
      activatesSynergies: unlocks,
      glyph: def.glyph,
      accentColor: def.accentColor,
      apply: (targetPlayer) => {
        grantRelic(world, targetPlayer, def.id);
      },
    };
  });
}

// =========================================================================
// PER-TICK RELIC SIMULATION (COOLDOWN DECAY & ORBITAL AEGIS)
// =========================================================================

export function updateRelicSystem(world: World, dt: number): void {
  const orbCfg = RELIC_MAP.orbital_aegis.params;

  for (let pi = 0; pi < world.players.length; pi++) {
    const player = world.players[pi];

    if (player.relicFrenzyTimer > 0) {
      player.relicFrenzyTimer = Math.max(0, player.relicFrenzyTimer - dt);
    }
    if (player.relicTempCritTimer > 0) {
      player.relicTempCritTimer = Math.max(0, player.relicTempCritTimer - dt);
    }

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

    const orbStacks = getRelicCount(player, 'orbital_aegis');
    if (orbStacks <= 0 || player.hp <= 0) continue;

    const orbCount = getOrbitalOrbCount(player);
    const angularSpeed = orbCfg.baseSpeed + (orbStacks - 1) * orbCfg.speedPerStack;
    player.relicOrbAngle = (player.relicOrbAngle + angularSpeed * dt) % (Math.PI * 2);

    const orbDamage = orbCfg.damage + (orbStacks - 1) * 6;
    const orbRadius = orbCfg.orbRadius;

    for (let oi = 0; oi < orbCount; oi++) {
      const pos = getOrbitalOrbPosition(player, oi, orbCount);

      // 1. Intercept and destroy enemy projectiles touching the orbital shield
      world.projectiles.forEachActive((proj) => {
        if (proj.owner !== 'enemy') return;
        const dx = proj.x - pos.x;
        const dy = proj.y - pos.y;
        const hitDist = orbRadius + proj.radius + 3;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          world.spawnParticles(proj.x, proj.y, '#22d3ee', 6, 175, [1.8, 3.6]);
          world.projectiles.release(proj);
        }
      });

      // 2. Contact damage against nearby living enemies (with per-enemy hit cooldown)
      for (let ei = 0; ei < world.enemies.length; ei++) {
        const enemy = world.enemies[ei];
        if (enemy.dying) continue;
        if ((player.relicOrbHitTimers[enemy.id] ?? 0) > 0) continue;
        const dx = enemy.x - pos.x;
        const dy = enemy.y - pos.y;
        const hitDist = orbRadius + enemy.radius;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          player.relicOrbHitTimers[enemy.id] = 0.38;
          const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y) || 1;
          const nx = (enemy.x - player.x) / dist;
          const ny = (enemy.y - player.y) / dist;
          world.withPlayer(player, () => {
            world.damageEnemy(enemy, orbDamage, nx * 165, ny * 165, false);
          });
          world.spawnParticles(pos.x, pos.y, '#67e8f9', 5, 140, [1.8, 3.4]);
        }
      }
    }
  }
}
