import React from 'react';
import type { BossHudInfo, ExitDirection, RoomMutatorHudInfo } from '../../core/types';

const DIRECTION_LABEL: Record<ExitDirection, string> = {
  north: 'Norte',
  south: 'Sur',
  east: 'Este',
  west: 'Oeste',
};

const PHASE_LABEL: Record<1 | 2 | 3, string> = {
  1: 'FASE I',
  2: 'FASE II',
  3: 'FASE III',
};

export interface StageHeaderBarProps {
  boss: BossHudInfo | null;
  roomMutator: RoomMutatorHudInfo | null;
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
  roomMutator,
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
    const hpPct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
    const fillColor =
      boss.phase === 3 ? '#f43f5e' : boss.phase === 2 ? boss.sigilColor : boss.accentColor;
    const borderColor = boss.phaseFlash || boss.phaseTransitioning ? '#ffffff' : boss.accentColor;

    return (
      <div className="w-full flex flex-col items-center gap-1">
        <div
          data-testid="boss-bar"
          className="w-full bg-[#0d111d]/96 border px-2.5 sm:px-3.5 py-1.5 shadow-xl transition-colors duration-150"
          style={{
            borderColor,
            boxShadow:
              boss.phaseFlash || boss.phaseTransitioning
                ? `0 0 24px ${boss.sigilColor}88`
                : `0 6px 20px rgba(0, 0, 0, 0.55)`,
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] sm:text-xs font-display font-bold uppercase tracking-wider text-slate-100 truncate">
                  {boss.name}
                </span>
                <span
                  data-testid="boss-phase-badge"
                  className="px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider border shrink-0"
                  style={{
                    color: boss.phase === 3 ? '#fef08a' : boss.sigilColor,
                    borderColor: boss.sigilColor,
                    backgroundColor: 'rgba(9, 12, 22, 0.9)',
                  }}
                >
                  {PHASE_LABEL[boss.phase]}
                </span>
              </div>
              <div className="hidden sm:block text-[9px] font-mono uppercase tracking-[0.14em] text-slate-400 truncate">
                {boss.subtitle}
              </div>
            </div>
            <span className="font-mono text-[10px] sm:text-xs tabular-nums shrink-0" style={{ color: boss.sigilColor }}>
              {boss.phaseTransitioning ? 'TRANSICIÓN' : `${boss.hp}/${boss.maxHp}`}
            </span>
          </div>

          {/* 3-phase HP bar with crisp 33% and 66% threshold dividers */}
          <div className="relative h-2.5 sm:h-3 w-full bg-slate-950 overflow-hidden border border-slate-700">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${hpPct}%`,
                backgroundColor: boss.phaseFlash ? '#ffffff' : fillColor,
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#060911] border-r border-white/45"
              style={{ left: '33.33%' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#060911] border-r border-white/45"
              style={{ left: '66.66%' }}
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

        {boss.taunt && (
          <div
            data-testid="boss-taunt"
            className="px-3 py-1 bg-[#090d18]/94 border-l-2 border-r-2 text-[10px] sm:text-[11px] font-mono italic tracking-wide text-slate-100 text-center shadow-lg"
            style={{ borderColor: boss.sigilColor }}
          >
            “{boss.taunt}”
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="bg-[#0c111b]/92 border border-slate-500/75 px-2.5 sm:px-4 py-1.5 text-center shadow-lg">
        <div className="flex items-center justify-center gap-1.5 font-display font-bold text-[11px] sm:text-sm tracking-wide text-slate-100 tabular-nums whitespace-nowrap">
          {isBonusRoom ? (
            <span className="text-violet-300">
              {challengeState === 'active'
                ? `DESAFÍO · OLEADA ${challengeWave}/${challengeTotalWaves}`
                : 'SANTUARIO BONUS'}
            </span>
          ) : (
            <>
              <span>
                E{floorNumber} · {roomInStage}/{roomsInCurrentStage}
              </span>
              {isEliteRoom && <span className="text-violet-300">· ÉLITE</span>}
              {roomMutator && (
                <span
                  data-testid="room-mutator-badge"
                  className="px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider border"
                  style={{
                    color: roomMutator.accentColor,
                    borderColor: `${roomMutator.accentColor}99`,
                    backgroundColor: 'rgba(8, 11, 20, 0.9)',
                  }}
                >
                  {roomMutator.icon} {roomMutator.name}
                  {roomMutator.totalWaves && roomMutator.totalWaves > 1
                    ? ` ${roomMutator.wave ?? 1}/${roomMutator.totalWaves}`
                    : ''}
                </span>
              )}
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

      {roomMutator && roomMutator.showBanner && (
        <div
          data-testid="room-mutator-banner"
          className="px-3 py-1 bg-[#0a0f1c]/94 border text-center shadow-lg"
          style={{ borderColor: roomMutator.accentColor }}
        >
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider" style={{ color: roomMutator.accentColor }}>
            {roomMutator.icon} {roomMutator.name}
          </div>
          <div className="text-[10px] font-mono text-slate-300">
            {roomMutator.shortDesc}
            {roomMutator.rewardLabel ? ` · Recompensa: ${roomMutator.rewardLabel}` : ''}
          </div>
        </div>
      )}
    </div>
  );
});
