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
    <div className="flex flex-col gap-1.5 shrink-0 max-w-[172px] sm:max-w-[248px]">
      <div
        data-testid="player-vitals-panel"
        data-low-hp={lowHp ? 'true' : 'false'}
        className={`y2k-frame y2k-frame-reticle crucible-frame flex flex-col gap-1.5 px-2.5 sm:px-3 py-2 ${
          lowHp ? 'crucible-low-hp-frame border-[#e11d48]' : 'border-[#c89b54]/70'
        }`}
      >
        {/* Segmentos de Salud: HP // con estela retardada 240ms */}
        <div className="flex items-center gap-1.5">
          <span className="y2k-label text-[9px] font-bold text-[#e11d48] w-11 shrink-0 flex items-center gap-1">
            <span aria-hidden="true">{lowHp ? '⚠' : '♦'}</span>
            <span>HP</span>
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
                    fill={filled ? '#e11d48' : trailing ? '#f5c469' : '#131620'}
                    stroke={filled ? '#f5ead6' : trailing ? '#fde68a' : '#4e5d73'}
                    strokeWidth="1.4"
                  />
                </svg>
              );
            })}
          </div>
        </div>

        {/* Maná Cian: MP // con brillo listo */}
        <div className="flex items-center gap-1.5">
          <span
            className={`y2k-label text-[9px] font-bold w-11 shrink-0 flex items-center gap-1 ${
              lowManaFlash ? 'text-[#e11d48]' : 'text-[#22d3ee]'
            }`}
          >
            <span aria-hidden="true">⚡</span>
            <span>MP</span>
          </span>
          <div
            className={`relative h-2 w-14 sm:w-24 overflow-hidden border shrink-0 ${
              lowManaFlash ? 'bg-[#2a0c12] border-[#e11d48]' : 'bg-[#07090f] border-[#4e5d73]'
            } ${mpReady ? 'crucible-mp-ready-shimmer' : ''}`}
          >
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${manaPct}%`,
                backgroundColor: lowManaFlash ? '#e11d48' : '#22d3ee',
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_11px,rgba(6,6,9,0.72)_11px_12px)]" />
          </div>
          <span className="font-mono-tabular text-[9px] font-bold text-[#e0f2fe] shrink-0">
            <span className="sm:hidden">{mana}</span>
            <span className="hidden sm:inline">
              {mana}/{maxMana}
            </span>
          </span>
        </div>

        {/* Tira compacta de Calor con marca 70% */}
        <div className="flex items-center gap-1.5" title="Calor de disparo (marca crítica 70%)">
          <span
            className={`y2k-label text-[9px] font-bold w-11 shrink-0 flex items-center gap-1 ${
              heatHigh ? 'text-[#e11d48]' : 'text-[#c89b54]'
            }`}
          >
            <span aria-hidden="true">{heatHigh ? '▲' : '◈'}</span>
            <span>CAL</span>
          </span>
          <div className="relative h-1.5 w-14 sm:w-24 bg-[#07090f] border border-[#4e5d73]/80 overflow-hidden shrink-0">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${heatPct}%`,
                backgroundColor: heatHigh ? '#e11d48' : heatPct >= 40 ? '#f59e0b' : '#c89b54',
              }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-[#f8fafc]/85"
              style={{ left: '70%' }}
            />
          </div>
          <span
            className={`hidden sm:inline font-mono-tabular text-[8px] font-bold uppercase tracking-wider ${
              heatHigh ? 'text-[#fda4af]' : 'text-[#9b968a]'
            }`}
          >
            {heatPct > 0 ? `${heatPct}%` : dashReadyPct >= 0.99 ? 'DSH' : '--'}
          </span>
        </div>
      </div>

      {/* Estados elementales */}
      {(playerFrozen || playerPoisoned) && (
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
          {playerFrozen && (
            <span className="y2k-cut-sm bg-[#0f1d1d] border border-[#2ea893] px-2 py-0.5 text-[#e5dfd2]">
              CONGELADO
            </span>
          )}
          {playerPoisoned && (
            <span className="y2k-cut-sm bg-[#1c2010] border border-[#b8cc2e] px-2 py-0.5 text-[#e5dfd2]">
              ENVENENADO
            </span>
          )}
        </div>
      )}

      {/* Mascota compañera compacta */}
      {pet && (
        <div
          data-testid="pet-badge"
          title={`${pet.name}: ${pet.abilityLabel}`}
          className="y2k-cut-sm bg-[#0e1015]/90 border border-[#3d414b] border-l-2 border-l-[#c9973e] px-2 py-0.5 max-w-[162px] sm:max-w-[218px]"
        >
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#e5dfd2] leading-tight truncate">
            {pet.name}
          </div>
        </div>
      )}
    </div>
  );
});
