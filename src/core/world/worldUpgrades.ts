import { capExoticDamageMult } from '../combat/combatCaps';
import {
  buildBlacksmithUpgrades,
  buildHealerServices,
  CURSED_PACT_POOL,
} from '../upgrades';
import type { EnemyEntity, PlayerEntity, UpgradeOption } from '../types';
import type { World } from '../World';
import { computeRerollCost } from '../../data/balance';
import { DOOR_REWARD_BALANCE } from '../../data/doorRewards';
import { computeActiveTagSynergies } from '../../data/relics';
import { rollWeightedWeaponDrop } from '../../data/weapons';
import { SeededRng } from '../../engine/SeededRng';
import {
  buildRelicDraftOptions,
  skipUpgradeForGold as skipRelicDraftForGold,
  type RelicDraftTier,
} from '../../systems/RelicSystem';
import { sharersOf } from '../../systems/localCoop';
import { isUpgradedDoorRelicDraft } from '../../systems/combatDoorRewards';
import { applyUpgradeOption } from '../../systems/upgradeDescriptors';

import { computeBuildCombatSnapshot } from '../rpg/rpgBuilds';
import { computeRpgDerivedBonuses } from '../rpg/rpgCharacter';
import { profileOf } from '../rpg/squadLoadout';

export function getRerollCost(world: World): number {
  if (world.netRole === 'client' && world.rerollCostOverride !== null) return world.rerollCostOverride;
  const base = computeRerollCost(world.rerollCountInModal, world.economy.runRerolls);
  const rpgBonuses = computeRpgDerivedBonuses(profileOf(world, world.player));
  const setDiscount = world.player.buildSnapshot?.itemBonuses.shopDiscountPct ?? 0;
  const totalDiscount = Math.min(0.45, rpgBonuses.rerollDiscountPct + setDiscount);
  return totalDiscount > 0 ? Math.max(1, Math.round(base * (1 - totalDiscount))) : base;
}

function inferDraftTier(contextKey: string): RelicDraftTier {
  if (contextKey.startsWith('room1')) return 'room1_build_defining';
  if (contextKey.startsWith('sealed')) return 'rare_epic';
  if (contextKey === 'door_upgraded') return DOOR_REWARD_BALANCE.mutatedRelicTier;
  if (contextKey.startsWith('obelisk') || contextKey.startsWith('secret')) {
    return 'boss_major';
  }
  return 'standard';
}

export function rollRelicDraft(
  world: World,
  contextKey = 'major',
  tierOverride?: RelicDraftTier,
): UpgradeOption[] {
  world.rerollCountInModal = 0;
  const tier = tierOverride ?? inferDraftTier(contextKey);
  const draftRng = new SeededRng(
    `${world.seed}:relic:${contextKey}:${world.room.floorNumber}:${world.room.roomNumber}${world.player.slot > 0 ? `:p${world.player.slot}` : ''}`,
  );
  world.upgradeChoices = buildRelicDraftOptions(world, world.player, 3, draftRng, undefined, tier);
  world.upgradeMode = 'relic_draft';
  world.bossWeaponOffer = null;
  return world.upgradeChoices;
}

export function rollStagePerks(world: World, isBossReward: boolean): UpgradeOption[] {
  world.rerollCountInModal = 0;
  const draftRng = new SeededRng(
    `${world.seed}:stage:${world.room.floorNumber}:${world.room.roomNumber}${world.player.slot > 0 ? `:p${world.player.slot}` : ''}`,
  );
  const tier: RelicDraftTier = isBossReward ? 'boss_major' : 'standard';
  world.upgradeChoices = buildRelicDraftOptions(world, world.player, 3, draftRng, undefined, tier);
  world.upgradeMode = isBossReward ? 'boss_reward' : 'stage_perk';

  if (isBossReward) {
    world.bossWeaponOffer = rollWeightedWeaponDrop(
      draftRng,
      world.room.floorNumber,
      world.player.unlockedWeapons,
      'boss',
    );
  } else {
    world.bossWeaponOffer = null;
  }
  return world.upgradeChoices;
}

export function rollCursedPacts(world: World): UpgradeOption[] {
  world.rerollCountInModal = 0;
  const pactRng = new SeededRng(`${world.seed}:pact:${world.room.floorNumber}`);
  const pool = [...CURSED_PACT_POOL];
  pactRng.shuffle(pool);
  world.upgradeChoices = pool.slice(0, 3);
  world.upgradeMode = 'cursed_pact';
  world.bossWeaponOffer = null;
  return world.upgradeChoices;
}

/**
 * Re-rolls currently offered relics/pacts inside the Upgrade Modal by spending Gold (Oro).
 * Escalates progressively per modal reroll (+50%) and across the run (+18%).
 */
