import React from 'react';
import type { UpgradeOption } from '../core/types';

interface UpgradeModalProps {
  roomNumber: number;
  choices: UpgradeOption[];
  onSelect: (upgradeId: string) => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({ roomNumber, choices, onSelect }) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-6"
      style={{ backgroundColor: 'rgba(7, 11, 19, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-draft-title"
    >
      <div className="w-full max-w-3xl rounded-xl bg-[#0f1728] border border-slate-700/90 p-7 md:p-8 shadow-2xl">
        <div className="mb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
            Room {roomNumber} Cleared
          </div>
          <h2 id="upgrade-draft-title" className="font-display font-bold text-2xl md:text-3xl text-slate-50">
            Select Module Upgrade
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {choices.map((opt, idx) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelect(opt.id)}
              className="group text-left rounded-lg bg-[#0b111e] hover:bg-[#142036] border border-slate-700/80 hover:border-cyan-400 p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                  <span className="font-medium text-cyan-300">{opt.tag}</span>
                  <span className="font-mono-tabular text-slate-500">[{idx + 1}]</span>
                </div>
                <div className="font-display font-bold text-lg text-slate-50 group-hover:text-cyan-200 mb-2">
                  {opt.title}
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">{opt.summary}</p>
              </div>
              <span className="text-xs font-semibold text-cyan-400 group-hover:text-cyan-300">
                Equip Module →
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
