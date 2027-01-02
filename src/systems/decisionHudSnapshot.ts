/**
 * Compact HUD Snapshot Builder for Decision Nodes, Active Sacrifice/Risk Pacts,
 * Wager Altar status, Mid-Run Camp Forge, Reactive Events, and Reactive Hub Faction State.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { HudDecisionSnapshot } from '../core/hudTypes';
import { profileOf } from '../core/rpg/squadLoadout';
import type { PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { RISK_PACT_MAP, SACRIFICE_PACT_MAP, TACTICAL_MODULATOR_MAP } from '../data/decisionNodes';
import { ARENA_BOSS_MAP } from '../data/arenaBosses';
import { SQUAD_ALLY_MAP } from '../data/squadAllies';
import { WEAPON_META_MAP } from '../data/weapons';
import { getEffectiveWeaponFantasyTags } from './decisionNodeEffects';
import { resolveBossPhaseNotches } from './crucibleHudLogic';
import { evaluateReactiveEventUnlock, REACTIVE_EVENT_MAP } from '../data/reactiveEvents';
import {
  ensureDecisionWorldState,
  listSpareRelicsForMelt,
  previewWagerAltar,
  type ActiveDecisionModalState,
} from './decisionNodeRuntime';
import { getWindowOf, WINDOW_BELONGS_TO } from './decisionWindows';
import { buildFactionWorldVisualState, getHubServiceCostMultiplier } from './factionWorldState';
import { HUB_SMUGGLED_STASH_COST_SHARDS } from '../core/save/worldSaveTypes';
import { evaluatePlayerSynergies } from './synergyEvaluator';
import {
  getCachedWorldSaveV2,
  getLivingCodexCount,
  getUnlockedCodexMilestones,
  hasCodexMilestone,
  listFastTravelDestinations,
} from '../core/save/worldSaveStore';
import {
  ensureCrucibleState,
  getActiveCrucibleMutators,
  getSelectableCrucibleLimit,
  isCrucibleEndgameUnlocked,
} from './crucibleRuntime';
import { syncMultiRegionCorruptedSectors } from './corruptedSectors';
import { getUtcDateString } from '../core/seeds/runSeedManager';
import { getActiveOnboardingCueSnapshot } from './diegeticOnboarding';

/** One window, as whoever has it in front sees it. */
function viewOf(world: World, player: PlayerEntity, modal: ActiveDecisionModalState): NonNullable<HudDecisionSnapshot['activeModal']> {
  let eventView: { unlockAvailable: boolean; unlockLabel: string } | undefined;
  if (modal.kind === 'reactive_event' && modal.eventId) {
    const syn = evaluatePlayerSynergies(world, player, { recordCodex: false });
    const check = evaluateReactiveEventUnlock(REACTIVE_EVENT_MAP[modal.eventId], profileOf(world, player).attributes, syn.tiers);
    eventView = {
      unlockAvailable: check.unlocked,
      unlockLabel: check.matchedReason ?? check.requirementLabel,
    };
  }
  return {
    kind: modal.kind,
    nodeId: modal.nodeId,
    eventId: modal.eventId,
    ...(modal.incursionProfile ? { incursionProfile: modal.incursionProfile } : {}),
    ...(modal.squadAllyId ? { squadAllyId: modal.squadAllyId } : {}),
    ...(modal.batteriesExit ? { batteriesExit: true } : {}),
    ...(modal.readOnlyForGuest ? { readOnlyForGuest: true } : {}),
    ...(modal.kaelLine !== undefined ? { kaelLine: modal.kaelLine } : {}),
    wagerPreview: modal.kind === 'shrine' ? previewWagerAltar(world, modal.nodeId) : undefined,
    eventView,
    vote: modal.vote
      ? {
          timerSec: Math.round(modal.vote.timerSec * 10) / 10,
          castCount: Object.keys(modal.vote.votesBySlot).length,
        }
      : null,
  };
}

/**
 * Everything about the windows and the camp that depends on whose eyes they are. The host builds it for each guest and
 * sends it to them alone (`NetPrivateState.decisions`).
 */
