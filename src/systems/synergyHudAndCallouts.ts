/**
 * Reward synergy callout previewer and HUD snapshot builders for Run Fantasies & Catalysts.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { PlayerEntity, WeaponId } from '../core/types';
import type { World } from '../core/World';
import {
  ALL_RUN_FANTASY_IDS,
  CATALYST_CATALOG,
  CATALYST_MAP,
  RUN_FANTASY_MAP,
  type CatalystId,
  type RunFantasyId,
  type RunFantasyTier,
} from '../data/runFantasies';
import { CATALYST_REQUIRED_TIER, SYNERGY_TIER_THRESHOLDS } from '../data/synergyBalance';
import { WEAPON_META_MAP } from '../data/weapons';
import { evaluatePlayerSynergies, resolveTierFromCount } from './synergyEvaluator';

export type SynergyTierThreshold = (typeof SYNERGY_TIER_THRESHOLDS)[number];

export interface HudFantasyEntry {
  id: RunFantasyId;
  name: string;
  shortLabel: string;
  glyph: string;
  accentColor: string;
  count: number;
  tier: RunFantasyTier;
  nextThreshold: SynergyTierThreshold | null;
  peakCharges: number;
  peakChargesRequired: number;
}

export interface HudCatalystEntry {
  id: CatalystId;
  name: string;
  shortLabel: string;
  glyph: string;
  accentColor: string;
  ruleSummary: string;
}

export interface HudPeakMomentInfo {
  fantasyId: RunFantasyId;
  name: string;
  glyph: string;
  accentColor: string;
  remainingSec: number;
  durationSec: number;
}

export interface HudRunSynergySnapshot {
  tagCounts: Record<RunFantasyId, number>;
  topFantasies: HudFantasyEntry[];
  activeCatalysts: HudCatalystEntry[];
  activePeak: HudPeakMomentInfo | null;
}

export interface RewardSynergyCallout {
  addedTags: RunFantasyId[];
  unlocksTiers: Array<{
    fantasyId: RunFantasyId;
    tier: SynergyTierThreshold;
    name: string;
    shortLabel: string;
    glyph: string;
    color: string;
  }>;
  unlocksCatalysts: Array<{
    catalystId: CatalystId;
    name: string;
    shortLabel: string;
    glyph: string;
    color: string;
  }>;
  advancesFantasies: Array<{
    fantasyId: RunFantasyId;
    nextCount: number;
    nextThreshold: SynergyTierThreshold;
    shortLabel: string;
    glyph: string;
    color: string;
  }>;
}

/**
 * Pure reward-card previewer: computes what Fantasies/Tiers/Catalysts adding `addedTags`
 * (and optionally removing `removedTags`, e.g., on weapon swap) will unlock or advance.
 */
export function previewRewardSynergyImpact(
  currentCounts: Readonly<Record<RunFantasyId, number>>,
  addedTags: readonly RunFantasyId[],
  removedTags?: readonly RunFantasyId[],
): RewardSynergyCallout {
  const nextCounts: Record<RunFantasyId, number> = { ...currentCounts };
  if (removedTags) {
    for (let i = 0; i < removedTags.length; i++) {
      const t = removedTags[i];
      nextCounts[t] = Math.max(0, (nextCounts[t] ?? 0) - 1);
    }
  }
  const uniqueAdded: RunFantasyId[] = [];
  for (let i = 0; i < addedTags.length; i++) {
    const t = addedTags[i];
    nextCounts[t] = (nextCounts[t] ?? 0) + 1;
    if (!uniqueAdded.includes(t)) uniqueAdded.push(t);
  }

  const unlocksTiers: RewardSynergyCallout['unlocksTiers'] = [];
  const advancesFantasies: RewardSynergyCallout['advancesFantasies'] = [];

  for (let i = 0; i < uniqueAdded.length; i++) {
    const id = uniqueAdded[i];
    const prevTier = resolveTierFromCount(currentCounts[id] ?? 0);
    const nextCount = nextCounts[id];
    const nextTier = resolveTierFromCount(nextCount);
    const def = RUN_FANTASY_MAP[id];
    const [t1, t2, t3] = SYNERGY_TIER_THRESHOLDS;
    if (nextTier > prevTier && nextTier >= t1) {
      unlocksTiers.push({
        fantasyId: id,
        tier: nextTier as SynergyTierThreshold,
        name: def.name,
        shortLabel: def.shortLabel,
        glyph: def.glyph,
        color: def.accentColor,
      });
    } else if (nextCount > (currentCounts[id] ?? 0) && nextTier < t3) {
      const nextThreshold: SynergyTierThreshold = nextTier === 0 ? t1 : nextTier === t1 ? t2 : t3;
      advancesFantasies.push({
        fantasyId: id,
        nextCount,
        nextThreshold,
        shortLabel: def.shortLabel,
        glyph: def.glyph,
        color: def.accentColor,
      });
    }
  }

  const unlocksCatalysts: RewardSynergyCallout['unlocksCatalysts'] = [];
  for (let i = 0; i < CATALYST_CATALOG.length; i++) {
    const cat = CATALYST_CATALOG[i];
    const wasActive =
      resolveTierFromCount(currentCounts[cat.pair[0]] ?? 0) >= CATALYST_REQUIRED_TIER &&
      resolveTierFromCount(currentCounts[cat.pair[1]] ?? 0) >= CATALYST_REQUIRED_TIER;
    const nowActive =
      resolveTierFromCount(nextCounts[cat.pair[0]] ?? 0) >= CATALYST_REQUIRED_TIER &&
      resolveTierFromCount(nextCounts[cat.pair[1]] ?? 0) >= CATALYST_REQUIRED_TIER;
    if (!wasActive && nowActive) {
      unlocksCatalysts.push({
        catalystId: cat.id,
        name: cat.name,
        shortLabel: cat.shortLabel,
        glyph: cat.glyph,
        color: cat.accentColor,
      });
    }
  }

  return { addedTags: uniqueAdded, unlocksTiers, unlocksCatalysts, advancesFantasies };
}