export function rerollUpgradeChoices(world: World): boolean {
  const cost = world.getRerollCost();
  if (world.gold < cost) return false;
  world.gold -= cost;
  world.rerollCountInModal += 1;
  world.economy.runRerolls += 1;

  const prevIds = new Set(world.upgradeChoices.map((u) => u.id));
  const rerollRng = new SeededRng(
    `${world.seed}:reroll:${world.room.floorNumber}:${world.room.roomNumber}:${world.rerollCountInModal}:${world.economy.runRerolls}`,
  );

  if (world.upgradeMode === 'cursed_pact') {
    const sourcePool = CURSED_PACT_POOL;
    const fresh = sourcePool.filter((u) => !prevIds.has(u.id));
    const fallback = [...sourcePool];
    rerollRng.shuffle(fresh);
    rerollRng.shuffle(fallback);

    const nextChoices: UpgradeOption[] = [...fresh.slice(0, 3)];
    for (const opt of fallback) {
      if (nextChoices.length >= 3) break;
      if (!nextChoices.some((c) => c.id === opt.id)) {
        nextChoices.push(opt);
      }
    }
    world.upgradeChoices = nextChoices;
  } else {
    const graph = world.runtime.stageGraph;
    const isRoom1Draft =
      world.upgradeMode === 'relic_draft' &&
      Boolean(graph && graph.stageIndex === 1 && graph.currentNodeId === graph.startNodeId && !world.room.isBonusRoom);
    const tier: RelicDraftTier =
      world.upgradeMode === 'boss_reward'
        ? 'boss_major'
        : isRoom1Draft
          ? 'room1_build_defining'
          : world.upgradeMode === 'relic_draft' && isUpgradedDoorRelicDraft(world)
            ? DOOR_REWARD_BALANCE.mutatedRelicTier
            : 'standard';
    world.upgradeChoices = buildRelicDraftOptions(world, world.player, 3, rerollRng, prevIds, tier);
  }

  world.bus.emit('rerollUsed', { cost });
  return true;
}

export function skipUpgradeForGold(world: World): number {
  return skipRelicDraftForGold(world);
}

/** What is done to a body is for both; weapons are each one's own, and relics are shared where they are given. */
const SHARED_EFFECTS: ReadonlySet<string> = new Set(['stage_perk', 'cursed_pact', 'healer_service']);

function shareUpgradeWith(world: World, p: PlayerEntity, option: UpgradeOption): void {
  if (!option.effect || !SHARED_EFFECTS.has(option.effect.kind)) return;
  // The numbers reach who is on the ground too, and they stay on the ground.
  const { hp, trailHp } = p;
  applyUpgradeOption(world, p, option);
  if (hp <= 0) Object.assign(p, { hp, trailHp });
  p.buildSnapshot = computeBuildCombatSnapshot(p, profileOf(world, p));
}

function raiseWholeArsenal({ stats }: PlayerEntity): void {
  stats.flickDamage = Math.round(stats.flickDamage * 1.15);
  stats.shotgunDamage = Math.round(stats.shotgunDamage * 1.15);
  stats.sniperDamage = Math.round(stats.sniperDamage * 1.15);
  stats.plasmaDamage = Math.round(stats.plasmaDamage * 1.15);
  stats.rocketDamage = Math.round(stats.rocketDamage * 1.15);
  stats.stingerDamage = Math.round(stats.stingerDamage * 1.15);
  stats.exoticDamageMult = capExoticDamageMult((stats.exoticDamageMult ?? 1) * 1.15);
}

