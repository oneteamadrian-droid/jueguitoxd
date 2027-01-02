import React, { useEffect, useState } from 'react';
import type { GameController } from '../../core/GameController';
import type { HudSnapshot } from '../../core/types';
import { ShareSeedButton } from '../ShareSeedButton';
import { isOnlineMode } from '../../systems/localCoop';

interface SeedDeskPanelProps {
  hud: HudSnapshot;
  controller: GameController;
  /** Best score in today's shared challenge, or 0. */
  dailyBest: number;
}

/** Under the map: which route comes out next, the one everybody plays today, and how to hand it to a friend. */
export const SeedDeskPanel: React.FC<SeedDeskPanelProps> = ({ hud, controller, dailyBest }) => {
  const [seedInput, setSeedInput] = useState(hud.seed);
  useEffect(() => setSeedInput(hud.seed), [hud.seed]);

  return (
    <div data-testid="seed-desk" className="mt-3 pt-3 border-t border-[#2f2d29] flex flex-wrap items-center gap-2 text-left">
      <label className="flex items-center gap-2 bg-[#131416] border border-[#3a352c] px-3 min-h-[44px] text-[13px] text-[#a39e93]">
        Semilla
        <input
          type="text"
          value={seedInput}
          maxLength={12}
          onChange={(e) => setSeedInput(e.target.value.toUpperCase())}
          onBlur={() => { if (seedInput.trim()) controller.setSeed(seedInput); else setSeedInput(hud.seed); }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          className="w-[13ch] bg-transparent font-mono-tabular text-sm font-semibold text-[#ece3cf] focus:outline-none"
        />
      </label>
      <button type="button" data-testid="reroll-seed-button" onClick={() => controller.rerollSeed()} className="y2k-btn-ghost min-h-[44px] px-3 text-sm font-medium cursor-pointer">
        Otra
      </button>
      <ShareSeedButton seed={hud.seed} label="Compartir" />
      {!isOnlineMode(hud.multiplayerMode) && (
        <button type="button" data-testid="daily-button" onClick={() => controller.startDailyChallenge()} className="y2k-btn-ghost min-h-[44px] px-3 border-[#a47c43] text-sm font-medium cursor-pointer">
          Reto de hoy{dailyBest > 0 ? ` · tu marca: ${dailyBest.toLocaleString('es')}` : ''}
        </button>
      )}
      {hud.bestScore > 0 && (
        <span className="ml-auto text-[13px] text-[#c9973e]">
          Mejor marca: <span className="font-mono-tabular">{hud.bestScore.toLocaleString('es')}</span>
        </span>
      )}
    </div>
  );
};
