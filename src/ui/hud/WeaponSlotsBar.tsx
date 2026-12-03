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
        className="pointer-events-auto flex items-center gap-1.5 bg-[#0c111b]/94 border border-slate-500/75 p-1.5 shadow-xl"
      >
        {Array.from({ length: MAX_EQUIPPED_WEAPONS }, (_, slotIdx) => {
          const w = equippedSlots[slotIdx];
          if (!w) {
            return (
              <div
                key={`empty-slot-${slotIdx}`}
                data-testid={`weapon-slot-${slotIdx + 1}-empty`}
                className="flex items-center gap-2 min-h-[44px] px-2.5 py-1 border border-dashed border-slate-600 bg-[#0f1522] text-slate-500"
                title="Ranura vacía — Puedes llevar un máximo de 2 armas a la vez"
              >
                <span className="inline-flex items-center justify-center w-5 h-5 font-mono text-[11px] font-bold bg-slate-800 text-slate-500">
                  {slotIdx + 1}
                </span>
                <div className="leading-tight">
                  <div className="font-display font-bold text-xs">Vacía</div>
                  <div className="text-[10px] font-mono text-slate-500 hidden md:block">Máx. 2 armas</div>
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
              className={`relative flex items-center gap-2 min-h-[44px] px-2.5 py-1 border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1a243a] border-sky-400 text-slate-50'
                  : 'bg-[#101624] border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500'
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-5 h-5 font-mono text-[11px] font-bold ${
                  active ? 'bg-sky-400 text-[#090d16]' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {slotIdx + 1}
              </span>
              <div className="leading-tight">
                <div className="font-display font-bold text-xs flex items-center gap-1">
                  <span>{w.shortLabel}</span>
                  {forgeLevel > 0 && (
                    <span className="font-mono text-[10px] text-violet-300 tabular-nums">
                      +{forgeLevel}
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-mono text-sky-300/90 hidden md:block">{w.manaCost} M</div>
              </div>
            </button>
          );
        })}

        <div className="w-px h-8 bg-slate-700 mx-0.5" />

        {/* Espada Cuerpo a Cuerpo */}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onMelee();
          }}
          className="flex items-center gap-2 min-h-[44px] px-2.5 py-1 border bg-[#161a2e] border-violet-400/70 hover:border-violet-300 text-violet-100 text-left transition-colors cursor-pointer"
          title="Ataque cuerpo a cuerpo: 0 Maná, corta balas y recupera maná"
        >
          <span className="inline-flex items-center justify-center px-1.5 h-5 font-mono text-[10px] font-bold bg-violet-500 text-white">
            RMB/E
          </span>
          <div className="leading-tight">
            <div className="font-display font-bold text-xs">Espada</div>
            <div className="text-[10px] font-mono text-sky-300 hidden md:block">
              {meleeReadyPct >= 0.99 ? '0 Maná' : 'Recarg.'}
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
          className={`flex items-center gap-2 min-h-[44px] px-2.5 py-1 border text-left transition-colors cursor-pointer ${
            hyperReflexActive
              ? 'bg-violet-950/90 border-violet-300 text-violet-100'
              : abilityReady
                ? 'bg-[#121e33] border-sky-400 hover:border-sky-200 text-sky-100'
                : 'bg-[#101624] border-slate-700 text-slate-500'
          }`}
          title="Pulso de Ruptura [C]: Convierte balas enemigas en Oro y Maná, otorga Hiper-Reflejo"
        >
          <span
            className={`inline-flex items-center justify-center px-1.5 h-5 font-mono text-[10px] font-bold ${
              abilityReady ? 'bg-sky-400 text-[#080c14]' : 'bg-slate-700 text-slate-300'
            }`}
          >
            C
          </span>
          <div className="leading-tight">
            <div className="font-display font-bold text-xs">Pulso</div>
            <div className="text-[10px] font-mono hidden md:block">
              {hyperReflexActive
                ? 'REFLEJO'
                : abilityReady
                  ? 'Listo'
                  : `${Math.round(abilityReadyPct * 100)}%`}
            </div>
          </div>
        </button>
      </div>
    </div>
  );
});
