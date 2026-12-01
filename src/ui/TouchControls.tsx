import React, { useRef, useState } from 'react';
import { WEAPON_META_MAP } from '../core/config';
import type { WeaponId } from '../core/types';

interface TouchControlsProps {
  dashReadyPct: number;
  meleeReadyPct: number;
  abilityReadyPct: number;
  hyperReflexActive: boolean;
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  onMove: (x: number, y: number) => void;
  onAim: (dx: number, dy: number, firing: boolean) => void;
  onMelee: () => void;
  onDash: () => void;
  onAbility: () => void;
  onCycleWeapon: () => void;
}

const STICK_RADIUS = 42;

/**
 * Controles táctiles angulares de alto contraste en español:
 * Joystick Izq. (Mover), Joystick Der. (Disparar), Espada (0 Maná),
 * Pulso de Ruptura (Rompebalas) y Dash, con áreas táctiles >= 44px.
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  dashReadyPct,
  meleeReadyPct,
  abilityReadyPct,
  hyperReflexActive,
  activeWeapon,
  unlockedWeapons,
  onMove,
  onAim,
  onMelee,
  onDash,
  onAbility,
  onCycleWeapon,
}) => {
  const movePointerId = useRef<number | null>(null);
  const aimPointerId = useRef<number | null>(null);
  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const aimZoneRef = useRef<HTMLDivElement | null>(null);

  const [moveKnob, setMoveKnob] = useState({ x: 0, y: 0, active: false });
  const [aimKnob, setAimKnob] = useState({ x: 0, y: 0, active: false });

  const currentWeaponMeta = WEAPON_META_MAP[activeWeapon];
  const abilityReady = abilityReadyPct >= 0.99;

  const computeOffset = (el: HTMLDivElement | null, clientX: number, clientY: number) => {
    if (!el) return { dx: 0, dy: 0, nx: 0, ny: 0 };
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(STICK_RADIUS, dist);
    const angle = Math.atan2(rawY, rawX);
    return {
      dx: Math.cos(angle) * clamped,
      dy: Math.sin(angle) * clamped,
      nx: (clamped / STICK_RADIUS) * Math.cos(angle),
      ny: (clamped / STICK_RADIUS) * Math.sin(angle),
    };
  };

  const handleMoveDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== null) return;
    movePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { dx, dy, nx, ny } = computeOffset(moveZoneRef.current, e.clientX, e.clientY);
    setMoveKnob({ x: dx, y: dy, active: true });
    onMove(nx, ny);
  };

  const handleMoveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    const { dx, dy, nx, ny } = computeOffset(moveZoneRef.current, e.clientX, e.clientY);
    setMoveKnob({ x: dx, y: dy, active: true });
    onMove(nx, ny);
  };

  const handleMoveUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerId.current !== e.pointerId) return;
    movePointerId.current = null;
    setMoveKnob({ x: 0, y: 0, active: false });
    onMove(0, 0);
  };

  const handleAimDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== null) return;
    aimPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { dx, dy, nx, ny } = computeOffset(aimZoneRef.current, e.clientX, e.clientY);
    setAimKnob({ x: dx, y: dy, active: true });
    onAim(nx, ny, true);
  };

  const handleAimDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId) return;
    const { dx, dy, nx, ny } = computeOffset(aimZoneRef.current, e.clientX, e.clientY);
    setAimKnob({ x: dx, y: dy, active: true });
    onAim(nx, ny, true);
  };

  const handleAimUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId) return;
    aimPointerId.current = null;
    setAimKnob({ x: 0, y: 0, active: false });
    onAim(0, 0, false);
  };

  return (
    <div
      data-testid="touch-controls"
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between px-3.5 pb-4 sm:px-7 sm:pb-7 select-none"
      style={{ touchAction: 'none' }}
    >
      {/* Izquierda: Cambio de arma + Joystick de movimiento */}
      <div className="flex flex-col items-start gap-2.5 pointer-events-none">
        {unlockedWeapons.length > 1 && (
          <button
            type="button"
            aria-label={`Cambiar arma (actual: ${currentWeaponMeta.label})`}
            onPointerDown={(e) => {
              e.stopPropagation();
              onCycleWeapon();
            }}
            className="pointer-events-auto min-w-[80px] min-h-[44px] px-3 border bg-[#0c111b]/92 border-sky-400/80 text-sky-200 text-xs font-mono font-bold uppercase tracking-wide cursor-pointer"
            style={{ touchAction: 'none' }}
          >
            {currentWeaponMeta.shortLabel} ↻
          </button>
        )}

        <div
          ref={moveZoneRef}
          role="application"
          aria-label="Joystick de movimiento"
          onPointerDown={handleMoveDown}
          onPointerMove={handleMoveDrag}
          onPointerUp={handleMoveUp}
          onPointerCancel={handleMoveUp}
          className="pointer-events-auto relative w-28 h-28 rounded-full border-2 border-slate-500/80 bg-[#0c111b]/78 flex items-center justify-center"
          style={{ touchAction: 'none' }}
        >
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 pointer-events-none">
            MOVER
          </span>
          <div
            className="absolute w-11 h-11 rounded-full border-2 border-sky-300 bg-sky-400/25 pointer-events-none"
            style={{
              transform: `translate3d(${moveKnob.x}px, ${moveKnob.y}px, 0)`,
              opacity: moveKnob.active ? 1 : 0.78,
            }}
          />
        </div>
      </div>

      {/* Derecha: Pulso + Espada + Dash sobre Joystick de Disparar */}
      <div className="flex flex-col items-end gap-2.5 pointer-events-none">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            data-testid="touch-ability-button"
            aria-label="Pulso de Ruptura"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAbility();
            }}
            className={`min-w-[54px] min-h-[48px] px-2.5 border text-[11px] font-mono font-bold uppercase transition-colors cursor-pointer ${
              hyperReflexActive
                ? 'bg-sky-500/35 border-sky-300 text-sky-100'
                : abilityReady
                  ? 'bg-violet-500/30 border-violet-300 text-violet-100'
                  : 'bg-[#0c111b]/85 border-slate-700 text-slate-500'
            }`}
            style={{ touchAction: 'none' }}
          >
            Pulso
          </button>

          <button
            type="button"
            data-testid="touch-melee-button"
            aria-label="Espada cuerpo a cuerpo"
            onPointerDown={(e) => {
              e.stopPropagation();
              onMelee();
            }}
            className={`min-w-[60px] min-h-[48px] px-2.5 border text-[11px] font-mono font-bold uppercase transition-colors cursor-pointer ${
              meleeReadyPct >= 0.99
                ? 'bg-indigo-500/30 border-violet-300 text-violet-100'
                : 'bg-[#0c111b]/85 border-slate-700 text-slate-500'
            }`}
            style={{ touchAction: 'none' }}
          >
            Espada
          </button>

          <button
            type="button"
            aria-label="Dash"
            onPointerDown={(e) => {
              e.stopPropagation();
              onDash();
            }}
            className={`min-w-[52px] min-h-[48px] px-2.5 border text-[11px] font-mono font-bold uppercase transition-colors cursor-pointer ${
              dashReadyPct >= 0.99
                ? 'bg-sky-500/25 border-sky-300 text-sky-100'
                : 'bg-[#0c111b]/85 border-slate-700 text-slate-500'
            }`}
            style={{ touchAction: 'none' }}
          >
            Dash
          </button>
        </div>

        <div
          ref={aimZoneRef}
          role="application"
          aria-label="Joystick de apuntar y disparar"
          onPointerDown={handleAimDown}
          onPointerMove={handleAimDrag}
          onPointerUp={handleAimUp}
          onPointerCancel={handleAimUp}
          className="pointer-events-auto relative w-28 h-28 rounded-full border-2 border-violet-400/70 bg-[#0c111b]/78 flex items-center justify-center"
          style={{ touchAction: 'none' }}
        >
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-violet-300/90 pointer-events-none">
            DISPARAR
          </span>
          <div
            className="absolute w-11 h-11 rounded-full border-2 border-violet-300 bg-violet-500/30 pointer-events-none"
            style={{
              transform: `translate3d(${aimKnob.x}px, ${aimKnob.y}px, 0)`,
              opacity: aimKnob.active ? 1 : 0.78,
            }}
          />
        </div>
      </div>
    </div>
  );
};
