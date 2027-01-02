/**
 * Deterministic, Zero-Alloc-Per-Frame Run Fantasy & Catalyst Evaluator.
 * - Counts tags across Equipped Weapons, Run Relics, Class/Branch, Active Doctrines, and Socketed Runes.
 * - Recomputes in-place ONLY when dirty (equip, weapon swap, relic grant, rune/skill respec, save restore).
 * - Plain JSON-serializable state stored on `world.runtime.synergyBySlot` for `RunSuspendSaveV1` and Co-op sync.
 * - Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { recordCodexDiscovery } from '../core/codex';
import { resolveActiveBranchForClass } from '../core/rpg/rpgClasses';
import type { PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { DEFAULT_RPG_CLASS_ID, isRpgClassId, type SpecBranchId } from '../data/classes';
import { isRelicId, RELIC_MAP } from '../data/relics';
import {
  ALL_RUN_FANTASY_IDS,
  BRANCH_FANTASY_TAGS,
  CATALYST_CATALOG,
  CLASS_FANTASY_TAGS,
  DOCTRINE_FANTASY_TAGS,
  isCatalystId,
  isRunFantasyId,
  resolveRelicFantasyTags,
  resolveRuneFantasyTag,
  RUN_FANTASY_MAP,
  type CatalystId,
  type RunFantasyId,
  type RunFantasyTier,
} from '../data/runFantasies';
import { CATALYST_REQUIRED_TIER, SYNERGY_SOURCE_CAPS, SYNERGY_TIER_THRESHOLDS } from '../data/synergyBalance';
import { WEAPON_META_MAP } from '../data/weapons';
import { getEffectiveWeaponFantasyTags, getPactBonusFantasyTagCount } from './decisionNodeEffects';
import { getSmuggledRelicFantasyBonus } from './systemicInterconnect';
import { getCrucibleEstandarteFantasyBonus } from './crucibleRuntime';
import { profileOf } from '../core/rpg/squadLoadout';

export {
  buildHudRunSynergySnapshot,
  previewRewardSynergyImpact,
  previewWeaponSynergyCallout,
  type HudCatalystEntry,
  type HudFantasyEntry,
  type HudPeakMomentInfo,
  type HudRunSynergySnapshot,
  type RewardSynergyCallout,
} from './synergyHudAndCallouts';

export interface PeakMomentActiveState {
  fantasyId: RunFantasyId;
  remainingSec: number;
  durationSec: number;
  pulseAccum: number;
  /** Remaining projectile absorbs for Fortaleza Inquebrantable (guard_counter Tier 6, max 12). */
  absorbsRemaining?: number;
}

export interface PlayerSynergyRuntime {
  tagCounts: Record<RunFantasyId, number>;
  tiers: Record<RunFantasyId, RunFantasyTier>;
  activeCatalysts: CatalystId[];
  peakCharges: Record<RunFantasyId, number>;
  activePeak: PeakMomentActiveState | null;
  peakCooldownSec: number;
  /** Strict 14.0s ICD specifically enforcing Fortaleza Inquebrantable cadence. */
  guardDomeIcdSec: number;
  /** Sliding 4.0s window timers for Eclipse Cinético kill-triggered Dash resets (max 3). */
  eclipseDashResetTimers: number[];
  riposteBuffTimer: number;
  dashAmbushTimer: number;
  mpCycleDippedLow: boolean;
  mpCycleArmed: boolean;
  prevTriggerHeat: number;
  ricochetCounter: number;
  codexSynced: boolean;
  revision: number;
  dirty: boolean;
}

/** Compact JSON payload synchronized to co-op guests via NetPrivateState / NetWorldSnapshot. */
export interface NetPlayerSynergyState {
  counts: Partial<Record<RunFantasyId, number>>;
  catalysts: CatalystId[];
  peak?: {
    fantasyId: RunFantasyId;
    remainingSec: number;
    durationSec: number;
  } | null;
}

export function createZeroFantasyRecord(): Record<RunFantasyId, number> {
  return {
    parry_riposte: 0,
    overheat_vent: 0,
    mp_cycle: 0,
    ricochet_artillery: 0,
    dash_assassin: 0,
    guard_counter: 0,
    status_conduit: 0,
    blood_vampiric: 0,
    crit_execute: 0,
    zone_deployable: 0,
  };
}

