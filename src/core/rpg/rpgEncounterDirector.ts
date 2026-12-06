/**
 * Evolving Enemy Ecosystem, Biome Adaptations, Extended Elite Affixes,
 * Boss Variants, Special Encounters, and Combat RPG XP/Mastery Hooks (Block 9 + Block 1/7).
 */
import { ENCOUNTER_CONSTANTS } from '../../data/encounters';
import {
  BIOME_ADAPTATION_PROFILES,
  BOSS_VARIANT_MAP,
  ENCOUNTER_SYNERGY_CATALOG,
  EXTENDED_ELITE_AFFIX_CATALOG,
  EXTENDED_ELITE_AFFIX_MAP,
  type BossVariantDef,
  type BossVariantId,
  type EncounterSynergyDef,
  type ExtendedEliteAffixId,
} from '../../data/rpgEncounters';
import { RPG_XP_REWARDS } from '../../data/rpgCore';
import type { BiomeId, EnemyArchetype, EnemyEntity } from '../types';
import type { World } from '../World';
import { createEnemy } from '../../entities/Enemy';
import { spawnStatusZoneCapped } from '../../systems/RelicSystem';
import { findSafeArenaPosition } from '../world/worldGeometry';
import { grantRpgXp, syncRpgBonusesToPlayer } from './rpgCharacter';
import { grantWeaponMasteryXp } from './rpgBuilds';
import { updateCachedRpgProfile } from './rpgPersistence';

/** Deterministically picks a biome-aligned extended elite affix compatible with an optional primary affix. */
export function rollExtendedEliteAffix(
  rng: { pick<T>(items: readonly T[]): T; chance(p: number): boolean },
  biomeId: BiomeId,
  existing: readonly ExtendedEliteAffixId[] = [],
): ExtendedEliteAffixId {
  const profile = BIOME_ADAPTATION_PROFILES[biomeId];
  const isCompat = (id: ExtendedEliteAffixId): boolean => {
    if (existing.includes(id)) return false;
    const def = EXTENDED_ELITE_AFFIX_MAP[id];
    for (const prev of existing) {
      if (def.incompatibleWith.includes(prev)) return false;
      if (EXTENDED_ELITE_AFFIX_MAP[prev]?.incompatibleWith.includes(id)) return false;
    }
    return true;
  };

  const preferred = profile.preferredAffixes.filter(isCompat);
  if (preferred.length > 0 && rng.chance(0.68)) {
    return rng.pick(preferred);
  }
  const fallback = EXTENDED_ELITE_AFFIX_CATALOG.map((a) => a.id).filter(isCompat);
  return fallback.length > 0 ? rng.pick(fallback) : 'elemental';
}

/**
 * Selects an intentional encounter synergy composition (including Dual Elite Duel & Optional Guardian
 * on high-risk rooms) tailored to biome, stage, and room risk skulls.
 */
export function selectEncounterSynergy(
  rng: { pick<T>(items: readonly T[]): T; chance(p: number): boolean },
  roomNumber: number,
  riskSkulls: 0 | 1 | 2 | 3,
  isEliteRoom: boolean,
): EncounterSynergyDef | null {
  if (roomNumber <= 1) return null;
  if (riskSkulls >= 3 && rng.chance(0.55)) {
    return ENCOUNTER_SYNERGY_CATALOG.find((s) => s.id === 'optional_guardian') ?? null;
  }
  if ((isEliteRoom || riskSkulls >= 2) && rng.chance(0.45)) {
    return ENCOUNTER_SYNERGY_CATALOG.find((s) => s.id === 'double_elite_duel') ?? null;
  }
  const standard = ENCOUNTER_SYNERGY_CATALOG.filter((s) => !s.isSpecial && s.minRiskSkulls <= riskSkulls);
  return standard.length > 0 ? rng.pick(standard) : null;
}

