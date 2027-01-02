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

const ACCENT_CLASSES: Record<HudOnboardingCueSnapshot['accent'], { border: string; keyText: string; text: string }> = {
  gold: {
    border: 'border-[#a47c43]',
    keyText: 'text-[#c9973e]',
    text: 'text-[#ece3cf]',
  },
  crimson: {
    border: 'border-[#d9776c]',
    keyText: 'text-[#d9776c]',
    text: 'text-[#ece3cf]',
  },
  cyan: {
    border: 'border-[#a47c43]',
    keyText: 'text-[#c9973e]',
    text: 'text-[#ece3cf]',
  },
  violet: {
    border: 'border-[#a58a5c]',
    keyText: 'text-[#a58a5c]',
    text: 'text-[#ece3cf]',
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
      className="pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-[58px] sm:bottom-[64px] z-20 select-none max-w-[min(480px,calc(100vw-24px))]"
    >
      <div
        className={`crucible-cue-pill y2k-cut-sm flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 bg-[#0e0f11]/94 border ${palette.border} shadow-lg`}
      >
        {showLeadingGlyph && (
          <span className={`text-[13px] font-semibold leading-none ${palette.keyText}`}>
            [{resolveInputGlyph(cue.glyphToken, inputMode)}]
          </span>
        )}
        <span className={`text-[13px] font-medium text-center ${palette.text}`}>
          {liveText}
        </span>
      </div>
    </div>
  );
});