function createZeroTierRecord(): Record<RunFantasyId, RunFantasyTier> {
  return {
    parry_riposte: 0,
    overheat_vent: 0,
    mp_cycle: 0,
    ricochet_artillery: 0,
    dash_assassin: 0,
    guard_counter: 0,
    status_conduit: 0,
    blood_vampiric: 0,
    crit_execute: 0,
    zone_deployable: 0,
  };
}

export function resolveTierFromCount(count: number): RunFantasyTier {
  if (count >= SYNERGY_TIER_THRESHOLDS[2]) return SYNERGY_TIER_THRESHOLDS[2];
  if (count >= SYNERGY_TIER_THRESHOLDS[1]) return SYNERGY_TIER_THRESHOLDS[1];
  if (count >= SYNERGY_TIER_THRESHOLDS[0]) return SYNERGY_TIER_THRESHOLDS[0];
  return 0;
}

export function createEmptyPlayerSynergyRuntime(): PlayerSynergyRuntime {
  return {
    tagCounts: createZeroFantasyRecord(),
    tiers: createZeroTierRecord(),
    activeCatalysts: [],
    peakCharges: createZeroFantasyRecord(),
    activePeak: null,
    peakCooldownSec: 0,
    guardDomeIcdSec: 0,
    eclipseDashResetTimers: [],
    riposteBuffTimer: 0,
    dashAmbushTimer: 0,
    mpCycleDippedLow: false,
    mpCycleArmed: false,
    prevTriggerHeat: 0,
    ricochetCounter: 0,
    codexSynced: false,
    revision: 0,
    dirty: true,
  };
}

export function ensurePlayerSynergyRuntime(world: World, slot: number): PlayerSynergyRuntime {
  let rt = world.runtime.synergyBySlot[slot];
  if (!rt) {
    rt = createEmptyPlayerSynergyRuntime();
    world.runtime.synergyBySlot[slot] = rt;
  } else {
    if (!Array.isArray(rt.eclipseDashResetTimers)) rt.eclipseDashResetTimers = [];
    if (typeof rt.guardDomeIcdSec !== 'number' || !Number.isFinite(rt.guardDomeIcdSec)) rt.guardDomeIcdSec = 0;
    if (typeof rt.codexSynced !== 'boolean') rt.codexSynced = false;
  }
  return rt;
}

export function markPlayerSynergiesDirty(world: World, slot?: number): void {
  if (slot !== undefined) {
    const rt = ensurePlayerSynergyRuntime(world, slot);
    rt.dirty = true;
    rt.codexSynced = false;
    return;
  }
  for (let i = 0; i < world.players.length; i++) {
    const rt = ensurePlayerSynergyRuntime(world, world.players[i].slot);
    rt.dirty = true;
    rt.codexSynced = false;
  }
}

export interface EvaluateSynergyOptions {
  recordCodex?: boolean;
  announceChanges?: boolean;
  force?: boolean;
}

/**
 * Recomputes tag counts, 2/4/6 tiers, and active Catalysts strictly in-place when dirty.
 * Zero allocations when clean (O(1) fast path during 60 Hz ticks).
 */
