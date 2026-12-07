import React from 'react';
import { WEAPON_META_MAP } from '../../core/config';
import type { WeaponId } from '../../core/types';
import type { TouchControlMetrics } from './viewportLayout';

export interface TouchUtilityClusterProps {
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  pendingBuildPoints: number;
  metrics: TouchControlMetrics;
  onCycleWeapon: () => void;
  onToggleBuildDrawer?: () => void;
  onPause?: () => void;
}

/**
 * Compact ergonomic left-corner utility controls (Pause, [TAB] Build/RPG, Weapon Swap).
 * Targets stay 40-44px with low idle opacity so they never crowd the combat center.
 */
export const TouchUtilityCluster: React.FC<TouchUtilityClusterProps> = React.memo(({
  activeWeapon,
  unlockedWeapons,
  pendingBuildPoints,
  metrics,
  onCycleWeapon,
  onToggleBuildDrawer,
  onPause,
}) => {
  const currentWeaponMeta = WEAPON_META_MAP[activeWeapon];
  const btnSize = metrics.utilityButtonPx;

  return (
    <div
      className="flex items-center gap-1.5 pointer-events-auto"
      style={{ opacity: Math.min(0.86, metrics.idleOpacity + 0.16) }}
    >
      {onPause && (
        <button
          type="button"
          data-testid="touch-pause-button"
          aria-label="Pausar juego"
          onPointerDown={(e) => {
            e.stopPropagation();
            onPause();
          }}
          style={{ width: btnSize, height: btnSize, touchAction: 'none' }}
          className="y2k-cut-sm flex items-center justify-center border border-[#5a5f6b]/85 bg-[#0a0b0e]/62 active:bg-[#1a1d26] text-[#e5dfd2] cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
            <rect x="6" y="4" width="4" height="16" />
            <rect x="14" y="4" width="4" height="16" />
          </svg>
        </button>
      )}

      {onToggleBuildDrawer && (
        <button
          type="button"
          data-testid="touch-build-button"
          aria-label="Abrir build y personaje [TAB]"
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleBuildDrawer();
          }}
          style={{ minWidth: btnSize, height: btnSize, touchAction: 'none' }}
          className={`y2k-cut-sm relative px-2 flex items-center justify-center border font-mono text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
            pendingBuildPoints > 0
              ? 'border-[#fde047] bg-[#1b170b]/78 text-[#fde047]'
              : 'border-[#5a5f6b]/85 bg-[#0a0b0e]/62 active:bg-[#1a1d26] text-[#dad5c7]'
          }`}
        >
          TAB
          {pendingBuildPoints > 0 && (
            <span className="absolute -top-1 -right-1 px-1 bg-[#fde047] text-[#060609] text-[8px] font-extrabold leading-tight">
              +{pendingBuildPoints}
            </span>
          )}
        </button>
      )}

      {unlockedWeapons.length > 1 && (
        <button
          type="button"
          data-testid="touch-weapon-swap-button"
          aria-label={`Cambiar arma (actual: ${currentWeaponMeta.label})`}
          onPointerDown={(e) => {
            e.stopPropagation();
            onCycleWeapon();
          }}
          style={{ minWidth: btnSize + 10, height: btnSize, touchAction: 'none' }}
          className="y2k-cut-sm px-2 flex items-center justify-center border border-[#e5dfd2]/80 bg-[#0a0b0e]/65 active:bg-[#1e212b] text-[#e5dfd2] text-[10px] font-mono font-bold uppercase tracking-wider cursor-pointer"
        >
          {currentWeaponMeta.shortLabel} ↻
        </button>
      )}
    </div>
  );
});

export interface TouchActionClusterProps {
  dashReadyPct: number;
  meleeReadyPct: number;
  abilityReadyPct: number;
  classSkillReadyPct: number;
  classSkillGlyph: string;
  classSkillColor: string;
  hyperReflexActive: boolean;
  metrics: TouchControlMetrics;
  layout: 'landscape-arc' | 'portrait-row';
  onMelee: () => void;
  onDash: () => void;
  onAbility: () => void;
  onClassSkill?: () => void;
}

/**
 * Ergonomic combat action buttons ([Q], [C] Pulso, Sword, Dash).
 * - In landscape-arc: compact 2x2 / arc cluster tucked tightly next to the right aim stick.
 * - In portrait-row: single compact row above the right aim stick to keep central arena open.
 */
