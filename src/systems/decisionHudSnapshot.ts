/**
 * Compact HUD Snapshot Builder for Decision Nodes, Active Sacrifice/Risk Pacts,
 * Wager Altar status, Mid-Run Camp Forge, Reactive Events, and Reactive Hub Faction State.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { HudDecisionSnapshot } from '../core/hudTypes';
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
} from './decisionNodeRuntime';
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

export function buildHudDecisionSnapshot(world: World): HudDecisionSnapshot {
  const ds = ensureDecisionWorldState(world);
  const fw = buildFactionWorldVisualState(world);
  const local = world.getLocalPlayer();
  const fs = ds.forgeStateBySlot[local.slot];
  const modal = ds.activeModal;
  const triggerHeatRatio = Math.max(0, Math.min(1, Math.max(local.triggerHeat ?? 0, local.beamHeat ?? 0)));
  const activeWeaponFantasyTags = getEffectiveWeaponFantasyTags(
    world,
    local.slot,
    local.activeWeapon,
    WEAPON_META_MAP[local.activeWeapon].fantasyTags,
  );
  const activeModulatorLabel = fs?.modulator ? (TACTICAL_MODULATOR_MAP[fs.modulator]?.name ?? fs.modulator) : null;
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

  let modalView: HudDecisionSnapshot['activeModal'] = null;
  if (modal) {
    let eventView: { unlockAvailable: boolean; unlockLabel: string } | undefined;
    if (modal.kind === 'reactive_event' && modal.eventId) {
      const syn = evaluatePlayerSynergies(world, local, { recordCodex: false });
      const check = evaluateReactiveEventUnlock(REACTIVE_EVENT_MAP[modal.eventId], world.rpgProfile.attributes, syn.tiers);
      eventView = {
        unlockAvailable: check.unlocked,
        unlockLabel: check.matchedReason ?? check.requirementLabel,
      };
    }
    modalView = {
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
            timerSec: modal.vote.timerSec,
            castCount: Object.keys(modal.vote.votesBySlot).length,
          }
        : null,
    };
  }

  return {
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
          elapsedSec: ds.activeWager.elapsedSec,
          t2HitsTaken: ds.activeWager.t2HitsTaken,
        }
      : null,
    forgeUsesRemaining: fs?.usesRemaining ?? 2,
    pendingMeltDraft: fs?.pendingMeltDraft ? [...fs.pendingMeltDraft] : null,
    spareRelicIds: listSpareRelicsForMelt(world, local.slot),
    activeModal: modalView,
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
    departureBlessingAvailable: fw.departureBlessingAvailable,
    hubDialogueLine: fw.hubDialogueLine,
    dominantFactionId: fw.dominantFactionId,
    rivalAlertText: fw.rivalAlertText,
    triggerHeatRatio,
    activeWeaponFantasyTags,
    activeModulatorLabel,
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
        forgeFreeRerollAvailable: Boolean(fs?.freeRerollAvailable),
        shrineFreePactAvailable:
          hasCodexMilestone(codexCount, 'shrine_free_pact_slot') && !(world.runtime.systemic?.shrineFreePenaltyUsed ?? false),
        smuggledStashUnlocked: hasCodexMilestone(codexCount, 'hub_smuggled_stash'),
        smuggledStashCostShards: Math.round(
          HUB_SMUGGLED_STASH_COST_SHARDS * getHubServiceCostMultiplier(world.rpgProfile, 'abyss_scavengers'),
        ),
        smuggledRelicsCount: world.runtime.systemic?.smuggledRelics.length ?? 0,
        fastTravelDestinations: listFastTravelDestinations(ws),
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
