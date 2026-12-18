/**
 * Relics 2.0 unified catalog (144 unique rule-changing & build-defining relics)
 * and 18 emergent 2/4/6-threshold tag synergies.
 * Pure static data + deterministic query helpers (zero DOM or simulation imports).
 */
import {
  CORE_RELICS,
  RELIC_RARITY_META,
  RELIC_TAG_LABELS,
  TAG_SYNERGIES,
  type AnchorRuleId,
  type CoreRelicId,
  type HeroVisualTrait,
  type RelicDefinition,
  type RelicEffectSpec,
  type RelicId,
  type RelicRarity,
  type RelicTag,
  type TagSynergyDefinition,
  type TagSynergyId,
} from './relicsCore';
import { EXPANDED_RELICS_A } from './relicsExpandedA';
import { EXPANDED_RELICS_B } from './relicsExpandedB';
import { CRUCIBLE_RELICS } from './crucibleRelics';

export {
  CORE_RELICS,
  CRUCIBLE_RELICS,
  RELIC_RARITY_META,
  RELIC_TAG_LABELS,
  TAG_SYNERGIES,
  type AnchorRuleId,
  type CoreRelicId,
  type HeroVisualTrait,
  type RelicDefinition,
  type RelicEffectSpec,
  type RelicId,
  type RelicRarity,
  type RelicTag,
  type TagSynergyDefinition,
  type TagSynergyId,
};

export const RELIC_CATALOG: readonly RelicDefinition[] = [
  ...CORE_RELICS,
  ...EXPANDED_RELICS_A,
  ...EXPANDED_RELICS_B,
  ...CRUCIBLE_RELICS,
];

export const RELIC_MAP: Readonly<Record<string, RelicDefinition>> = RELIC_CATALOG.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<string, RelicDefinition>,
);

export const TAG_SYNERGY_MAP: Readonly<Record<TagSynergyId, TagSynergyDefinition>> = TAG_SYNERGIES.reduce(
  (acc, syn) => {
    acc[syn.id] = syn;
    return acc;
  },
  {} as Record<TagSynergyId, TagSynergyDefinition>,
);

export function isRelicId(value: string): value is RelicId {
  return Object.prototype.hasOwnProperty.call(RELIC_MAP, value);
}

export function getRelicDef(id: RelicId): RelicDefinition | undefined {
  return RELIC_MAP[id];
}

export function getRelicStacks(relics: Readonly<Record<string, number>>, id: RelicId): number {
  const count = relics[id];
  return typeof count === 'number' && count > 0 ? Math.floor(count) : 0;
}

/**
 * Aggregates tag totals across all acquired relics (each relic stack contributes 1 to both of its tags).
 * Zero hardcoded ID pairs: synergies emerge strictly from tag accumulation across 2 / 4 / 6 thresholds.
 */
export function countRelicTags(relics: Readonly<Record<string, number>>): Record<RelicTag, number> {
  const counts: Record<RelicTag, number> = {
    bounce: 0,
    split: 0,
    chain: 0,
    fire: 0,
    poison: 0,
    frost: 0,
    orbit: 0,
    dash: 0,
    crit: 0,
    vampiric: 0,
    explosive: 0,
    glass: 0,
  };
  for (const [id, rawStacks] of Object.entries(relics)) {
    if (!isRelicId(id) || rawStacks <= 0) continue;
    const stacks = Math.floor(rawStacks);
    const def = RELIC_MAP[id];
    counts[def.tags[0]] += stacks;
    counts[def.tags[1]] += stacks;
  }
  return counts;
}

/**
 * Returns every emergent tag synergy whose required tag(s) meet or exceed its 2 / 4 / 6 threshold.
 * For tier 1 (threshold 2), matching any single tag in `requiredTags` >= 2 activates it (preserving
 * original behavior); for tier 2/3 (thresholds 4 & 6), combined total across `requiredTags` >= threshold.
 */
export function computeActiveTagSynergies(
  relics: Readonly<Record<string, number>>,
): TagSynergyDefinition[] {
  const tagCounts = countRelicTags(relics);
  const active: TagSynergyDefinition[] = [];
  for (let i = 0; i < TAG_SYNERGIES.length; i++) {
    const syn = TAG_SYNERGIES[i];
    if (syn.threshold === 2) {
      if (syn.requiredTags.some((tag) => tagCounts[tag] >= syn.threshold)) {
        active.push(syn);
      }
    } else {
      let combined = 0;
      for (let t = 0; t < syn.requiredTags.length; t++) {
        combined += tagCounts[syn.requiredTags[t]];
      }
      if (combined >= syn.threshold) {
        active.push(syn);
      }
    }
  }
  return active;
}

/** Returns synergies that are NOT currently active but WOULD activate upon adding one stack of `candidateId`. */
export function previewSynergiesIfAdded(
  relics: Readonly<Record<string, number>>,
  candidateId: RelicId,
): TagSynergyDefinition[] {
  const beforeIds = new Set(computeActiveTagSynergies(relics).map((s) => s.id));
  const nextRelics: Record<string, number> = { ...relics, [candidateId]: getRelicStacks(relics, candidateId) + 1 };
  return computeActiveTagSynergies(nextRelics).filter((s) => !beforeIds.has(s.id));
}

export interface HeroVisualProfile {
  readonly halo: boolean;
  readonly wings: boolean;
  readonly horns: boolean;
  readonly trail: boolean;
  readonly accentColor: string;
  readonly bulletTint: string | null;
}

/** Computes visible physical transformations (halo, wings, horns, trail) from relics & active synergies. */
export function getHeroVisualTraits(relics: Readonly<Record<string, number>>): HeroVisualProfile {
  let halo = false;
  let wings = false;
  let horns = false;
  let trail = false;
  let accentColor = '#c9973e';
  let bulletTint: string | null = null;

  for (const [id, rawStacks] of Object.entries(relics)) {
    if (!isRelicId(id) || rawStacks <= 0) continue;
    const def = RELIC_MAP[id];
    const trait = def.visualTrait ?? def.effect?.visualTrait;
    if (trait === 'halo') halo = true;
    if (trait === 'wings') wings = true;
    if (trait === 'horns') horns = true;
    if (trait === 'trail') trail = true;
    if (trait) accentColor = def.accentColor;
    if (def.effect?.bulletTint) bulletTint = def.effect.bulletTint;
  }

  const activeSynergies = computeActiveTagSynergies(relics);
  for (let i = 0; i < activeSynergies.length; i++) {
    const syn = activeSynergies[i];
    if (syn.visualTrait === 'halo') halo = true;
    if (syn.visualTrait === 'wings') wings = true;
    if (syn.visualTrait === 'horns') horns = true;
    if (syn.visualTrait === 'trail') trail = true;
    if (syn.tier >= 2) accentColor = syn.accentColor;
  }

  return { halo, wings, horns, trail, accentColor, bulletTint };
}

/** Returns the set of rule-changing Anchor Relic effects active on the player. */
export function getActiveAnchorRules(relics: Readonly<Record<string, number>>): Set<AnchorRuleId> {
  const active = new Set<AnchorRuleId>();
  for (const [id, rawStacks] of Object.entries(relics)) {
    if (!isRelicId(id) || rawStacks <= 0) continue;
    const rule = RELIC_MAP[id].effect?.anchorRule;
    if (rule) active.add(rule);
  }
  return active;
}