export function previewWeaponSynergyCallout(
  currentCounts: Readonly<Record<RunFantasyId, number>>,
  incomingWeapon: WeaponId,
  replacedWeapon?: WeaponId,
): RewardSynergyCallout {
  const incomingMeta = WEAPON_META_MAP[incomingWeapon];
  const removedMeta = replacedWeapon ? WEAPON_META_MAP[replacedWeapon] : undefined;
  return previewRewardSynergyImpact(
    currentCounts,
    incomingMeta ? incomingMeta.fantasyTags : [],
    removedMeta ? removedMeta.fantasyTags : undefined,
  );
}

/** Builds the HUD snapshot block consumed by RunSynergyHudBadge and reward comparison UI. */
export function buildHudRunSynergySnapshot(world: World, player: PlayerEntity): HudRunSynergySnapshot {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  const ranked: HudFantasyEntry[] = [];
  for (let i = 0; i < ALL_RUN_FANTASY_IDS.length; i++) {
    const id = ALL_RUN_FANTASY_IDS[i];
    const count = rt.tagCounts[id];
    if (count <= 0) continue;
    const def = RUN_FANTASY_MAP[id];
    const [t1, t2, t3] = SYNERGY_TIER_THRESHOLDS;
    const tier = rt.tiers[id];
    const nextThreshold: SynergyTierThreshold | null = tier === 0 ? t1 : tier === t1 ? t2 : tier === t2 ? t3 : null;
    ranked.push({
      id,
      name: def.name,
      shortLabel: def.shortLabel,
      glyph: def.glyph,
      accentColor: def.accentColor,
      count,
      tier,
      nextThreshold,
      peakCharges: rt.peakCharges[id] ?? 0,
      peakChargesRequired: def.peakChargesRequired,
    });
  }
  ranked.sort((a, b) => b.tier - a.tier || b.count - a.count || a.id.localeCompare(b.id));

  const activeCatalysts: HudCatalystEntry[] = rt.activeCatalysts.map((id) => {
    const c = CATALYST_MAP[id];
    return {
      id: c.id,
      name: c.name,
      shortLabel: c.shortLabel,
      glyph: c.glyph,
      accentColor: c.accentColor,
      ruleSummary: c.ruleSummary,
    };
  });

  let activePeak: HudPeakMomentInfo | null = null;
  if (rt.activePeak && rt.activePeak.remainingSec > 0) {
    const def = RUN_FANTASY_MAP[rt.activePeak.fantasyId];
    activePeak = {
      fantasyId: def.id,
      name: def.peakName,
      glyph: def.glyph,
      accentColor: def.accentColor,
      remainingSec: +rt.activePeak.remainingSec.toFixed(2),
      durationSec: rt.activePeak.durationSec,
    };
  }

  return {
    tagCounts: { ...rt.tagCounts },
    topFantasies: ranked.slice(0, 4),
    activeCatalysts,
    activePeak,
  };
}