/** Builds a biome-adapted squad archetype list honoring intentional encounter synergies. */
export function buildSynergisticEnemyRoster(
  rng: { pick<T>(items: readonly T[]): T; chance(p: number): boolean },
  biomeId: BiomeId,
  desiredCount: number,
  synergy: EncounterSynergyDef | null,
  fallbackPool: readonly EnemyArchetype[],
): EnemyArchetype[] {
  const biomePref = BIOME_ADAPTATION_PROFILES[biomeId].preferredArchetypes;
  const out: EnemyArchetype[] = [];

  if (synergy) {
    for (let i = 0; i < synergy.coreSquad.length && out.length < desiredCount; i++) {
      out.push(synergy.coreSquad[i]);
    }
  }
  while (out.length < desiredCount) {
    if (rng.chance(0.55)) {
      out.push(rng.pick(biomePref));
    } else if (synergy && synergy.fillerPool.length > 0 && rng.chance(0.5)) {
      out.push(rng.pick(synergy.fillerPool));
    } else {
      out.push(rng.pick(fallbackPool));
    }
  }
  return out;
}

/** Applies biome adaptation stats and an extended elite affix onto an enemy safely. */
export function applyBiomeAndExtendedAffix(
  enemy: EnemyEntity,
  biomeId: BiomeId,
  extendedAffix?: ExtendedEliteAffixId,
): void {
  const profile = BIOME_ADAPTATION_PROFILES[biomeId];
  enemy.biomeTag = biomeId;
  if (!enemy.isBoss) {
    if (profile.hpBonusPct > 0) {
      enemy.maxHp = Math.round(enemy.maxHp * (1 + profile.hpBonusPct));
      enemy.hp = enemy.maxHp;
    }
    if (profile.speedBonusPct > 0) {
      enemy.baseSpeed = Math.round(enemy.baseSpeed * (1 + profile.speedBonusPct));
      enemy.speed = enemy.baseSpeed;
    }
  }
  if (!extendedAffix || enemy.isBoss) return;
  enemy.rpgAffix = extendedAffix;
  if (extendedAffix === 'swift') {
    enemy.baseSpeed = Math.round(enemy.baseSpeed * 1.22);
    enemy.speed = enemy.baseSpeed;
  } else if (extendedAffix === 'armored') {
    enemy.maxHp = Math.round(enemy.maxHp * 1.12);
    enemy.hp = enemy.maxHp;
  }
}

/** Deterministically resolves Boss Variant from stage depth, curses, route risk, and biome fork state. */
export function resolveBossVariant(
  stageNumber: number,
  curses: number,
  riskSkulls: number,
  usedBiomeFork: boolean,
): BossVariantDef {
  if (curses >= 2) return BOSS_VARIANT_MAP.corrupted;
  if (usedBiomeFork || stageNumber >= 4) return BOSS_VARIANT_MAP.ascended;
  if (riskSkulls >= 3 && stageNumber >= 2) return BOSS_VARIANT_MAP.overclocked;
  return BOSS_VARIANT_MAP.standard;
}

/** Applies a resolved BossVariantDef onto a newly spawned stage boss. */
export function applyBossVariantToBoss(boss: EnemyEntity, variant: BossVariantDef): void {
  boss.bossVariantId = variant.id;
  if (variant.id === 'standard') return;
  boss.maxHp = Math.round(boss.maxHp * variant.hpMult);
  boss.hp = boss.maxHp;
  boss.baseSpeed = Math.round(boss.baseSpeed * variant.speedMult);
  boss.speed = boss.baseSpeed;
  if (boss.bossName && variant.titleSuffix) {
    boss.bossName = `${boss.bossName} · ${variant.titleSuffix}`;
  }
}