export function buildDecisionView(world: World, player: PlayerEntity) {
  const ds = ensureDecisionWorldState(world);
  const fw = buildFactionWorldVisualState(world);
  const fs = ds.forgeStateBySlot[player.slot];
  const isGuest = player.slot !== world.localSlot;
  const window = getWindowOf(world, player.slot);
  const modal = window && !(isGuest && WINDOW_BELONGS_TO[window.kind] === 'lead') ? window : null;
  return {
    shown: {
      activePacts: ds.activePacts.map((p) => {
        const def = SACRIFICE_PACT_MAP[p.pactId];
        return {
          pactId: p.pactId,
          name: def.name,
          glyph: def.glyph,
          accentColor: def.accentColor,
          remainingStages: p.remainingStages,
        };
      }),
      activeRiskPact: ds.activeRiskPact
        ? {
            pactId: ds.activeRiskPact.pactId,
            name: RISK_PACT_MAP[ds.activeRiskPact.pactId].name,
            glyph: RISK_PACT_MAP[ds.activeRiskPact.pactId].glyph,
            accentColor: RISK_PACT_MAP[ds.activeRiskPact.pactId].accentColor,
          }
        : null,
      activeWager: ds.activeWager?.active
        ? {
            title: ds.activeWager.preview.title,
            elapsedSec: isGuest ? Math.floor(ds.activeWager.elapsedSec) : ds.activeWager.elapsedSec,
            t2HitsTaken: ds.activeWager.t2HitsTaken,
          }
        : null,
      forgeUsesRemaining: fs?.usesRemaining ?? 2,
      pendingMeltDraft: fs?.pendingMeltDraft ? [...fs.pendingMeltDraft] : null,
      spareRelicIds: listSpareRelicsForMelt(world, player.slot),
      activeModal: modal ? viewOf(world, player, modal) : null,
      activeModulatorLabel: fs?.modulator ? (TACTICAL_MODULATOR_MAP[fs.modulator]?.name ?? fs.modulator) : null,
      departureBlessingAvailable: fw.departureBlessingAvailable,
      hubDialogueLine: fw.hubDialogueLine,
      dominantFactionId: fw.dominantFactionId,
      rivalAlertText: fw.rivalAlertText,
    } satisfies Partial<HudDecisionSnapshot>,
    offers: {
      forgeFreeRerollAvailable: Boolean(fs?.freeRerollAvailable),
      shrineFreePactAvailable:
        hasCodexMilestone(getLivingCodexCount(getCachedWorldSaveV2()), 'shrine_free_pact_slot') && !(world.runtime.systemic?.shrineFreePenaltyUsed ?? false),
    },
    /** Only travels while the map is open. */
    roads: isGuest && modal?.kind === 'waypoint' ? listFastTravelDestinations(getCachedWorldSaveV2()) : undefined,
  };
}

export type DecisionView = ReturnType<typeof buildDecisionView>;

