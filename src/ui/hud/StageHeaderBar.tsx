import React from 'react';
import type { BossHudInfo, ExitDirection, HudBossStatusChips, RoomMutatorHudInfo, StageMinimapSnapshot } from '../../core/types';
import { resolveBossPhaseNotches } from '../../systems/crucibleHudLogic';
import { RiftPressureBadge, RiftPressureRules } from './RiftPressureBadge';

const DIRECTION_LABEL: Record<ExitDirection, string> = {
  north: 'Norte',
  south: 'Sur',
  east: 'Este',
  west: 'Oeste',
};

const PHASE_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Fase 1',
  2: 'Fase 2',
  3: 'Fase 3',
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
  activeAestheticLabel: _activeAestheticLabel,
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
      boss.phase === 3 ? '#d92638' : boss.phase === 2 ? boss.sigilColor : boss.accentColor;
    const borderColor = boss.phaseFlash || boss.phaseTransitioning ? '#a47c43' : boss.accentColor;
    const phaseNotches =
      bossStatus && bossStatus.phaseThresholds.length > 0
        ? bossStatus.phaseThresholds
        : resolveBossPhaseNotches({ archetype: boss.archetype, name: boss.name });

    return (
      <div className="w-full flex flex-col items-center gap-1.5 crucible-boss-bar-safe">
        <div
          data-testid="boss-bar"
          className="y2k-frame w-full px-3 sm:px-4 py-2 transition-colors duration-100"
          style={{ borderColor }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-display font-semibold text-[#ece3cf]">
                  {boss.name}
                </span>
                <span
                  data-testid="boss-phase-badge"
                  className="text-[13px] font-semibold shrink-0"
                  style={{ color: boss.phase === 3 ? '#ece3cf' : boss.sigilColor }}
                >
                  {PHASE_LABEL[boss.phase]}
                </span>
              </div>
              <div className="hidden sm:block text-[13px] text-[#a39e93] mt-0.5">
                {stageMinimap ? `${stageMinimap.stageLabel} · ${boss.subtitle}` : boss.subtitle}
              </div>
            </div>
            <span
              className="tabular-nums text-[13px] sm:text-sm font-semibold shrink-0"
              style={{ color: boss.phaseTransitioning ? '#ece3cf' : boss.sigilColor }}
            >
              {boss.phaseTransitioning ? 'Transición' : `${boss.hp}/${boss.maxHp}`}
            </span>
          </div>

          {/* Phase HP bar with notches read from each boss's own phase thresholds */}
          <div className="relative h-3 sm:h-3.5 w-full bg-[#060609] overflow-hidden border border-[#3a352c]">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${hpPct}%`,
                backgroundColor: boss.phaseFlash ? '#ece3cf' : fillColor,
              }}
            />
            {phaseNotches.map((threshold, idx) => (
              <div
                key={`${threshold}-${idx}`}
                data-testid={`boss-phase-notch-${idx}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-[3px] bg-[#060609] border-x border-[#c9973e]/90"
                style={{ left: `${+(threshold * 100).toFixed(2)}%` }}
              />
            ))}
          </div>

          {(bossStatus?.fractured || bossStatus?.exposed || bossStatus?.t3Channeling) && (
            <div data-testid="boss-status-chips" className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
              {bossStatus.fractured && (
                <span className="y2k-cut-sm px-2 py-0.5 bg-[#131416] border border-[#a47c43] text-[#c9973e]">
                  Fracturado
                </span>
              )}
              {bossStatus.exposed && (
                <span className="y2k-cut-sm px-2 py-0.5 bg-[#131416] border border-[#d9776c] text-[#d9776c]">
                  Expuesto
                </span>
              )}
              {bossStatus.t3Channeling && (
                <span className="y2k-cut-sm px-2 py-0.5 bg-[#131416] border border-[#a47c43] text-[#ece3cf] animate-pulse">
                  {bossStatus.t3ChannelName ? `Canalizando: ${bossStatus.t3ChannelName}` : 'Canalizando'}
                </span>
              )}
            </div>
          )}

          {boss.shield > 0 && (
            <div className="mt-1 h-1.5 w-full bg-[#060609] border border-[#2f2d29] overflow-hidden">
              <div
                className="h-full bg-[#c7bfae] transition-[width] duration-75"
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
            className="y2k-cut-sm px-3.5 py-1 bg-[#0e0f11]/96 border border-[#2f2d29] border-l-2 border-r-2 text-[13px] italic text-[#ece3cf] text-center"
            style={{ borderLeftColor: boss.sigilColor, borderRightColor: boss.sigilColor }}
          >
            “{boss.taunt}”
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1.5 max-w-full">
      <div className="y2k-frame px-3 sm:px-4 py-1.5 text-center">
        <div className="flex flex-wrap items-center justify-center gap-1.5 tabular-nums font-semibold text-[13px] sm:text-sm text-[#ece3cf]">
          {isBonusRoom ? (
            <span className="text-[#c9973e]">
              {challengeState === 'active'
                ? `Desafío · Oleada ${challengeWave}/${challengeTotalWaves}`
                : 'Santuario'}
            </span>
          ) : (
            <>
              <span data-testid="stage-header-label">
                {stageMinimap
                  ? `${stageMinimap.stageLabel} · ${stageMinimap.clearedCount}/${stageMinimap.totalNodes}`
                  : `Etapa ${floorNumber} · ${roomInStage}/${roomsInCurrentStage}`}
              </span>
              {riskSkulls > 0 && (
                <span
                  className={riskSkulls >= 3 ? 'text-[#d9776c]' : 'text-[#c9973e]'}
                  title={`Riesgo ${riskSkulls}/3`}
                >
                  · Riesgo {riskSkulls}
                </span>
              )}
              {isEliteRoom && <span className="text-[#d9776c]">· Élite</span>}
              {secretWallFound && <span className="text-[#c9973e]">· Secreto</span>}
              {(riftPressure > 0 || corruptedSectorActive) && (
                <RiftPressureBadge pressure={riftPressure} />
              )}
              {roomMutator && (
                <span
                  data-testid="room-mutator-badge"
                  className="y2k-cut-sm px-2 py-0.5 text-[13px] border bg-[#131416]"
                  style={{
                    color: roomMutator.accentColor,
                    borderColor: roomMutator.accentColor,
                  }}
                >
                  {roomMutator.name}
                  {roomMutator.totalWaves && roomMutator.totalWaves > 1
                    ? ` ${roomMutator.wave ?? 1}/${roomMutator.totalWaves}`
                    : ''}
                </span>
              )}
            </>
          )}
        </div>
        {!isBonusRoom && <RiftPressureRules pressure={riftPressure} />}
        <div
          data-testid="room-subtitle"
          className="text-[13px] tabular-nums text-[#a39e93] mt-0.5"
        >
          {isBonusRoom && challengeState !== 'active' ? (
            <span className="text-[#c7bfae]">
              {sanctuaryStations.join(' · ')} · Salida {DIRECTION_LABEL[exitDirection]}
            </span>
          ) : roomCleared ? (
            <span className="text-[#c9973e] font-semibold">
              Puerta abierta ({DIRECTION_LABEL[exitDirection]})
            </span>
          ) : (
            <>
              <span className="text-[#d9776c] font-semibold">{enemiesRemaining}</span> hostiles
              <span className="hidden sm:inline"> · {biomeName}</span>
            </>
          )}
        </div>
      </div>

      {roomMutator && roomMutator.showBanner && (
        <div
          data-testid="room-mutator-banner"
          className="y2k-cut-sm max-w-full px-3 py-1 bg-[#0e0f11]/96 border text-[13px] text-[#c7bfae] text-center"
          style={{ borderColor: roomMutator.accentColor }}
        >
          <span className="font-semibold" style={{ color: roomMutator.accentColor }}>
            {roomMutator.name}
          </span>{' '}
          {roomMutator.shortDesc}
          {roomMutator.rewardLabel ? ` · Recompensa: ${roomMutator.rewardLabel}` : ''}
        </div>
      )}
    </div>
  );
});
