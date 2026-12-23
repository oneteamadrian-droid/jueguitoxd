import { computeRpgDerivedBonuses } from '../core/rpg/rpgCharacter';
import { awardWorldRpgXp } from '../core/rpg/rpgEncounterDirector';
import { rollWeaponItemInstance } from '../core/rpg/rpgItemization';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import type { World } from '../core/World';
import { ENCOUNTER_CONSTANTS } from '../data/encounters';
import type { ItemRarityTier } from '../data/rpgItemization';
import { rollWeightedWeaponDrop } from '../data/weapons';
import { SeededRng } from '../engine/SeededRng';
import { createPickup } from '../entities/Pickup';

const RARITY_TIER_UP: Readonly<Record<ItemRarityTier, ItemRarityTier>> = {
  common: 'uncommon',
  uncommon: 'rare',
  rare: 'epic',
  epic: 'legendary',
  legendary: 'legendary',
  cursed: 'legendary',
};

/**
 * Delivers the exact combat door promised reward on final-wave room clear,
 * applying the mutated risk/reward boost (+35% gold & XP, or +1 rarity tier on relic/weapon).
 */
export function deliverPromisedRoomReward(world: World): void {
  const reward = world.room.promisedReward;
  if (!reward || world.room.promisedRewardDelivered) return;
  world.room.promisedRewardDelivered = true;

  const isMutated = world.room.mutator !== 'none';
  const mult = isMutated ? ENCOUNTER_CONSTANTS.mutatorPayoutBonusMult : 1.0;
  const rewardRng = new SeededRng(
    `${world.seed}:clear_reward:${world.room.floorNumber}:${world.room.roomNumber}:${world.room.routeNodeId ?? 'r'}`,
  );
  const center = findSafeArenaPosition(
    world.room,
    world.room.width * 0.5,
    world.room.height * 0.5,
    34,
    world.room.playerSpawn,
  );

  if (reward === 'relic') {
    world.pendingRelicDraft = true;
    world.spawnFloatingText(
      center.x,
      center.y - 36,
      isMutated ? '✦ RELIQUIA (+1 RAREZA) · MUTADOR' : '✦ RECOMPENSA: DRAFT DE RELIQUIA',
      '#c084fc',
      1.16,
    );
  } else if (reward === 'weapon') {
    const weaponId = rollWeightedWeaponDrop(
      rewardRng,
      world.room.floorNumber,
      world.player?.unlockedWeapons ?? ['flick'],
      'pedestal',
    );
    const bonuses = computeRpgDerivedBonuses(world.rpgProfile);
    const baseItem = rollWeaponItemInstance(
      rewardRng,
      weaponId,
      world.room.floorNumber,
      world.rpgProfile.attributes.luck,
      bonuses.lootRarityShift,
      isMutated ? 'Botín Mutado' : 'Recompensa de Sala',
    );
    const rolledItem = isMutated ? { ...baseItem, tier: RARITY_TIER_UP[baseItem.tier] } : baseItem;
    world.room.weaponDrop = {
      weaponId,
      x: center.x,
      y: center.y,
      radius: 26,
      collected: false,
      rolledItem,
    };
    world.spawnShockwave(center.x, center.y, 92, '#38bdf8', 0.34);
    world.spawnFloatingText(
      center.x,
      center.y - 42,
      isMutated ? '⚔ PEDESTAL DE ARMA (+1 RAREZA)' : '⚔ RECOMPENSA: PEDESTAL DE ARMA',
      '#38bdf8',
      1.15,
    );
  } else if (reward === 'forge') {
    const forgeUses = isMutated ? 4 : 3;
    if (world.room.npc && world.room.npc.kind === 'blacksmith') {
      world.room.npc.usesLeft = Math.max(world.room.npc.usesLeft, forgeUses);
    } else {
      world.room.npc = {
        kind: 'blacksmith',
        x: center.x,
        y: center.y,
        radius: 30,
        usesLeft: forgeUses,
      };
    }
    world.spawnShockwave(center.x, center.y, 92, '#fb923c', 0.34);
    world.spawnFloatingText(
      center.x,
      center.y - 44,
      isMutated ? '⚒ YUNQUE DE FORJA · +35% BOTÍN' : '⚒ RECOMPENSA: YUNQUE DE FORJA',
      '#fb923c',
      1.15,
    );
    if (isMutated) {
      const bonusGold = Math.round((14 + world.room.floorNumber * 5) * 0.35);
      world.pickups.push(createPickup(world.allocId(), 'shard', center.x + 36, center.y, 50, -20, bonusGold));
    }
  } else if (reward === 'gold_cache') {
    const baseGold = 24 + world.room.floorNumber * 10;
    const totalGold = Math.round(baseGold * mult);
    const shardCount = 4;
    const perShard = Math.floor(totalGold / shardCount);
    const remainder = totalGold - perShard * shardCount;
    for (let k = 0; k < shardCount; k++) {
      const a = (k * Math.PI * 2) / shardCount + Math.PI * 0.25;
      const val = k === 0 ? perShard + remainder : perShard;
      world.pickups.push(
        createPickup(world.allocId(), 'shard', center.x, center.y, Math.cos(a) * 95, Math.sin(a) * 95, val),
      );
    }
    world.spawnShockwave(center.x, center.y, 108, '#fbbf24', 0.36);
    world.spawnFloatingText(
      center.x,
      center.y - 42,
      isMutated ? `◈ ALIJO MUTADO · +${totalGold} ORO (+35%)` : `◈ RECOMPENSA: +${totalGold} ORO`,
      '#fbbf24',
      1.16,
    );
  }

  // Room-clear XP payout (+35% in mutated rooms)
  const baseClearXp = 20 + world.room.floorNumber * 8;
  const clearXp = Math.round(baseClearXp * mult);
  awardWorldRpgXp(world, clearXp, isMutated ? 'Mutador +35%' : undefined);
}