/** Triggers clear, telegraphed boss-variant arena hazards during Phase 2 & Phase 3 transitions. */
export function triggerBossVariantPhaseHazard(world: World, boss: EnemyEntity): void {
  const id: BossVariantId = boss.bossVariantId ?? 'standard';
  if (id === 'standard') return;
  const variant = BOSS_VARIANT_MAP[id];

  if (variant.phaseArenaHazard === 'fire_ring') {
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      spawnStatusZoneCapped(world, {
        kind: 'fire',
        x: Math.max(120, Math.min(world.room.width - 120, boss.x + Math.cos(a) * 180)),
        y: Math.max(120, Math.min(world.room.height - 120, boss.y + Math.sin(a) * 180)),
        radius: 64,
        life: 4.0,
        maxLife: 4.0,
        dps: 14,
        tickAccum: 0,
      });
    }
  } else if (variant.phaseArenaHazard === 'void_mortars') {
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      world.spawnMortarTelegraph(
        Math.max(110, Math.min(world.room.width - 110, boss.x + Math.cos(a) * 210)),
        Math.max(110, Math.min(world.room.height - 110, boss.y + Math.sin(a) * 210)),
        76,
        1.05,
        1,
        '#c084fc',
      );
    }
  } else if (variant.phaseArenaHazard === 'voltaic_cross') {
    world.spawnMortarTelegraph(boss.x, boss.y, 125, 0.95, 1, '#38bdf8');
  }
}

/** Filters incoming damage for `armored` elites (crit hits bypass armor mitigation cleanly). */
export function applyExtendedAffixDamageMitigation(
  enemy: EnemyEntity,
  damage: number,
  isCrit: boolean,
): number {
  if (enemy.rpgAffix === 'armored' && !isCrit && enemy.shield <= 0) {
    return Math.max(1, Math.round(damage * 0.76));
  }
  return damage;
}

/** Per-tick behaviors for `regenerative` and `summoner` extended elite affixes. */
export function updateExtendedEliteAffixTick(world: World, enemy: EnemyEntity, dt: number): void {
  if (!enemy.rpgAffix || enemy.dying || enemy.hp <= 0) return;

  if (enemy.rpgAffix === 'regenerative') {
    enemy.eliteRegenTimer += dt;
    const healedTotal = enemy.rpgHealedTotal ?? 0;
    const cap = Math.round(enemy.maxHp * 0.25);
    if (enemy.eliteRegenTimer >= 3.5 && enemy.hp < enemy.maxHp && healedTotal < cap) {
      const gain = Math.min(cap - healedTotal, enemy.maxHp * 0.035 * dt);
      enemy.hp = Math.min(enemy.maxHp, enemy.hp + gain);
      enemy.rpgHealedTotal = healedTotal + gain;
    }
  } else if (enemy.rpgAffix === 'summoner') {
    enemy.rpgSummonTimer = (enemy.rpgSummonTimer ?? 4.2) - dt;
    if (enemy.rpgSummonTimer <= 0) {
      enemy.rpgSummonTimer = 5.5;
      if (world.livingEnemyCount() < ENCOUNTER_CONSTANTS.maxRoomEnemiesCap) {
        const ang = world.rng.range(0, Math.PI * 2);
        const pt = findSafeArenaPosition(
          world.room,
          enemy.x + Math.cos(ang) * 44,
          enemy.y + Math.sin(ang) * 44,
          18,
          { x: enemy.x, y: enemy.y },
        );
        const mini = createEnemy(world.allocId(), 'swarmer', pt, world.room.roomNumber, world.rng, {
          playerCount: world.playerCount,
        });
        mini.maxHp = Math.max(14, Math.round(mini.maxHp * 0.5));
        mini.hp = mini.maxHp;
        world.enemies.push(mini);
        world.spawnShockwave(pt.x, pt.y, 36, '#c9973e', 0.25);
      }
    }
  }
}

/** Triggers `vampiric` elite heal when an enemy hits a player. */
export function onExtendedAffixHitPlayer(world: World, enemy: EnemyEntity): void {
  if (enemy.rpgAffix !== 'vampiric' || enemy.dying || enemy.hp <= 0) return;
  const heal = Math.max(6, Math.round(enemy.maxHp * 0.12));
  enemy.hp = Math.min(enemy.maxHp, enemy.hp + heal);
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 14, `+${heal} VAMP`, '#d92638', 0.92);
}

