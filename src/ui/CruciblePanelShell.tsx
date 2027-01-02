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

/** What the panel is about, told only by the small line over its title. */
const EYEBROW_COLOR: Record<CruciblePanelAccent, string> = {
  gold: 'text-[#c9973e]',
  crimson: 'text-[#d9776c]',
  cyan: 'text-[#93b5c6]',
  violet: 'text-[#b39ac0]',
};

/** The plate every panel is written on: title, close button (Escape or B) and a body that scrolls inside. */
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

  return (
    <div
      data-testid={testId}
      className="fixed inset-0 z-40 pointer-events-auto flex flex-col items-center justify-start modal-backdrop-scroll bg-[#05060b]/84 select-none"
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
        <div
          ref={containerRef}
          data-gamepad-nav-root="true"
          className={`crucible-modal-shell ${maxWidthClass} w-full my-auto shrink-0 max-h-[92vh] overflow-hidden flex flex-col text-[#e5dfd2] modal-card-compact`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3 pb-2.5 border-b border-[#2f2d29] shrink-0">
            <div className="min-w-0 flex-1">
              <div className={`text-[13px] ${EYEBROW_COLOR[accent]}`}>{eyebrow}</div>
              <div className="font-display text-[22px] font-semibold text-[#ece3cf] flex flex-wrap items-center gap-2 mt-0.5">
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
                className="y2k-btn-ghost min-w-[44px] min-h-[44px] px-3 text-sm cursor-pointer"
              >
                Cerrar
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