export function evaluatePlayerSynergies(
  world: World,
  player: PlayerEntity,
  opts?: EvaluateSynergyOptions,
): PlayerSynergyRuntime {
  const rt = ensurePlayerSynergyRuntime(world, player.slot);
  if (!rt.dirty && !opts?.force) {
    return rt;
  }

  const recordCodex = opts?.recordCodex ?? true;
  const announce = opts?.announceChanges ?? false;

  // Track previous state for discovery/announcement diffs without extra heap churn when silent
  const prevTiers = announce || recordCodex ? { ...rt.tiers } : null;
  const prevCatalysts = announce || recordCodex ? new Set<CatalystId>(rt.activeCatalysts) : null;

  const counts = rt.tagCounts;
  for (let i = 0; i < ALL_RUN_FANTASY_IDS.length; i++) {
    counts[ALL_RUN_FANTASY_IDS[i]] = 0;
  }

  // 1. Equipped weapons (active + holstered, up to 2 slots)
  const weapons = player.unlockedWeapons;
  for (let i = 0; i < weapons.length; i++) {
    const meta = WEAPON_META_MAP[weapons[i]];
    if (!meta) continue;
    const tags = getEffectiveWeaponFantasyTags(world, player.slot, weapons[i], meta.fantasyTags);
    for (let t = 0; t < tags.length; t++) {
      counts[tags[t]] += SYNERGY_SOURCE_CAPS.tagsPerWeaponTag;
    }
  }

  // 2. Run Relics (bounded per distinct relic ID so one stacked common cannot skip build crafting)
  for (const relicId in player.relics) {
    const raw = player.relics[relicId];
    if (!raw || raw <= 0 || !isRelicId(relicId)) continue;
    const def = RELIC_MAP[relicId];
    const add = Math.min(SYNERGY_SOURCE_CAPS.maxTagsPerRelicId, Math.floor(raw));
    const fTags = resolveRelicFantasyTags(relicId, def.tags);
    for (let t = 0; t < fTags.length; t++) {
      counts[fTags[t]] += add;
    }
  }

  // 3. Playable Class + active Specialization Branch
  const rawClass = player.classId ?? profileOf(world, player).selectedClassId;
  const classId = isRpgClassId(rawClass) ? rawClass : DEFAULT_RPG_CLASS_ID;
  const classTags = CLASS_FANTASY_TAGS[classId];
  if (classTags) {
    for (let i = 0; i < classTags.length; i++) {
      counts[classTags[i]] += SYNERGY_SOURCE_CAPS.tagsPerClassSource;
    }
  }
  const activeBranch = resolveActiveBranchForClass(
    profileOf(world, player).unlockedSkills ?? {},
    classId,
  ) as SpecBranchId | null;
  if (activeBranch && BRANCH_FANTASY_TAGS[activeBranch]) {
    counts[BRANCH_FANTASY_TAGS[activeBranch]] += SYNERGY_SOURCE_CAPS.tagsPerClassSource;
  }

  // 4. Active Doctrines & Socketed Runes (from compiled build snapshot when present)
  const matrix = player.buildSnapshot?.synergyMatrix;
  if (matrix) {
    for (let i = 0; i < matrix.activeDoctrines.length; i++) {
      const fId = DOCTRINE_FANTASY_TAGS[matrix.activeDoctrines[i].id];
      if (fId) counts[fId] += SYNERGY_SOURCE_CAPS.tagsPerActiveDoctrine;
    }
    for (let i = 0; i < matrix.socketedRunes.length; i++) {
      const sr = matrix.socketedRunes[i];
      const fId = resolveRuneFantasyTag(sr.runeId, sr.def.tag);
      counts[fId] += SYNERGY_SOURCE_CAPS.tagsPerSocketedRune;
    }
  }

  // 5. Resolve 2 / 4 / 6 tiers in-place (including Sacrifice Shrine Cáliz de Acero +1 temporary tier)
  for (let i = 0; i < ALL_RUN_FANTASY_IDS.length; i++) {
    const id = ALL_RUN_FANTASY_IDS[i];
    const pactBonus =
      getPactBonusFantasyTagCount(world, id) +
      getSmuggledRelicFantasyBonus(world, id) +
      getCrucibleEstandarteFantasyBonus(world, player, id);
    if (pactBonus > 0) counts[id] += pactBonus;
    const nextTier = resolveTierFromCount(counts[id]);
    rt.tiers[id] = nextTier;
    if (nextTier >= SYNERGY_TIER_THRESHOLDS[0] && recordCodex) {
      recordCodexDiscovery('fantasies', id);
    }
    if (announce && prevTiers && nextTier > prevTiers[id] && nextTier >= SYNERGY_TIER_THRESHOLDS[0]) {
      const def = RUN_FANTASY_MAP[id];
      const tierInfo =
        def.tiers[nextTier === SYNERGY_TIER_THRESHOLDS[0] ? 0 : nextTier === SYNERGY_TIER_THRESHOLDS[1] ? 1 : 2];
      world.relicBanner = {
        title: `${def.glyph} ${def.name.toUpperCase()} · NIVEL ${nextTier}`,
        subtitle: `${tierInfo.title}: ${tierInfo.summary}`,
        accentColor: def.accentColor,
        kind: 'synergy',
        life: 3.2,
        maxLife: 3.2,
      };
      world.bus.emit('fantasyTierUnlocked', {
        slot: player.slot,
        fantasyId: id,
        tier: nextTier as (typeof SYNERGY_TIER_THRESHOLDS)[number],
        name: def.name,
        color: def.accentColor,
        x: player.x,
        y: player.y,
      });
    }
  }

  // 6. Resolve Cross-Fantasy Catalysts (unlocked automatically at tier >= 2 + tier >= 2)
  rt.activeCatalysts.length = 0;
  for (let i = 0; i < CATALYST_CATALOG.length; i++) {
    const cat = CATALYST_CATALOG[i];
    if (rt.tiers[cat.pair[0]] >= CATALYST_REQUIRED_TIER && rt.tiers[cat.pair[1]] >= CATALYST_REQUIRED_TIER) {
      rt.activeCatalysts.push(cat.id);
      if (recordCodex) {
        recordCodexDiscovery('catalysts', cat.id);
      }
      if (announce && prevCatalysts && !prevCatalysts.has(cat.id)) {
        world.relicBanner = {
          title: `✦ CATALIZADOR: ${cat.name.toUpperCase()}`,
          subtitle: cat.ruleSummary,
          accentColor: cat.accentColor,
          kind: 'synergy',
          life: 3.6,
          maxLife: 3.6,
        };
        world.bus.emit('catalystTriggered', {
          slot: player.slot,
          catalystId: cat.id,
          name: cat.name,
          color: cat.accentColor,
          x: player.x,
          y: player.y,
        });
      }
    }
  }

  // Clear active Peak if player respec'd / swapped below Peak threshold for that fantasy
  if (rt.activePeak && rt.tiers[rt.activePeak.fantasyId] < SYNERGY_TIER_THRESHOLDS[2]) {
    rt.activePeak = null;
  }

  if (recordCodex) {
    rt.codexSynced = true;
  }
  rt.revision += 1;
  rt.dirty = false;
  return rt;
}

