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
  /** The radio of Tres: a tap is two knocks, held is the dial. */
  onRadioHold?: (held: boolean) => void;
}

/**
 * Compact ergonomic left-corner utility controls (Pause, [TAB] Build/RPG, Weapon Swap).
 * Targets stay >= 44px with low idle opacity so they feel effortless without crowding combat.
 */
export const TouchUtilityCluster: React.FC<TouchUtilityClusterProps> = React.memo(({
  activeWeapon,
  unlockedWeapons,
  pendingBuildPoints,
  metrics,
  onCycleWeapon,
  onToggleBuildDrawer,
  onPause,
  onRadioHold,
}) => {
  const currentWeaponMeta = WEAPON_META_MAP[activeWeapon];
  const btnSize = metrics.utilityButtonPx;

  return (
    <div
      className="flex items-center pointer-events-auto"
      style={{
        gap: metrics.utilityGapPx,
        opacity: Math.min(0.86, metrics.idleOpacity + 0.16),
        touchAction: 'none',
      }}
    >
      {onPause && (
        <button
          type="button"
          data-testid="touch-pause-button"
          aria-label="Pausar juego"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onPause();
          }}
          style={{ width: btnSize, height: btnSize, touchAction: 'none' }}
          className="y2k-cut-sm flex items-center justify-center border border-[#5a5f6b]/85 bg-[#0a0b0e]/64 active:bg-[#1a1d26] active:scale-95 text-[#e5dfd2] transition-transform duration-75 cursor-pointer"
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
            e.preventDefault();
            e.stopPropagation();
            onToggleBuildDrawer();
          }}
          style={{ minWidth: btnSize, height: btnSize, touchAction: 'none' }}
          className={`y2k-cut-sm relative px-2 flex items-center justify-center border font-mono text-[10px] font-bold uppercase tracking-wider active:scale-95 transition-transform duration-75 cursor-pointer ${
            pendingBuildPoints > 0
              ? 'border-[#fde047] bg-[#1b170b]/80 text-[#fde047]'
              : 'border-[#5a5f6b]/85 bg-[#0a0b0e]/64 active:bg-[#1a1d26] text-[#dad5c7]'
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

      {onRadioHold && (
        <button
          type="button"
          data-testid="touch-radio-button"
          aria-label="Radio: dos golpes; mantener para buscar voces"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            onRadioHold(true);
          }}
          onPointerUp={() => onRadioHold(false)}
          onPointerCancel={() => onRadioHold(false)}
          style={{ width: btnSize, height: btnSize, touchAction: 'none' }}
          className="y2k-cut-sm flex items-center justify-center border border-[#5a5f6b]/85 bg-[#0a0b0e]/64 active:bg-[#1a1d26] active:scale-95 text-[#e5dfd2] transition-transform duration-75 cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M9 9 7 2M7 9h10v13H7zM10 13h4M10 16h4" />
          </svg>
        </button>
      )}

      {unlockedWeapons.length > 1 && (
        <button
          type="button"
          data-testid="touch-weapon-swap-button"
          aria-label={`Cambiar arma (actual: ${currentWeaponMeta.label})`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onCycleWeapon();
          }}
          style={{ minWidth: btnSize + 10, height: btnSize, touchAction: 'none' }}
          className="y2k-cut-sm px-2 flex items-center justify-center border border-[#e5dfd2]/80 bg-[#0a0b0e]/68 active:bg-[#1e212b] active:scale-95 text-[#e5dfd2] text-[10px] font-mono font-bold uppercase tracking-wider transition-transform duration-75 cursor-pointer"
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
  layout: 'landscape-arc' | 'portrait-grid';
  onMelee: () => void;
  onDash: () => void;
  onAbility: () => void;
  onClassSkill?: () => void;
}

interface ActionPadButtonProps {
  testId: string;
  ariaLabel: string;
  glyph: string;
  tag: string;
  sizePx: number;
  readyPct: number;
  readyBorder: string;
  readyText: string;
  readyBg: string;
  fillTint: string;
  highlighted?: boolean;
  onPress: () => void;
}

const ActionPadButton: React.FC<ActionPadButtonProps> = ({
  testId,
  ariaLabel,
  glyph,
  tag,
  sizePx,
  readyPct,
  readyBorder,
  readyText,
  readyBg,
  fillTint,
  highlighted = false,
  onPress,
}) => {
  const clamped = Math.max(0, Math.min(1, readyPct));
  const ready = clamped >= 0.99;

  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={ariaLabel}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onPress();
      }}
      style={{
        width: sizePx,
        height: sizePx,
        touchAction: 'none',
        borderColor: highlighted ? '#e5dfd2' : ready ? readyBorder : '#3a3e47',
        color: highlighted ? '#e5dfd2' : ready ? readyText : '#7a776f',
        backgroundColor: ready ? readyBg : 'rgba(10, 11, 14, 0.6)',
        boxShadow: ready
          ? `inset 0 0 0 1px rgba(255,255,255,0.12), 0 0 8px ${fillTint}`
          : 'none',
      }}
      className="relative overflow-hidden rounded-full flex flex-col items-center justify-center border-2 font-mono font-bold leading-none active:scale-95 transition-transform duration-75 cursor-pointer select-none"
    >
      {/* Cooldown charge fill rising cleanly from bottom while recharging */}
      {!ready && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 transition-[height] duration-75"
          style={{
            height: `${Math.round(clamped * 100)}%`,
            backgroundColor: fillTint,
          }}
        />
      )}
      <span className="relative z-10 text-[12px] leading-none">{glyph}</span>
      <span className="relative z-10 text-[8px] mt-0.5 tracking-wider opacity-90">{tag}</span>
    </button>
  );
};

/**
 * Ergonomic 2x2 combat action cluster ([Q], [C] Pulso, Sword, Dash).
 * - Targets are always >= 44px with explicit actionGapPx separation to prevent mis-taps.
 * - Dash sits bottom-right closest to the aim/fire thumb for instant panic dodges.
 * - Consistent 2x2 layout in both landscape and portrait prevents narrow-screen collisions.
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

  return (
    <div
      data-testid="touch-action-cluster"
      data-cluster-layout={layout}
      className="grid grid-cols-2 pointer-events-auto"
      style={{
        gap: metrics.actionGapPx,
        opacity: Math.min(0.9, metrics.idleOpacity + 0.22),
        touchAction: 'none',
      }}
    >
      <ActionPadButton
        testId="touch-class-skill-button"
        ariaLabel="Habilidad de clase [Q]"
        glyph={classSkillGlyph}
        tag="Q"
        sizePx={btn}
        readyPct={classSkillReadyPct}
        readyBorder={classSkillColor}
        readyText={classSkillColor}
        readyBg="rgba(21, 19, 28, 0.78)"
        fillTint={`${classSkillColor}38`}
        onPress={() => onClassSkill?.()}
      />
      <ActionPadButton
        testId="touch-ability-button"
        ariaLabel="Pulso de Ruptura [C]"
        glyph="◎"
        tag="C"
        sizePx={btn}
        readyPct={abilityReadyPct}
        readyBorder="#c9973e"
        readyText="#c9973e"
        readyBg={hyperReflexActive ? 'rgba(33, 27, 16, 0.86)' : 'rgba(27, 22, 13, 0.78)'}
        fillTint="rgba(201, 151, 62, 0.28)"
        highlighted={hyperReflexActive}
        onPress={onAbility}
      />
      <ActionPadButton
        testId="touch-melee-button"
        ariaLabel="Espada cuerpo a cuerpo"
        glyph="⚔"
        tag="ESP"
        sizePx={btn}
        readyPct={meleeReadyPct}
        readyBorder="#d92638"
        readyText="#e5dfd2"
        readyBg="rgba(35, 16, 21, 0.8)"
        fillTint="rgba(217, 38, 56, 0.3)"
        onPress={onMelee}
      />
      <ActionPadButton
        testId="touch-dash-button"
        ariaLabel="Dash"
        glyph="»"
        tag="DSH"
        sizePx={btn}
        readyPct={dashReadyPct}
        readyBorder="#e5dfd2"
        readyText="#e5dfd2"
        readyBg="rgba(25, 27, 33, 0.82)"
        fillTint="rgba(229, 223, 210, 0.24)"
        onPress={onDash}
      />
    </div>
  );
});
