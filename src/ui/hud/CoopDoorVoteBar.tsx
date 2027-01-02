import React from 'react';
import type { HudSnapshot } from '../../core/types';

/** The squad picks the next door together, against the clock. */
export const CoopDoorVoteBar: React.FC<{ hud: HudSnapshot; onVoteDoor: (doorId: string) => void }> = ({ hud, onVoteDoor }) => {
  const vote = hud.actRoute?.doorVote;
  if (!vote?.active) return null;
  return (
    <div
      data-testid="coop-door-vote-bar"
      className="pointer-events-auto y2k-cut-sm px-3 py-1.5 bg-[#0e0f11]/95 border border-[#a47c43] flex flex-wrap items-center justify-center gap-2 text-[13px]"
    >
      <span className="font-semibold text-[#c9973e] tabular-nums">Votad la puerta ({Math.ceil(vote.timeLeftSec)} s):</span>
      {vote.options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onVoteDoor(opt.id)}
          className="px-2.5 py-1 bg-[#131416] hover:bg-[#1a1a1b] border font-medium text-[#ece3cf] cursor-pointer"
          style={{ borderColor: opt.accentColor }}
        >
          {opt.label} <span className="tabular-nums text-[#c7bfae]">({opt.votes})</span>
        </button>
      ))}
    </div>
  );
};