/**
 * Death hooks for extended elite affixes (`explosive`, `elemental`) plus RPG XP & Weapon Mastery awards.
 */
export function onEnemyKilledRpgAndAffix(world: World, enemy: EnemyEntity): void {
  if (enemy.rpgAffix === 'explosive') {
    world.spawnMortarTelegraph(enemy.x, enemy.y, 92, 0.72, 1, '#f97316');
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 14, '✹ CARGA VOLÁTIL', '#f97316', 1.0);
  } else if (enemy.rpgAffix === 'elemental') {
    const elem = BIOME_ADAPTATION_PROFILES[world.room.biomeId].hazardElement;
    const zoneKind = elem === 'frost' ? 'cryo' : elem === 'poison' ? 'poison' : 'fire';
    spawnStatusZoneCapped(world, {
      kind: zoneKind,
      x: enemy.x,
      y: enemy.y,
      radius: 86,
      life: 3.8,
      maxLife: 3.8,
      dps: zoneKind === 'fire' ? 14 : undefined,
      tickAccum: 0,
    });
  }

  // Award persistent RPG XP & Weapon Family Mastery XP
  const variantMult = enemy.isBoss ? BOSS_VARIANT_MAP[enemy.bossVariantId ?? 'standard'].rewardXpMult : 1;
  const xpAmount = Math.round(
    (enemy.isBoss
      ? RPG_XP_REWARDS.bossKill
      : enemy.isElite
        ? RPG_XP_REWARDS.eliteKill
        : RPG_XP_REWARDS.normalKill) * variantMult,
  );
  const masteryXp = enemy.isBoss
    ? RPG_XP_REWARDS.masteryBossKill
    : enemy.isElite
      ? RPG_XP_REWARDS.masteryEliteKill
      : RPG_XP_REWARDS.masteryNormalKill;

  awardWorldRpgXp(world, xpAmount, enemy.isBoss ? 'Jefe' : enemy.isElite ? 'Élite' : undefined);
  const mRes = grantWeaponMasteryXp(world.rpgProfile, world.player.activeWeapon, masteryXp, 1);
  world.rpgProfile = updateCachedRpgProfile(mRes.profile);
  if (mRes.rankedUp) {
    world.spawnFloatingText(
      world.player.x,
      world.player.y - 54,
      `¡MAESTRÍA RANGO ${mRes.newRank}!`,
      '#c9973e',
      1.15,
    );
  }
}

/** Shared helper to award RPG XP anywhere in simulation (kills, secrets, events, challenges) with level-up banner. */
export function awardWorldRpgXp(world: World, amount: number, sourceLabel?: string): { levelsGained: number } {
  const res = grantRpgXp(world.rpgProfile, amount);
  world.rpgProfile = updateCachedRpgProfile(res.profile);
  if (res.levelsGained > 0) {
    for (const p of world.players) {
      syncRpgBonusesToPlayer(p, world.rpgProfile);
    }
    world.rpgLevelUpBanner = {
      level: res.newLevel,
      pointsGained: res.pointsGained,
      timer: 4.5,
    };
    world.spawnShockwave(world.player.x, world.player.y, 130, '#fde047', 0.42);
    world.spawnFloatingText(
      world.player.x,
      world.player.y - 46,
      `¡NIVEL ${res.newLevel}! +${res.pointsGained} PTS [TAB]`,
      '#fde047',
      1.24,
    );
  } else if (sourceLabel && res.xpAdded > 0) {
    world.spawnFloatingText(world.player.x, world.player.y - 34, `+${res.xpAdded} XP (${sourceLabel})`, '#c9973e', 0.9);
  }
  return { levelsGained: res.levelsGained };
}
