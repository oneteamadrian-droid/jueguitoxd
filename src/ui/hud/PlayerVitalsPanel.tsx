import React from 'react';
import type { PetHudInfo } from '../../core/types';

export interface PlayerVitalsPanelProps {
  hp: number;
  maxHp: number;
  trailHp: number;
  mana: number;
  maxMana: number;
  lowManaFlash: boolean;
  dashReadyPct: number;
  triggerHeatRatio?: number;
  playerFrozen: boolean;
  playerPoisoned: boolean;
  pet: PetHudInfo | null;
}

export const PlayerVitalsPanel: React.FC<PlayerVitalsPanelProps> = React.memo(({
  hp,
  maxHp,
  trailHp,
  mana,
  maxMana,
  lowManaFlash,
  dashReadyPct,
  triggerHeatRatio = 0,
  playerFrozen,
  playerPoisoned,
  pet,
}) => {
  const hearts = Array.from({ length: maxHp }, (_, idx) => idx);
  const manaPct = maxMana > 0 ? Math.max(0, Math.min(100, (mana / maxMana) * 100)) : 0;
  const mpReady = manaPct >= 95 && !lowManaFlash;
  const lowHp = hp <= 2;
  const heatPct = Math.max(0, Math.min(100, Math.round(triggerHeatRatio * 100)));
  const heatHigh = heatPct >= 70;

  return (
    <div className="flex flex-col gap-1.5 shrink-0 max-w-[220px] sm:max-w-[280px]">
      <div
        data-testid="player-vitals-panel"
        data-low-hp={lowHp ? 'true' : 'false'}
        className={`crucible-frame flex flex-col gap-1.5 px-2.5 sm:px-3 py-2 ${
          lowHp ? 'crucible-low-hp-frame border-[#d92638]' : 'border-[#3a352c]'
        }`}
      >
        {/* Health segments with delayed damage trail */}
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-[#d9776c] w-11 shrink-0">
            Vida
          </span>
          <div className="flex items-center flex-wrap gap-0.5 sm:gap-1" aria-label={`Vida ${hp} de ${maxHp}`}>
            {hearts.map((idx) => {
              const filled = idx < hp;
              const trailing = !filled && idx < Math.ceil(trailHp);
              return (
                <svg key={idx} viewBox="0 0 18 18" className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true">
                  <polygon
                    points="9,1.5 16.5,6.5 13.5,16.5 4.5,16.5 1.5,6.5"
                    className="crucible-hp-pip-trail"
                    fill={filled ? '#d92638' : trailing ? '#c9973e' : '#131416'}
                    stroke={filled ? '#ece3cf' : trailing ? '#a58a5c' : '#3a352c'}
                    strokeWidth="1.4"
                  />
                </svg>
              );
            })}
          </div>
        </div>

        {/* Mana bar */}
        <div className="flex items-center gap-2">
          <span
            className={`text-[13px] font-semibold w-11 shrink-0 ${
              lowManaFlash ? 'text-[#d9776c]' : 'text-[#c7bfae]'
            }`}
          >
            Maná
          </span>
          <div
            className={`relative h-2 w-14 sm:w-24 overflow-hidden border shrink-0 ${
              lowManaFlash ? 'bg-[#1a1a1b] border-[#d92638]' : 'bg-[#0e0f11] border-[#3a352c]'
            } ${mpReady ? 'crucible-mp-ready-shimmer' : ''}`}
          >
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${manaPct}%`,
                backgroundColor: lowManaFlash ? '#d92638' : '#c7bfae',
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_11px,rgba(6,6,9,0.72)_11px_12px)]" />
          </div>
          <span className="tabular-nums text-[13px] font-semibold text-[#ece3cf] shrink-0">
            <span className="sm:hidden">{mana}</span>
            <span className="hidden sm:inline">
              {mana}/{maxMana}
            </span>
          </span>
        </div>

        {/* Trigger heat strip with 70% threshold mark */}
        <div className="flex items-center gap-2" title="Calor de disparo (marca crítica al 70%)">
          <span
            className={`text-[13px] font-semibold w-11 shrink-0 ${
              heatHigh ? 'text-[#d9776c]' : 'text-[#a58a5c]'
            }`}
          >
            Calor
          </span>
          <div className="relative h-1.5 w-14 sm:w-24 bg-[#0e0f11] border border-[#3a352c] overflow-hidden shrink-0">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${heatPct}%`,
                backgroundColor: heatHigh ? '#d92638' : heatPct >= 40 ? '#c9973e' : '#a58a5c',
              }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-[#ece3cf]/85"
              style={{ left: '70%' }}
            />
          </div>
          <span
            className={`hidden sm:inline tabular-nums text-[13px] font-medium ${
              heatHigh ? 'text-[#d9776c]' : 'text-[#a39e93]'
            }`}
          >
            {heatPct > 0 ? `${heatPct}%` : dashReadyPct >= 0.99 ? 'Listo' : '—'}
          </span>
        </div>
      </div>

      {/* Elemental status effects */}
      {(playerFrozen || playerPoisoned) && (
        <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
          {playerFrozen && (
            <span className="y2k-cut-sm bg-[#131416] border border-[#2ea893] px-2 py-0.5 text-[#ece3cf]">
              Congelado
            </span>
          )}
          {playerPoisoned && (
            <span className="y2k-cut-sm bg-[#131416] border border-[#d9776c] px-2 py-0.5 text-[#ece3cf]">
              Envenenado
            </span>
          )}
        </div>
      )}

      {/* Companion badge */}
      {pet && (
        <div
          data-testid="pet-badge"
          title={`${pet.name}: ${pet.abilityLabel}`}
          className="y2k-cut-sm bg-[#0e0f11]/92 border border-[#2f2d29] border-l-2 border-l-[#a47c43] px-2.5 py-0.5 max-w-[200px] sm:max-w-[240px]"
        >
          <div className="text-[13px] font-semibold text-[#ece3cf] leading-tight truncate">
            {pet.name}
          </div>
        </div>
      )}
    </div>
  );
});
