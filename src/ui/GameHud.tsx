import React from 'react';
import { WEAPON_LIST } from '../core/config';
import type { HudSnapshot, WeaponId } from '../core/types';
import { Minimap } from './Minimap';

interface GameHudProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  onSelectWeapon: (weapon: WeaponId) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

const VitalitySocket: React.FC<{ state: 'full' | 'trailing' | 'empty' }> = ({ state }) => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" aria-hidden="true">
    <polygon
      points="12,2 21,7 21,17 12,22 3,17 3,7"
      fill={state === 'full' ? '#10b981' : state === 'trailing' ? '#f59e0b' : '#111927'}
      stroke="#060a12"
      strokeWidth="2.5"
    />
    <polygon
      points="12,5.5 17.5,8.7 17.5,15.3 12,18.5 6.5,15.3 6.5,8.7"
      fill="none"
      stroke={state === 'full' ? '#a7f3d0' : state === 'trailing' ? '#fde68a' : '#334155'}
      strokeWidth="1.4"
    />
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  showTouchControls,
  onSelectWeapon,
  onToggleMute,
  onPause,
  onRestart,
}) => {
  const sockets = Array.from({ length: hud.maxHp }, (_, idx) => {
    const slotNum = idx + 1;
    if (slotNum <= hud.hp) return 'full' as const;
    if (slotNum <= Math.ceil(hud.trailHp)) return 'trailing' as const;
    return 'empty' as const;
  });

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3.5 sm:p-5 md:p-6">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left Cluster: Vitality Sockets, Dash Gauge, Stage/Room, Status */}
        <div className="flex flex-col gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-0.5 sm:gap-1" aria-label={`Vitality ${hud.hp} of ${hud.maxHp}`}>
              {sockets.map((st, idx) => (
                <VitalitySocket key={idx} state={st} />
              ))}
            </div>
            <span className="font-mono-tabular text-xs sm:text-sm font-bold text-slate-100 hud-stroke">
              {hud.hp}/{hud.maxHp}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Dash
            </span>
            <div className="w-24 sm:w-28 h-2 rounded-sm bg-[#0d1424] border border-slate-700/80 overflow-hidden">
              <div
                className="h-full origin-left"
                style={{
                  transform: `scaleX(${hud.dashReadyPct})`,
                  backgroundColor: hud.dashReadyPct >= 0.99 ? '#22d3ee' : '#64748b',
                }}
              />
            </div>
            {hud.playerFrozen && (
              <span className="text-[10px] font-mono-tabular font-bold uppercase tracking-wider text-sky-300 hud-stroke">
                Chilled
              </span>
            )}
            {hud.playerPoisoned && (
              <span className="text-[10px] font-mono-tabular font-bold uppercase tracking-wider text-lime-400 hud-stroke">
                Venom
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-slate-300 font-mono-tabular">
            <span>
              S{hud.floorNumber}·R{hud.roomInStage}/5
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className={hud.roomCleared ? 'text-emerald-400 font-bold' : 'text-slate-300'}>
              {hud.roomCleared ? 'Portal Open' : `${hud.enemiesRemaining} Hostiles`}
            </span>
            {hud.isEliteRoom && !hud.roomCleared && (
              <>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-amber-400 font-bold">ELITE</span>
              </>
            )}
            <span className="hidden md:inline text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline text-slate-400">Seed {hud.seed}</span>
          </div>
        </div>

        {/* Top-Center: Active Boss Health & Energy Shield Bar */}
        {hud.boss && (
          <div
            data-testid="boss-health-bar"
            className="hidden md:flex flex-col items-center w-80 lg:w-96 shrink-0 pt-0.5"
          >
            <div className="w-full flex items-center justify-between text-xs font-display font-bold tracking-wider mb-1">
              <span className="text-rose-400 hud-stroke">
                {hud.boss.name}
                {hud.boss.phase === 2 ? ' · PHASE II' : ''}
              </span>
              <span className="font-mono-tabular text-slate-200 hud-stroke">
                {hud.boss.hp}/{hud.boss.maxHp}
              </span>
            </div>
            {hud.boss.maxShield > 0 && hud.boss.shield > 0 && (
              <div className="w-full h-1.5 rounded-sm bg-[#091322] border border-sky-500/40 overflow-hidden mb-1">
                <div
                  className="h-full origin-left bg-sky-400"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.boss.shield / hud.boss.maxShield))})` }}
                />
              </div>
            )}
            <div className="w-full h-3 rounded-sm bg-[#140a0e] border border-rose-500/60 overflow-hidden">
              <div
                className="h-full origin-left"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(1, hud.boss.hp / hud.boss.maxHp))})`,
                  backgroundColor: hud.boss.phase === 2 ? '#f59e0b' : '#ef4444',
                }}
              />
            </div>
          </div>
        )}

        {/* Top-Right Cluster: Hero Score, Utility Buttons & Stage Minimap */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="flex items-start gap-3 sm:gap-5">
            <div className="flex items-end gap-3 sm:gap-5 text-right">
              <div>
                <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Score
                </div>
                <div
                  data-testid="hud-score"
                  className="font-display font-extrabold text-2xl sm:text-3xl leading-none text-slate-50 font-mono-tabular hud-stroke"
                >
                  {hud.score.toLocaleString()}
                </div>
              </div>

              <div className="hidden sm:block">
                <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Combo
                </div>
                <div className="font-display font-bold text-lg sm:text-xl leading-none text-cyan-300 font-mono-tabular hud-stroke">
                  x{hud.combo.toFixed(1)}
                </div>
              </div>

              <div className="hidden lg:block">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Reflex
                </div>
                <div className="font-display font-bold text-xl leading-none text-amber-400 font-mono-tabular hud-stroke">
                  {hud.avgReactionMs !== null ? `${hud.avgReactionMs}ms` : '--'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                aria-label={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                title={hud.muted ? 'Unmute (M)' : 'Mute (M)'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="w-10 h-10 rounded-md bg-[#11192a]/90 hover:bg-[#1c2842] border border-slate-700/80 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
              >
                {hud.muted ? (
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <line x1="22" y1="9" x2="16" y2="15" />
                    <line x1="16" y1="9" x2="22" y2="15" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                    <path d="M19 5a10 10 0 0 1 0 14" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart run (R)"
                title="Restart (R)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="hidden sm:flex w-10 h-10 rounded-md bg-[#11192a]/90 hover:bg-[#1c2842] border border-slate-700/80 items-center justify-center text-slate-200 transition-colors cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <polyline points="3 3 3 8 8 8" />
                </svg>
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game (Esc)"
                title="Pause (Esc)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                className="w-10 h-10 rounded-md bg-[#11192a]/90 hover:bg-[#1c2842] border border-slate-700/80 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              </button>
            </div>
          </div>

          <Minimap
            floorNumber={hud.floorNumber}
            roomInStage={hud.roomInStage}
            roomNumber={hud.roomNumber}
            biomeId={hud.biomeId}
            biomeName={hud.biomeName}
            minimap={hud.minimap}
            compact={showTouchControls}
          />
        </div>
      </div>

      {/* Mobile Boss Bar (compact strip beneath top row on small screens) */}
      {hud.boss && (
        <div className="md:hidden w-full max-w-xs mx-auto mt-1">
          <div className="flex items-center justify-between text-[11px] font-display font-bold text-rose-400 mb-0.5">
            <span>{hud.boss.name}</span>
            <span className="font-mono-tabular text-slate-200">
              {hud.boss.hp}/{hud.boss.maxHp}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-sm bg-[#140a0e] border border-rose-500/60 overflow-hidden">
            <div
              className="h-full origin-left bg-rose-500"
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.boss.hp / hud.boss.maxHp))})` }}
            />
          </div>
        </div>
      )}

      {/* Bottom Perimeter Row: Switchable 3-Weapon Loadout & Secondary Telemetry (desktop) */}
      {!showTouchControls && (
        <div className="flex items-end justify-between gap-4">
          <div className="flex items-center gap-2 pointer-events-auto" role="radiogroup" aria-label="Active Weapon">
            {WEAPON_LIST.map((w) => {
              const active = hud.activeWeapon === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  tabIndex={-1}
                  role="radio"
                  aria-checked={active}
                  data-testid={`weapon-btn-${w.id}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectWeapon(w.id);
                  }}
                  className={`relative rounded-md px-3 py-1.5 text-left border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#121d33]/95 border-slate-300 text-slate-50'
                      : 'bg-[#0b1220]/85 border-slate-700/80 text-slate-400 hover:text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-display font-bold">
                    <span
                      className="font-mono-tabular text-[10px] px-1 rounded-sm"
                      style={{
                        backgroundColor: active ? w.color : '#1e293b',
                        color: active ? '#070b13' : '#94a3b8',
                      }}
                    >
                      {w.keyHint}
                    </span>
                    <span>{w.label}</span>
                  </div>
                  <div className="mt-1 h-1 w-full rounded-sm bg-slate-800 overflow-hidden">
                    <div
                      className="h-full origin-left"
                      style={{
                        transform: `scaleX(${active ? hud.weaponCooldownPct : 1})`,
                        backgroundColor: w.color,
                        opacity: active ? 1 : 0.35,
                      }}
                    />
                  </div>
                </button>
              );
            })}

            <div className="hidden lg:flex items-center gap-2.5 pl-2 text-xs text-slate-300">
              <span className={hud.trackingLocked ? 'font-semibold text-emerald-400' : 'font-semibold text-cyan-300'}>
                RMB
              </span>
              <span>Track Beam</span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-semibold text-amber-400 font-mono-tabular">{hud.shards} Shards</span>
            </div>
          </div>

          {hud.appliedUpgrades.length > 0 && (
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-400">
              <span>Mods:</span>
              <span className="text-slate-200">{hud.appliedUpgrades.slice(-3).join(' · ')}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
