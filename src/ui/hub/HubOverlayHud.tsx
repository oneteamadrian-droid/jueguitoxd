/**
 * Quiet Diegetic Amarra Overlay HUD & Station Modal Orchestrator:
 * - Restrained corner header: place name (`Amarra`), active Act/day context, and ONE `Campamento` drawer toggle (`Tab`/`P`)
 * - Quiet Amarra living-station beat card (`infirmary` / Bed 7, `brun_desk`, `square_kids`)
 * - Contextual [E] / touch interaction prompt for every physical Amarra station
 * - Hosts `HubCampDrawer` and `HubStationModals` without direct simulation or storage mutations.
 */
import React, { useCallback, useEffect, useState } from 'react';
import type { GameController } from '../../core/GameController';
import type { AmarraStationInteractionResult, HubStationId } from '../../core/hub/cityHubState';
import type { RunSavePreview } from '../../core/save/runSaveTypes';
import type { HudSnapshot } from '../../core/types';
import { isRetiredCrossroadsActId } from '../../data/campaignWorldLore';
import { resolveInputGlyph } from '../../systems/diegeticOnboarding';
import { CharacterCustomizer } from '../CharacterCustomizer';
import { resolvePreviewWeapon } from './LockerPanel';
import { CrucibleSeedBoardModal } from '../CrucibleSeedBoardModal';
import { isOnlineMode } from '../../systems/localCoop';
import { LocalCoopPanel } from '../LocalCoopPanel';
import { ResumeRunBanner } from '../ResumeRunBanner';
import { useInputGlyphMode, useModalNav } from '../useGamepadUi';
import { HubCampDrawer } from './HubCampDrawer';
import { HubStationModals, type ActiveHubModalKind } from './HubStationModals';

interface HubOverlayHudProps {
  hud: HudSnapshot;
  controller: GameController;
  isTouchMode: boolean;
  dailyBest: number;
  onOpenBlacksmith: () => void;
  onOpenBuildDrawer: () => void;
  onOpenCodex: () => void;
  onReturnToTitle: () => void;
  /** Lets the host hold radio transmissions while a Camp drawer or station modal is open. */
  onModalOpenChange?: (open: boolean) => void;
  /** Optional initial Campamento drawer state (used for deterministic SSR tests). */
  initialDrawerOpen?: boolean;
}

const BLOCKED_OVERLAY_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyE', 'KeyF', 'KeyQ', 'KeyC', 'KeyX', 'KeyV', 'KeyR', 'Digit1', 'Digit2',
]);

