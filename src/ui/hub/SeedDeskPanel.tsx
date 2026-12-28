import React, { useEffect, useState } from 'react';
import type { GameController } from '../../core/GameController';
import type { HudSnapshot } from '../../core/types';
import { ShareSeedButton } from '../ShareSeedButton';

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
    <div data-testid="seed-desk" className="mt-3 pt-3 border-t border-[#2c303a] flex flex-wrap items-center gap-2 text-left">
      <label className="flex items-center gap-2 bg-[#0c0d11] border border-[#4a4e59] px-3 min-h-[44px] text-xs text-[#9b968a]">
        Semilla
        <input
          type="text"
          value={seedInput}
          maxLength={12}
          onChange={(e) => setSeedInput(e.target.value.toUpperCase())}
          onBlur={() => { if (seedInput.trim()) controller.setSeed(seedInput); else setSeedInput(hud.seed); }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          className="w-[13ch] bg-transparent font-mono text-sm font-bold text-[#e5dfd2] tracking-[0.12em] focus:outline-none"
        />
      </label>
      <button type="button" data-testid="reroll-seed-button" onClick={() => controller.rerollSeed()} className="y2k-btn-ghost min-h-[44px] px-3 text-xs font-bold cursor-pointer">
        Otra
      </button>
      <ShareSeedButton seed={hud.seed} label="Compartir" />
      {hud.multiplayerMode === 'solo' && (
        <button type="button" data-testid="daily-button" onClick={() => controller.startDailyChallenge()} className="y2k-btn-ghost min-h-[44px] px-3 border-[#c9973e]/80 text-xs font-bold cursor-pointer">
          Reto de hoy{dailyBest > 0 ? ` · tu marca: ${dailyBest.toLocaleString('es')}` : ''}
        </button>
      )}
      {hud.bestScore > 0 && <span className="ml-auto text-xs text-[#c9973e]">Récord: {hud.bestScore.toLocaleString('es')}</span>}
    </div>
  );
};
