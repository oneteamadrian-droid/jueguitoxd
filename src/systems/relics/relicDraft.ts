import type { PlayerEntity, UpgradeOption } from '../../core/types';
import type { World } from '../../core/World';
import { computeSkipGoldReward } from '../../data/balance';
import {
  previewSynergiesIfAdded,
  RELIC_CATALOG,
  type RelicDefinition,
  type RelicId,
} from '../../data/relics';
import { resolveRelicFantasyTags, type RunFantasyId } from '../../data/runFantasies';
import { WEAPON_META_MAP } from '../../data/weapons';
import type { SeededRng } from '../../engine/SeededRng';
import { getEffectiveWeaponFantasyTags } from '../decisionNodeEffects';
import { evaluatePlayerSynergies, previewRewardSynergyImpact } from '../synergyEvaluator';
import {
  applyFirstDraftAttunement,
  getSystemicDraftWeightMultiplier,
  markFirstDraftAttunementConsumed,
} from '../systemicInterconnect';
import { isCrucibleRelicUnlockedInSave } from '../crucibleRuntime';
import { getRelicCount } from './relicPrimitives';

export type RelicDraftTier = 'standard' | 'boss_major' | 'rare_epic' | 'room1_build_defining';

/**
 * Returns true if the relic has mechanical / rule-changing / trigger / projectile-modifier behavior
 * rather than being a pure flat-stat bonus.
 */
export function isBuildDefiningRelic(def: RelicDefinition): boolean {
  if (def.isAnchor) return true;
  const eff = def.effect;
  if (!eff) return true; // Core & Crucible relics implement bespoke rule-changing hooks
  return Boolean(
    eff.anchorRule ||
      eff.isBloodPact ||
      eff.extraPierce ||
      eff.extraBounces ||
      eff.onHitFreezeSec ||
      eff.onHitPoisonSec ||
      eff.onHitBurnDps ||
      eff.onHitManaGain ||
      eff.onHitChainTargets ||
      eff.onKillExplodeDmg ||
      eff.onKillGoldBonus ||
      eff.onDashShockDmg ||
      eff.stingerBonusStacks,
  );
}

/** Returns true when a relic only grants flat passive stat lines without triggers or rule changes. */
export function isFlatStatRelic(def: RelicDefinition): boolean {
  return !isBuildDefiningRelic(def);
}

function getEquippedWeaponFantasyTags(world: World, player: PlayerEntity): readonly RunFantasyId[] {
  const equippedId = player.activeWeapon ?? player.unlockedWeapons[0];
  const baseTags = equippedId ? WEAPON_META_MAP[equippedId].fantasyTags : WEAPON_META_MAP.flick.fantasyTags;
  return equippedId ? getEffectiveWeaponFantasyTags(world, player.slot, equippedId, baseTags) : baseTags;
}

function matchesWeaponFantasyTags(def: RelicDefinition, weaponTags: readonly RunFantasyId[]): boolean {
  return resolveRelicFantasyTags(def.id, def.tags).some((t) => weaponTags.includes(t));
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
  world.spawnFloatingText(world.player.x, world.player.y - 36, `+${reward} ORO (SALTADO)`, '#fbbf24', 'reward', 1.05);
  return reward;
}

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
  world: World,
  pool: RelicDefinition[],
  rng: SeededRng,
  tier: RelicDraftTier,
  luckShift = 0,
): RelicDefinition {
  let totalWeight = 0;
  for (let i = 0; i < pool.length; i++) {
    const def = pool[i];
    const sysMult = getSystemicDraftWeightMultiplier(world, resolveRelicFantasyTags(def.id, def.tags), {
      applyFirstDraftAttunement: true,
    });
    totalWeight += getTierWeight(def, tier, luckShift) * sysMult;
  }
  let roll = rng.next() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    const def = pool[i];
    const sysMult = getSystemicDraftWeightMultiplier(world, resolveRelicFantasyTags(def.id, def.tags), {
      applyFirstDraftAttunement: true,
    });
    roll -= getTierWeight(def, tier, luckShift) * sysMult;
    if (roll <= 0) return def;
  }
  return pool[pool.length - 1];
}