export const HubOverlayHud: React.FC<HubOverlayHudProps> = ({
  hud, controller, isTouchMode, dailyBest,
  onOpenBlacksmith, onOpenBuildDrawer, onOpenCodex, onReturnToTitle,
  onModalOpenChange, initialDrawerOpen = false,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(initialDrawerOpen);
  const [showAppearance, setShowAppearance] = useState(false);
  const [modal, setModal] = useState<ActiveHubModalKind>('none');
  const [notebookPage, setNotebookPage] = useState(0);
  const [activeBeat, setActiveBeat] = useState<AmarraStationInteractionResult | null>(null);
  const [showCrucibleBoard, setShowCrucibleBoard] = useState(false);
  const [showLocalCoop, setShowLocalCoop] = useState(false);
  const [savedRun, setSavedRun] = useState<RunSavePreview | null>(() => controller.getSuspendSavePreview());
  const hub = hud.hub;
  const glyphMode = useInputGlyphMode();

  const anyOverlayOpen = modal !== 'none' || drawerOpen || showCrucibleBoard || showLocalCoop || activeBeat !== null;
  useEffect(() => {
    onModalOpenChange?.(anyOverlayOpen);
    return () => onModalOpenChange?.(false);
  }, [anyOverlayOpen, onModalOpenChange]);

  const restoreGameplayFocus = useCallback(() => {
    controller.input.clearAll();
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [controller]);

  const openModal = useCallback((next: ActiveHubModalKind) => {
    restoreGameplayFocus();
    setDrawerOpen(false);
    setActiveBeat(null);
    if (next === 'notebook') setNotebookPage(controller.getReyesNotebookOpeningPage?.() ?? 0);
    setModal(next);
  }, [controller, restoreGameplayFocus]);

  const turnNotebookTo = useCallback((page: number) => {
    const pageCount = controller.getReyesNotebookPageCount?.() ?? 1;
    const target = Math.max(0, Math.min(pageCount - 1, page));
    if (target === notebookPage) return;
    setNotebookPage(target);
    controller.audio.playPageTurn();
  }, [controller, notebookPage]);

  const closeModal = useCallback(() => {
    setShowAppearance(false);
    setModal('none');
    restoreGameplayFocus();
  }, [restoreGameplayFocus]);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    restoreGameplayFocus();
  }, [restoreGameplayFocus]);

  const closeLocalCoop = useCallback(() => {
    setShowLocalCoop(false);
    restoreGameplayFocus();
  }, [restoreGameplayFocus]);

  const dismissBeat = useCallback(() => {
    setActiveBeat(null);
    restoreGameplayFocus();
  }, [restoreGameplayFocus]);

  useEffect(() => {
    if (hud.phase !== 'hub') {
      setDrawerOpen(false);
      setActiveBeat(null);
      closeModal();
    }
  }, [hud.phase, closeModal]);

  useEffect(() => {
    const unsub = controller.subscribeNotice((notice) => {
      if (notice.kind === 'amarra_beat') {
        setDrawerOpen(false);
        setModal('none');
        setActiveBeat(notice.beat);
        return;
      }
      if (notice.kind === 'toggle_map') { openModal('cartographer'); return; }
      if (notice.kind === 'toggle_build') { setActiveBeat(null); setDrawerOpen(true); return; }
      if (notice.kind !== 'hub_station') return;
      const station: HubStationId = notice.station;
      if (station === 'blacksmith_forge') { setDrawerOpen(false); onOpenBlacksmith(); }
      else if (station === 'contract_board') openModal('contracts');
      else if (station === 'cartographer_table') openModal('cartographer');
      else if (station === 'name_wall') openModal('name_wall');
      else if (station === 'locker') openModal('locker');
      else if (station === 'reyes_notebook') openModal('notebook');
    });
    return unsub;
  }, [controller, onOpenBlacksmith, openModal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (showLocalCoop) {
        // The keys belong to the panel: Amarra does not hear them.
        if (e.code === 'Escape') closeLocalCoop();
        e.stopImmediatePropagation();
      } else if (e.code === 'Escape') {
        if (modal !== 'none') {
          e.preventDefault(); e.stopImmediatePropagation();
          if (showAppearance) setShowAppearance(false); else closeModal();
        } else if (activeBeat) {
          e.preventDefault(); e.stopImmediatePropagation(); dismissBeat();
        } else if (drawerOpen) {
          e.preventDefault(); e.stopImmediatePropagation(); closeDrawer();
        }
      } else if ((e.code === 'Tab' || e.code === 'KeyP') && !e.repeat) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (modal !== 'none') closeModal();
        setActiveBeat(null);
        setDrawerOpen((open) => { if (open) restoreGameplayFocus(); return !open; });
      } else if (e.code === 'KeyM') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (modal === 'cartographer') closeModal(); else openModal('cartographer');
      } else if (e.code === 'KeyJ') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (modal === 'contracts') closeModal(); else openModal('contracts');
      } else if ((modal !== 'none' || drawerOpen || activeBeat !== null) && BLOCKED_OVERLAY_KEYS.has(e.code)) {
        if (e.code === 'Space') e.preventDefault();
        if (modal === 'notebook' && !e.repeat) {
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') turnNotebookTo(notebookPage - 1);
          else if (e.code === 'ArrowRight' || e.code === 'KeyD') turnNotebookTo(notebookPage + 1);
        }
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [modal, drawerOpen, activeBeat, showAppearance, showLocalCoop, closeLocalCoop, closeModal, closeDrawer, dismissBeat, openModal, restoreGameplayFocus, notebookPage, turnNotebookTo]);

  const beatRef = useModalNav('hub-amarra-beat', dismissBeat, { enabled: activeBeat !== null && modal === 'none' && !drawerOpen });

  if (!hub) return null;

  const near = hub.nearStation;
  const dummy = hub.dummy;
  const showDummyTelemetry = dummy.dps > 0 || dummy.lastHit > 0 || near?.id === 'training_dummy';
  const dayNumber = Math.max(1, (hub.expeditionsLogged ?? 0) + 1);
  const campAttention =
    (hub.claimableContractsCount ?? 0) > 0 ||
    Boolean(hub.bed7Active) ||
    Boolean(hud.decisions?.departureBlessingAvailable);

  return (
    <>
      <div
        data-testid="city-hub-hud"
        className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2.5 sm:p-3.5 select-none"
        style={{
          paddingTop: 'max(10px, var(--safe-top))',
          paddingLeft: 'max(12px, var(--safe-left))',
          paddingRight: 'max(12px, var(--safe-right))',
        }}
      >
        <div className="pointer-events-auto flex flex-col gap-1.5 max-w-[340px]">
          <div className="bg-[#0e0f11]/92 border border-[#3a352c] px-3 py-2 flex items-center gap-2.5">
            <div className="min-w-0">
              <div className="text-[13px] text-[#c9973e]">
                Amarra · Jornada {dayNumber}{hub.activeRouteLabel ? ` · ${hub.activeRouteLabel}` : ''}
              </div>
              <div className="font-display font-semibold text-[15px] text-[#ece3cf] leading-tight">
                Acto {hub.selectedActRoman}: {hub.selectedActName}
              </div>
            </div>
            {hub.pendingCrossroadsActId && !isRetiredCrossroadsActId(hub.pendingCrossroadsActId) && (
              <button
                type="button"
                data-testid="open-crossroads-banner-button"
                onClick={() => openModal('crossroads')}
                className="y2k-btn-primary min-h-[44px] px-3 py-1 text-[13px] font-medium cursor-pointer shrink-0"
              >
                Juramento
              </button>
            )}
          </div>

          {hud.decisions?.hubDialogueLine && !activeBeat && (
            <div className="bg-[#0e0f11]/92 border border-[#2f2d29] px-3 py-1.5 text-[13px] text-[#ece3cf]">
              {hud.decisions.hubDialogueLine}
            </div>
          )}

          {savedRun && hud.multiplayerMode === 'solo' && (
            <ResumeRunBanner
              preview={savedRun}
              onResume={() => controller.resumeSuspendedRun()}
              onDiscard={() => { controller.discardSuspendedRun(); setSavedRun(null); }}
            />
          )}
        </div>

        <div className="pointer-events-auto flex items-center">
          <button
            type="button"
            data-testid="hub-camp-drawer-toggle"
            aria-expanded={drawerOpen}
            onClick={() => { setActiveBeat(null); setDrawerOpen((open) => !open); }}
            className={`min-h-[44px] px-3.5 py-1.5 bg-[#0e0f11]/92 hover:bg-[#1a1a1b] border hover:border-[#a47c43] text-[#ece3cf] text-sm font-medium cursor-pointer flex items-center gap-2 transition-colors ${
              campAttention ? 'border-[#a47c43]' : 'border-[#3a352c]'
            }`}
          >
            <span>Campamento</span>
            {!isTouchMode && <span className="text-[13px] text-[#a39e93]">[{resolveInputGlyph('TAB', glyphMode)}]</span>}
          </button>
        </div>
      </div>

      {showDummyTelemetry && modal === 'none' && !drawerOpen && !activeBeat && (
        <div
          data-testid="hub-dummy-telemetry"
          className="pointer-events-none fixed right-3 top-[74px] z-20 bg-[#0e0f11]/94 border border-[#3a352c] px-3 py-2 text-[13px] text-left max-w-[280px] hidden sm:block"
        >
          <div className="text-[#c9973e] font-medium">Maniquí · Runas: {dummy.activeRuneCount}</div>
          <div className="text-[#ece3cf] font-semibold font-mono-tabular mt-0.5">
            Daño/s {dummy.dps} · Último {dummy.lastHit}{dummy.lastHitWasClamped ? ' (14%)' : ''} · Crítico {dummy.critRatePct}%
          </div>
          {dummy.activeDoctrineNames.length > 0 && <div className="text-[#c7bfae] mt-0.5">{dummy.activeDoctrineNames.slice(0, 2).join(' · ')}</div>}
          {dummy.activeStatuses.length > 0 && <div className="text-[#a58a5c] mt-0.5">Estados: {dummy.activeStatuses.join(' · ')}</div>}
        </div>
      )}

      {activeBeat && modal === 'none' && !drawerOpen && (
        <div className="pointer-events-none fixed inset-x-0 z-20 flex justify-center px-3" style={{ bottom: isTouchMode ? '134px' : '24px' }}>
          <div ref={beatRef} data-gamepad-nav-root="true" data-testid="hub-amarra-beat-card" className="pointer-events-auto w-full max-w-lg bg-[#0e0f11]/96 border border-[#3a352c] px-4 py-3 text-left flex flex-col gap-2 shadow-2xl">
            <div className="text-[13px] font-medium text-[#c9973e]">{activeBeat.title}</div>
            <div className="space-y-1 text-sm text-[#ece3cf] leading-relaxed">
              {activeBeat.lines.map((line) => <p key={line} className="m-0">{line}</p>)}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                data-testid="dismiss-amarra-beat-button"
                onClick={dismissBeat}
                className="y2k-btn-ghost min-h-[44px] px-3 py-1 text-sm cursor-pointer"
              >
                Seguir
              </button>
            </div>
          </div>
        </div>
      )}

      {near && modal === 'none' && !drawerOpen && !activeBeat && (
        <div className="pointer-events-none fixed inset-x-0 z-20 flex justify-center px-3" style={{ bottom: isTouchMode ? '134px' : '22px' }}>
          <button
            type="button"
            data-testid="hub-station-interact-prompt"
            onClick={() => controller.interactHubStation(near.id)}
            className="pointer-events-auto min-h-[48px] px-4 py-2 bg-[#0e0f11]/95 border border-[#a47c43] flex items-center gap-3 cursor-pointer"
          >
            <span className="px-2 py-0.5 text-[13px] font-semibold bg-[#33270f] border border-[#a47c43] text-[#ece3cf]">
              {isTouchMode ? 'Tocar' : `[${resolveInputGlyph('E', glyphMode)}]`}
            </span>
            <div className="text-left">
              <div className="font-display font-semibold text-sm text-[#ece3cf] leading-tight">{near.name}</div>
              <div className="text-[13px] text-[#c7bfae]">
                {near.id === 'expedition_portal' && isOnlineMode(hud.multiplayerMode) && hub.portal.totalPlayers > 1
                  ? `Escuadra lista: ${hub.portal.readySlots.length}/${hub.portal.totalPlayers}${hub.portal.countdownSec > 0 ? ` (${hub.portal.countdownSec}s)` : ''}`
                  : near.actionHint}
              </div>
            </div>
          </button>
        </div>
      )}

      {drawerOpen && modal === 'none' && (
        <HubCampDrawer
          hud={hud}
          onClose={closeDrawer}
          onOpenMap={() => openModal('cartographer')}
          onOpenArmory={() => { closeDrawer(); onOpenBuildDrawer(); }}
          onOpenLocker={() => openModal('locker')}
          onOpenForge={() => { closeDrawer(); onOpenBlacksmith(); }}
          onOpenNameWall={() => openModal('name_wall')}
          onOpenNotebook={() => openModal('notebook')}
          onOpenContracts={() => openModal('contracts')}
          onOpenCodex={() => { closeDrawer(); onOpenCodex(); }}
          onOpenInfirmary={() => { closeDrawer(); controller.interactHubStation('infirmary'); }}
          onOpenBrunDesk={() => { closeDrawer(); controller.interactHubStation('brun_desk'); }}
          onOpenCrucibleBoard={() => { closeDrawer(); setShowCrucibleBoard(true); }}
          onDispatchDecision={(action) => controller.handleDecisionAction(action)}
          onOpenLocalCoop={() => { closeDrawer(); setShowLocalCoop(true); }}
          onReturnToTitle={() => { closeDrawer(); onReturnToTitle(); }}
        />
      )}

      {showLocalCoop && (
        <LocalCoopPanel controller={controller} playing={hud.multiplayerMode === 'local'} onClose={closeLocalCoop} />
      )}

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
          weapon={resolvePreviewWeapon(hud)}
          classId={hud.rpg?.selectedClassId}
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
