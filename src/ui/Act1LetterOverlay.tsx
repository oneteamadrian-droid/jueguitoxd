import React from 'react';
import { PICKUP_ROLE_HEX, UI_ROLE_HEX } from '../data/visualPalette';
import type { Act1LetterOverlayState } from '../systems/act1RoomsSystem';
import type { MobileLayoutState } from './mobile/viewportLayout';

/**
 * Places Ilsa's letter panel clear of `RadioCommsOverlay` and safe areas on every viewport:
 * - Desktop / tablet: upper-center below the stage header (radio lives at bottom-left).
 * - Compact mobile landscape: top-right opposite the top-left radio card.
 * - Compact mobile portrait: mid-upper center well below the top-left radio card.
 */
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
      <div
        className="y2k-cut-sm border px-3.5 py-2.5 bg-[#090b10]/94 shadow-xl"
        style={{ borderColor: PICKUP_ROLE_HEX }}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em]">
          <span style={{ color: PICKUP_ROLE_HEX }}>ILSA // CARTA</span>
          <span className="tabular-nums opacity-75" style={{ color: UI_ROLE_HEX }}>
            {Math.ceil(letter.remainingSec)}s
          </span>
        </div>
        <div className="space-y-1 font-mono text-xs sm:text-[13px] leading-snug" style={{ color: UI_ROLE_HEX }}>
          {letter.lines.map((line, idx) => (
            <p key={idx} data-testid={`act1-letter-line-${idx}`}>
              {line}
            </p>
          ))}
        </div>
        <div className="mt-2 h-[2px] w-full bg-[#e5dfd2]/15 overflow-hidden" aria-hidden="true">
          <div className="h-full" style={{ width: `${pct}%`, backgroundColor: PICKUP_ROLE_HEX }} />
        </div>
      </div>
    </aside>
  );
};
