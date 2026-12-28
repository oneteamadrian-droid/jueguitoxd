/**
 * Lightweight City-Hub HUD & Station Modal Orchestrator (offloading App.tsx):
 * - Top Citadel bar: selected Act, Hub Evolution Tier, active contracts & quick drawer/modal triggers
 * - Live Training Dummy DPS / Doctrines / Runes telemetry pill
 * - Contextual [E] / touch interaction button for every physical Hub station
 * - Hosts HubStationModals (Cartographer Map, Factions/Contracts Board, Crossroads Decisions).
 */
import React, { useCallback, useEffect, useState } from 'react';
import type { GameController } from '../../core/GameController';
import type { HudSnapshot } from '../../core/types';
import type { HubStationId } from '../../core/hub/cityHubState';
import { countLoosePages, getOpeningPage } from '../../core/narrative/reyesNotebook';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { TACTICAL_CONTRACT_MAP } from '../../data/factionContracts';
import { CRUCIBLE_REGION_1_ID, REGION_2_CODEX_UNLOCK_THRESHOLD, VOLTAIC_SANCTUM_2_ID } from '../../core/save/worldSaveTypes';
import type { RunSavePreview } from '../../core/save/runSaveTypes';
import { CharacterCustomizer } from '../CharacterCustomizer';
import { ResumeRunBanner } from '../ResumeRunBanner';
import { HubWorldBackboneBar } from '../hud/WorldBackboneModals';
import { CrucibleSeedBoardModal } from '../CrucibleSeedBoardModal';
import { HubStationModals, type ActiveHubModalKind } from './HubStationModals';

interface HubOverlayHudProps {
  hud: HudSnapshot;
  controller: GameController;
  isTouchMode: boolean;
  dailyBest: number;
  onOpenBlacksmith: () => void;
  onOpenBuildDrawer: () => void;
  onOpenCodex: () => void;
  onOpenWorldMap?: () => void;
  onReturnToTitle: () => void;
  /** Lets the host hold radio transmissions while a Hub modal is open. */
  onModalOpenChange?: (open: boolean) => void;
}