export function buildHudDecisionSnapshot(world: World): HudDecisionSnapshot {
  const ds = ensureDecisionWorldState(world);
  const local = world.getLocalPlayer();
  const triggerHeatRatio = Math.max(0, Math.min(1, Math.max(local.triggerHeat ?? 0, local.beamHeat ?? 0)));
  const activeWeaponFantasyTags = getEffectiveWeaponFantasyTags(
    world,
    local.slot,
    local.activeWeapon,
    WEAPON_META_MAP[local.activeWeapon].fantasyTags,
  );
  const livingBoss = world.getLivingBoss();
  const arenaBoss = world.runtime.arenaBoss;
  const arenaBossDef =
    arenaBoss && livingBoss && arenaBoss.bossEntityId === livingBoss.id ? ARENA_BOSS_MAP[arenaBoss.bossId] : null;
  const bossStatus = livingBoss
    ? {
        fractured: (livingBoss.fractureTimer ?? 0) > 0,
        exposed: Boolean(arenaBoss && arenaBoss.bossEntityId === livingBoss.id && arenaBoss.bossExposedTimer > 0),
        t3Channeling:
          (livingBoss.verbState?.channelTimer ?? 0) > 0 ||
          (livingBoss.attackState === 'windup' && livingBoss.telegraphTier === 'T3'),
        t3ChannelName: arenaBossDef?.t3ChannelName,
        phaseThresholds: resolveBossPhaseNotches({
          archetype: livingBoss.bossArchetype,
          arenaBossId: arenaBossDef?.id ?? null,
          name: livingBoss.bossName ?? arenaBossDef?.name,
          biomeIndex: world.room.biomeIndex,
        }),
      }
    : null;

  const mine = world.netRole === 'client' && ds.guestView ? ds.guestView : buildDecisionView(world, local);

  return {
    ...mine.shown,
    // The gate of the first act has its own road, and a guest only watches it.
    activeModal: mine.shown.activeModal ?? (ds.activeModal?.readOnlyForGuest ? viewOf(world, local, ds.activeModal) : null),
    squadAlly: (() => {
      const sa = world.runtime.squadAlly;
      if (!sa || !sa.assignedAllyId || sa.wound.state === 'retired') return null;
      const def = SQUAD_ALLY_MAP[sa.assignedAllyId];
      return {
        id: def.id,
        name: def.name,
        role: def.role,
        callsign: def.callsign,
        accentColor: def.accentColor,
        decision: sa.decision,
        sacrificeBonusPct: Math.round(sa.sacrificeDamageBonusPct * 100),
      };
    })(),
    triggerHeatRatio,
    activeWeaponFantasyTags,
    bossStatus,
    onboardingCue: getActiveOnboardingCueSnapshot(world),
    worldBackbone: (() => {
      const ws = getCachedWorldSaveV2();
      const codexCount = getLivingCodexCount(ws);
      const unlocked = getUnlockedCodexMilestones(codexCount).map((m) => m.id);
      return {
        securedShards: ws.securedShards,
        discoveredSectors: [...ws.discoveredSectors],
        discoveredWaypoints: [...ws.discoveredWaypoints],
        discoveredSecrets: [...ws.discoveredSecrets],
        conqueredRegions: [...ws.conqueredRegions],
        unlockedShortcutsCount: ws.unlockedShortcuts.length,
        unlockedShortcuts: [...ws.unlockedShortcuts],
        codexCount,
        unlockedMilestoneIds: unlocked,
        masteredWeapons: [...ws.masteredWeapons],
        hubAttunementTag: ws.hubAttunementTag,
        recoveryEcho: ws.recoveryEcho ?? null,
        ...mine.offers,
        smuggledStashUnlocked: hasCodexMilestone(codexCount, 'hub_smuggled_stash'),
        smuggledStashCostShards: Math.round(
          HUB_SMUGGLED_STASH_COST_SHARDS * getHubServiceCostMultiplier(world.rpgProfile, 'abyss_scavengers'),
        ),
        smuggledRelicsCount: world.runtime.systemic?.smuggledRelics.length ?? 0,
        fastTravelDestinations: mine.roads ?? listFastTravelDestinations(ws),
        crucibleEndgame: (() => {
          const cs = ensureCrucibleState(world);
          syncMultiRegionCorruptedSectors(world, ws);
          const effective = getActiveCrucibleMutators(world);
          const activeSecId = world.runtime.worldRegion?.activeSectorId ?? null;
          const mappedSectors = cs.corruptedSectors.map((s) => ({
            sectorId: s.sectorId,
            rotatingMutatorId: s.rotatingMutatorId,
            purified: s.purified,
            crystalsRemaining: s.crystals.filter((cr) => !cr.destroyed).length,
            crystalsTotal: s.crystals.length,
          }));
          const activeCor = activeSecId ? (mappedSectors.find((s) => s.sectorId === activeSecId) ?? null) : null;
          const todayKey = cs.dailyDateUtc ?? getUtcDateString();
          const bestMap = ws.dailyBestScores ?? {};
          return {
            seedCode: cs.seedCode,
            isDaily: cs.isDaily,
            dailyDateUtc: cs.dailyDateUtc,
            activeMutators: [...cs.activeMutators],
            effectiveMutators: effective,
            crucibleLevel: cs.activeMutators.length,
            maxSelectableLevel: getSelectableCrucibleLimit(ws),
            endgameUnlocked: isCrucibleEndgameUnlocked(ws),
            riftPressure: cs.riftPressure,
            purifiedSectorsCount: ws.purifiedSectorsCount ?? 0,
            maxCrucibleLevel: ws.maxCrucibleLevel ?? 0,
            unlockedCrucibleRelics: [...(ws.unlockedCrucibleRelics ?? [])],
            dailyBestScore: bestMap[todayKey] ?? 0,
            dailyBestScores: { ...bestMap },
            style: { ...cs.style },
            corruptedSectors: mappedSectors,
            activeSectorCorruption: activeCor,
          };
        })(),
      };
    })(),
  };
}
