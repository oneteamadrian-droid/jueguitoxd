import React, { useEffect, useRef } from 'react';
import { registerModalNav } from '../engine/input/gamepadNavigation';

export type CruciblePanelAccent = 'gold' | 'crimson' | 'cyan' | 'violet';

export interface CruciblePanelShellProps {
  testId: string;
  eyebrow: string;
  title: React.ReactNode;
  accent?: CruciblePanelAccent;
  maxWidthClass?: string;
  headerActions?: React.ReactNode;
  onClose: () => void;
  onTabSwitch?: (dir: -1 | 1) => void;
  children: React.ReactNode;
}

const ACCENT_STYLE: Record<CruciblePanelAccent, { border: string; rail: string; eyebrow: string; icon: string }> = {
  gold: {
    border: 'border-[#c89b54]',
    rail: 'bg-[#c89b54]/45',
    eyebrow: 'text-[#f5c469]',
    icon: '✦',
  },
  crimson: {
    border: 'border-[#e11d48]',
    rail: 'bg-[#e11d48]/50',
    eyebrow: 'text-[#fda4af]',
    icon: '▲',
  },
  cyan: {
    border: 'border-[#22d3ee]',
    rail: 'bg-[#22d3ee]/45',
    eyebrow: 'text-[#7dd3fc]',
    icon: '◎',
  },
  violet: {
    border: 'border-[#a855f7]',
    rail: 'bg-[#a855f7]/45',
    eyebrow: 'text-[#e879f9]',
    icon: '◈',
  },
};

/**
 * Unified Forged Crucible modal shell:
 * - Chamfered obsidian container with forged bronze/slate hairline framing
 * - Consistent [ESC] close keyboard shortcut + visible touch/gamepad close button
 * - Mobile-safe scrollable stage (`modal-backdrop-scroll` / `safe-overlay-scroll`)
 */
export const CruciblePanelShell: React.FC<CruciblePanelShellProps> = ({
  testId,
  eyebrow,
  title,
  accent = 'gold',
  maxWidthClass = 'max-w-xl',
  headerActions,
  onClose,
  onTabSwitch,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onTabSwitchRef = useRef(onTabSwitch);
  onCloseRef.current = onClose;
  onTabSwitchRef.current = onTabSwitch;

  useEffect(() => {
    return registerModalNav({
      id: testId,
      getContainer: () => containerRef.current,
      onClose: () => onCloseRef.current(),
      onTabSwitch: (dir) => onTabSwitchRef.current?.(dir),
    });
  }, [testId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const theme = ACCENT_STYLE[accent];

  return (
    <div
      data-testid={testId}
      className="fixed inset-0 z-40 pointer-events-auto flex flex-col items-center justify-start modal-backdrop-scroll bg-[#05060b]/84 select-none"
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
        <div
          ref={containerRef}
          data-gamepad-nav-root="true"
          className={`crucible-modal-shell ${theme.border} ${maxWidthClass} w-full my-auto shrink-0 max-h-[92vh] overflow-hidden flex flex-col text-[#e5dfd2] modal-card-compact`}
        >
          <div aria-hidden="true" className={`y2k-hatch h-1.5 w-full shrink-0 border-b border-[#060609] ${theme.rail}`} />
          <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3 pb-2.5 border-b border-[#4e5d73]/45 shrink-0">
            <div className="min-w-0 flex-1">
              <div className={`font-mono text-[10px] uppercase tracking-[0.16em] font-bold flex items-center gap-1.5 ${theme.eyebrow}`}>
                <span aria-hidden="true">{theme.icon}</span>
                <span>{eyebrow}</span>
              </div>
              <div className="font-display text-lg font-extrabold uppercase tracking-[0.04em] text-[#f8fafc] flex flex-wrap items-center gap-2 mt-0.5">
                {title}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {headerActions}
              <button
                type="button"
                data-testid={`${testId}-close`}
                aria-label="Cerrar ventana"
                onClick={onClose}
                className="y2k-cut-sm min-w-[44px] min-h-[40px] px-2.5 py-1 bg-[#121622] hover:bg-[#1e2436] border border-[#c89b54]/70 hover:border-[#f5c469] font-mono text-xs font-bold text-[#f3ead8] cursor-pointer flex items-center justify-center gap-1"
              >
                <span aria-hidden="true">✕</span>
                <span className="hidden sm:inline">[ESC / B]</span>
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto safe-overlay-scroll p-4 flex flex-col gap-3">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
