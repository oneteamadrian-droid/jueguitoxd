import React from 'react';
import type { BossHudInfo, ExitDirection, HudBossStatusChips, RoomMutatorHudInfo, StageMinimapSnapshot } from '../../core/types';
import { resolveBossPhaseNotches } from '../../systems/crucibleHudLogic';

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
  riskSkulls?: 0 | 1 | 2 | 3;
  secretWallFound?: boolean;
  stageMinimap?: StageMinimapSnapshot | null;
  bossStatus?: HudBossStatusChips | null;
  riftPressure?: number;
  corruptedSectorActive?: boolean;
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
  riskSkulls = 0,
  secretWallFound = false,
  stageMinimap = null,
  bossStatus = null,
  riftPressure = 0,
  corruptedSectorActive = false,
}) => {
  if (boss) {
    const hpPct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
    const fillColor =
      boss.phase === 3 ? '#e11d48' : boss.phase === 2 ? boss.sigilColor : boss.accentColor;
    const borderColor = boss.phaseFlash || boss.phaseTransitioning ? '#f5c469' : boss.accentColor;
    const phaseNotches =
      bossStatus && bossStatus.phaseThresholds.length > 0
        ? bossStatus.phaseThresholds
        : resolveBossPhaseNotches({ archetype: boss.archetype, name: boss.name });

    return (
      <div className="w-full flex flex-col items-center gap-1.5 crucible-boss-bar-safe">
        <div
          data-testid="boss-bar"
          className="y2k-frame y2k-frame-reticle w-full px-3 sm:px-4 py-2 transition-colors duration-100"
          style={{ borderColor }}
        >
          {/* Grimoire / Terminal top hazard rail */}
          <div
            aria-hidden="true"
            className="y2k-hatch h-1.5 w-full mb-1.5 border-b border-[#060609]"
            style={{ backgroundColor: `${boss.accentColor}44` }}
          />

          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] sm:text-xs font-display font-bold uppercase tracking-[0.14em] text-[#e5dfd2] truncate">
                  {boss.name}
                </span>
                <span
                  data-testid="boss-phase-badge"
                  className="y2k-cut-sm px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase tracking-[0.16em] border shrink-0 bg-[#08090c]"
                  style={{
                    color: boss.phase === 3 ? '#e5dfd2' : boss.sigilColor,
                    borderColor: boss.sigilColor,
                  }}
                >
                  {PHASE_LABEL[boss.phase]}
                </span>
              </div>
              <div className="hidden sm:block text-[9px] font-mono uppercase tracking-[0.18em] text-[#9b968a] truncate mt-0.5">
                {stageMinimap ? `${stageMinimap.stageLabel} · ${boss.subtitle}` : boss.subtitle}
              </div>
            </div>
            <span
              className="font-mono-tabular text-[10px] sm:text-xs font-bold tracking-wider shrink-0"
              style={{ color: boss.phaseTransitioning ? '#e5dfd2' : boss.sigilColor }}
            >
              {boss.phaseTransitioning ? 'TRANSICIÓN //' : `${boss.hp}/${boss.maxHp}`}
            </span>
          </div>

          {/* Phase HP bar with notches read from each boss's own phase thresholds */}
          <div className="relative h-3 sm:h-3.5 w-full bg-[#060609] overflow-hidden border border-[#4e5d73]">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${hpPct}%`,
                backgroundColor: boss.phaseFlash ? '#ffffff' : fillColor,
              }}
            />
            {phaseNotches.map((threshold, idx) => (
              <div
                key={`${threshold}-${idx}`}
                data-testid={`boss-phase-notch-${idx}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-[3px] bg-[#060609] border-x border-[#f5c469]/90"
                style={{ left: `${+(threshold * 100).toFixed(2)}%` }}
              />
            ))}
          </div>

          {(bossStatus?.fractured || bossStatus?.exposed || bossStatus?.t3Channeling) && (
            <div data-testid="boss-status-chips" className="mt-1.5 flex flex-wrap items-center gap-1 font-mono text-[9px] font-extrabold uppercase tracking-wider">
              {bossStatus.fractured && (
                <span className="y2k-cut-sm px-1.5 py-0.5 bg-[#2a1f0b] border border-[#f5c469] text-[#fde68a]">
                  ◆ FRACTURA
                </span>
              )}
              {bossStatus.exposed && (
                <span className="y2k-cut-sm px-1.5 py-0.5 bg-[#2b0c12] border border-[#e11d48] text-[#fda4af]">
                  ▼ EXPUESTO
                </span>
              )}
              {bossStatus.t3Channeling && (
                <span className="y2k-cut-sm px-1.5 py-0.5 bg-[#09212a] border border-[#22d3ee] text-[#bae6fd] animate-pulse">
                  ◎ T3{bossStatus.t3ChannelName ? ` · ${bossStatus.t3ChannelName}` : ' CANAL'}
                </span>
              )}
            </div>
          )}

          {boss.shield > 0 && (
            <div className="mt-1 h-1.5 w-full bg-[#060609] border border-[#3a3e47] overflow-hidden">
              <div
                className="h-full bg-[#dad5c7] transition-[width] duration-75"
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
            className="y2k-cut-sm px-3.5 py-1 bg-[#0a0b0e]/96 border border-[#4a4e59] border-l-2 border-r-2 text-[10px] sm:text-[11px] font-mono italic tracking-wide text-[#e5dfd2] text-center"
            style={{ borderLeftColor: boss.sigilColor, borderRightColor: boss.sigilColor }}
          >
            “{boss.taunt}”
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="y2k-frame px-3 sm:px-4 py-1.5 text-center">
        <div className="flex items-center justify-center gap-1.5 font-mono-tabular font-bold text-[11px] sm:text-xs tracking-[0.14em] uppercase text-[#e5dfd2] whitespace-nowrap">
          {isBonusRoom ? (
            <span className="text-[#c9973e]">
              {challengeState === 'active'
                ? `DESAFÍO // OLEADA ${challengeWave}/${challengeTotalWaves}`
                : 'SANTUARIO BONUS'}
            </span>
          ) : (
            <>
              <span data-testid="stage-header-label">
                {stageMinimap
                  ? `${stageMinimap.stageLabel} // ${stageMinimap.clearedCount}/${stageMinimap.totalNodes}`
                  : `SEC E${floorNumber} // ${roomInStage}/${roomsInCurrentStage}`}
              </span>
              {riskSkulls > 0 && (
                <span
                  className={riskSkulls >= 3 ? 'text-[#d92638]' : 'text-[#c9973e]'}
                  title={`Riesgo ${riskSkulls}/3`}
                >
                  {'☠'.repeat(riskSkulls)}
                </span>
              )}
              {isEliteRoom && <span className="text-[#e11d48]">· ▲ ÉLITE</span>}
              {secretWallFound && <span className="text-[#fde047]">· ★ SECRETO</span>}
              {(riftPressure > 0 || corruptedSectorActive) && (
                <span
                  data-testid="sector-rift-pressure-badge"
                  className="y2k-cut-sm px-1.5 py-0.5 text-[9px] font-mono font-extrabold uppercase tracking-[0.12em] border border-[#a855f7] bg-[#210d30] text-[#e9d5ff]"
                >
                  ◈ GRIETA P{riftPressure}
                </span>
              )}
              {roomMutator && (
                <span
                  data-testid="room-mutator-badge"
                  className="y2k-cut-sm px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-[0.14em] border bg-[#08090c]"
                  style={{
                    color: roomMutator.accentColor,
                    borderColor: roomMutator.accentColor,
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
          className="text-[10px] font-mono-tabular tracking-wider text-[#9b968a] truncate mt-0.5"
        >
          {isBonusRoom && challengeState !== 'active' ? (
            <span className="text-[#dad5c7]">
              {sanctuaryStations.join(' · ')} · Salida {DIRECTION_LABEL[exitDirection]}
            </span>
          ) : roomCleared ? (
            <span className="text-[#c9973e] font-bold uppercase tracking-[0.12em]">
              PUERTA ABIERTA ({DIRECTION_LABEL[exitDirection]})
            </span>
          ) : (
            <>
              <span className="text-[#d92638] font-bold">{enemiesRemaining}</span> hostiles
              <span className="hidden sm:inline"> // {biomeName}</span>
              <span className="hidden md:inline text-[#c9973e]/85"> · {activeAestheticLabel}</span>
            </>
          )}
        </div>
      </div>

      {roomMutator && roomMutator.showBanner && (
        <div
          data-testid="room-mutator-banner"
          className="y2k-cut-sm px-3.5 py-1.5 bg-[#0a0b0e]/96 border text-center"
          style={{ borderColor: roomMutator.accentColor }}
        >
          <div
            className="text-[10px] font-mono font-bold uppercase tracking-[0.18em]"
            style={{ color: roomMutator.accentColor }}
          >
            {roomMutator.icon} {roomMutator.name}
          </div>
          <div className="text-[10px] font-mono text-[#dad5c7] mt-0.5">
            {roomMutator.shortDesc}
            {roomMutator.rewardLabel ? ` // Recompensa: ${roomMutator.rewardLabel}` : ''}
          </div>
        </div>
      )}
    </div>
  );
});