export function hasFantasyTier(
  world: World,
  player: PlayerEntity,
  fantasyId: RunFantasyId,
  minTier: (typeof SYNERGY_TIER_THRESHOLDS)[number],
): boolean {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  return rt.tiers[fantasyId] >= minTier;
}

export function hasCatalyst(world: World, player: PlayerEntity, catalystId: CatalystId): boolean {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  return rt.activeCatalysts.includes(catalystId);
}

export function isPeakMomentActive(
  world: World,
  player: PlayerEntity,
  fantasyId?: RunFantasyId,
): boolean {
  const rt = world.runtime.synergyBySlot[player.slot];
  if (!rt?.activePeak || rt.activePeak.remainingSec <= 0) return false;
  return fantasyId ? rt.activePeak.fantasyId === fantasyId : true;
}

/** Compact serialization for Co-op NetPrivateState. */
export function serializeNetPlayerSynergy(world: World, slot: number): NetPlayerSynergyState {
  const player = world.getPlayerBySlot(slot);
  const rt = player
    ? evaluatePlayerSynergies(world, player, { recordCodex: false })
    : ensurePlayerSynergyRuntime(world, slot);
  const counts: Partial<Record<RunFantasyId, number>> = {};
  for (let i = 0; i < ALL_RUN_FANTASY_IDS.length; i++) {
    const id = ALL_RUN_FANTASY_IDS[i];
    if (rt.tagCounts[id] > 0) counts[id] = rt.tagCounts[id];
  }
  return {
    counts,
    catalysts: [...rt.activeCatalysts],
    peak: rt.activePeak
      ? {
          fantasyId: rt.activePeak.fantasyId,
          remainingSec: +rt.activePeak.remainingSec.toFixed(2),
          durationSec: rt.activePeak.durationSec,
        }
      : null,
  };
}

/** Applies host-authoritative synergy summary onto a remote co-op client mirror. */
export function applyNetPlayerSynergy(world: World, slot: number, net: NetPlayerSynergyState): void {
  const rt = ensurePlayerSynergyRuntime(world, slot);
  for (let i = 0; i < ALL_RUN_FANTASY_IDS.length; i++) {
    const id = ALL_RUN_FANTASY_IDS[i];
    const c = Math.max(0, Math.floor(net.counts[id] ?? 0));
    rt.tagCounts[id] = c;
    rt.tiers[id] = resolveTierFromCount(c);
  }
  rt.activeCatalysts.length = 0;
  for (let i = 0; i < net.catalysts.length; i++) {
    const id = net.catalysts[i];
    if (isCatalystId(id)) rt.activeCatalysts.push(id);
  }
  if (net.peak && isRunFantasyId(net.peak.fantasyId) && net.peak.remainingSec > 0) {
    rt.activePeak = {
      fantasyId: net.peak.fantasyId,
      remainingSec: net.peak.remainingSec,
      durationSec: Math.max(0.1, net.peak.durationSec),
      pulseAccum: 0,
    };
  } else {
    rt.activePeak = null;
  }
  rt.dirty = false;
  rt.revision += 1;
}
