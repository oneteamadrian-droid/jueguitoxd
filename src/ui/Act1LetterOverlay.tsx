import React from 'react';
import type { Act1LetterOverlayState } from '../systems/act1RoomsSystem';
import { useScreenText } from './hud/useScreenClarity';
import type { MobileLayoutState } from './mobile/viewportLayout';

/** Upper centre, below any top strip. The radio waits while the letter is open, so they never share the screen. */
export function resolveAct1LetterPlacement(layout: MobileLayoutState): React.CSSProperties {
  if (layout.isMobileCompactHud) {
    if (layout.orientation === 'landscape') {
      return {
        right: 'max(10px, var(--safe-right))',
        top: 'calc(max(6px, var(--safe-top)) + 56px)',
        width: 'min(300px, calc(100vw - 280px))',
      };
    }
    return {
      left: '50%',
      transform: 'translateX(-50%)',
      top: 'calc(max(8px, var(--safe-top)) + 216px)',
      width: 'min(340px, calc(100vw - 24px))',
    };
  }
  return {
    left: '50%',
    transform: 'translateX(-50%)',
    top: 'calc(max(12px, var(--safe-top)) + 92px)',
    width: 'min(440px, calc(100vw - 32px))',
  };
}

export interface Act1LetterOverlayProps {
  letter: Act1LetterOverlayState | null | undefined;
  mobileLayout: MobileLayoutState;
}

/** Non-blocking, high-contrast card displaying all three lines of Ilsa's letter verbatim. */
export const Act1LetterOverlay: React.FC<Act1LetterOverlayProps> = ({ letter, mobileLayout }) => {
  useScreenText('letter', Boolean(letter && letter.remainingSec > 0));
  if (!letter || letter.remainingSec <= 0) return null;
  const pct = Math.max(0, Math.min(100, Math.round((letter.remainingSec / Math.max(0.1, letter.durationSec)) * 100)));

  return (
    <aside
      data-testid="act1-letter-overlay"
      role="status"
      aria-live="polite"
      aria-label="Carta de Ilsa"
      className="pointer-events-none fixed z-15 select-none"
      style={resolveAct1LetterPlacement(mobileLayout)}
    >
      <div className="y2k-cut-sm border border-[#a47c43] px-3.5 py-2.5 bg-[#0e0f11]/95 shadow-xl">
        <div className="flex items-center justify-between gap-2 mb-1.5 text-[13px] font-semibold">
          <span className="text-[#c9973e]">Carta de Ilsa</span>
          <span className="font-mono-tabular text-[#a39e93]">
            {Math.ceil(letter.remainingSec)}s
          </span>
        </div>
        <div className="space-y-1 text-[13px] sm:text-sm text-[#ece3cf] leading-snug">
          {letter.lines.map((line, idx) => (
            <p key={idx} data-testid={`act1-letter-line-${idx}`} className="m-0">
              {line}
            </p>
          ))}
        </div>
        <div className="mt-2 h-[2px] w-full bg-[#2f2d29] overflow-hidden" aria-hidden="true">
          <div className="h-full bg-[#c9973e]" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </aside>
  );
};
