import React from 'react';
import { MAX_EQUIPPED_WEAPONS, WEAPON_META_MAP, WEAPON_RARITY_META } from '../../core/config';
import type { WeaponId } from '../../core/types';

export interface WeaponSlotsBarProps {
  unlockedWeapons: WeaponId[];
  activeWeapon: WeaponId;
  weaponLevels: Record<WeaponId, number>;
  weaponChargePct?: number;
  meleeReadyPct: number;
  abilityReadyPct: number;
  hyperReflexActive: boolean;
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
}

export const WeaponSlotsBar: React.FC<WeaponSlotsBarProps> = React.memo(({
  unlockedWeapons,
  activeWeapon,
  weaponLevels,
  weaponChargePct = 0,
  meleeReadyPct,
  abilityReadyPct,
  hyperReflexActive,
  classSkillName = 'Hab. Clase',
  classSkillGlyph = '◆',
  classSkillColor = '#e11d48',
  classSkillReadyPct = 1,
  classSkillManaCost = 22,
  classBuffReadyLabel = null,
  classShieldCharges = 0,
  onSelectWeapon,
  onMelee,
  onAbility,
  onClassSkill,
}) => {
  const equippedSlots = unlockedWeapons
    .slice(0, MAX_EQUIPPED_WEAPONS)
    .map((id) => WEAPON_META_MAP[id]);
  const meleeReady = meleeReadyPct >= 0.99;
  const abilityReady = abilityReadyPct >= 0.99;
  const classSkillReady = classSkillReadyPct >= 0.99;

  return (
    <div className="flex items-end justify-center pointer-events-none">
      <div
        data-testid="weapon-bar"
        className="pointer-events-auto y2k-frame y2k-frame-reticle flex items-center gap-1.5 p-1"
      >
        {Array.from({ length: MAX_EQUIPPED_WEAPONS }, (_, slotIdx) => {
          const w = equippedSlots[slotIdx];
          if (!w) {
            return (
              <div
                key={`empty-slot-${slotIdx}`}
                data-testid={`weapon-slot-${slotIdx + 1}-empty`}
                className="y2k-cut-sm flex items-center gap-1.5 h-[36px] px-2 border border-dashed border-[#343843] bg-[#0a0b0e]/90 text-[#5c5a54]"
                title="Ranura de arma vacía"
              >
                <span className="inline-flex items-center justify-center w-4 h-4 font-mono text-[10px] font-bold bg-[#15171d] border border-[#323640]">
                  {slotIdx + 1}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider">—</span>
              </div>
            );
          }

          const active = activeWeapon === w.id;
          const forgeLevel = weaponLevels[w.id] ?? 0;
          const rarity = WEAPON_RARITY_META[w.rarity];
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
              className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 h-[36px] px-2.5 border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1c1a1c] text-[#e5dfd2]'
                  : 'bg-[#0e1015] text-[#9b968a] hover:text-[#e5dfd2]'
              }`}
            >
              <span
                className="inline-flex items-center justify-center w-4 h-4 font-mono text-[10px] font-bold"
                style={{
                  backgroundColor: active ? rarity.color : '#1a1c22',
                  color: active ? '#060609' : '#9b968a',
                }}
              >
                {slotIdx + 1}
              </span>
              <span className="font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1">
                <span>{w.shortLabel}</span>
                {forgeLevel > 0 && (
                  <span className="font-mono-tabular text-[10px] text-[#c9973e]">+{forgeLevel}</span>
                )}
              </span>
              <span
                className="font-mono text-[8px] font-bold uppercase px-1 py-px border hidden md:inline"
                style={{ color: rarity.color, borderColor: `${rarity.color}55` }}
              >
                {rarity.label.slice(0, 3)}
              </span>
              <span className="font-mono-tabular text-[9px] text-[#8d887d] hidden sm:inline">
                {w.manaCost}MP
              </span>
              {chargeRatio > 0.02 && (
                <span
                  className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] transition-[width] duration-75"
                  style={{
                    width: `${Math.round(chargeRatio * 100)}%`,
                    backgroundColor: chargeRatio >= 0.95 ? '#f8fafc' : rarity.color,
                  }}
                />
              )}
            </button>
          );
        })}

        <div className="w-px h-6 bg-[#3a3e48] mx-0.5" />

        {/* Espada Cuerpo a Cuerpo */}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onMelee();
          }}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 h-[36px] px-2.5 border text-left transition-colors cursor-pointer ${
            meleeReady
              ? 'bg-[#191114] border-[#d92638]/80 hover:border-[#e5dfd2] text-[#e5dfd2]'
              : 'bg-[#101116] border-[#3d414b] text-[#8d887d]'
          }`}
          title="Espada [RMB / E]"
        >
          <span className="inline-flex items-center justify-center px-1 h-4 font-mono text-[9px] font-bold bg-[#9e1b29] text-[#e5dfd2]">
            RMB
          </span>
          <span className="font-display font-bold text-xs uppercase tracking-wider">Espada</span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(meleeReadyPct * 100)}%`,
              backgroundColor: meleeReady ? '#d92638' : '#6c6962',
            }}
          />
        </button>

        {/* Habilidad Activa de Clase [Q] */}
        <button
          type="button"
          data-testid="class-skill-button"
          onClick={(e) => {
            e.currentTarget.blur();
            onClassSkill?.();
          }}
          style={{ borderColor: classSkillReady ? classSkillColor : '#3a3e47' }}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 h-[36px] px-2.5 border text-left transition-colors cursor-pointer ${
            classSkillReady
              ? 'bg-[#15131c] hover:border-[#e5dfd2] text-[#e5dfd2]'
              : 'bg-[#0e1015] text-[#7a766d]'
          }`}
          title={`${classSkillName} [Q] (${classSkillManaCost} MP)`}
        >
          <span
            className="inline-flex items-center justify-center px-1.5 h-4 font-mono text-[9px] font-bold"
            style={{
              backgroundColor: classSkillReady ? classSkillColor : '#20232b',
              color: classSkillReady ? '#060609' : '#7e7a72',
            }}
          >
            Q
          </span>
          <span className="font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1">
            <span style={{ color: classSkillReady ? classSkillColor : '#7a766d' }}>{classSkillGlyph}</span>
            <span className="hidden sm:inline">{classSkillName.split(' ')[0]}</span>
          </span>
          <span className="font-mono-tabular text-[9px] font-bold">
            {classBuffReadyLabel
              ? classBuffReadyLabel
              : classShieldCharges > 0
                ? `⛨${classShieldCharges}`
                : classSkillReady
                  ? `${classSkillManaCost}MP`
                  : `${Math.round(classSkillReadyPct * 100)}%`}
          </span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(classSkillReadyPct * 100)}%`,
              backgroundColor: classSkillReady ? classSkillColor : '#505564',
            }}
          />
        </button>

        {/* Pulso de Ruptura [C] (único indicador en HUD) */}
        <button
          type="button"
          data-testid="ability-button"
          onClick={(e) => {
            e.currentTarget.blur();
            onAbility();
          }}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 h-[36px] px-2.5 border text-left transition-colors cursor-pointer ${
            hyperReflexActive
              ? 'bg-[#211b10] border-[#fde047] text-[#fde047]'
              : abilityReady
                ? 'bg-[#171611] border-[#c9973e] hover:border-[#e5dfd2] text-[#e5dfd2]'
                : 'bg-[#0e1015] border-[#3a3e47] text-[#7a766d]'
          }`}
          title="Pulso de Ruptura [C]"
        >
          <span
            className={`inline-flex items-center justify-center px-1.5 h-4 font-mono text-[9px] font-bold ${
              hyperReflexActive
                ? 'bg-[#fde047] text-[#060609]'
                : abilityReady
                  ? 'bg-[#c9973e] text-[#060609]'
                  : 'bg-[#20232b] text-[#7e7a72]'
            }`}
          >
            C
          </span>
          <span className="font-display font-bold text-xs uppercase tracking-wider">Pulso</span>
          <span className="font-mono-tabular text-[9px] font-bold">
            {hyperReflexActive ? 'ACT' : abilityReady ? 'OK' : `${Math.round(abilityReadyPct * 100)}%`}
          </span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(abilityReadyPct * 100)}%`,
              backgroundColor: hyperReflexActive ? '#fde047' : abilityReady ? '#c9973e' : '#505564',
            }}
          />
        </button>
      </div>
    </div>
  );
});
