import React from 'react';
import type { ExitDirection, HudSnapshot } from '../../core/types';
import type { MobileLayoutState } from '../mobile/viewportLayout';
import { InteractionPrompts } from './InteractionPrompts';
import { BUILD_CHIPS_MAX } from '../../data/hudLayout';
import { BuildChipRow } from './BuildChipRow';
import { StageMinimap } from '../StageMinimap';
import { resolveBossPhaseNotches } from '../../systems/crucibleHudLogic';

const SHORT_DIR: Record<ExitDirection, string> = {
  north: 'N',
  south: 'S',
  east: 'E',
  west: 'O',
};

export interface MobileCompactHudProps {
  hud: HudSnapshot;
  mobileLayout: MobileLayoutState;
  showTouchControls: boolean;
  onToggleBuildDrawer: () => void;
  onVoteDoor: (doorId: string) => void;
  onOpenAltar: () => void;
  onSpinGashapon: () => void;
  onStartChallenge: () => void;
  onOpenNpc: () => void;
  onInteractWeaponDrop: () => void;
  onOpenNarrativeEvent: () => void;
  onTransmuteCommons: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

function formatCompactScore(score: number, isNarrow: boolean): string {
  if (isNarrow && score >= 10_000) {
    return `${(score / 1000).toFixed(1)}k`;
  }
  return score.toLocaleString();
}

/**
 * Ultra-compact single-row translucent HUD for mobile landscape & portrait.
 * Keeps >=75% of combat viewport unobstructed by condensing HP, MP, room/floor,
 * boss phase bar, gold, and score into one minimal top strip with zero decorative clutter.
 */
export const MobileCompactHud: React.FC<MobileCompactHudProps> = React.memo(({
  hud,
  mobileLayout,
  showTouchControls,
  onToggleBuildDrawer,
  onVoteDoor,
  onOpenAltar,
  onSpinGashapon,
  onStartChallenge,
  onOpenNpc,
  onInteractWeaponDrop,
  onOpenNarrativeEvent,
  onTransmuteCommons,
  onToggleMute,
  onPause,
}) => {
  const isLandscape = mobileLayout.orientation === 'landscape';
  const hpPct = hud.maxHp > 0 ? Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100)) : 0;
  const trailPct = hud.maxHp > 0 ? Math.max(0, Math.min(100, (hud.trailHp / hud.maxHp) * 100)) : 0;
  const manaPct = hud.maxMana > 0 ? Math.max(0, Math.min(100, (hud.mana / hud.maxMana) * 100)) : 0;
  const boss = hud.boss;
  const bossHpPct = boss ? Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100)) : 0;
  const bossFill =
    boss?.phase === 3 ? '#d92638' : boss?.phase === 2 ? boss.sigilColor : boss?.accentColor ?? '#c9973e';

  return (
    <div
      data-testid="mobile-compact-hud"
      className="fixed inset-x-0 top-0 z-10 pointer-events-none flex flex-col items-center select-none"
      style={{
        touchAction: 'none',
        paddingTop: 'max(2px, var(--safe-top))',
        paddingLeft: 'max(6px, var(--safe-left))',
        paddingRight: 'max(6px, var(--safe-right))',
      }}
    >
      {/* Single-row translucent vitals + stage + score strip */}
      <div
        className={`w-full flex items-center justify-between gap-1.5 rounded-sm border border-[#4a4e59]/45 bg-[#08090d]/58 px-2 ${
          isLandscape ? 'h-[30px]' : 'h-[34px]'
        }`}
      >
        {/* Left: Condensed HP + MP */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-1" aria-label={`Vida ${hud.hp} de ${hud.maxHp}`}>
            <span className="text-[#d92638] text-[10px] leading-none" aria-hidden="true">♦</span>
            <div className={`relative h-2 ${isLandscape ? 'w-11' : 'w-12'} bg-[#060609]/85 border border-[#4a4e59]/70 overflow-hidden`}>
              <div
                className="absolute inset-y-0 left-0 bg-[#c9973e]/80 transition-[width] duration-150"
                style={{ width: `${trailPct}%` }}
              />
              <div
                className="relative h-full bg-[#d92638] transition-[width] duration-75"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="font-mono-tabular text-[10px] font-bold text-[#e5dfd2] leading-none">
              {hud.hp}/{hud.maxHp}
            </span>
          </div>

          <div className="flex items-center gap-1" aria-label={`Maná ${hud.mana} de ${hud.maxMana}`}>
            <span
              className={`font-mono text-[9px] font-bold leading-none ${
                hud.lowManaFlash ? 'text-[#d92638]' : 'text-[#9b968a]'
              }`}
            >
              MP
            </span>
            <div
              className={`relative h-1.5 ${isLandscape ? 'w-9' : 'w-10'} overflow-hidden border ${
                hud.lowManaFlash ? 'bg-[#2a0c12] border-[#d92638]' : 'bg-[#060609]/85 border-[#4a4e59]/70'
              }`}
            >
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${manaPct}%`,
                  backgroundColor: hud.lowManaFlash ? '#d92638' : '#d6d1c4',
                }}
              />
            </div>
            <span className="font-mono-tabular text-[10px] font-bold text-[#dad5c7] leading-none">
              {hud.mana}
            </span>
          </div>

          {hud.playerFrozen && (
            <span title="Congelado" className="text-[10px] leading-none text-[#2ea893]">❄</span>
          )}
          {hud.playerPoisoned && (
            <span title="Envenenado" className="text-[10px] leading-none text-[#b8cc2e]">☣</span>
          )}
        </div>

        {/* Center: Compact room/floor or slim inline boss bar */}
        <div className="flex-1 min-w-0 flex items-center justify-center px-1">
          {boss ? (
            <div
              data-testid="boss-bar"
              className="w-full max-w-[230px] flex items-center gap-1.5 min-w-0"
            >
              <span className="font-display font-bold text-[10px] uppercase text-[#e5dfd2] truncate max-w-[74px]">
                {boss.name}
              </span>
              <span
                data-testid="boss-phase-badge"
                className="font-mono text-[9px] font-bold shrink-0"
                style={{ color: boss.sigilColor }}
              >
                F{boss.phase}
              </span>
              <div className="relative flex-1 h-2 bg-[#060609]/90 border border-[#4a4e59] overflow-hidden min-w-[44px]">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${bossHpPct}%`,
                    backgroundColor: boss.phaseFlash ? '#ffffff' : bossFill,
                  }}
                />
                {resolveBossPhaseNotches({ archetype: boss.archetype, name: boss.name }).map((t, idx) => (
                  <div
                    key={`${t}-${idx}`}
                    className="pointer-events-none absolute inset-y-0 w-px bg-[#f5c469]/85"
                    style={{ left: `${+(t * 100).toFixed(2)}%` }}
                  />
                ))}
              </div>
              <span className="font-mono-tabular text-[9px] font-bold shrink-0 text-[#dad5c7]">
                {boss.hp}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 font-mono-tabular text-[10px] font-bold uppercase tracking-wider text-[#e5dfd2] truncate">
              {hud.isBonusRoom ? (
                <span className="text-[#c9973e]">
                  {hud.challengeState === 'active'
                    ? `OL ${hud.challengeWave}/${hud.challengeTotalWaves}`
                    : '★ BONUS'}
                </span>
              ) : (
                <span>
                  {hud.stageMinimap
                    ? `${hud.stageMinimap.stageLabel}`
                    : `E${hud.floorNumber}·${hud.roomInStage}/${hud.roomsInCurrentStage}`}
                </span>
              )}
              {hud.roomCleared ? (
                <span className="text-[#c9973e]">→{SHORT_DIR[hud.exitDirection]}</span>
              ) : (
                <span className="text-[#d92638]">⚔{hud.enemiesRemaining}</span>
              )}
              {(hud.riskSkulls ?? 0) > 0 && (
                <span className="text-[#c9973e] hidden min-[420px]:inline">
                  {'☠'.repeat(hud.riskSkulls ?? 0)}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right: Gold, Curses, Score + quiet audio button */}
        <div className="flex items-center gap-2 shrink-0 font-mono-tabular text-[10px] font-bold">
          <span data-testid="hud-gold" className="text-[#c9973e]">
            ◆{hud.gold}
          </span>
          {hud.curses > 0 && (
            <span data-testid="hud-curses" className="text-[#d92638]">
              ☠{hud.curses}
            </span>
          )}
          <span className="text-[#e5dfd2]">
            {formatCompactScore(hud.score, !isLandscape)}
          </span>
          <button
            type="button"
            aria-label={hud.muted ? 'Activar sonido' : 'Silenciar sonido'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            style={{ touchAction: 'none' }}
            className="pointer-events-auto w-7 h-7 flex items-center justify-center rounded-sm border border-[#4a4e59]/60 bg-[#0c0d12]/65 text-[#dad5c7] cursor-pointer"
          >
            {hud.muted ? (
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>
          {!showTouchControls && (
            <button
              type="button"
              aria-label="Pausar juego"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              style={{ touchAction: 'none' }}
              className="pointer-events-auto w-7 h-7 flex items-center justify-center rounded-sm border border-[#4a4e59]/70 bg-[#0c0d12]/70 text-[#e5dfd2] cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-3 h-3" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Compact corner stage minimap & active Run Fantasy / Catalyst badge on mobile */}
      <div className="w-full flex items-start justify-between gap-1 mt-1">
        <BuildChipRow
          synergies={hud.runSynergies}
          decisions={hud.decisions}
          hp={hud.hp}
          max={BUILD_CHIPS_MAX.mobile}
          onOpenInspector={onToggleBuildDrawer}
        />
        {hud.stageMinimap && !boss && (
          <div className="shrink-0">
            <StageMinimap stage={hud.stageMinimap} compact />
          </div>
        )}
      </div>

      {/* Transient floating notifications & contextual [E] prompts — clears mobile SquadHud in co-op */}
      <div className={`${hud.squad.length > 1 ? 'mt-6' : 'mt-1'} flex flex-col items-center gap-1 max-w-[300px]`}>
        {hud.rpg?.levelUpBanner && (
          <button
            type="button"
            data-testid="rpg-levelup-banner"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBuildDrawer();
            }}
            className="pointer-events-auto y2k-cut-sm px-2.5 py-0.5 bg-[#1b170b]/85 border border-[#fde047] font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#fde047] cursor-pointer"
          >
            ▲ NVL {hud.rpg.levelUpBanner.level} · +{hud.rpg.levelUpBanner.pointsGained} ATR [TAB]
          </button>
        )}

        {hud.actRoute?.doorVote?.active && (
          <div
            data-testid="coop-door-vote-bar"
            className="pointer-events-auto y2k-cut-sm px-2 py-1 bg-[#0e1017]/88 border border-[#fde047] flex flex-wrap items-center justify-center gap-1 font-mono text-[9px]"
          >
            <span className="font-bold text-[#fde047]">
              VOTO ({hud.actRoute.doorVote.timeLeftSec.toFixed(0)}s):
            </span>
            {hud.actRoute.doorVote.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onVoteDoor(opt.id)}
                className="px-1.5 py-0.5 bg-[#171a24] border font-bold text-[#e5dfd2] cursor-pointer"
                style={{ borderColor: opt.accentColor }}
              >
                {opt.glyph} {opt.votes}
              </button>
            ))}
          </div>
        )}

        {hud.relicBanner && (
          <div
            data-testid="relic-pickup-banner"
            className="pointer-events-none y2k-cut-sm px-2.5 py-0.5 bg-[#08090d]/78 border text-center font-mono text-[10px] font-bold uppercase tracking-wider truncate max-w-[260px]"
            style={{ borderColor: hud.relicBanner.accentColor, color: hud.relicBanner.accentColor }}
          >
            {hud.relicBanner.title}
          </div>
        )}

        <InteractionPrompts
          phase={hud.phase}
          gold={hud.gold}
          nearGashapon={hud.nearGashapon}
          gashaponUsesLeft={hud.gashaponUsesLeft}
          gashaponCost={hud.gashaponCost}
          nearBonusAltar={hud.nearBonusAltar}
          nearChallengeObelisk={hud.nearChallengeObelisk}
          nearNpc={hud.nearNpc}
          npcUsesLeft={hud.npcUsesLeft}
          nearWeaponDrop={hud.nearWeaponDrop}
          unlockedWeaponsCount={hud.unlockedWeapons.length}
          nearNarrativeEvent={hud.nearNarrativeEvent}
          narrativeEventTitle={hud.narrativeEventTitle}
          canTransmuteCommons={hud.canTransmuteCommons}
          gashaponMessage={hud.gashaponMessage}
          onSpinGashapon={onSpinGashapon}
          onOpenAltar={onOpenAltar}
          onStartChallenge={onStartChallenge}
          onOpenNpc={onOpenNpc}
          onInteractWeaponDrop={onInteractWeaponDrop}
          onOpenNarrativeEvent={onOpenNarrativeEvent}
          onTransmuteCommons={onTransmuteCommons}
        />
      </div>
    </div>
  );
});