export const HubOverlayHud: React.FC<HubOverlayHudProps> = ({
  hud,
  controller,
  isTouchMode,
  dailyBest,
  onOpenBlacksmith,
  onOpenBuildDrawer,
  onOpenCodex,
  onOpenWorldMap,
  onReturnToTitle,
  onModalOpenChange,
}) => {
  const [showAppearance, setShowAppearance] = useState(false);
  const [modal, setModal] = useState<ActiveHubModalKind>('none');
  const [notebookPage, setNotebookPage] = useState(0);
  const [showCrucibleBoard, setShowCrucibleBoard] = useState(false);
  const [savedRun, setSavedRun] = useState<RunSavePreview | null>(() => controller.getSuspendSavePreview());
  const hub = hud.hub;

  const anyModalOpen = modal !== 'none' || showCrucibleBoard; // The appearance editor opens over the locker.
  useEffect(() => {
    onModalOpenChange?.(anyModalOpen);
    return () => onModalOpenChange?.(false);
  }, [anyModalOpen, onModalOpenChange]);

  const restoreGameplayFocus = useCallback(() => {
    controller.input.clearAll();
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [controller]);

  const openModal = useCallback(
    (next: ActiveHubModalKind) => {
      restoreGameplayFocus();
      if (next === 'notebook') setNotebookPage(getOpeningPage(getNarrativeMemory()));
      setModal(next);
    },
    [restoreGameplayFocus],
  );

  const turnNotebookTo = useCallback(
    (page: number) => {
      const target = Math.max(0, Math.min(countLoosePages(getNarrativeMemory()) - 1, page));
      if (target === notebookPage) return;
      setNotebookPage(target);
      controller.audio.playPageTurn();
    },
    [controller, notebookPage],
  );

  const closeModal = useCallback(() => {
    setShowAppearance(false);
    setModal('none');
    restoreGameplayFocus();
  }, [restoreGameplayFocus]);

  useEffect(() => {
    if (hud.phase !== 'hub') closeModal();
  }, [hud.phase, closeModal]);

  // Listen to physical [E] station triggers emitted from GameController
  useEffect(() => {
    const unsub = controller.subscribeNotice((notice) => {
      if (notice.kind !== 'hub_station') return;
      const station: HubStationId = notice.station;
      if (station === 'blacksmith_forge') onOpenBlacksmith();
      else if (station === 'contract_board') openModal('contracts');
      else if (station === 'cartographer_table') openModal('cartographer');
      else if (station === 'name_wall') openModal('name_wall');
      else if (station === 'locker') openModal('locker');
      else if (station === 'reyes_notebook') openModal('notebook');
    });
    return unsub;
  }, [controller, onOpenBlacksmith, openModal]);

  // Keyboard shortcuts inside Hub (J = Contracts, M = Campaign Map, Esc = close Hub modal)
  useEffect(() => {
    const blockedWhileModalOpen = new Set([
      'KeyW', 'KeyA', 'KeyS', 'KeyD',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Space', 'KeyE', 'KeyF', 'KeyQ', 'KeyC', 'KeyX', 'KeyV', 'KeyR', 'Digit1', 'Digit2',
    ]);
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Escape' && modal !== 'none') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (showAppearance) setShowAppearance(false);
        else closeModal();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (modal === 'cartographer') closeModal();
        else openModal('cartographer');
      } else if (e.code === 'KeyJ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (modal === 'contracts') closeModal();
        else openModal('contracts');
      } else if (modal !== 'none' && blockedWhileModalOpen.has(e.code)) {
        if (e.code === 'Space') e.preventDefault();
        // Not on repeat: whoever walks up to it holding a key does not skip pages.
        if (modal === 'notebook' && !e.repeat) {
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') turnNotebookTo(notebookPage - 1);
          else if (e.code === 'ArrowRight' || e.code === 'KeyD') turnNotebookTo(notebookPage + 1);
        }
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [modal, showAppearance, closeModal, openModal, notebookPage, turnNotebookTo]);

  if (!hub) return null;

  const activeContracts = hud.rpg?.activeContracts ?? [];
  const near = hub.nearStation;
  const dummy = hub.dummy;
  const showDummyTelemetry = dummy.dps > 0 || dummy.lastHit > 0 || near?.id === 'training_dummy';

  return (
    <>
      {/* Top Citadel Header Bar */}
      <div
        data-testid="city-hub-hud"
        className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-2 sm:p-3 select-none"
        style={{
          paddingTop: 'max(8px, var(--safe-top))',
          paddingLeft: 'max(10px, var(--safe-left))',
          paddingRight: 'max(10px, var(--safe-right))',
        }}
      >
        {/* Left: Citadel Act & Active Contracts */}
        <div className="pointer-events-auto flex flex-col gap-1.5 max-w-[330px]">
          <div className="y2k-cut-sm bg-[#090b10]/90 border px-3 py-1.5 flex items-center gap-2.5" style={{ borderColor: hub.selectedActAccent }}>
            <div>
              <div className="font-mono text-[9px] font-bold uppercase text-[#c9973e]">
                AMARRA · NIVEL {hub.evolutionTier}/5 · {hub.unlockedNpcCount} RESIDENTES
              </div>
              <div className="font-display font-bold text-sm uppercase text-[#e5dfd2] leading-tight">
                Acto {hub.selectedActRoman}: {hub.selectedActName}
              </div>
            </div>
            {hub.pendingCrossroadsActId && (
              <button
                type="button"
                data-testid="open-crossroads-banner-button"
                onClick={() => openModal('crossroads')}
                className="y2k-btn-primary min-h-[44px] px-2.5 py-1 font-mono text-[10px] font-bold uppercase cursor-pointer shrink-0"
              >
                ✦ Juramento
              </button>
            )}
          </div>

          {hud.decisions?.worldBackbone?.conqueredRegions.includes('crucible_region_1') && (
            <div className="bg-[#211907]/95 border border-[#fde047] px-2.5 py-1 font-mono text-[10px] font-bold text-[#fde047]">
              ♛ ESTANDARTE DE VICTORIA · LAS TIERRAS DEL CRISOL CONQUISTADAS
            </div>
          )}

          {hud.decisions?.hubDialogueLine && (
            <div className="bg-[#0b0f18]/90 border border-[#c9973e]/70 px-2.5 py-1 font-mono text-[10px] text-[#fde047]">
              {hud.decisions.hubDialogueLine}
            </div>
          )}

          {!hud.isRemoteClient && (
            <HubWorldBackboneBar
              backbone={hud.decisions?.worldBackbone}
              onDispatch={(action) => controller.handleDecisionAction(action)}
            />
          )}

          {savedRun && hud.multiplayerMode === 'solo' && (
            <ResumeRunBanner
              preview={savedRun}
              onResume={() => controller.resumeSuspendedRun()}
              onDiscard={() => {
                controller.discardSuspendedRun();
                setSavedRun(null);
              }}
            />
          )}

          {!isTouchMode && activeContracts.length > 0 && (
            <div className="bg-[#090b10]/85 border border-[#323642] px-2.5 py-1.5 flex flex-col gap-1">
              {activeContracts.map((c) => {
                const def = TACTICAL_CONTRACT_MAP[c.contractId];
                if (!def) return null;
                return (
                  <div key={c.contractId} className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className={c.completed ? 'text-[#fbbf24] font-bold truncate' : 'text-[#dad5c7] truncate'}>
                      {c.completed ? '✓' : '▸'} {def.title}
                    </span>
                    <span className="text-[#2ea893] font-bold tabular-nums shrink-0">
                      {c.progress}/{c.target}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Quick Hub Actions */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          {!hud.isRemoteClient && hud.decisions?.departureBlessingAvailable && (
            <button
              type="button"
              data-testid="hub-departure-blessing-button"
              onClick={() => controller.handleDecisionAction({ kind: 'claim_departure_blessing' })}
              className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#22170a]/95 border border-[#fde047] text-[#fde047] font-mono text-[11px] font-bold uppercase cursor-pointer"
            >
              ✦ Bendición
            </button>
          )}
          {!hud.isRemoteClient && (
            <button
              type="button"
              data-testid="hub-enter-outskirts-button"
              onClick={() => controller.enterWorldRegion()}
              className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#141a29]/90 border border-[#38bdf8]/85 text-[#7dd3fc] font-mono text-[11px] font-bold uppercase cursor-pointer"
            >
              ⛰ Crisol R1
            </button>
          )}
          {!hud.isRemoteClient &&
            (hud.decisions?.worldBackbone?.conqueredRegions.includes(CRUCIBLE_REGION_1_ID) ||
              (hud.decisions?.worldBackbone?.codexCount ?? 0) >= REGION_2_CODEX_UNLOCK_THRESHOLD) && (
              <button
                type="button"
                data-testid="hub-enter-voltaic-r2-button"
                onClick={() => controller.enterWorldRegion(VOLTAIC_SANCTUM_2_ID)}
                className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#11192f]/95 border border-[#c084fc]/85 text-[#e9d5ff] font-mono text-[11px] font-bold uppercase cursor-pointer"
              >
                ⚡ Sagrario R2
              </button>
            )}
          {onOpenWorldMap && (
            <button
              type="button"
              data-testid="hub-open-world-map-button"
              onClick={onOpenWorldMap}
              className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#121625]/90 border border-[#fb923c]/85 text-[#fdba74] font-mono text-[11px] font-bold uppercase cursor-pointer"
            >
              🗺 Mapa R1
            </button>
          )}
          {hud.decisions?.worldBackbone?.crucibleEndgame && (
            <button
              type="button"
              data-testid="hub-open-crucible-board-button"
              onClick={() => setShowCrucibleBoard(true)}
              className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#1f0c29]/90 border border-[#e879f9]/85 text-[#f5d0fe] font-mono text-[11px] font-bold uppercase cursor-pointer"
            >
              ◈ Crisol ({hud.decisions.worldBackbone.crucibleEndgame.crucibleLevel})
            </button>
          )}
          <button
            type="button"
            data-testid="hub-open-map-button"
            onClick={() => openModal('cartographer')}
            className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#0b1716]/90 border border-[#2ea893]/85 text-[#34d399] font-mono text-[11px] font-bold uppercase cursor-pointer"
          >
            🧭 Mapa
          </button>
          <button
            type="button"
            data-testid="hub-open-contracts-button"
            onClick={() => openModal('contracts')}
            className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#1b150a]/90 border border-[#c9973e]/85 text-[#fbbf24] font-mono text-[11px] font-bold uppercase cursor-pointer"
          >
            📜 Contratos{hub.claimableContractsCount > 0 ? ` (${hub.claimableContractsCount}!)` : ''}
          </button>
          <button
            type="button"
            data-testid="hub-open-build-button"
            onClick={onOpenBuildDrawer}
            className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#0d0f15]/90 border border-[#5a5f6b] text-[#e5dfd2] font-mono text-[11px] font-bold uppercase cursor-pointer"
          >
            ⛨ Build
          </button>
          <button
            type="button"
            onClick={onOpenCodex}
            className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#0d0f15]/90 border border-[#5a5f6b] text-[#c9973e] font-mono text-[11px] font-bold uppercase cursor-pointer hidden sm:inline-flex items-center"
          >
            ◈ Códice
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="y2k-cut-sm min-h-[44px] px-2.5 py-1 bg-[#0d0f15]/90 border border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2] font-mono text-[11px] font-bold uppercase cursor-pointer"
          >
            Título
          </button>
        </div>
      </div>

      {/* Live Training Dummy Telemetry Strip */}
      {showDummyTelemetry && modal === 'none' && (
        <div
          data-testid="hub-dummy-telemetry"
          className="pointer-events-none fixed right-3 top-[74px] z-20 bg-[#090b10]/90 border border-[#f43f5e]/80 px-3 py-2 font-mono text-[10px] text-left max-w-[235px] hidden sm:block"
        >
          <div className="text-[#f43f5e] font-bold uppercase">
            ◎ MANIQUÍ ({dummy.mode.toUpperCase()}) · RUNAS {dummy.activeRuneCount}
          </div>
          <div className="text-[#fbbf24] font-bold text-xs tabular-nums mt-0.5">
            DPS {dummy.dps} · ÚLT {dummy.lastHit}{dummy.lastHitWasClamped ? ' (14%)' : ''} · CRÍT {dummy.critRatePct}%
          </div>
          {dummy.activeDoctrineNames.length > 0 && (
            <div className="text-[#c084fc] truncate mt-0.5">
              {dummy.activeDoctrineNames.slice(0, 2).join(' · ')}
            </div>
          )}
          {dummy.activeStatuses.length > 0 && (
            <div className="text-[#38bdf8] mt-0.5">Estados: {dummy.activeStatuses.join(' · ')}</div>
          )}
        </div>
      )}

      {/* Contextual Bottom Station Prompt (clickable & touch-friendly >= 48px) */}
      {near && modal === 'none' && (
        <div
          className="pointer-events-none fixed inset-x-0 z-20 flex justify-center px-3"
          style={{ bottom: isTouchMode ? '134px' : '22px' }}
        >
          <button
            type="button"
            data-testid="hub-station-interact-prompt"
            onClick={() => controller.interactHubStation(near.id)}
            className="pointer-events-auto y2k-frame min-h-[48px] px-4 py-2 bg-[#090b10]/95 flex items-center gap-3 cursor-pointer"
            style={{ borderColor: near.accentColor }}
          >
            <span
              className="px-2 py-0.5 font-mono text-xs font-extrabold text-[#060609]"
              style={{ backgroundColor: near.accentColor }}
            >
              {isTouchMode ? 'TOCAR' : 'E'}
            </span>
            <div className="text-left">
              <div className="font-display font-bold text-sm uppercase text-[#e5dfd2] leading-tight">
                {near.glyph} {near.name}
              </div>
              <div className="font-mono text-[10px] text-[#b5afa2]">
                {near.id === 'expedition_portal' && hub.portal.totalPlayers > 1
                  ? `Escuadrón listo: ${hub.portal.readySlots.length}/${hub.portal.totalPlayers}${hub.portal.countdownSec > 0 ? ` (${hub.portal.countdownSec}s)` : ''}`
                  : near.actionHint}
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Station Modals */}
      <HubStationModals
        modal={modal}
        hud={hud}
        controller={controller}
        dailyBest={dailyBest}
        onOpenAppearance={() => setShowAppearance(true)}
        onOpenBlacksmith={() => { closeModal(); onOpenBlacksmith(); }}
        onClose={closeModal}
        onSelectAct={(actId) => controller.selectCampaignAct(actId)}
        onSelectRouteStyle={(style) => controller.selectCampaignRouteStyle(style)}
        onToggleEndgameModifier={(modId) => controller.toggleEndgameModifier(modId)}
        onLaunchExpedition={(actId) => controller.launchExpeditionFromHub(actId)}
        onAcceptContract={(cid) => controller.acceptHubContract(cid)}
        onAbandonContract={(cid) => controller.abandonHubContract(cid)}
        onClaimContract={(cid) => controller.claimHubContract(cid)}
        onRerollContracts={() => controller.rerollHubContracts()}
        onCommitCrossroads={(cid, oid) => controller.commitCrossroadsDecision(cid, oid)}
        onOpenCodex={onOpenCodex}
        onEtchStroke={(p) => controller.audio.playEchoEtchStroke(p)}
        notebookPage={notebookPage}
        onTurnNotebook={turnNotebookTo}
      />

      {showAppearance && modal === 'locker' && (
        <CharacterCustomizer
          appearance={hud.appearance}
          onChange={(next) => controller.setCharacterAppearance(next)}
          onClose={() => setShowAppearance(false)}
        />
      )}

      {showCrucibleBoard && hud.decisions?.worldBackbone?.crucibleEndgame && (
        <CrucibleSeedBoardModal
          crucible={hud.decisions.worldBackbone.crucibleEndgame}
          isRemoteClient={hud.isRemoteClient}
          onDispatch={(action) => controller.handleDecisionAction(action)}
          onClose={() => setShowCrucibleBoard(false)}
        />
      )}
    </>
  );
};
