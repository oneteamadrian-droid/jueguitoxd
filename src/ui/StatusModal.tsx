import React from 'react';
import type { HudSnapshot } from '../core/types';
import { PWAInstallButton } from './PWAInstallButton';
import { ShareSeedButton } from './ShareSeedButton';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnToTitle,
}) => {
  if (hud.phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-5 sm:p-6"
        style={{ backgroundColor: 'rgba(7, 11, 19, 0.82)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-modal-title"
      >
        <div className="w-full max-w-md rounded-xl bg-[#0f1728] border border-slate-700/90 p-6 sm:p-7 shadow-2xl">
          <h2 id="pause-modal-title" className="font-display font-bold text-2xl text-slate-50 mb-1">
            Paused
          </h2>
          <p className="text-sm text-slate-400 mb-6 font-mono-tabular">
            Floor {hud.floorNumber} · Room {hud.roomNumber} · Seed {hud.seed}
          </p>

          <div className="grid grid-cols-2 gap-3 mb-6">
            <div className="rounded-lg bg-[#0a101d] border border-slate-800 p-3.5">
              <div className="text-xs text-slate-400">Score</div>
              <div className="font-mono-tabular font-bold text-xl text-slate-100 mt-0.5">
                {hud.score.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-[#0a101d] border border-slate-800 p-3.5">
              <div className="text-xs text-slate-400">Reflex Crits</div>
              <div className="font-mono-tabular font-bold text-xl text-amber-400 mt-0.5">
                {hud.reflexCrits}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full min-h-[46px] py-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-[#070b13] font-display font-bold text-base transition-colors cursor-pointer whitespace-nowrap"
            >
              Resume
            </button>
            <ShareSeedButton
              seed={hud.seed}
              score={hud.score > 0 ? hud.score : undefined}
              room={hud.roomNumber}
              label="Share Seed with Friends"
              fullWidth
            />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="min-h-[44px] py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="min-h-[44px] py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Title
              </button>
            </div>
            <div className="pt-1 flex justify-center">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'gameover') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-5 sm:p-6"
        style={{ backgroundColor: 'rgba(7, 11, 19, 0.86)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gameover-modal-title"
      >
        <div className="w-full max-w-md rounded-xl bg-[#0f1728] border border-slate-700/90 p-6 sm:p-7 shadow-2xl">
          <div className="text-xs font-semibold uppercase tracking-wider text-rose-400 mb-1">
            Run Terminated
          </div>
          <h2 id="gameover-modal-title" className="font-display font-bold text-3xl text-slate-50 mb-1">
            Game Over
          </h2>
          <p className="text-sm text-slate-400 mb-6">
            {hud.defeatReason || `Reached Room ${hud.roomNumber} on Seed ${hud.seed}.`}
          </p>

          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="rounded-lg bg-[#0a101d] border border-slate-800 p-3.5">
              <div className="text-xs text-slate-400">Room</div>
              <div className="font-mono-tabular font-bold text-xl text-slate-100 mt-0.5">
                {hud.roomNumber}
              </div>
            </div>
            <div className="rounded-lg bg-[#0a101d] border border-slate-800 p-3.5">
              <div className="text-xs text-slate-400">Score</div>
              <div className="font-mono-tabular font-bold text-xl text-cyan-300 mt-0.5">
                {hud.score.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-[#0a101d] border border-slate-800 p-3.5">
              <div className="text-xs text-slate-400">Avg Reflex</div>
              <div className="font-mono-tabular font-bold text-xl text-amber-400 mt-0.5">
                {hud.avgReactionMs !== null ? `${hud.avgReactionMs}ms` : '--'}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400 font-mono-tabular mb-6">
            <span>Best: {hud.bestScore.toLocaleString()}</span>
            <span>Accuracy: {hud.accuracyPct}%</span>
            <span>Seed: {hud.seed}</span>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full min-h-[46px] py-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-[#070b13] font-display font-bold text-base transition-colors cursor-pointer whitespace-nowrap"
            >
              Try Again
            </button>
            <ShareSeedButton
              seed={hud.seed}
              score={hud.score}
              room={hud.roomNumber}
              label="Challenge Friends on This Seed"
              fullWidth
            />
            <button
              type="button"
              onClick={onReturnToTitle}
              className="w-full min-h-[44px] py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