export function buildRelicDraftOptions(
  _world: World,
  player: PlayerEntity,
  count: number,
  rng: SeededRng,
  excludeIds?: ReadonlySet<string>,
  tier: RelicDraftTier = 'standard',
): UpgradeOption[] {
  const eligible = RELIC_CATALOG.filter(
    (def) => isCrucibleRelicUnlockedInSave(def.id) && getRelicCount(player, def.id) < def.maxStacks,
  );
  const maxFlatStatChoices =
    tier === 'room1_build_defining' || tier === 'rare_epic'
      ? 0
      : tier === 'standard'
        ? 1
        : count;
  const buildDefiningEligible = eligible.filter(isBuildDefiningRelic);
  const tieredEligible =
    tier === 'rare_epic'
      ? eligible.filter((def) => (def.rarity === 'rare' || def.rarity === 'epic') && isBuildDefiningRelic(def))
      : tier === 'room1_build_defining'
        ? buildDefiningEligible
        : eligible;
  const basePool =
    tieredEligible.length >= count
      ? tieredEligible
      : maxFlatStatChoices === 0 && buildDefiningEligible.length >= count
        ? buildDefiningEligible
        : eligible;
  const preferred = excludeIds ? basePool.filter((def) => !excludeIds.has(def.id)) : basePool;
  const luckShift = player.rpgBonuses?.lootRarityShift ?? 0;

  const chosen: RelicDefinition[] = [];
  const chosenIds = new Set<RelicId>();
  let flatStatCount = 0;

  const canTakeRelic = (def: RelicDefinition, enforceFlatCap: boolean): boolean => {
    if (chosenIds.has(def.id)) return false;
    if (enforceFlatCap && isFlatStatRelic(def) && flatStatCount >= maxFlatStatChoices) return false;
    return true;
  };

  const pushChosen = (def: RelicDefinition): void => {
    chosen.push(def);
    chosenIds.add(def.id);
    if (isFlatStatRelic(def)) flatStatCount += 1;
  };

  const guaranteedFirstDraft = applyFirstDraftAttunement(
    _world,
    player,
    preferred.length > 0 ? preferred : basePool,
  );
  for (let i = 0; i < guaranteedFirstDraft.length && chosen.length < count; i++) {
    const g = guaranteedFirstDraft[i];
    if (canTakeRelic(g, true)) {
      pushChosen(g);
    }
  }

  if (tier === 'room1_build_defining' && chosen.length < count) {
    const weaponTags = getEquippedWeaponFantasyTags(_world, player);
    const hasWeaponMatch = chosen.some((def) => matchesWeaponFantasyTags(def, weaponTags));
    if (!hasWeaponMatch) {
      const matchSource = preferred.length > 0 ? preferred : basePool;
      const weaponMatches = matchSource.filter(
        (def) => canTakeRelic(def, true) && matchesWeaponFantasyTags(def, weaponTags),
      );
      if (weaponMatches.length > 0) {
        pushChosen(pickWeightedRelic(_world, weaponMatches, rng, tier, luckShift));
      }
    }
  }

  const drawFrom = (source: RelicDefinition[], enforceFlatCap: boolean): void => {
    let remaining = source.filter((def) => canTakeRelic(def, enforceFlatCap));
    while (chosen.length < count && remaining.length > 0) {
      const picked = pickWeightedRelic(_world, remaining, rng, tier, luckShift);
      pushChosen(picked);
      remaining = remaining.filter((def) => canTakeRelic(def, enforceFlatCap));
    }
  };

  drawFrom([...preferred], true);
  if (chosen.length < count) {
    drawFrom([...basePool], true);
  }
  if (chosen.length < count && tier !== 'room1_build_defining' && tier !== 'rare_epic') {
    drawFrom([...eligible], true);
  }
  if (chosen.length < count && tier !== 'room1_build_defining') {
    drawFrom([...eligible], false);
  }
  markFirstDraftAttunementConsumed(_world);

  const currentSyn = evaluatePlayerSynergies(_world, player, { recordCodex: false });
  return chosen.map((def): UpgradeOption => {
    const stacks = getRelicCount(player, def.id);
    const unlocks = previewSynergiesIfAdded(player.relics, def.id).map((s) => s.name);
    const fantasyTags = resolveRelicFantasyTags(def.id, def.tags);
    const synergyCallout = previewRewardSynergyImpact(
      currentSyn.tagCounts,
      stacks < 2 ? fantasyTags : [],
    );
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
      synergyCallout,
      glyph: def.glyph,
      accentColor: def.accentColor,
      effect: { kind: 'relic', targetId: def.id },
    };
  });
}
