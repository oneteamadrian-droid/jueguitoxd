import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { FriendChallenge } from '../core/challenge';
import type { GameController } from '../core/GameController';
import type { CampaignSlotId, CampaignSlotSummary } from '../core/save/campaignSlots';
import type { HudSnapshot } from '../core/types';
import { GAME_TITLE } from '../data/gameIdentity';
import { TITLE_ACT_VIEWS } from '../data/titleTable';
import { registerModalNav } from '../engine/input/gamepadNavigation';
import { getReduceMotionPreference } from '../systems/atmosphereAndCamera';
import { LocalCoopPanel } from './LocalCoopPanel';
import { PWAInstallButton } from './PWAInstallButton';
import { SettingsPanel } from './SettingsPanel';
import { MaraTableScene } from './title/MaraTableScene';
import {
  formatCampaignSlotRow,
  pickDefaultNewCampaignSlot,
  resolveTitleMenu,
  type TitleOptionId,
} from './title/titleMenu';
import './title/titleTable.css';

export interface TitleOverlayProps {
  hud: HudSnapshot;
  controller: GameController;
  challenge: FriendChallenge | null;
  runsPlayed: number;
  onOpenMultiplayer: () => void;
}

type SlotPanelMode = 'closed' | 'new_campaign' | 'switch';

const [TITLE_NAME, TITLE_SUBNAME] = GAME_TITLE.split(': ');

