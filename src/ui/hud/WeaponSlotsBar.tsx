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
  classSkillName = 'Hab. Clase',
  classSkillGlyph = '◆',
  classSkillColor = '#22d3ee',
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
          className="pointer-events-none flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider"
        >
          {activeTags.slice(0, 2).map((tagId) => {
            const f = RUN_FANTASY_MAP[tagId];
            return (
              <span
                key={tagId}
                className="y2k-cut-sm px-1.5 py-0.5 bg-[#090b10]/90 border text-[#e5dfd2] flex items-center gap-1"
                style={{ borderColor: `${f.accentColor}99` }}
              >
                <span style={{ color: f.accentColor }} aria-hidden="true">{f.glyph}</span>
                <span>{f.shortLabel}</span>
              </span>
            );
          })}
          {activeModulatorLabel && (
            <span
              data-testid="active-modulator-pip"
              className="y2k-cut-sm px-1.5 py-0.5 bg-[#09212a]/92 border border-[#22d3ee] text-[#bae6fd] flex items-center gap-1"
            >
              <span aria-hidden="true">❖</span>
              <span>{activeModulatorLabel}</span>
            </span>
          )}
        </div>
      )}
      <div
        data-testid="weapon-bar"
        className="pointer-events-auto y2k-frame y2k-frame-reticle crucible-frame border-[#c89b54]/70 flex items-center gap-1.5 p-1"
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
                style={{ color: resourceBadge.color, borderColor: `${resourceBadge.color}66` }}
              >
                {resourceBadge.label}
              </span>
              <span className="font-mono-tabular text-[9px] text-[#8d887d] hidden sm:inline">
                {ammo ? `${ammo.rounds} / ${ammo.reserve}` : `${w.manaCost}MP`}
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

        {/* Parry / Espada Cuerpo a Cuerpo */}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onMelee();
          }}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 h-[36px] px-2.5 border text-left transition-colors cursor-pointer ${
            meleeReady
              ? 'bg-[#1d170c] border-[#c89b54] hover:border-[#f5c469] text-[#f3ead8]'
              : 'bg-[#101116] border-[#4e5d73]/60 text-[#8d887d]'
          }`}
          title={`Parry / Espada [${resolveInputGlyph('PARRY', inputMode)}]`}
        >
          <span className="inline-flex items-center justify-center px-1 h-4 font-mono text-[9px] font-bold bg-[#c89b54] text-[#060609]">
            {resolveInputGlyph('PARRY', inputMode)}
          </span>
          <span className="font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1">
            <span aria-hidden="true" className="text-[#f5c469]">◈</span>
            <span className="hidden md:inline">Parry</span>
          </span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(meleeReadyPct * 100)}%`,
              backgroundColor: meleeReady ? '#f5c469' : '#4e5d73',
            }}
          />
        </button>

        {/* Dash Cooldown Tile */}
        <div
          data-testid="dash-dock-tile"
          title={`Dash [${resolveInputGlyph('DASH', inputMode)}]`}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1 h-[36px] px-2 border ${
            dashReady
              ? 'bg-[#101520] border-[#4e5d73] text-[#e5dfd2]'
              : 'bg-[#0b0d13] border-[#323846] text-[#7a766d]'
          }`}
        >
          <span className="inline-flex items-center justify-center px-1 h-4 font-mono text-[9px] font-bold bg-[#1e2636] text-[#c89b54]">
            {resolveInputGlyph('DASH', inputMode)}
          </span>
          <span aria-hidden="true" className="text-[11px] font-bold">»</span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(dashReadyPct * 100)}%`,
              backgroundColor: dashReady ? '#c89b54' : '#4e5d73',
            }}
          />
        </div>

        {/* Habilidad Activa de Clase [Q] */}
        <button
          type="button"
          data-testid="class-skill-button"
          onClick={(e) => {
            e.currentTarget.blur();
            onClassSkill?.();
          }}
          style={{ borderColor: classSkillReady ? classSkillColor : '#4e5d73' }}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 h-[36px] px-2.5 border text-left transition-colors cursor-pointer ${
            classSkillReady
              ? 'bg-[#15131c] hover:border-[#e5dfd2] text-[#e5dfd2]'
              : 'bg-[#0e1015] text-[#7a766d]'
          }`}
          title={`${classSkillName} [${resolveInputGlyph('Q', inputMode)}] (${classSkillManaCost} MP)`}
        >
          <span
            className="inline-flex items-center justify-center px-1.5 h-4 font-mono text-[9px] font-bold"
            style={{
              backgroundColor: classSkillReady ? classSkillColor : '#20232b',
              color: classSkillReady ? '#060609' : '#7e7a72',
            }}
          >
            {resolveInputGlyph('Q', inputMode)}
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

        {/* Pulso de Ruptura [C] */}
        <button
          type="button"
          data-testid="ability-button"
          onClick={(e) => {
            e.currentTarget.blur();
            onAbility();
          }}
          className={`y2k-cut-sm relative overflow-hidden flex items-center gap-1.5 h-[36px] px-2.5 border text-left transition-colors cursor-pointer ${
            hyperReflexActive
              ? 'bg-[#211b10] border-[#f5c469] text-[#fde68a]'
              : abilityReady
                ? 'bg-[#171611] border-[#c89b54] hover:border-[#f5c469] text-[#e5dfd2]'
                : 'bg-[#0e1015] border-[#4e5d73]/60 text-[#7a766d]'
          }`}
          title={`Pulso de Ruptura [${resolveInputGlyph('C', inputMode)}]`}
        >
          <span
            className={`inline-flex items-center justify-center px-1.5 h-4 font-mono text-[9px] font-bold ${
              hyperReflexActive
                ? 'bg-[#f5c469] text-[#060609]'
                : abilityReady
                  ? 'bg-[#c89b54] text-[#060609]'
                  : 'bg-[#20232b] text-[#7e7a72]'
            }`}
          >
            {resolveInputGlyph('C', inputMode)}
          </span>
          <span className="font-display font-bold text-xs uppercase tracking-wider">✦ Pulso</span>
          <span className="font-mono-tabular text-[9px] font-bold">
            {hyperReflexActive ? 'ACT' : abilityReady ? 'OK' : `${Math.round(abilityReadyPct * 100)}%`}
          </span>
          <span
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
            style={{
              width: `${Math.round(abilityReadyPct * 100)}%`,
              backgroundColor: hyperReflexActive ? '#f5c469' : abilityReady ? '#c89b54' : '#505564',
            }}
          />
        </button>

        {(onToggleMap || onTacticalPing) && <div className="w-px h-6 bg-[#4e5d73]/70 mx-0.5 hidden sm:block" />}

        {onToggleMap && (
          <button
            type="button"
            data-testid="dock-map-button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMap();
            }}
            title={`Mapa [${resolveInputGlyph('M', inputMode)}]`}
            className="y2k-cut-sm hidden sm:flex items-center gap-1 h-[36px] px-2 bg-[#0e1118] hover:bg-[#192030] border border-[#4e5d73] hover:border-[#c89b54] font-mono text-[10px] font-bold text-[#e5dfd2] cursor-pointer"
          >
            <span className="text-[#f5c469]">[{resolveInputGlyph('M', inputMode)}]</span>
            <span aria-hidden="true">✦</span>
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
            title={`Ping Táctico [${resolveInputGlyph('V', inputMode)}]`}
            className="y2k-cut-sm hidden sm:flex items-center gap-1 h-[36px] px-2 bg-[#0e1118] hover:bg-[#192030] border border-[#4e5d73] hover:border-[#f5c469] font-mono text-[10px] font-bold text-[#fde68a] cursor-pointer"
          >
            <span>[{resolveInputGlyph('V', inputMode)}]</span>
            <span aria-hidden="true">▼</span>
          </button>
        )}
      </div>
    </div>
  );
});
