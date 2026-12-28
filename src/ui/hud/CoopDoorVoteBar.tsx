import React from 'react';
import type { HudSnapshot } from '../../core/types';

/** The squad picks the next door together, against the clock. */
export const CoopDoorVoteBar: React.FC<{ hud: HudSnapshot; onVoteDoor: (doorId: string) => void }> = ({ hud, onVoteDoor }) => {
  const vote = hud.actRoute?.doorVote;
  if (!vote?.active) return null;
  return (
    <div
      data-testid="coop-door-vote-bar"
      className="pointer-events-auto y2k-cut-sm px-2.5 py-1.5 bg-[#0e1017]/95 border border-[#fde047] flex flex-wrap items-center justify-center gap-1.5 font-mono text-[10px]"
    >
      <span className="font-bold text-[#fde047]">Votad la puerta ({Math.ceil(vote.timeLeftSec)} s):</span>
      {vote.options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onVoteDoor(opt.id)}
          className="px-1.5 py-0.5 bg-[#171a24] hover:bg-[#232838] border font-bold text-[#e5dfd2] cursor-pointer"
          style={{ borderColor: opt.accentColor }}
        >
          {opt.glyph} {opt.votes}
        </button>
      ))}
    </div>
  );
};
