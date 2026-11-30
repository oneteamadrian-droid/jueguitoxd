import React, { useRef, useState } from 'react';
import { WEAPON_LIST } from '../core/config';
import type { WeaponId } from '../core/types';

interface TouchControlsProps {
  dashReadyPct: number;
  trackingLocked: boolean;
  activeWeapon: WeaponId;
  onMove: (x: number, y: number) => void;
  onAim: (dx: number, dy: number, firing: boolean) => void;
  onDash: () => void;
  onTrackChange: (active: boolean) => void;
  onCycleWeapon: () => void;
}

const STICK_RADIUS = 44;

/**
 * Low-occlusion ergonomic mobile twin-stick overlay (left: move, right: aim + fire,
 * plus dedicated >= 52px Weapon Switch, Track, and Dash thumb buttons).
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  dashReadyPct,
  trackingLocked,
  activeWeapon,
  onMove,
  onAim,
  onDash,
  onTrackChange,
  onCycleWeapon,
}) => {
  const movePointerId = useRef<number | null>(null);
  const aimPointerId = useRef<number | null>(null);
  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const aimZoneRef = useRef<HTMLDivElement | null>(null);

  const [moveKnob, setMoveKnob] = useState({ x: 0, y: 0, active: false });
  const [aimKnob, setAimKnob] = useState({ x: 0, y: 0, active: false });
  const [trackHeld, setTrackHeld] = useState(false);

  const currentWeaponMeta = WEAPON_LIST.find((w) => w.id === activeWeapon) ?? WEAPON_LIST[0];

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
    const dx = Math.cos(angle) * clamped;
    const dy = Math.sin(angle) * clamped;
    return {
      dx,
      dy,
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
    onAim(nx, ny, !trackHeld);
  };

  const handleAimDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId) return;
    const { dx, dy, nx, ny } = computeOffset(aimZoneRef.current, e.clientX, e.clientY);
    setAimKnob({ x: dx, y: dy, active: true });
    onAim(nx, ny, !trackHeld);
  };

  const handleAimUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerId.current !== e.pointerId) return;
    aimPointerId.current = null;
    setAimKnob({ x: 0, y: 0, active: false });
    onAim(0, 0, false);
  };

  const toggleTrack = () => {
    const next = !trackHeld;
    setTrackHeld(next);
    onTrackChange(next);
  };

  return (
    <div
      data-testid="touch-controls"
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between px-4 pb-5 sm:px-8 sm:pb-8 select-none"
      style={{ touchAction: 'none' }}
    >
      {/* Left Thumb: Move Joystick + Quick Weapon Switch above */}
      <div className="flex flex-col items-start gap-3 pointer-events-none">
        <button
          type="button"
          aria-label={`Switch weapon (current: ${currentWeaponMeta.label})`}
          onPointerDown={(e) => {
            e.stopPropagation();
            onCycleWeapon();
          }}
          className="pointer-events-auto min-w-[78px] min-h-[48px] px-3 rounded-lg border-2 bg-[#0d1526]/85 text-xs font-display font-bold tracking-wide cursor-pointer"
          style={{
            borderColor: currentWeaponMeta.color,
            color: currentWeaponMeta.color,
            touchAction: 'none',
          }}
        >
          {currentWeaponMeta.shortLabel} ↻
        </button>

        <div
          ref={moveZoneRef}
          role="application"
          aria-label="Movement joystick"
          onPointerDown={handleMoveDown}
          onPointerMove={handleMoveDrag}
          onPointerUp={handleMoveUp}
          onPointerCancel={handleMoveUp}
          className="pointer-events-auto relative w-28 h-28 rounded-full border-2 border-slate-600/70 bg-[#0d1526]/70 flex items-center justify-center"
          style={{ touchAction: 'none' }}
        >
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 pointer-events-none">
            Move
          </span>
          <div
            className="absolute w-11 h-11 rounded-full border-2 border-cyan-300/90 bg-cyan-400/25 pointer-events-none"
            style={{
              transform: `translate3d(${moveKnob.x}px, ${moveKnob.y}px, 0)`,
              opacity: moveKnob.active ? 1 : 0.72,
            }}
          />
        </div>
      </div>

      {/* Right Thumb Cluster: Dash + Track buttons above Aim & Fire Stick */}
      <div className="flex flex-col items-end gap-3 pointer-events-none">
        <div className="flex items-center gap-2.5 pointer-events-auto">
          <button
            type="button"
            aria-label="Toggle Tracking Beam"
            onPointerDown={(e) => {
              e.stopPropagation();
              toggleTrack();
            }}
            className={`min-w-[54px] min-h-[54px] px-3 rounded-full border-2 text-xs font-display font-bold tracking-wide transition-colors cursor-pointer ${
              trackHeld
                ? trackingLocked
                  ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200'
                  : 'bg-cyan-500/30 border-cyan-400 text-cyan-200'
                : 'bg-[#0d1526]/80 border-slate-600/80 text-slate-300'
            }`}
            style={{ touchAction: 'none' }}
          >
            Track
          </button>

          <button
            type="button"
            aria-label="Dash"
            onPointerDown={(e) => {
              e.stopPropagation();
              onDash();
            }}
            className={`min-w-[58px] min-h-[58px] px-3 rounded-full border-2 text-xs font-display font-bold tracking-wide transition-colors cursor-pointer ${
              dashReadyPct >= 0.99
                ? 'bg-cyan-400/25 border-cyan-300 text-cyan-100'
                : 'bg-[#0d1526]/75 border-slate-700 text-slate-500'
            }`}
            style={{ touchAction: 'none' }}
          >
            Dash
          </button>
        </div>

        <div
          ref={aimZoneRef}
          role="application"
          aria-label="Aim and fire joystick"
          onPointerDown={handleAimDown}
          onPointerMove={handleAimDrag}
          onPointerUp={handleAimUp}
          onPointerCancel={handleAimUp}
          className="pointer-events-auto relative w-28 h-28 rounded-full border-2 border-cyan-500/50 bg-[#0d1526]/70 flex items-center justify-center"
          style={{ touchAction: 'none' }}
        >
          <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400/70 pointer-events-none">
            Aim / Fire
          </span>
          <div
            className="absolute w-11 h-11 rounded-full border-2 border-rose-400/90 bg-rose-500/25 pointer-events-none"
            style={{
              transform: `translate3d(${aimKnob.x}px, ${aimKnob.y}px, 0)`,
              opacity: aimKnob.active ? 1 : 0.72,
            }}
          />
        </div>
      </div>
    </div>
  );
};
