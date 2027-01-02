import React from 'react';
import type { ExitDirection, HudSnapshot } from '../../core/types';
import type { MobileLayoutState } from '../mobile/viewportLayout';
import { CoopDoorVoteBar } from './CoopDoorVoteBar';
import { type InteractionPromptActions, InteractionPrompts } from './InteractionPrompts';
import { BUILD_CHIPS_MAX } from '../../data/hudLayout';
import { BuildChipRow } from './BuildChipRow';
import { StageMinimap } from '../StageMinimap';
import { resolveBossPhaseNotches } from '../../systems/crucibleHudLogic';

const SHORT_DIR: Record<ExitDirection, string> = {
  north: 'Norte',
  south: 'Sur',
  east: 'Este',
  west: 'Oeste',
};

export interface MobileCompactHudProps {
  hud: HudSnapshot;
  mobileLayout: MobileLayoutState;
  showTouchControls: boolean;
  onToggleBuildDrawer: () => void;
  onVoteDoor: (doorId: string) => void;
  actions: InteractionPromptActions;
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
  actions,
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
        className={`w-full flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-sm border border-[#2f2d29] bg-[#0e0f11]/78 px-2 py-1 ${
          isLandscape ? 'min-h-[34px]' : 'min-h-[38px]'
        }`}
      >
        {/* Left: Condensed HP + MP */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-1" aria-label={`Vida ${hud.hp} de ${hud.maxHp}`}>
            <span className="text-[13px] text-[#d9776c] leading-none">Vida</span>
            <div className={`relative h-2 ${isLandscape ? 'w-11' : 'w-12'} bg-[#060609]/85 border border-[#3a352c] overflow-hidden`}>
              <div
                className="absolute inset-y-0 left-0 bg-[#c9973e]/80 transition-[width] duration-150"
                style={{ width: `${trailPct}%` }}
              />
              <div
                className="relative h-full bg-[#d92638] transition-[width] duration-75"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="tabular-nums text-[13px] font-semibold text-[#ece3cf] leading-none">
              {hud.hp}/{hud.maxHp}
            </span>
          </div>

          <div className="flex items-center gap-1" aria-label={`Maná ${hud.mana} de ${hud.maxMana}`}>
            <span
              className={`text-[13px] leading-none ${
                hud.lowManaFlash ? 'text-[#d9776c]' : 'text-[#a39e93]'
              }`}
            >
              Maná
            </span>
            <div
              className={`relative h-1.5 ${isLandscape ? 'w-9' : 'w-10'} overflow-hidden border ${
                hud.lowManaFlash ? 'bg-[#1a1a1b] border-[#d92638]' : 'bg-[#060609]/85 border-[#3a352c]'
              }`}
            >
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${manaPct}%`,
                  backgroundColor: hud.lowManaFlash ? '#d92638' : '#c7bfae',
                }}
              />
            </div>
            <span className="tabular-nums text-[13px] font-semibold text-[#c7bfae] leading-none">
              {hud.mana}
            </span>
          </div>

          {hud.playerFrozen && (
            <span title="Congelado" className="text-[13px] leading-none text-[#c7bfae]">Helado</span>
          )}
          {hud.playerPoisoned && (
            <span title="Envenenado" className="text-[13px] leading-none text-[#d9776c]">Veneno</span>
          )}
        </div>

        {/* Center: Compact room/floor or slim inline boss bar */}
        <div className="flex-1 min-w-0 flex items-center justify-center px-1">
          {boss ? (
            <div
              data-testid="boss-bar"
              className="w-full max-w-[260px] flex items-center gap-1.5 min-w-0"
            >
              <span className="font-display font-semibold text-[13px] text-[#ece3cf] truncate max-w-[96px]">
                {boss.name}
              </span>
              <span
                data-testid="boss-phase-badge"
                className="text-[13px] font-semibold shrink-0"
                style={{ color: boss.sigilColor }}
              >
                Fase {boss.phase}
              </span>
              <div className="relative flex-1 h-2 bg-[#060609]/90 border border-[#3a352c] overflow-hidden min-w-[44px]">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${bossHpPct}%`,
                    backgroundColor: boss.phaseFlash ? '#ece3cf' : bossFill,
                  }}
                />
                {resolveBossPhaseNotches({ archetype: boss.archetype, name: boss.name }).map((t, idx) => (
                  <div
                    key={`${t}-${idx}`}
                    className="pointer-events-none absolute inset-y-0 w-px bg-[#c9973e]/85"
                    style={{ left: `${+(t * 100).toFixed(2)}%` }}
                  />
                ))}
              </div>
              <span className="tabular-nums text-[13px] font-semibold shrink-0 text-[#c7bfae]">
                {boss.hp}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-1.5 tabular-nums text-[13px] font-medium text-[#ece3cf]">
              {hud.isBonusRoom ? (
                <span className="text-[#c9973e]">
                  {hud.challengeState === 'active'
                    ? `Oleada ${hud.challengeWave}/${hud.challengeTotalWaves}`
                    : 'Santuario'}
                </span>
              ) : (
                <span>
                  {hud.stageMinimap
                    ? `${hud.stageMinimap.stageLabel}`
                    : `Etapa ${hud.floorNumber} · ${hud.roomInStage}/${hud.roomsInCurrentStage}`}
                </span>
              )}
              {hud.roomCleared ? (
                <span className="text-[#c9973e]">Salida {SHORT_DIR[hud.exitDirection]}</span>
              ) : (
                <span className="text-[#d9776c]">{hud.enemiesRemaining} hostiles</span>
              )}
              {(hud.riskSkulls ?? 0) > 0 && (
                <span className="text-[#a58a5c] hidden min-[420px]:inline">
                  Riesgo {hud.riskSkulls}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right: Gold, Curses, Score + quiet audio button */}
        <div className="flex items-center gap-2 shrink-0 tabular-nums text-[13px] font-medium">
          <span data-testid="hud-gold" className="text-[#c9973e]">
            {hud.gold} oro
          </span>
          {hud.curses > 0 && (
            <span data-testid="hud-curses" className="text-[#d9776c]">
              {hud.curses} {hud.curses === 1 ? 'maldición' : 'maldiciones'}
            </span>
          )}
          <span className="text-[#ece3cf]">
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
            className="pointer-events-auto w-7 h-7 flex items-center justify-center rounded-sm border border-[#3a352c] bg-[#131416]/80 text-[#c7bfae] cursor-pointer"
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
              className="pointer-events-auto w-7 h-7 flex items-center justify-center rounded-sm border border-[#3a352c] bg-[#131416]/80 text-[#ece3cf] cursor-pointer"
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
      <div className={`${hud.squad.length > 1 ? 'mt-6' : 'mt-1'} flex flex-col items-center gap-1 max-w-[320px]`}>
        {hud.rpg?.levelUpBanner && (
          <button
            type="button"
            data-testid="rpg-levelup-banner"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBuildDrawer();
            }}
            className="pointer-events-auto y2k-cut-sm px-2.5 py-1 bg-[#131416]/90 border border-[#a47c43] text-[13px] font-semibold text-[#c9973e] cursor-pointer"
          >
            Nivel {hud.rpg.levelUpBanner.level} · +{hud.rpg.levelUpBanner.pointsGained} atributos [Tab]
          </button>
        )}

        <CoopDoorVoteBar hud={hud} onVoteDoor={onVoteDoor} />

        {hud.relicBanner && (
          <div
            data-testid="relic-pickup-banner"
            className="pointer-events-none y2k-cut-sm px-2.5 py-1 bg-[#0e0f11]/88 border text-center text-[13px] font-semibold max-w-[280px]"
            style={{ borderColor: hud.relicBanner.accentColor, color: hud.relicBanner.accentColor }}
          >
            {hud.relicBanner.title}
          </div>
        )}

        <InteractionPrompts hud={hud} actions={actions} variant="boxed" />
      </div>
    </div>
  );
});