export function applyUpgradeById(world: World, upgradeId: string): boolean {
  const found = world.upgradeChoices.find((u) => u.id === upgradeId);
  if (!found) return false;

  // Enforce RPG attribute checks, disabled flags, and minimum HP gates cleanly without freezing loop
  if (found.disabledReason) return false;
  if (found.attributeCheck && !found.attributeCheck.passed) return false;
  if (found.minHp && world.player.hp < found.minHp) return false;

  if (found.goldCost && found.goldCost > 0) {
    if (world.gold < found.goldCost) return false;
    world.gold -= found.goldCost;
  }

  // Paid Sealed Relic gold sink: opens immediate Rare/Epic relic draft
  if (found.serviceKey === 'sealed_relic') {
    world.economy.blacksmithUses += 1;
    world.economy.sealedRelicPurchases += 1;
    if (world.room.npc) {
      world.room.npc.usesLeft = Math.max(0, world.room.npc.usesLeft - 1);
      world.spawnParticles(world.room.npc.x, world.room.npc.y, '#c9973e', 24, 240);
    }
    world.appliedUpgrades.push(`Reliquia Sellada (${found.goldCost ?? 0} AU)`);
    world.gashaponMessage = 'Sello roto · Elige una Reliquia Rara o Épica';
    world.gashaponMessageTimer = 2.8;
    rollRelicDraft(world, `sealed_${world.economy.sealedRelicPurchases}`, 'rare_epic');
    return true;
  }

  applyUpgradeOption(world, world.player, found);
  world.player.buildSnapshot = computeBuildCombatSnapshot(world.player, profileOf(world, world.player));
  for (const p of sharersOf(world, world.player)) if (p !== world.player) shareUpgradeWith(world, p, found);
  world.appliedUpgrades.push(found.title);

  if (found.serviceKey === 'purify_curse' && world.curses > 0) {
    world.curses = Math.max(0, world.curses - 1);
  }

  if (found.curseCost && found.curseCost > 0) {
    world.curses += found.curseCost;
  }

  if (world.upgradeMode === 'blacksmith' || world.upgradeMode === 'healer') {
    if (world.upgradeMode === 'blacksmith') {
      world.economy.blacksmithUses += 1;
    } else {
      world.economy.healerUses += 1;
    }
    if (world.room.npc) {
      world.room.npc.usesLeft = Math.max(0, world.room.npc.usesLeft - 1);
      world.spawnParticles(
        world.room.npc.x,
        world.room.npc.y,
        world.upgradeMode === 'blacksmith' ? '#fb923c' : '#34d399',
        20,
        220,
      );
    }
    world.gashaponMessage = `${found.title} aplicada`;
    world.gashaponMessageTimer = 2.6;
    if (world.room.npc && world.room.npc.usesLeft > 0) {
      const rpgBonuses = computeRpgDerivedBonuses(profileOf(world, world.player));
      const setDisc = world.player.buildSnapshot?.itemBonuses.shopDiscountPct ?? 0;
      world.upgradeChoices =
        world.upgradeMode === 'blacksmith'
          ? buildBlacksmithUpgrades(
              world.player,
              world.economy.blacksmithUses,
              world.room.floorNumber,
              world.economy.sealedRelicPurchases,
              rpgBonuses.blacksmithDiscountPct + setDisc,
              profileOf(world, world.player),
            )
          : buildHealerServices(
              world.player,
              world.curses,
              world.economy.healerUses,
              world.room.floorNumber,
              rpgBonuses.healerDiscountPct + setDisc,
            );
    } else {
      world.upgradeChoices = [];
    }
    return true;
  }

  if (world.upgradeMode === 'boss_reward') {
    const offered = world.bossWeaponOffer;
    world.bossWeaponOffer = null;
    world.upgradeChoices = [];
    world.rerollCountInModal = 0;

    if (offered) {
      const res = world.offerWeapon(offered);
      if (res.needsSwap) {
        world.pendingAdvanceAfterWeaponSwap = true;
      }
    } else {
      for (const p of sharersOf(world, world.player)) raiseWholeArsenal(p);
      world.appliedUpgrades.push('Maestría de Arsenal (+15%)');
    }
    world.player.buildSnapshot = computeBuildCombatSnapshot(world.player, profileOf(world, world.player));
    return true;
  }

  if (world.upgradeMode === 'cursed_pact' && world.room.bonusAltar) {
    world.room.bonusAltar.used = true;
  }

  world.upgradeChoices = [];
  world.rerollCountInModal = 0;
  return true;
}

export function triggerElementalReaction(
  world: World,
  enemy: EnemyEntity,
  kind: 'thermal_shock' | 'acid_burst',
): void {
  const color = kind === 'thermal_shock' ? '#38bdf8' : '#a3e635';
  const label = kind === 'thermal_shock' ? '¡CHOQUE TÉRMICO!' : '¡EXPLOSIÓN ÁCIDA!';
  const radius = 132;
  const bonusDmg = kind === 'thermal_shock' ? 46 : 42;

  world.spawnShockwave(enemy.x, enemy.y, radius, color, 0.34);
  world.spawnParticles(enemy.x, enemy.y, color, 22, 290, [2.4, 5.2]);
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 22, label, color, 'callout', 1.18);
  world.addFloorDecal(enemy.x, enemy.y, 'scorch', color, 34, 0.32);
  world.bus.emit('elementalReaction', { x: enemy.x, y: enemy.y, kind });

  for (let i = 0; i < world.enemies.length; i++) {
    const other = world.enemies[i];
    if (other.dying) continue;
    if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= radius + other.radius) {
      world.damageEnemy(other, bonusDmg, 0, 0, false);
      if (kind === 'acid_burst') {
        other.poisonTimer = Math.max(other.poisonTimer, 3.0);
      }
    }
  }
}

export function getActiveSynergyLabels(world: World): string[] {
  const s = world.player.synergies;
  const out: string[] = [];
  if (s.ricochet > 0) out.push(`Rebote x${s.ricochet}`);
  if (s.splitOnHit) out.push('Divisor');
  if (s.cryoRounds) out.push('Hielo');
  if (s.venomRounds) out.push('Veneno');
  if (s.chainLightning) out.push('Voltaico');
  if (s.phantomSlash) out.push('Filo de Ruido');
  if (s.volatileKills) out.push('Volátil');
  if (s.bloodSiphon) out.push('Sifón');
  for (const syn of computeActiveTagSynergies(world.player.relics)) {
    out.push(`${syn.glyph} ${syn.name}`);
  }
  return out;
}
