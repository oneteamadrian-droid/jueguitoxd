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
          className="y2k-cut-sm flex items-center justify-center border border-[#3a352c] bg-[#0e0f11]/72 active:bg-[#1a1a1b] active:scale-95 text-[#ece3cf] transition-transform duration-75 cursor-pointer"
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
          aria-label="Abrir equipo y personaje [Tab]"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleBuildDrawer();
          }}
          style={{ minWidth: btnSize, height: btnSize, touchAction: 'none' }}
          className={`y2k-cut-sm relative px-2.5 flex items-center justify-center border text-[13px] font-semibold active:scale-95 transition-transform duration-75 cursor-pointer ${
            pendingBuildPoints > 0
              ? 'border-[#a47c43] bg-[#131416]/90 text-[#c9973e]'
              : 'border-[#3a352c] bg-[#0e0f11]/72 active:bg-[#1a1a1b] text-[#c7bfae]'
          }`}
        >
          Tab
          {pendingBuildPoints > 0 && (
            <span className="absolute -top-1.5 -right-1.5 px-1.5 bg-[#c9973e] text-[#0e0f11] text-[13px] font-semibold leading-tight tabular-nums">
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
          className="y2k-cut-sm flex items-center justify-center border border-[#3a352c] bg-[#0e0f11]/72 active:bg-[#1a1a1b] active:scale-95 text-[#ece3cf] transition-transform duration-75 cursor-pointer"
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
          className="y2k-cut-sm px-2.5 flex items-center justify-center border border-[#a47c43]/80 bg-[#0e0f11]/75 active:bg-[#1a1a1b] active:scale-95 text-[#ece3cf] text-[13px] font-semibold transition-transform duration-75 cursor-pointer"
        >
          {currentWeaponMeta.shortLabel}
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
  label: string;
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
  label,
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
        borderColor: highlighted ? '#ece3cf' : ready ? readyBorder : '#2f2d29',
        color: highlighted ? '#ece3cf' : ready ? readyText : '#a39e93',
        backgroundColor: ready ? readyBg : 'rgba(14, 15, 17, 0.7)',
        boxShadow: ready
          ? `inset 0 0 0 1px rgba(255,255,255,0.08), 0 0 8px ${fillTint}`
          : 'none',
      }}
      className="relative overflow-hidden rounded-full flex items-center justify-center border-2 font-semibold leading-none active:scale-95 transition-transform duration-75 cursor-pointer select-none"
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
      <span className="relative z-10 text-[13px] leading-none px-1 text-center">{label}</span>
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
  classSkillGlyph: _classSkillGlyph,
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
        label="Q"
        sizePx={btn}
        readyPct={classSkillReadyPct}
        readyBorder={classSkillColor}
        readyText={classSkillColor}
        readyBg="rgba(19, 20, 22, 0.84)"
        fillTint={`${classSkillColor}38`}
        onPress={() => onClassSkill?.()}
      />
      <ActionPadButton
        testId="touch-ability-button"
        ariaLabel="Pulso de ruptura [C]"
        label="Pulso"
        sizePx={btn}
        readyPct={abilityReadyPct}
        readyBorder="#a47c43"
        readyText="#c9973e"
        readyBg={hyperReflexActive ? 'rgba(26, 26, 27, 0.9)' : 'rgba(19, 20, 22, 0.84)'}
        fillTint="rgba(201, 151, 62, 0.28)"
        highlighted={hyperReflexActive}
        onPress={onAbility}
      />
      <ActionPadButton
        testId="touch-melee-button"
        ariaLabel="Espada cuerpo a cuerpo"
        label="Espada"
        sizePx={btn}
        readyPct={meleeReadyPct}
        readyBorder="#d92638"
        readyText="#ece3cf"
        readyBg="rgba(19, 20, 22, 0.84)"
        fillTint="rgba(217, 38, 56, 0.3)"
        onPress={onMelee}
      />
      <ActionPadButton
        testId="touch-dash-button"
        ariaLabel="Esquiva"
        label="Esquiva"
        sizePx={btn}
        readyPct={dashReadyPct}
        readyBorder="#ece3cf"
        readyText="#ece3cf"
        readyBg="rgba(19, 20, 22, 0.84)"
        fillTint="rgba(236, 227, 207, 0.24)"
        onPress={onDash}
      />
    </div>
  );
});
