import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { FriendChallenge } from '../core/challenge';
import type { GameController } from '../core/GameController';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { HudSnapshot } from '../core/types';
import { DEFAULT_CAMPAIGN_ACT_ID } from '../data/campaignActs';
import { GAME_TITLE } from '../data/gameIdentity';
import { TITLE_ACT_VIEWS } from '../data/titleTable';
import { registerModalNav } from '../engine/input/gamepadNavigation';
import { getReduceMotionPreference } from '../systems/atmosphereAndCamera';
import { PWAInstallButton } from './PWAInstallButton';
import { SettingsPanel } from './SettingsPanel';
import { MaraTableScene } from './title/MaraTableScene';
import { resolveTitleMenu, type TitleOptionId } from './title/titleMenu';
import './title/titleTable.css';

export interface TitleOverlayProps {
  hud: HudSnapshot;
  controller: GameController;
  challenge: FriendChallenge | null;
  runsPlayed: number;
  onOpenMultiplayer: () => void;
}

const [TITLE_NAME, TITLE_SUBNAME] = GAME_TITLE.split(': ');

/** The title is Mara's table: a room, a radio that is on, and four options. */
export const TitleOverlay: React.FC<TitleOverlayProps> = ({ hud, controller, challenge, runsPlayed, onOpenMultiplayer }) => {
  const [savedRun] = useState(() => controller.getSuspendSavePreview());
  const [showSettings, setShowSettings] = useState(false);
  const menu = useMemo(() => resolveTitleMenu({ savedRun, rpg: hud.rpg, runsPlayed, challenge }), [savedRun, hud.rpg, runsPlayed, challenge]);
  const [selected, setSelected] = useState<TitleOptionId>(menu.defaultOption);
  const navRef = useRef<HTMLElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  const traces = useMemo(() => {
    const memory = getNarrativeMemory();
    return {
      plates: memory.knownNames.length,
      corrections: hud.rpg?.campaignState?.completedActIds.length ?? 0,
      hotCoffee: savedRun !== null,
    };
  }, [hud.rpg?.campaignState?.completedActIds.length, savedRun]);

  const choose = (id: TitleOptionId): void => {
    controller.audio.unlock();
    if (id === 'coop') onOpenMultiplayer();
    else if (id === 'settings') setShowSettings(true);
    else if (id === 'new_campaign') {
      controller.selectCampaignAct(DEFAULT_CAMPAIGN_ACT_ID);
      if (!challenge) controller.rerollSeed();
      controller.enterCityHub(challenge?.seed);
    } else {
      // Two knocks: the living say "I am here".
      controller.audio.playRadioKnock();
      if (!savedRun || !controller.resumeSuspendedRun()) controller.enterCityHub();
    }
  };

  const focusOption = (id: TitleOptionId): void => {
    navRef.current?.querySelector<HTMLElement>(`[data-option="${id}"]`)?.focus();
  };

  useEffect(() => focusOption(menu.defaultOption), [menu.defaultOption]);

  useEffect(() => registerModalNav({
    id: showSettings ? 'title-settings' : 'title-menu',
    getContainer: () => (showSettings ? settingsRef.current : navRef.current),
    onClose: () => setShowSettings(false),
  }), [showSettings]);

  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (e) => {
    if (showSettings) {
      if (e.code !== 'Escape') return;
      setShowSettings(false);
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
      <MaraTableScene view={TITLE_ACT_VIEWS[menu.actId]} traces={traces} moving={!getReduceMotionPreference()} />
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/45 to-transparent" />

      <div
        className="absolute inset-y-0 left-0 flex flex-col justify-center gap-[5vh] py-4"
        style={{ paddingLeft: 'max(7.5vw, calc(var(--safe-left) + 20px))' }}
      >
        <h1 data-testid="game-title" aria-label={GAME_TITLE} className="m-0 leading-none title-option">
          <span className="block font-display text-[clamp(38px,9vh,76px)] tracking-[0.28em] text-[#ece3cf]">{TITLE_NAME.toUpperCase()}</span>
          <span className="block mt-3 text-[clamp(13px,2.4vh,20px)] tracking-[0.5em] text-[#a58a5c]">{TITLE_SUBNAME.toUpperCase()}</span>
        </h1>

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
      </div>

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