/** The title is Mara's table: a room, a radio that is on, and four options. */
export const TitleOverlay: React.FC<TitleOverlayProps> = ({ hud, controller, challenge, runsPlayed, onOpenMultiplayer }) => {
  const [activeSlotId, setActiveSlotId] = useState<CampaignSlotId>(() => controller.getActiveCampaignSlot());
  const [slots, setSlots] = useState<CampaignSlotSummary[]>(() => controller.listCampaignSlots());
  const [savedRun, setSavedRun] = useState(() => controller.getSuspendSavePreview());
  const [slotMode, setSlotMode] = useState<SlotPanelMode>('closed');
  const [confirmOverwriteSlot, setConfirmOverwriteSlot] = useState<CampaignSlotId | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showCoop, setShowCoop] = useState(false);

  const activeSlot = useMemo(
    () => slots.find((slot) => slot.slotId === activeSlotId) ?? slots[0] ?? null,
    [slots, activeSlotId],
  );
  const activeSlotIndex = useMemo(
    () => Math.max(0, slots.findIndex((slot) => slot.slotId === activeSlotId)),
    [slots, activeSlotId],
  );
  const anyOccupied = useMemo(() => slots.some((slot) => slot.occupied), [slots]);

  const effectiveRuns = activeSlot ? (activeSlot.occupied ? runsPlayed : 0) : runsPlayed;
  const menu = useMemo(
    () => resolveTitleMenu({ savedRun, rpg: hud.rpg, runsPlayed: effectiveRuns, challenge, activeSlot }),
    [savedRun, hud.rpg, effectiveRuns, challenge, activeSlot],
  );
  const [selected, setSelected] = useState<TitleOptionId>(menu.defaultOption);
  const navRef = useRef<HTMLElement | null>(null);
  const slotPanelRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  const traces = useMemo(() => ({
    plates: activeSlot?.restedNames ?? 0,
    corrections: activeSlot?.occupied ? (hud.rpg?.campaignState?.completedActIds.length ?? 0) : 0,
    hotCoffee: savedRun !== null,
  }), [activeSlot?.occupied, activeSlot?.restedNames, hud.rpg?.campaignState?.completedActIds.length, savedRun]);

  const refreshSlots = (): void => {
    setActiveSlotId(controller.getActiveCampaignSlot());
    setSlots(controller.listCampaignSlots());
    setSavedRun(controller.getSuspendSavePreview());
  };

  const closeSlotPanel = (): void => {
    setConfirmOverwriteSlot(null);
    setSlotMode('closed');
  };

  const choose = (id: TitleOptionId): void => {
    controller.audio.unlock();
    if (id === 'coop') setShowCoop(true);
    else if (id === 'settings') setShowSettings(true);
    else if (id === 'new_campaign') {
      if (!anyOccupied) {
        const target = pickDefaultNewCampaignSlot(slots, activeSlotId);
        controller.startNewCampaign(target, challenge?.seed);
      } else {
        setConfirmOverwriteSlot(null);
        setSlotMode('new_campaign');
      }
    } else {
      // Two knocks: the living say "I am here".
      controller.audio.playRadioKnock();
      if (!savedRun || !controller.resumeSuspendedRun()) controller.enterCityHub();
    }
  };

  const handleSlotPick = (slot: CampaignSlotSummary): void => {
    controller.audio.unlock();
    if (slotMode === 'switch') {
      controller.selectCampaignSlot(slot.slotId);
      refreshSlots();
      closeSlotPanel();
      return;
    }
    if (slot.occupied) {
      setConfirmOverwriteSlot(slot.slotId);
      return;
    }
    controller.startNewCampaign(slot.slotId, challenge?.seed);
  };

  const confirmStartNewInSlot = (slotId: CampaignSlotId): void => {
    controller.audio.unlock();
    setConfirmOverwriteSlot(null);
    controller.startNewCampaign(slotId, challenge?.seed);
  };

  const focusOption = (id: TitleOptionId): void => {
    navRef.current?.querySelector<HTMLElement>(`[data-option="${id}"]`)?.focus();
  };

  useEffect(() => {
    if (slotMode !== 'closed') return;
    setSelected(menu.defaultOption);
    focusOption(menu.defaultOption);
  }, [menu.defaultOption, activeSlotId, slotMode]);

  useEffect(() => registerModalNav({
    id: showSettings ? 'title-settings' : slotMode !== 'closed' ? 'title-slots' : 'title-menu',
    getContainer: () => (showSettings ? settingsRef.current : slotMode !== 'closed' ? slotPanelRef.current : navRef.current),
    onClose: () => {
      if (showSettings) setShowSettings(false);
      else if (confirmOverwriteSlot) setConfirmOverwriteSlot(null);
      else if (slotMode !== 'closed') setSlotMode('closed');
    },
  }), [showSettings, slotMode, confirmOverwriteSlot]);

  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (e) => {
    if (showCoop) {
      if (e.code !== 'Escape') return;
      setShowCoop(false);
    } else if (showSettings) {
      if (e.code !== 'Escape') return;
      setShowSettings(false);
    } else if (slotMode !== 'closed') {
      if (e.code !== 'Escape') return;
      if (confirmOverwriteSlot) setConfirmOverwriteSlot(null);
      else setSlotMode('closed');
    } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'KeyW' || e.code === 'KeyS') {
      const open = menu.options.filter((option) => !option.disabled);
      const step = e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : 1;
      const at = open.findIndex((option) => option.id === selected);
      focusOption(open[(at + step + open.length) % open.length].id);
    } else if (e.code === 'Enter' || e.code === 'Space') {
      if (!e.repeat) choose(selected);
    } else {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => keyHandler.current(e);
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return (
    <div data-testid="title-overlay" className="fixed inset-0 z-20 overflow-hidden bg-black select-none">
      <MaraTableScene view={TITLE_ACT_VIEWS[menu.actId]} traces={traces} focus={selected} moving={!getReduceMotionPreference()} />
      <div className="absolute inset-0 bg-gradient-to-r from-black/70 to-transparent to-50%" />

      <div
        className="absolute inset-y-0 left-0 flex flex-col justify-center gap-[5vh] py-4"
        style={{ paddingLeft: 'max(7.5vw, calc(var(--safe-left) + 20px))' }}
      >
        <h1 data-testid="game-title" aria-label={GAME_TITLE} className="m-0 leading-none title-option">
          <span className="block font-display text-[clamp(38px,9vh,76px)] tracking-[0.28em] text-[#ece3cf]">{TITLE_NAME.toUpperCase()}</span>
          <span className="block mt-3 text-[clamp(13px,2.4vh,20px)] tracking-[0.5em] text-[#a58a5c]">{TITLE_SUBNAME.toUpperCase()}</span>
        </h1>

        {slotMode === 'closed' ? (
          <div className="flex flex-col items-start gap-4">
            <nav ref={navRef} aria-label="Menú principal" className="flex flex-col items-start gap-1">
              {menu.options.map((option) => {
                const active = option.id === selected;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`title-${option.id}`}
                    data-option={option.id}
                    disabled={option.disabled}
                    onFocus={() => setSelected(option.id)}
                    onPointerEnter={(e) => { if (!option.disabled) e.currentTarget.focus(); }}
                    onClick={() => choose(option.id)}
                    className={`title-option min-h-[44px] bg-transparent border-0 p-0 text-left tracking-wide outline-none cursor-pointer disabled:cursor-default ${
                      active ? 'text-[#f6e7a8]' : option.disabled ? 'text-[#5b564c]' : 'text-[#a39e93]'
                    }`}
                  >
                    <span className="block text-[clamp(18px,3.2vh,27px)] leading-snug">{option.label}</span>
                    {active && <span className="block text-[clamp(12px,1.8vh,15px)] text-[#a58a5c]">{option.detail}</span>}
                  </button>
                );
              })}
            </nav>

            {anyOccupied && (
              <button
                type="button"
                data-testid="title-slot-switcher"
                onClick={() => setSlotMode('switch')}
                className="title-option min-h-[36px] bg-transparent border-0 p-0 text-left text-[clamp(12px,1.7vh,14px)] tracking-wider text-[#8c8475] hover:text-[#e5d8b0] focus:text-[#f6e7a8] outline-none cursor-pointer"
              >
                {`Ranura ${activeSlotIndex + 1} · Cambiar ranura`}
              </button>
            )}
          </div>
        ) : (
          <div
            ref={slotPanelRef}
            data-testid="title-slot-chooser"
            aria-label={slotMode === 'new_campaign' ? 'Elegir ranura para nueva campaña' : 'Elegir ranura'}
            className="flex flex-col items-start gap-2 max-w-md"
          >
            <p className="m-0 title-option text-[clamp(12px,1.8vh,15px)] tracking-[0.22em] uppercase text-[#a58a5c]">
              {slotMode === 'new_campaign' ? 'Nueva campaña · Elige ranura' : 'Ranuras de campaña'}
            </p>
            {slots.map((slot, index) => {
              const row = formatCampaignSlotRow(slot, index);
              const isCurrent = slot.slotId === activeSlotId;
              const confirming = slotMode === 'new_campaign' && confirmOverwriteSlot === slot.slotId;
              return (
                <div key={slot.slotId} className="flex flex-col items-start gap-1">
                  <button
                    type="button"
                    data-testid={`campaign-slot-${slot.slotId}`}
                    onClick={() => handleSlotPick(slot)}
                    className={`title-option min-h-[44px] bg-transparent border-0 p-0 text-left tracking-wide outline-none cursor-pointer ${
                      confirming || isCurrent ? 'text-[#f6e7a8]' : 'text-[#b5afa2] hover:text-[#f6e7a8] focus:text-[#f6e7a8]'
                    }`}
                  >
                    <span className="block text-[clamp(17px,2.8vh,23px)] leading-snug">
                      {row.label}{isCurrent ? ' · Activa' : ''}
                    </span>
                    <span className="block text-[clamp(12px,1.7vh,14px)] text-[#a58a5c]">{row.detail}</span>
                  </button>

                  {confirming && (
                    <div data-testid={`confirm-overwrite-${slot.slotId}`} className="flex flex-col items-start gap-1.5 pl-3 border-l border-[#a58a5c]/50">
                      <p className="m-0 title-option text-[clamp(12px,1.7vh,14px)] text-[#d8cfc0]">
                        Esta ranura guarda una campaña. Empezar aquí la borra.
                      </p>
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          data-testid="confirm-overwrite-slot"
                          onClick={() => confirmStartNewInSlot(slot.slotId)}
                          className="title-option min-h-[36px] bg-transparent border-0 p-0 text-[clamp(13px,1.8vh,15px)] text-[#f6e7a8] underline underline-offset-4 cursor-pointer"
                        >
                          Empezar de cero
                        </button>
                        <button
                          type="button"
                          data-testid="cancel-overwrite-slot"
                          onClick={() => setConfirmOverwriteSlot(null)}
                          className="title-option min-h-[36px] bg-transparent border-0 p-0 text-[clamp(13px,1.8vh,15px)] text-[#8c8475] hover:text-[#e5d8b0] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              data-testid="close-slot-chooser"
              onClick={closeSlotPanel}
              className="mt-2 title-option min-h-[40px] bg-transparent border-0 p-0 text-left text-[clamp(14px,2vh,17px)] text-[#8c8475] hover:text-[#e5d8b0] focus:text-[#f6e7a8] outline-none cursor-pointer"
            >
              Volver
            </button>
          </div>
        )}
      </div>

      {showCoop && (
        <LocalCoopPanel
          controller={controller}
          playing={false}
          onClose={() => setShowCoop(false)}
          onOpenOnline={() => { setShowCoop(false); onOpenMultiplayer(); }}
        />
      )}

      {showSettings && (
        <div
          data-testid="title-settings-modal"
          className="fixed inset-0 z-30 flex flex-col items-center justify-start modal-backdrop-scroll bg-black/80"
          onClick={(e) => { if (e.target === e.currentTarget) setShowSettings(false); }}
        >
          <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
            <div ref={settingsRef} className="y2k-frame w-full max-w-md p-4 my-auto shrink-0 flex flex-col gap-3">
              <h2 className="m-0 font-display text-xl text-[#e5dfd2]">Ajustes</h2>
              <SettingsPanel hud={hud} controller={controller} />
              <PWAInstallButton />
              <button type="button" data-testid="close-title-settings" onClick={() => setShowSettings(false)} className="y2k-btn-primary min-h-[44px] font-bold cursor-pointer">
                Volver
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