export const TouchActionCluster: React.FC<TouchActionClusterProps> = React.memo(({
  dashReadyPct,
  meleeReadyPct,
  abilityReadyPct,
  classSkillReadyPct,
  classSkillGlyph,
  classSkillColor,
  hyperReflexActive,
  metrics,
  layout,
  onMelee,
  onDash,
  onAbility,
  onClassSkill,
}) => {
  const btn = metrics.actionButtonPx;
  const abilityReady = abilityReadyPct >= 0.99;
  const classSkillReady = classSkillReadyPct >= 0.99;
  const meleeReady = meleeReadyPct >= 0.99;
  const dashReady = dashReadyPct >= 0.99;

  const classBtn = (
    <button
      type="button"
      data-testid="touch-class-skill-button"
      aria-label="Habilidad de clase [Q]"
      onPointerDown={(e) => {
        e.stopPropagation();
        onClassSkill?.();
      }}
      style={{
        width: btn,
        height: btn,
        touchAction: 'none',
        borderColor: classSkillReady ? classSkillColor : '#3a3e47',
        color: classSkillReady ? classSkillColor : '#6d6a63',
      }}
      className={`rounded-full flex flex-col items-center justify-center border text-[10px] font-mono font-bold leading-none transition-colors cursor-pointer ${
        classSkillReady ? 'bg-[#15131c]/75' : 'bg-[#0a0b0e]/55'
      }`}
    >
      <span className="text-[11px]">{classSkillGlyph}</span>
      <span className="text-[8px] opacity-90">Q</span>
    </button>
  );

  const pulseBtn = (
    <button
      type="button"
      data-testid="touch-ability-button"
      aria-label="Pulso de Ruptura [C]"
      onPointerDown={(e) => {
        e.stopPropagation();
        onAbility();
      }}
      style={{ width: btn, height: btn, touchAction: 'none' }}
      className={`rounded-full flex flex-col items-center justify-center border text-[9px] font-mono font-bold uppercase leading-none transition-colors cursor-pointer ${
        hyperReflexActive
          ? 'bg-[#211b10]/82 border-[#e5dfd2] text-[#e5dfd2]'
          : abilityReady
            ? 'bg-[#1b160d]/76 border-[#c9973e] text-[#c9973e]'
            : 'bg-[#0a0b0e]/55 border-[#3a3e47] text-[#6d6a63]'
      }`}
    >
      <span className="text-[10px]">◎</span>
      <span className="text-[8px]">C</span>
    </button>
  );

  const meleeBtn = (
    <button
      type="button"
      data-testid="touch-melee-button"
      aria-label="Espada cuerpo a cuerpo"
      onPointerDown={(e) => {
        e.stopPropagation();
        onMelee();
      }}
      style={{ width: btn, height: btn, touchAction: 'none' }}
      className={`rounded-full flex flex-col items-center justify-center border text-[9px] font-mono font-bold uppercase leading-none transition-colors cursor-pointer ${
        meleeReady
          ? 'bg-[#231015]/78 border-[#d92638] text-[#e5dfd2]'
          : 'bg-[#0a0b0e]/55 border-[#3a3e47] text-[#6d6a63]'
      }`}
    >
      <span className="text-[11px]">⚔</span>
      <span className="text-[8px]">ESP</span>
    </button>
  );

  const dashBtn = (
    <button
      type="button"
      data-testid="touch-dash-button"
      aria-label="Dash"
      onPointerDown={(e) => {
        e.stopPropagation();
        onDash();
      }}
      style={{ width: btn, height: btn, touchAction: 'none' }}
      className={`rounded-full flex flex-col items-center justify-center border text-[9px] font-mono font-bold uppercase leading-none transition-colors cursor-pointer ${
        dashReady
          ? 'bg-[#191b21]/78 border-[#e5dfd2] text-[#e5dfd2]'
          : 'bg-[#0a0b0e]/55 border-[#3a3e47] text-[#6d6a63]'
      }`}
    >
      <span className="text-[11px]">»</span>
      <span className="text-[8px]">DSH</span>
    </button>
  );

  if (layout === 'landscape-arc') {
    return (
      <div
        className="grid grid-cols-2 gap-1.5 pointer-events-auto"
        style={{ opacity: Math.min(0.88, metrics.idleOpacity + 0.2) }}
      >
        {classBtn}
        {pulseBtn}
        {meleeBtn}
        {dashBtn}
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-1.5 pointer-events-auto"
      style={{ opacity: Math.min(0.88, metrics.idleOpacity + 0.18) }}
    >
      {classBtn}
      {pulseBtn}
      {meleeBtn}
      {dashBtn}
    </div>
  );
});
