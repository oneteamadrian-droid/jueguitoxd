import React from 'react';
import type { BossHudInfo, ExitDirection } from '../../core/types';

const DIRECTION_LABEL: Record<ExitDirection, string> = {
  north: 'Norte',
  south: 'Sur',
  east: 'Este',
  west: 'Oeste',
};

export interface StageHeaderBarProps {
  boss: BossHudInfo | null;
  isBonusRoom: boolean;
  challengeState: 'none' | 'idle' | 'active' | 'completed';
  challengeWave: number;
  challengeTotalWaves: number;
  floorNumber: number;
  roomInStage: number;
  roomsInCurrentStage: number;
  isEliteRoom: boolean;
  sanctuaryStations: string[];
  roomCleared: boolean;
  exitDirection: ExitDirection;
  enemiesRemaining: number;
  biomeName: string;
  activeAestheticLabel: string;
}

export const StageHeaderBar: React.FC<StageHeaderBarProps> = React.memo(({
  boss,
  isBonusRoom,
  challengeState,
  challengeWave,
  challengeTotalWaves,
  floorNumber,
  roomInStage,
  roomsInCurrentStage,
  isEliteRoom,
  sanctuaryStations,
  roomCleared,
  exitDirection,
  enemiesRemaining,
  biomeName,
  activeAestheticLabel,
}) => {
  if (boss) {
    return (
      <div
        data-testid="boss-bar"
        className="w-full bg-[#0d111d]/96 border border-violet-400 px-2.5 sm:px-3.5 py-1.5 shadow-xl"
      >
        <div className="flex items-center justify-between text-[10px] sm:text-xs font-display font-bold uppercase tracking-wider mb-1">
          <span className="text-slate-100 truncate">
            {boss.name} {boss.phase === 2 ? '· FASE II' : ''}
          </span>
          <span className="font-mono text-violet-300 tabular-nums shrink-0 ml-1.5">
            {boss.hp}/{boss.maxHp}
          </span>
        </div>
        <div className="h-2 sm:h-2.5 w-full bg-slate-950 overflow-hidden border border-slate-700">
          <div
            className="h-full transition-[width] duration-75"
            style={{
              width: `${Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100))}%`,
              backgroundColor: boss.phase === 2 ? '#c084fc' : '#8b5cf6',
            }}
          />
        </div>
        {boss.shield > 0 && (
          <div className="mt-1 h-1.5 w-full bg-slate-950 overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-[width] duration-75"
              style={{
                width: `${Math.max(0, Math.min(100, (boss.shield / Math.max(1, boss.maxShield)) * 100))}%`,
              }}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-[#0c111b]/92 border border-slate-500/75 px-2.5 sm:px-4 py-1.5 text-center shadow-lg">
      <div className="font-display font-bold text-[11px] sm:text-sm tracking-wide text-slate-100 tabular-nums whitespace-nowrap">
        {isBonusRoom ? (
          <span className="text-violet-300">
            {challengeState === 'active'
              ? `DESAFÍO · OLEADA ${challengeWave}/${challengeTotalWaves}`
              : 'SANTUARIO BONUS'}
          </span>
        ) : (
          <>
            E{floorNumber} · {roomInStage}/{roomsInCurrentStage}
            {isEliteRoom && <span className="ml-1 text-violet-300">· ÉLITE</span>}
          </>
        )}
      </div>
      <div
        data-testid="room-subtitle"
        className="text-[10px] font-mono text-slate-400 tabular-nums truncate"
      >
        {isBonusRoom && challengeState !== 'active' ? (
          <span className="text-slate-300">
            {sanctuaryStations.join(' · ')} · Salida {DIRECTION_LABEL[exitDirection]}
          </span>
        ) : roomCleared ? (
          <span className="text-sky-300 font-bold">
            PUERTA ABIERTA ({DIRECTION_LABEL[exitDirection]})
          </span>
        ) : (
          <>
            {enemiesRemaining} hostiles
            <span className="hidden sm:inline"> · {biomeName}</span>
            <span className="hidden md:inline text-violet-300/85"> · {activeAestheticLabel}</span>
          </>
        )}
      </div>
    </div>
  );
});
