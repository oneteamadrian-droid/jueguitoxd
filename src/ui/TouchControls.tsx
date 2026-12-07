import React, { useRef, useState } from 'react';
import type { WeaponId } from '../core/types';
import { TouchActionCluster, TouchUtilityCluster } from './mobile/TouchActionCluster';
import { computeMobileLayout, type MobileLayoutState } from './mobile/viewportLayout';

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
  pendingBuildPoints?: number;
  mobileLayout?: MobileLayoutState;
  onMove: (x: number, y: number) => void;
  onAim: (dx: number, dy: number, firing: boolean) => void;
  onMelee: () => void;
  onDash: () => void;
  onAbility: () => void;
  onClassSkill?: () => void;
  onCycleWeapon: () => void;
  onToggleBuildDrawer?: () => void;
  onPause?: () => void;
}

const FALLBACK_LAYOUT = computeMobileLayout({
  width: 844,
  height: 390,
  coarsePointer: true,
  hasTouchPoints: true,
  touchOverride: 'force-on',
});

/**
 * Ergonomic low-opacity twin-stick touch controls:
 * - Landscape: anchors move stick + utility pills bottom-left and aim stick + 2x2 action cluster bottom-right,
 *   keeping the central combat corridor unobstructed and respecting safe-area insets.
 * - Portrait: groups utility/action controls cleanly above the bottom twin-sticks to clear the upper/central arena.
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
  pendingBuildPoints = 0,
  mobileLayout = FALLBACK_LAYOUT,
  onMove,
  onAim,
  onMelee,
  onDash,
  onAbility,
  onClassSkill,
  onCycleWeapon,
  onToggleBuildDrawer,
  onPause,
}) => {
  const movePointerId = useRef<number | null>(null);
  const aimPointerId = useRef<number | null>(null);
  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const aimZoneRef = useRef<HTMLDivElement | null>(null);

  const [moveKnob, setMoveKnob] = useState({ x: 0, y: 0, active: false });
  const [aimKnob, setAimKnob] = useState({ x: 0, y: 0, active: false });

  const metrics = mobileLayout.touchMetrics;
  const stickRadius = metrics.stickRadiusPx;
  const isLandscape = mobileLayout.mode === 'mobile-landscape';

  const computeOffset = (el: HTMLDivElement | null, clientX: number, clientY: number) => {
    if (!el) return { dx: 0, dy: 0, nx: 0, ny: 0 };
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(stickRadius, dist);
    const angle = Math.atan2(rawY, rawX);
    return {
      dx: Math.cos(angle) * clamped,
      dy: Math.sin(angle) * clamped,
      nx: (clamped / stickRadius) * Math.cos(angle),
      ny: (clamped / stickRadius) * Math.sin(angle),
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

  const moveStick = (
    <div
      ref={moveZoneRef}
      role="application"
      aria-label="Joystick de movimiento"
      onPointerDown={handleMoveDown}
      onPointerMove={handleMoveDrag}
      onPointerUp={handleMoveUp}
      onPointerCancel={handleMoveUp}
      className="pointer-events-auto relative rounded-full border border-[#7d818d]/75 bg-[#0a0b0e]/44 flex items-center justify-center transition-opacity duration-100"
      style={{
        width: metrics.stickSizePx,
        height: metrics.stickSizePx,
        opacity: moveKnob.active ? metrics.activeOpacity : metrics.idleOpacity,
        touchAction: 'none',
      }}
    >
      <span className="y2k-label text-[8px] font-bold text-[#9b968a]/85 pointer-events-none">
        MOV
      </span>
      <div
        className="absolute rounded-full border-2 border-[#e5dfd2]/90 bg-[#e5dfd2]/20 pointer-events-none"
        style={{
          width: metrics.knobSizePx,
          height: metrics.knobSizePx,
          transform: `translate3d(${moveKnob.x}px, ${moveKnob.y}px, 0)`,
        }}
      />
    </div>
  );

  const aimStick = (
    <div
      ref={aimZoneRef}
      role="application"
      aria-label="Joystick de apuntar y disparar"
      onPointerDown={handleAimDown}
      onPointerMove={handleAimDrag}
      onPointerUp={handleAimUp}
      onPointerCancel={handleAimUp}
      className="pointer-events-auto relative rounded-full border border-[#d92638]/80 bg-[#0a0b0e]/44 flex items-center justify-center transition-opacity duration-100"
      style={{
        width: metrics.stickSizePx,
        height: metrics.stickSizePx,
        opacity: aimKnob.active ? metrics.activeOpacity : metrics.idleOpacity,
        touchAction: 'none',
      }}
    >
      <span className="y2k-label text-[8px] font-bold text-[#d92638]/90 pointer-events-none">
        FUEGO
      </span>
      <div
        className="absolute rounded-full border-2 border-[#d92638] bg-[#d92638]/28 pointer-events-none"
        style={{
          width: metrics.knobSizePx,
          height: metrics.knobSizePx,
          transform: `translate3d(${aimKnob.x}px, ${aimKnob.y}px, 0)`,
        }}
      />
    </div>
  );

  const containerStyle: React.CSSProperties = {
    touchAction: 'none',
    paddingLeft: `max(${metrics.edgePaddingX}px, var(--safe-left))`,
    paddingRight: `max(${metrics.edgePaddingX}px, var(--safe-right))`,
    paddingBottom: `max(${metrics.edgePaddingBottom}px, var(--safe-bottom))`,
  };

  const utilityProps = {
    activeWeapon,
    unlockedWeapons,
    pendingBuildPoints,
    metrics,
    onCycleWeapon,
    onToggleBuildDrawer,
    onPause,
  };

  const actionProps = {
    dashReadyPct,
    meleeReadyPct,
    abilityReadyPct,
    classSkillReadyPct,
    classSkillGlyph,
    classSkillColor,
    hyperReflexActive,
    metrics,
    onMelee,
    onDash,
    onAbility,
    onClassSkill,
  };

  if (isLandscape) {
    return (
      <div
        data-testid="touch-controls"
        data-touch-layout="landscape"
        className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between select-none"
        style={containerStyle}
      >
        {/* Bottom-left corner: compact utility pills + move stick */}
        <div className="flex flex-col items-start gap-1.5 pointer-events-none">
          <TouchUtilityCluster {...utilityProps} />
          {moveStick}
        </div>

        {/* Bottom-right corner: compact 2x2 action cluster tucked beside aim/fire stick */}
        <div className="flex items-end gap-2 pointer-events-none">
          <TouchActionCluster {...actionProps} layout="landscape-arc" />
          {aimStick}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="touch-controls"
      data-touch-layout="portrait"
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex flex-col gap-2 select-none"
      style={containerStyle}
    >
      {/* Portrait bottom deck top row: utility on left, combat actions on right */}
      <div className="flex items-center justify-between gap-2 pointer-events-none">
        <TouchUtilityCluster {...utilityProps} />
        <TouchActionCluster {...actionProps} layout="portrait-row" />
      </div>

      {/* Portrait bottom deck sticks row */}
      <div className="flex items-end justify-between pointer-events-none">
        {moveStick}
        {aimStick}
      </div>
    </div>
  );
};
