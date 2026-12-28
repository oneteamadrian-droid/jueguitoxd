import React from 'react';
import type { HudOnboardingCueSnapshot } from '../core/hudTypes';
import {
  DIEGETIC_ONBOARDING_CUE_MAP,
  formatCueTextForInput,
  resolveInputGlyph,
  type InputGlyphMode,
} from '../systems/diegeticOnboarding';

export interface DiegeticCueOverlayProps {
  cue: HudOnboardingCueSnapshot | null | undefined;
  inputMode: InputGlyphMode;
  /** Set by the clean HUD: written in the line of the subtitles, without a pill. */
  plainStyle?: React.CSSProperties;
}

const ACCENT_CLASSES: Record<HudOnboardingCueSnapshot['accent'], { border: string; badge: string; text: string }> = {
  gold: {
    border: 'border-[#c89b54]',
    badge: 'bg-[#2a1f0b] border-[#f5c469] text-[#fde68a]',
    text: 'text-[#f3ead8]',
  },
  crimson: {
    border: 'border-[#d92638]',
    badge: 'bg-[#2b0c12] border-[#f43f5e] text-[#fda4af]',
    text: 'text-[#fde8ea]',
  },
  cyan: {
    border: 'border-[#22d3ee]',
    badge: 'bg-[#09212a] border-[#38bdf8] text-[#bae6fd]',
    text: 'text-[#e0f2fe]',
  },
  violet: {
    border: 'border-[#a855f7]',
    badge: 'bg-[#210d30] border-[#c084fc] text-[#f3e8ff]',
    text: 'text-[#f5f3ff]',
  },
};

/**
 * Non-blocking diegetic micro-cue floating cleanly above the Action Dock.
 * Zero modal backdrop, zero input blocking, live PC / Gamepad / Touch glyph.
 */
export const DiegeticCueOverlay: React.FC<DiegeticCueOverlayProps> = React.memo(({ cue, inputMode, plainStyle }) => {
  if (!cue) return null;
  const def = DIEGETIC_ONBOARDING_CUE_MAP[cue.id];
  const palette = ACCENT_CLASSES[cue.accent];
  const liveText = def ? formatCueTextForInput(def, inputMode) : cue.text;
  const showLeadingGlyph = cue.glyphToken === 'HEAVY';

  if (plainStyle) {
    return (
      <div data-testid="diegetic-cue-overlay" data-cue-id={cue.id} role="status" aria-live="polite" className="fixed" style={plainStyle}>
        <p className={`subtitle-line m-0 text-center text-[15px] sm:text-[17px] ${palette.text}`}>{liveText}</p>
      </div>
    );
  }

  return (
    <div
      data-testid="diegetic-cue-overlay"
      data-cue-id={cue.id}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-[58px] sm:bottom-[64px] z-20 select-none"
    >
      <div
        className={`crucible-cue-pill y2k-cut-sm flex items-center gap-2 px-3 py-1.5 bg-[#090b10]/94 border ${palette.border} shadow-lg`}
      >
        <span
          aria-hidden="true"
          className={`inline-flex items-center justify-center px-1.5 py-0.5 border font-mono text-[10px] font-extrabold leading-none ${palette.badge}`}
        >
          {cue.icon}
          {showLeadingGlyph ? ` ${resolveInputGlyph(cue.glyphToken, inputMode)}` : ''}
        </span>
        <span className={`font-mono text-[11px] font-bold tracking-wide whitespace-nowrap ${palette.text}`}>
          {liveText}
        </span>
      </div>
    </div>
  );
});
