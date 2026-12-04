import React, { useRef, useState } from 'react';
import { WEAPON_META_MAP } from '../core/config';
import type { WeaponId } from '../core/types';

interface TouchControlsProps {
  dashReadyPct: number;
  meleeReadyPct: number;
  abilityReadyPct: number;
  classSkillReadyPct?: number;
  classSkillGlyph?: string;
  classSkillColor?: string;
  hyperReflexActive: boolean;
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  onMove: (x: number, y: number) => void;
  onAim: (dx: number, dy: number, firing: boolean) => void;
  onMelee: () => void;
  onDash: () => void;
  onAbility: () => void;
  onClassSkill?: () => void;
  onCycleWeapon: () => void;
}

const STICK_RADIUS = 42;

/**
 * Controles táctiles brutalistas Y2K de alto contraste:
 * Joystick Izq. (Mover), Joystick Der. (Disparar), Espada (0 MP),
 * Habilidad de Clase [Q], Pulso de Ruptura y Dash, con áreas táctiles >= 44px.
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  dashReadyPct,
  meleeReadyPct,
  abilityReadyPct,
  classSkillReadyPct = 1,
  classSkillGlyph = '◆',
  classSkillColor = '#e11d48',
  hyperReflexActive,
  activeWeapon,
  unlockedWeapons,
  onMove,
  onAim,
  onMelee,
  onDash,
  onAbility,
  onClassSkill,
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
  const classSkillReady = classSkillReadyPct >= 0.99;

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
            className="pointer-events-auto y2k-cut-sm min-w-[80px] min-h-[44px] px-3 border bg-[#0e1015]/95 border-[#e5dfd2] text-[#e5dfd2] text-xs font-mono font-bold uppercase tracking-wider cursor-pointer"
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
          className="pointer-events-auto relative w-28 h-28 rounded-full border-2 border-[#5a5f6b] bg-[#0a0b0e]/82 flex items-center justify-center"
          style={{ touchAction: 'none' }}
        >
          <span className="y2k-label text-[10px] font-bold text-[#9b968a] pointer-events-none">
            MOVER
          </span>
          <div
            className="absolute w-11 h-11 rounded-full border-2 border-[#e5dfd2] bg-[#e5dfd2]/20 pointer-events-none"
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
            data-testid="touch-class-skill-button"
            aria-label="Habilidad de clase [Q]"
            onPointerDown={(e) => {
              e.stopPropagation();
              onClassSkill?.();
            }}
            style={{
              touchAction: 'none',
              borderColor: classSkillReady ? classSkillColor : '#3a3e47',
              color: classSkillReady ? classSkillColor : '#6d6a63',
            }}
            className={`y2k-cut-sm min-w-[48px] min-h-[48px] px-2 border text-[11px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              classSkillReady ? 'bg-[#15131c]' : 'bg-[#0c0d11]/90'
            }`}
          >
            {classSkillGlyph} Q
          </button>

          <button
            type="button"
            data-testid="touch-ability-button"
            aria-label="Pulso de Ruptura"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAbility();
            }}
            className={`y2k-cut-sm min-w-[54px] min-h-[48px] px-2.5 border text-[11px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              hyperReflexActive
                ? 'bg-[#211b10] border-[#e5dfd2] text-[#e5dfd2]'
                : abilityReady
                  ? 'bg-[#1b160d] border-[#c9973e] text-[#c9973e]'
                  : 'bg-[#0c0d11]/90 border-[#3a3e47] text-[#6d6a63]'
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
            className={`y2k-cut-sm min-w-[60px] min-h-[48px] px-2.5 border text-[11px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              meleeReadyPct >= 0.99
                ? 'bg-[#231015] border-[#d92638] text-[#e5dfd2]'
                : 'bg-[#0c0d11]/90 border-[#3a3e47] text-[#6d6a63]'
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
            className={`y2k-cut-sm min-w-[52px] min-h-[48px] px-2.5 border text-[11px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              dashReadyPct >= 0.99
                ? 'bg-[#191b21] border-[#e5dfd2] text-[#e5dfd2]'
                : 'bg-[#0c0d11]/90 border-[#3a3e47] text-[#6d6a63]'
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
          className="pointer-events-auto relative w-28 h-28 rounded-full border-2 border-[#d92638]/80 bg-[#0a0b0e]/82 flex items-center justify-center"
          style={{ touchAction: 'none' }}
        >
          <span className="y2k-label text-[10px] font-bold text-[#d92638] pointer-events-none">
            DISPARAR
          </span>
          <div
            className="absolute w-11 h-11 rounded-full border-2 border-[#d92638] bg-[#d92638]/28 pointer-events-none"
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
