/**
 * City-Hub Station Modals (Cartographer's Campaign Map, Factions & Contracts Board,
 * and Act Crossroads Decision / Juramento Modal).
 * Strictly obeys mobileViewport.test.ts invariants:
 * - `.modal-backdrop-scroll` with `flex-col justify-start` (ZERO `justify-center`)
 * - `.modal-scroll-stage` (`min-h-full`) + inner `my-auto`
 * - Touch targets `>= 44px`.
 */
import React from 'react';
import { getCampaignActById, type CampaignActId, type CampaignRouteStyleId } from '../../data/campaignActs';
import { CAMPAIGN_CROSSROADS_MAP, isRetiredCrossroadsActId } from '../../data/campaignWorldLore';
import type { GameController } from '../../core/GameController';
import type { HudSnapshot } from '../../core/types';
import { REYES_NOTEBOOK_TEXTS } from '../../data/reyesNotebook';
import { CampaignMapPanel } from './CampaignMapPanel';
import { FactionContractsPanel } from './FactionContractsPanel';
import { LockerPanel } from './LockerPanel';
import { NameWallPanel } from './NameWallPanel';
import { ReyesNotebookPanel } from './ReyesNotebookPanel';
import { SeedDeskPanel } from './SeedDeskPanel';
import { useModalNav } from '../useGamepadUi';

export type ActiveHubModalKind = 'none' | 'cartographer' | 'contracts' | 'crossroads' | 'name_wall' | 'locker' | 'notebook';

type HubActionResult = { ok: boolean; reason?: string } | void;

interface HubStationModalsProps {
  modal: ActiveHubModalKind;
  hud: HudSnapshot;
  controller: GameController;
  dailyBest: number;
  onOpenAppearance: () => void;
  onOpenBlacksmith: () => void;
  onClose: () => void;
  onSelectAct: (actId: CampaignActId) => void;
  onSelectRouteStyle: (style: CampaignRouteStyleId) => void;
  onToggleEndgameModifier: (modId: string) => void;
  onLaunchExpedition: (actId: CampaignActId) => void;
  onAcceptContract: (contractId: string) => HubActionResult;
  onAbandonContract: (contractId: string) => boolean | void;
  onClaimContract: (contractId: string) => HubActionResult;
  onRerollContracts: () => HubActionResult;
  onCommitCrossroads: (crossroadsId: string, optionId: string) => void;
  onOpenCodex: () => void;
  onEtchStroke?: (progress: number) => void;
  notebookPage: number;
  onTurnNotebook: (page: number) => void;
}

