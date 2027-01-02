import React from 'react';
import { MAX_EQUIPPED_WEAPONS, WEAPON_META_MAP, WEAPON_RARITY_META } from '../../core/config';
import type { WeaponId } from '../../core/types';
import { RUN_FANTASY_MAP, type RunFantasyId } from '../../data/runFantasies';
import { getWeaponResourceBadge } from '../../data/weaponImpactTable';
import { resolveInputGlyph, type InputGlyphMode } from '../../systems/diegeticOnboarding';

export interface WeaponSlotsBarProps {
  unlockedWeapons: WeaponId[];
  activeWeapon: WeaponId;
  weaponLevels: Record<WeaponId, number>;
  weaponAmmo?: Partial<Record<WeaponId, { readonly rounds: number; readonly reserve: number }>>;
  weaponChargePct?: number;
  dashReadyPct?: number;
  meleeReadyPct: number;
  abilityReadyPct: number;
  hyperReflexActive: boolean;
  inputMode?: InputGlyphMode;
  activeWeaponFantasyTags?: readonly RunFantasyId[];
  activeModulatorLabel?: string | null;
  classSkillName?: string;
  classSkillGlyph?: string;
  classSkillColor?: string;
  classSkillReadyPct?: number;
  classSkillManaCost?: number;
  classBuffReadyLabel?: string | null;
  classShieldCharges?: number;
  onSelectWeapon: (weapon: WeaponId) => void;
  onMelee: () => void;
  onAbility: () => void;
  onClassSkill?: () => void;
  onToggleMap?: () => void;
  onTacticalPing?: () => void;
}

