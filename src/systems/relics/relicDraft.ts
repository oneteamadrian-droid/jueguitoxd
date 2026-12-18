import type { PlayerEntity, UpgradeOption } from '../../core/types';
import type { World } from '../../core/World';
import { computeSkipGoldReward } from '../../data/balance';
import {
  previewSynergiesIfAdded,
  RELIC_CATALOG,
  type RelicDefinition,
  type RelicId,
} from '../../data/relics';
import { resolveRelicFantasyTags } from '../../data/runFantasies';
import type { SeededRng } from '../../engine/SeededRng';
import { evaluatePlayerSynergies, previewRewardSynergyImpact } from '../synergyEvaluator';
import {
  applyFirstDraftAttunement,
  getSystemicDraftWeightMultiplier,
  markFirstDraftAttunementConsumed,
} from '../systemicInterconnect';
import { isCrucibleRelicUnlockedInSave } from '../crucibleRuntime';
import { getRelicCount } from './relicPrimitives';

export type RelicDraftTier = 'standard' | 'boss_major' | 'rare_epic';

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
  const tieredEligible =
    tier === 'rare_epic'
      ? eligible.filter((def) => def.rarity === 'rare' || def.rarity === 'epic')
      : eligible;
  const basePool = tieredEligible.length >= count ? tieredEligible : eligible;
  const preferred = excludeIds ? basePool.filter((def) => !excludeIds.has(def.id)) : basePool;
  const luckShift = player.rpgBonuses?.lootRarityShift ?? 0;

  const chosen: RelicDefinition[] = [];
  const chosenIds = new Set<RelicId>();

  const guaranteedFirstDraft = applyFirstDraftAttunement(
    _world,
    player,
    preferred.length > 0 ? preferred : basePool,
  );
  for (let i = 0; i < guaranteedFirstDraft.length && chosen.length < count; i++) {
    const g = guaranteedFirstDraft[i];
    if (!chosenIds.has(g.id)) {
      chosen.push(g);
      chosenIds.add(g.id);
    }
  }

  const drawFrom = (source: RelicDefinition[]): void => {
    const remaining = source.filter((def) => !chosenIds.has(def.id));
    while (chosen.length < count && remaining.length > 0) {
      const picked = pickWeightedRelic(_world, remaining, rng, tier, luckShift);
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
