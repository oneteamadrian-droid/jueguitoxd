import React from 'react';
import { MAX_EQUIPPED_WEAPONS, WEAPON_META_MAP } from '../../core/config';
import type { WeaponId } from '../../core/types';

export interface WeaponSlotsBarProps {
  unlockedWeapons: WeaponId[];
  activeWeapon: WeaponId;
  weaponLevels: Record<WeaponId, number>;
  meleeReadyPct: number;
  abilityReadyPct: number;
  hyperReflexActive: boolean;
  onSelectWeapon: (weapon: WeaponId) => void;
  onMelee: () => void;
  onAbility: () => void;
}

export const WeaponSlotsBar: React.FC<WeaponSlotsBarProps> = React.memo(({
  unlockedWeapons,
  activeWeapon,
  weaponLevels,
  meleeReadyPct,
  abilityReadyPct,
  hyperReflexActive,
  onSelectWeapon,
  onMelee,
  onAbility,
}) => {
  const equippedSlots = unlockedWeapons
    .slice(0, MAX_EQUIPPED_WEAPONS)
    .map((id) => WEAPON_META_MAP[id]);
  const abilityReady = abilityReadyPct >= 0.99;

  return (
    <div className="flex items-end justify-center gap-2 pointer-events-none">
      <div
        data-testid="weapon-bar"
        className="pointer-events-auto y2k-frame y2k-frame-reticle flex items-center gap-1.5 p-1.5"
      >
        {Array.from({ length: MAX_EQUIPPED_WEAPONS }, (_, slotIdx) => {
          const w = equippedSlots[slotIdx];
          if (!w) {
            return (
              <div
                key={`empty-slot-${slotIdx}`}
                data-testid={`weapon-slot-${slotIdx + 1}-empty`}
                className="y2k-cut-sm flex items-center gap-2 min-h-[44px] px-2.5 py-1 border border-dashed border-[#3f434e] bg-[#0a0b0e] text-[#6d6a63]"
                title="Ranura vacía — Puedes llevar un máximo de 2 armas a la vez"
              >
                <span className="inline-flex items-center justify-center w-5 h-5 font-mono text-[11px] font-bold bg-[#181a20] border border-[#3a3e47] text-[#6d6a63]">
                  {slotIdx + 1}
                </span>
                <div className="leading-tight">
                  <div className="font-mono font-bold text-xs uppercase tracking-wider">Vacía</div>
                  <div className="text-[10px] font-mono text-[#6d6a63] hidden md:block">Máx. 2 armas</div>
                </div>
              </div>
            );
          }

          const active = activeWeapon === w.id;
          const forgeLevel = weaponLevels[w.id] ?? 0;

          return (
            <button
              key={`${w.id}-${slotIdx}`}
              type="button"
              data-testid={`weapon-slot-${slotIdx + 1}`}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectWeapon(w.id);
              }}
              className={`y2k-cut-sm relative flex items-center gap-2 min-h-[44px] px-2.5 py-1 border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1c1a1c] border-[#e5dfd2] text-[#e5dfd2]'
                  : 'bg-[#0e1015] border-[#3d414b] text-[#9b968a] hover:text-[#e5dfd2] hover:border-[#7d818d]'
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-5 h-5 font-mono text-[11px] font-bold ${
                  active ? 'bg-[#d92638] text-[#e5dfd2]' : 'bg-[#1a1c22] text-[#9b968a]'
                }`}
              >
                {slotIdx + 1}
              </span>
              <div className="leading-tight">
                <div className="font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1">
                  <span>{w.shortLabel}</span>
                  {forgeLevel > 0 && (
                    <span className="font-mono-tabular text-[10px] text-[#c9973e]">
                      +{forgeLevel}
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-mono-tabular text-[#9b968a] hidden md:block">
                  {w.manaCost} MP
                </div>
              </div>
            </button>
          );
        })}

        <div className="w-px h-8 bg-[#3f434e] mx-0.5" />

        {/* Espada Cuerpo a Cuerpo */}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onMelee();
          }}
          className="y2k-cut-sm flex items-center gap-2 min-h-[44px] px-2.5 py-1 border bg-[#191114] border-[#d92638]/80 hover:border-[#e5dfd2] text-[#e5dfd2] text-left transition-colors cursor-pointer"
          title="Ataque cuerpo a cuerpo: 0 Maná, corta balas y recupera maná"
        >
          <span className="inline-flex items-center justify-center px-1.5 h-5 font-mono text-[10px] font-bold bg-[#9e1b29] text-[#e5dfd2]">
            RMB/E
          </span>
          <div className="leading-tight">
            <div className="font-display font-bold text-xs uppercase tracking-wider">Espada</div>
            <div className="text-[10px] font-mono text-[#c9973e] hidden md:block">
              {meleeReadyPct >= 0.99 ? '0 MP' : 'REC.'}
            </div>
          </div>
        </button>

        {/* Habilidad Activa: Pulso de Ruptura [C] */}
        <button
          type="button"
          data-testid="ability-button"
          onClick={(e) => {
            e.currentTarget.blur();
            onAbility();
          }}
          className={`y2k-cut-sm flex items-center gap-2 min-h-[44px] px-2.5 py-1 border text-left transition-colors cursor-pointer ${
            hyperReflexActive
              ? 'bg-[#211b10] border-[#e5dfd2] text-[#e5dfd2]'
              : abilityReady
                ? 'bg-[#171611] border-[#c9973e] hover:border-[#e5dfd2] text-[#e5dfd2]'
                : 'bg-[#0e1015] border-[#3a3e47] text-[#6d6a63]'
          }`}
          title="Pulso de Ruptura [C]: Convierte balas enemigas en Oro y Maná, otorga Hiper-Reflejo"
        >
          <span
            className={`inline-flex items-center justify-center px-1.5 h-5 font-mono text-[10px] font-bold ${
              abilityReady ? 'bg-[#c9973e] text-[#060609]' : 'bg-[#20232b] text-[#7e7a72]'
            }`}
          >
            C
          </span>
          <div className="leading-tight">
            <div className="font-display font-bold text-xs uppercase tracking-wider">Pulso</div>
            <div className="text-[10px] font-mono-tabular hidden md:block">
              {hyperReflexActive
                ? 'REFLEJO'
                : abilityReady
                  ? 'LISTO'
                  : `${Math.round(abilityReadyPct * 100)}%`}
            </div>
          </div>
        </button>
      </div>
    </div>
  );
});