export const WeaponSlotsBar: React.FC<WeaponSlotsBarProps> = React.memo(({
  unlockedWeapons,
  activeWeapon,
  weaponLevels,
  weaponAmmo,
  weaponChargePct = 0,
  dashReadyPct = 1,
  meleeReadyPct,
  abilityReadyPct,
  hyperReflexActive,
  inputMode = 'pc',
  activeWeaponFantasyTags,
  activeModulatorLabel = null,
  classSkillName = 'Habilidad de clase',
  classSkillGlyph: _classSkillGlyph = '',
  classSkillColor = '#c9973e',
  classSkillReadyPct = 1,
  classSkillManaCost = 22,
  classBuffReadyLabel = null,
  classShieldCharges = 0,
  onSelectWeapon,
  onMelee,
  onAbility,
  onClassSkill,
  onToggleMap,
  onTacticalPing,
}) => {
  const equippedSlots = unlockedWeapons
    .slice(0, MAX_EQUIPPED_WEAPONS)
    .map((id) => WEAPON_META_MAP[id]);
  const dashReady = dashReadyPct >= 0.99;
  const meleeReady = meleeReadyPct >= 0.99;
  const abilityReady = abilityReadyPct >= 0.99;
  const classSkillReady = classSkillReadyPct >= 0.99;
  const activeTags = activeWeaponFantasyTags ?? WEAPON_META_MAP[activeWeapon]?.fantasyTags ?? [];

  return (
    <div className="flex flex-col items-center gap-1 pointer-events-none crucible-action-dock-safe">
      {/* Active Weapon Fantasy tags + Modulator pip strip */}
      {activeTags.length > 0 && (
        <div
          data-testid="weapon-fantasy-strip"
          className="pointer-events-none flex flex-wrap items-center justify-center gap-1 text-[13px] font-medium"
        >
          {activeTags.slice(0, 2).map((tagId) => {
            const f = RUN_FANTASY_MAP[tagId];
            return (
              <span
                key={tagId}
                className="y2k-cut-sm px-2 py-0.5 bg-[#0e0f11]/92 border text-[#ece3cf]"
                style={{ borderColor: `${f.accentColor}99` }}
              >
                {f.shortLabel}
              </span>
            );
          })}
          {activeModulatorLabel && (
            <span
              data-testid="active-modulator-pip"
              className="y2k-cut-sm px-2 py-0.5 bg-[#131416]/94 border border-[#a47c43] text-[#c9973e]"
            >
              {activeModulatorLabel}
            </span>
          )}
        </div>
      )}
      <div
        data-testid="weapon-bar"
        className="pointer-events-auto crucible-frame border-[#3a352c] flex flex-wrap items-center justify-center gap-1.5 p-1.5"
      >
        {Array.from({ length: MAX_EQUIPPED_WEAPONS }, (_, slotIdx) => {
          const w = equippedSlots[slotIdx];
          if (!w) {
            return (
              <div
                key={`empty-slot-${slotIdx}`}
                data-testid={`weapon-slot-${slotIdx + 1}-empty`}
                className="y2k-cut-sm flex items-center gap-1.5 min-h-[40px] px-2.5 border border-dashed border-[#2f2d29] bg-[#0e0f11]/90 text-[#a39e93] text-[13px]"
                title="Ranura de arma vacía"
              >
                <span className="tabular-nums font-semibold">[{slotIdx + 1}]</span>
                <span>—</span>
              </div>
            );
          }

          const active = activeWeapon === w.id;
          const forgeLevel = weaponLevels[w.id] ?? 0;
          const rarity = WEAPON_RARITY_META[w.rarity];
          const ammo = weaponAmmo?.[w.id];
          const resourceBadge = getWeaponResourceBadge(w.id);
          const chargeRatio = active ? Math.max(0, Math.min(1, weaponChargePct)) : 0;

          return (
            <button
              key={`${w.id}-${slotIdx}`}
              type="button"
              data-testid={`weapon-slot-${slotIdx + 1}`}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectWeapon(w.id);
              }}
              style={{ borderColor: active ? rarity.color : `${rarity.color}66` }}
              title={`${w.name} (${rarity.label}) — ${w.shortDesc}`}
              className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 min-h-[40px] px-2.5 py-1 border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1a1a1b] text-[#ece3cf]'
                  : 'bg-[#131416] text-[#a39e93] hover:text-[#ece3cf]'
              }`}
            >
              <span
                className="inline-flex items-center justify-center px-1 text-[13px] font-semibold tabular-nums"
                style={{
                  color: active ? rarity.color : '#a39e93',
                }}
              >
                [{slotIdx + 1}]
              </span>
              <span className="font-display font-semibold text-[13px] flex items-center gap-1">
                <span>{w.shortLabel}</span>
                {forgeLevel > 0 && (
                  <span className="tabular-nums text-[13px] text-[#c9973e]">+{forgeLevel}</span>
                )}
              </span>
              <span
                className="text-[13px] font-medium hidden md:inline"
                style={{ color: resourceBadge.color }}
              >
                {resourceBadge.label}
              </span>
              <span className="tabular-nums text-[13px] text-[#a39e93] hidden sm:inline">
                {ammo ? `${ammo.rounds}/${ammo.reserve}` : `${w.manaCost} maná`}
              </span>
              {chargeRatio > 0.02 && (
                <span
                  className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] transition-[width] duration-75"
                  style={{
                    width: `${Math.round(chargeRatio * 100)}%`,
                    backgroundColor: chargeRatio >= 0.95 ? '#ece3cf' : rarity.color,
                  }}
                />
              )}
            </button>
          );
        })}

        <div className="w-px h-6 bg-[#2f2d29] mx-0.5" />

        {/* Parry / Melee sword */}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onMelee();
          }}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 min-h-[40px] px-2.5 py-1 border text-left transition-colors cursor-pointer ${
            meleeReady
              ? 'bg-[#1a1a1b] border-[#a47c43] hover:border-[#c9973e] text-[#ece3cf]'
              : 'bg-[#131416] border-[#2f2d29] text-[#a39e93]'
          }`}
          title={`Parada con espada [${resolveInputGlyph('PARRY', inputMode)}]`}
        >
          <span className="text-[13px] font-semibold text-[#c9973e]">
            [{resolveInputGlyph('PARRY', inputMode)}]
          </span>
          <span className="font-display font-semibold text-[13px] hidden md:inline">
            Parada
          </span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(meleeReadyPct * 100)}%`,
              backgroundColor: meleeReady ? '#c9973e' : '#3a352c',
            }}
          />
        </button>

        {/* Dash Cooldown Tile */}
        <div
          data-testid="dash-dock-tile"
          title={`Esquiva [${resolveInputGlyph('DASH', inputMode)}]`}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 min-h-[40px] px-2.5 py-1 border ${
            dashReady
              ? 'bg-[#131416] border-[#3a352c] text-[#ece3cf]'
              : 'bg-[#0e0f11] border-[#2f2d29] text-[#a39e93]'
          }`}
        >
          <span className="text-[13px] font-semibold text-[#a58a5c]">
            [{resolveInputGlyph('DASH', inputMode)}]
          </span>
          <span className="text-[13px] font-medium hidden md:inline">Esquiva</span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(dashReadyPct * 100)}%`,
              backgroundColor: dashReady ? '#c9973e' : '#3a352c',
            }}
          />
        </div>

        {/* Class Active Skill [Q] */}
        <button
          type="button"
          data-testid="class-skill-button"
          onClick={(e) => {
            e.currentTarget.blur();
            onClassSkill?.();
          }}
          style={{ borderColor: classSkillReady ? classSkillColor : '#2f2d29' }}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 min-h-[40px] px-2.5 py-1 border text-left transition-colors cursor-pointer ${
            classSkillReady
              ? 'bg-[#1a1a1b] hover:border-[#ece3cf] text-[#ece3cf]'
              : 'bg-[#131416] text-[#a39e93]'
          }`}
          title={`${classSkillName} [${resolveInputGlyph('Q', inputMode)}] (${classSkillManaCost} maná)`}
        >
          <span
            className="text-[13px] font-semibold"
            style={{ color: classSkillReady ? classSkillColor : '#a39e93' }}
          >
            [{resolveInputGlyph('Q', inputMode)}]
          </span>
          <span className="font-display font-semibold text-[13px] hidden sm:inline">
            {classSkillName.split(' ')[0]}
          </span>
          <span className="tabular-nums text-[13px] font-medium text-[#c7bfae]">
            {classBuffReadyLabel
              ? classBuffReadyLabel
              : classShieldCharges > 0
                ? `Escudo ${classShieldCharges}`
                : classSkillReady
                  ? `${classSkillManaCost} maná`
                  : `${Math.round(classSkillReadyPct * 100)}%`}
          </span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(classSkillReadyPct * 100)}%`,
              backgroundColor: classSkillReady ? classSkillColor : '#3a352c',
            }}
          />
        </button>

        {/* Pulso de Ruptura [C] */}
        <button
          type="button"
          data-testid="ability-button"
          onClick={(e) => {
            e.currentTarget.blur();
            onAbility();
          }}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 min-h-[40px] px-2.5 py-1 border text-left transition-colors cursor-pointer ${
            hyperReflexActive
              ? 'bg-[#1a1a1b] border-[#a47c43] text-[#c9973e]'
              : abilityReady
                ? 'bg-[#1a1a1b] border-[#a47c43] hover:border-[#c9973e] text-[#ece3cf]'
                : 'bg-[#131416] border-[#2f2d29] text-[#a39e93]'
          }`}
          title={`Pulso de ruptura [${resolveInputGlyph('C', inputMode)}]`}
        >
          <span className={`text-[13px] font-semibold ${hyperReflexActive || abilityReady ? 'text-[#c9973e]' : 'text-[#a39e93]'}`}>
            [{resolveInputGlyph('C', inputMode)}]
          </span>
          <span className="font-display font-semibold text-[13px]">Pulso</span>
          <span className="tabular-nums text-[13px] font-medium text-[#c7bfae]">
            {hyperReflexActive ? 'Activo' : abilityReady ? 'Listo' : `${Math.round(abilityReadyPct * 100)}%`}
          </span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(abilityReadyPct * 100)}%`,
              backgroundColor: hyperReflexActive || abilityReady ? '#c9973e' : '#3a352c',
            }}
          />
        </button>

        {(onToggleMap || onTacticalPing) && <div className="w-px h-6 bg-[#2f2d29] mx-0.5 hidden sm:block" />}

        {onToggleMap && (
          <button
            type="button"
            data-testid="dock-map-button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMap();
            }}
            title={`Mapa [${resolveInputGlyph('M', inputMode)}]`}
            className="y2k-cut-sm hidden sm:flex items-center gap-1 min-h-[40px] px-2.5 bg-[#131416] hover:bg-[#1a1a1b] border border-[#3a352c] hover:border-[#a47c43] text-[13px] font-medium text-[#ece3cf] cursor-pointer"
          >
            <span className="text-[#c9973e] font-semibold">[{resolveInputGlyph('M', inputMode)}]</span>
            <span>Mapa</span>
          </button>
        )}

        {onTacticalPing && (
          <button
            type="button"
            data-testid="dock-ping-button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTacticalPing();
            }}
            title={`Señal táctica [${resolveInputGlyph('V', inputMode)}]`}
            className="y2k-cut-sm hidden sm:flex items-center gap-1 min-h-[40px] px-2.5 bg-[#131416] hover:bg-[#1a1a1b] border border-[#3a352c] hover:border-[#a47c43] text-[13px] font-medium text-[#ece3cf] cursor-pointer"
          >
            <span className="text-[#c9973e] font-semibold">[{resolveInputGlyph('V', inputMode)}]</span>
            <span>Señal</span>
          </button>
        )}
      </div>
    </div>
  );
});