export const HubStationModals: React.FC<HubStationModalsProps> = ({
  modal,
  hud,
  controller,
  dailyBest,
  onOpenAppearance,
  onOpenBlacksmith,
  onClose,
  onSelectAct,
  onSelectRouteStyle,
  onToggleEndgameModifier,
  onLaunchExpedition,
  onAcceptContract,
  onAbandonContract,
  onClaimContract,
  onRerollContracts,
  onCommitCrossroads,
  onOpenCodex,
  onEtchStroke,
  notebookPage,
  onTurnNotebook,
}) => {
  const navRef = useModalNav(`hub-modal-${modal}`, onClose, {
    enabled: modal !== 'none',
    onTabSwitch: modal === 'notebook' ? (dir) => onTurnNotebook(notebookPage + dir) : undefined,
  });
  if (modal === 'none') return null;

  const rawPendingActId = hud.hub?.pendingCrossroadsActId ?? hud.rpg?.campaignState?.pendingCrossroadsActId;
  const pendingActId = rawPendingActId && !isRetiredCrossroadsActId(rawPendingActId) ? rawPendingActId : null;
  const pendingAct = pendingActId ? getCampaignActById(pendingActId) : null;
  const rawCrossroads = pendingAct ? CAMPAIGN_CROSSROADS_MAP[pendingAct.crossroadsId] : null;
  const crossroads = rawCrossroads && !rawCrossroads.retired ? rawCrossroads : null;

  const title =
    modal === 'cartographer'
      ? 'El mapa de Orin'
      : modal === 'contracts'
        ? 'Tablón de contratos'
        : modal === 'name_wall'
          ? 'Muro de nombres'
          : modal === 'locker'
            ? 'Taquilla'
            : modal === 'notebook'
              ? REYES_NOTEBOOK_TEXTS.title
              : crossroads?.title ?? 'Encrucijada de campaña';

  const notebookEyebrow =
    REYES_NOTEBOOK_TEXTS.eyebrow.charAt(0) + REYES_NOTEBOOK_TEXTS.eyebrow.slice(1).toLowerCase();

  const eyebrow =
    modal === 'cartographer'
      ? 'Mesa del cartógrafo'
      : modal === 'contracts'
        ? 'Facciones de Amarra'
        : modal === 'name_wall'
          ? 'Piedra de Amarra'
          : modal === 'locker'
            ? 'Quién sale y con qué'
            : modal === 'notebook'
              ? notebookEyebrow
              : `Acto ${pendingAct?.roman ?? 'I'} · Decisión permanente`;

  return (
    <div
      data-testid={`hub-modal-${modal}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#05060b]/86"
    >
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start"
      >
        <div ref={navRef} className={`crucible-modal-shell w-full ${modal === 'notebook' ? 'max-w-2xl' : 'max-w-5xl'} p-4 sm:p-5 my-auto shrink-0`}>
          <div className="flex items-start justify-between gap-3 pb-3 mb-3 border-b border-[#2f2d29]">
            <div className="min-w-0">
              <div className="text-[13px] text-[#c9973e]">{eyebrow}</div>
              <h2 className="m-0 font-display font-semibold text-[22px] text-[#ece3cf] leading-tight mt-0.5">
                {title}
              </h2>
            </div>
            <button
              type="button"
              data-testid="close-hub-modal-button"
              onClick={onClose}
              className="y2k-btn-ghost min-w-[44px] min-h-[44px] px-3 text-sm cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>

          {modal === 'locker' && (
            <LockerPanel hud={hud} controller={controller} onOpenAppearance={onOpenAppearance} onOpenBlacksmith={onOpenBlacksmith} />
          )}

          {modal === 'cartographer' && (
            <CampaignMapPanel
              hud={hud}
              onSelectAct={onSelectAct}
              onSelectRouteStyle={onSelectRouteStyle}
              onToggleEndgameModifier={onToggleEndgameModifier}
              onLaunchExpedition={(actId) => {
                onClose();
                onLaunchExpedition(actId);
              }}
              onOpenCodex={() => {
                onClose();
                onOpenCodex();
              }}
            />
          )}

          {modal === 'cartographer' && !hud.isRemoteClient && <SeedDeskPanel hud={hud} controller={controller} dailyBest={dailyBest} />}

          {modal === 'contracts' && (
            <FactionContractsPanel
              hud={hud}
              onAcceptContract={onAcceptContract}
              onAbandonContract={onAbandonContract}
              onClaimContract={onClaimContract}
              onRerollContracts={onRerollContracts}
            />
          )}

          {modal === 'name_wall' && <NameWallPanel onEtchStroke={onEtchStroke} />}

          {modal === 'notebook' && (
            <ReyesNotebookPanel
              page={notebookPage}
              onTurnTo={onTurnNotebook}
              onReadPage={(index) => controller.readReyesNotebookPage(index)}
              onCorrect={() => controller.correctReyesReport()}
              onPencilStroke={() => controller.audio.playPencilStroke()}
            />
          )}

          {modal === 'crossroads' && crossroads && (
            <div className="flex flex-col gap-3 text-left">
              <p className="m-0 text-sm text-[#ece3cf] bg-[#131416] border-l-2 border-[#a47c43] p-3 leading-relaxed">
                {crossroads.prompt}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {crossroads.options.map((opt) => (
                  <div
                    key={opt.id}
                    className="bg-[#131416] border border-[#3a352c] p-4 flex flex-col gap-2"
                  >
                    <div className="font-display font-semibold text-lg text-[#ece3cf]">
                      {opt.name}
                    </div>
                    <div className="text-sm text-[#ece3cf] leading-snug">{opt.mechanicalTradeoff}</div>
                    <div className="text-[13px] text-[#c7bfae] leading-snug">{opt.narrativeConsequence}</div>
                    <div className="text-[13px] text-[#a58a5c]">Mapa: {opt.mapEffectLabel}</div>
                    <button
                      type="button"
                      data-testid={`choose-oath-${opt.id}`}
                      onClick={() => {
                        onCommitCrossroads(crossroads.id, opt.id);
                        onClose();
                      }}
                      className="y2k-btn-primary mt-auto min-h-[44px] px-4 py-2 font-display font-semibold text-sm cursor-pointer"
                    >
                      Sellar juramento
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
