import React from 'react';
import { MAX_EQUIPPED_WEAPONS, WEAPON_META_MAP } from '../core/config';
import type { ExitDirection, HudSnapshot, WeaponId } from '../core/types';
import { Minimap } from './Minimap';

interface GameHudProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  onSelectWeapon: (weapon: WeaponId) => void;
  onMelee: () => void;
  onAbility: () => void;
  onOpenAltar: () => void;
  onSpinGashapon: () => void;
  onStartChallenge: () => void;
  onOpenNpc: () => void;
  onInteractWeaponDrop: () => void;
  onToggleMute: () => void;
  onToggleMusicMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

const DIRECTION_LABEL: Record<ExitDirection, string> = {
  north: 'Norte',
  south: 'Sur',
  east: 'Este',
  west: 'Oeste',
};

/**
 * HUD táctico estilo Halo CE (Escala de grises + Azules tácticos + Morados/Púrpuras):
 * - Arriba-Izquierda: Vida, Maná (azul eléctrico), Dash (plata-azul), Pulso [C] (violeta), Sinergias y Mascota.
 * - Arriba-Centro: Barra de Jefe o estado de etapa/bioma + acciones contextuales.
 * - Arriba-Derecha: Oro, Maldiciones, Puntos, Controles y Minimapa.
 * - Abajo (escritorio): 2 Ranuras de Arma [1]/[2] con nivel de forja, Espada y Pulso.
 */
export const GameHud: React.FC<GameHudProps> = ({
  hud,
  showTouchControls,
  onSelectWeapon,
  onMelee,
  onAbility,
  onOpenAltar,
  onSpinGashapon,
  onStartChallenge,
  onOpenNpc,
  onInteractWeaponDrop,
  onToggleMute,
  onToggleMusicMute,
  onPause,
}) => {
  const hearts = Array.from({ length: hud.maxHp }, (_, idx) => idx);
  const manaPct = hud.maxMana > 0 ? Math.max(0, Math.min(100, (hud.mana / hud.maxMana) * 100)) : 0;
  const equippedSlots = hud.unlockedWeapons
    .slice(0, MAX_EQUIPPED_WEAPONS)
    .map((id) => WEAPON_META_MAP[id]);
  const abilityReady = hud.abilityReadyPct >= 0.99;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-3.5 select-none">
      {/* Barra superior */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-3">
        {/* Arriba-Izquierda: Vida, Maná, Dash, Pulso, Sinergias y Mascota */}
        <div className="flex flex-col gap-1.5 shrink-0 max-w-[155px] sm:max-w-[238px]">
          <div className="flex flex-col gap-1 bg-[#0c111b]/92 border border-slate-500/75 px-2 sm:px-2.5 py-1.5 shadow-lg">
            {/* Segmentos de Salud */}
            <div className="flex items-center flex-wrap gap-0.5 sm:gap-1" aria-label={`Vida ${hud.hp} de ${hud.maxHp}`}>
              {hearts.map((idx) => {
                const filled = idx < hud.hp;
                const trailing = !filled && idx < Math.ceil(hud.trailHp);
                return (
                  <svg key={idx} viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-[17px] sm:h-[17px]" aria-hidden="true">
                    <path
                      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                      fill={filled ? '#60a5fa' : trailing ? '#a855f7' : '#1e2536'}
                      stroke={filled ? '#e0f2fe' : '#475569'}
                      strokeWidth="1.5"
                    />
                  </svg>
                );
              })}
            </div>

            {/* Maná (Azul Halo CE) */}
            <div className="flex items-center gap-1.5">
              <span
                className={`text-[9px] font-mono font-bold uppercase w-9 shrink-0 ${
                  hud.lowManaFlash ? 'text-fuchsia-400' : 'text-sky-300'
                }`}
              >
                MANÁ
              </span>
              <div
                className={`h-2 w-12 sm:w-24 overflow-hidden border shrink-0 ${
                  hud.lowManaFlash ? 'bg-fuchsia-950 border-fuchsia-400' : 'bg-[#141b2a] border-slate-600'
                }`}
              >
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${manaPct}%`,
                    backgroundColor: hud.lowManaFlash ? '#e879f9' : '#38bdf8',
                  }}
                />
              </div>
              <span className="font-mono text-[9px] font-bold text-sky-200 tabular-nums shrink-0">
                <span className="sm:hidden">{hud.mana}</span>
                <span className="hidden sm:inline">
                  {hud.mana}/{hud.maxMana}
                </span>
              </span>
            </div>

            {/* Dash */}
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-mono font-bold uppercase text-slate-400 w-9 shrink-0">
                DASH
              </span>
              <div className="h-1.5 w-12 sm:w-24 bg-[#141b2a] overflow-hidden shrink-0">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.round(hud.dashReadyPct * 100)}%`,
                    backgroundColor: hud.dashReadyPct >= 0.99 ? '#93c5fd' : '#475569',
                  }}
                />
              </div>
            </div>

            {/* Habilidad Activa: Pulso de Ruptura [C] */}
            <div className="flex items-center gap-1.5">
              <span
                className={`text-[9px] font-mono font-bold uppercase w-9 shrink-0 ${
                  hud.hyperReflexActive
                    ? 'text-sky-300'
                    : abilityReady
                      ? 'text-violet-300'
                      : 'text-slate-500'
                }`}
              >
                PULSO
              </span>
              <div className="h-1.5 w-12 sm:w-24 bg-[#141b2a] overflow-hidden shrink-0">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.round(hud.abilityReadyPct * 100)}%`,
                    backgroundColor: hud.hyperReflexActive
                      ? '#38bdf8'
                      : abilityReady
                        ? '#a855f7'
                        : '#334155',
                  }}
                />
              </div>
              <span className="hidden sm:inline font-mono text-[9px] font-bold text-slate-400">
                {hud.hyperReflexActive ? 'ACTIVO' : abilityReady ? '[C]' : '...'}
              </span>
            </div>
          </div>

          {/* Estados elementales */}
          {(hud.playerFrozen || hud.playerPoisoned) && (
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase">
              {hud.playerFrozen && (
                <span className="bg-sky-950/95 border border-sky-400 px-1.5 py-0.5 text-sky-200">
                  CONGELADO
                </span>
              )}
              {hud.playerPoisoned && (
                <span className="bg-violet-950/95 border border-fuchsia-400 px-1.5 py-0.5 text-fuchsia-200">
                  ENVENENADO
                </span>
              )}
            </div>
          )}

          {/* Sinergias mecánicas activas */}
          {hud.activeSynergies.length > 0 && (
            <div
              data-testid="active-synergies"
              className="hidden sm:block bg-[#0c111b]/90 border border-blue-400/50 px-2 py-1 text-[10px] font-mono text-sky-200 leading-snug"
            >
              {hud.activeSynergies.join(' · ')}
            </div>
          )}

          {/* Mascota compañera */}
          {hud.pet && (
            <div
              data-testid="pet-badge"
              className="bg-[#0c111b]/90 border border-violet-400/55 px-2 py-1 max-w-[155px] sm:max-w-[225px]"
            >
              <div className="text-[10px] font-mono font-bold text-violet-300 leading-tight truncate">
                {hud.pet.name}
              </div>
              <div className="text-[10px] text-slate-400 leading-tight mt-0.5 hidden sm:block">
                {hud.pet.abilityLabel}
              </div>
            </div>
          )}
        </div>

        {/* Arriba-Centro: Jefe o Encabezado + Acciones Contextuales */}
        <div className="flex flex-col items-center gap-1.5 max-w-[138px] sm:max-w-[420px] flex-1 min-w-0">
          {hud.boss ? (
            <div
              data-testid="boss-bar"
              className="w-full bg-[#0d111d]/96 border border-violet-400 px-2.5 sm:px-3.5 py-1.5 shadow-xl"
            >
              <div className="flex items-center justify-between text-[10px] sm:text-xs font-display font-bold uppercase tracking-wider mb-1">
                <span className="text-slate-100 truncate">
                  {hud.boss.name} {hud.boss.phase === 2 ? '· FASE II' : ''}
                </span>
                <span className="font-mono text-violet-300 tabular-nums shrink-0 ml-1.5">
                  {hud.boss.hp}/{hud.boss.maxHp}
                </span>
              </div>
              <div className="h-2 sm:h-2.5 w-full bg-slate-950 overflow-hidden border border-slate-700">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.boss.hp / hud.boss.maxHp) * 100))}%`,
                    backgroundColor: hud.boss.phase === 2 ? '#c084fc' : '#8b5cf6',
                  }}
                />
              </div>
              {hud.boss.shield > 0 && (
                <div className="mt-1 h-1.5 w-full bg-slate-950 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-[width] duration-75"
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.boss.shield / Math.max(1, hud.boss.maxShield)) * 100))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#0c111b]/92 border border-slate-500/75 px-2.5 sm:px-4 py-1.5 text-center shadow-lg">
              <div className="font-display font-bold text-[11px] sm:text-sm tracking-wide text-slate-100 tabular-nums whitespace-nowrap">
                {hud.isBonusRoom ? (
                  <span className="text-violet-300">
                    {hud.challengeState === 'active'
                      ? `DESAFÍO · OLEADA ${hud.challengeWave}/${hud.challengeTotalWaves}`
                      : 'SANTUARIO BONUS'}
                  </span>
                ) : (
                  <>
                    E{hud.floorNumber} · {hud.roomInStage}/{hud.roomsInCurrentStage}
                    {hud.isEliteRoom && <span className="ml-1 text-violet-300">· ÉLITE</span>}
                  </>
                )}
              </div>
              <div
                data-testid="room-subtitle"
                className="text-[10px] font-mono text-slate-400 tabular-nums truncate"
              >
                {hud.isBonusRoom && hud.challengeState !== 'active' ? (
                  <span className="text-slate-300">
                    {hud.sanctuaryStations.join(' · ')} · Salida {DIRECTION_LABEL[hud.exitDirection]}
                  </span>
                ) : hud.roomCleared ? (
                  <span className="text-sky-300 font-bold">
                    PUERTA ABIERTA ({DIRECTION_LABEL[hud.exitDirection]})
                  </span>
                ) : (
                  <>
                    {hud.enemiesRemaining} hostiles
                    <span className="hidden sm:inline"> · {hud.biomeName}</span>
                    <span className="hidden md:inline text-violet-300/85"> · {hud.activeAestheticLabel}</span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Acciones interactivas del Santuario Bonus */}
          {hud.phase === 'playing' && hud.nearGashapon && (
            <button
              type="button"
              data-testid="spin-gashapon-button"
              disabled={hud.gashaponUsesLeft <= 0 || hud.gold < hud.gashaponCost}
              onClick={(e) => {
                e.currentTarget.blur();
                onSpinGashapon();
              }}
              className={`pointer-events-auto min-h-[44px] px-4 py-2 border font-mono font-bold uppercase text-xs shadow-xl transition-colors ${
                hud.gashaponUsesLeft > 0 && hud.gold >= hud.gashaponCost
                  ? 'bg-blue-600 hover:bg-blue-500 border-sky-300 text-white cursor-pointer'
                  : 'bg-[#121826] border-slate-600 text-slate-500 cursor-not-allowed'
              }`}
            >
              {hud.gashaponUsesLeft <= 0
                ? 'Gashapon Agotado'
                : `Girar Gashapon (${hud.gashaponCost} Oro) [E] · ${hud.gashaponUsesLeft} rest.`}
            </button>
          )}

          {hud.phase === 'playing' && hud.nearBonusAltar && (
            <button
              type="button"
              data-testid="open-altar-button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenAltar();
              }}
              className="pointer-events-auto min-h-[44px] px-4 py-2 bg-violet-700 hover:bg-violet-600 border border-violet-300 text-white font-mono font-bold uppercase text-xs shadow-xl cursor-pointer transition-colors"
            >
              Abrir Altar de Sacrificio [E]
            </button>
          )}

          {hud.phase === 'playing' && hud.nearChallengeObelisk && (
            <button
              type="button"
              data-testid="start-challenge-button"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartChallenge();
              }}
              className="pointer-events-auto min-h-[44px] px-4 py-2 bg-indigo-700 hover:bg-indigo-600 border border-sky-300 text-white font-mono font-bold uppercase text-xs shadow-xl cursor-pointer transition-colors"
            >
              Desafío de 3 Oleadas (+Oro y Reliquia) [E]
            </button>
          )}

          {/* Acción contextual de Herrero o Curandero */}
          {hud.phase === 'playing' && hud.nearNpc && (
            <button
              type="button"
              data-testid="open-npc-button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenNpc();
              }}
              className={`pointer-events-auto min-h-[44px] px-4 py-2 border font-mono font-bold uppercase text-xs shadow-xl cursor-pointer transition-colors ${
                hud.nearNpc === 'blacksmith'
                  ? 'bg-violet-700 hover:bg-violet-600 border-violet-300 text-white'
                  : 'bg-blue-700 hover:bg-blue-600 border-sky-300 text-white'
              }`}
            >
              {hud.nearNpc === 'blacksmith'
                ? `Herrero: Mejorar Arma (${hud.npcUsesLeft} usos) [E]`
                : `Curandero: Vida y Cura (${hud.npcUsesLeft} usos) [E]`}
            </button>
          )}

          {/* Acción contextual de Pedestal de Arma */}
          {hud.phase === 'playing' && hud.nearWeaponDrop && (
            <button
              type="button"
              data-testid="pickup-weapon-button"
              onClick={(e) => {
                e.currentTarget.blur();
                onInteractWeaponDrop();
              }}
              className="pointer-events-auto min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-500 border border-sky-300 text-white font-mono font-bold uppercase text-xs shadow-xl cursor-pointer transition-colors"
            >
              {hud.unlockedWeapons.length >= MAX_EQUIPPED_WEAPONS
                ? `Intercambiar por ${WEAPON_META_MAP[hud.nearWeaponDrop].label} [E]`
                : `Equipar ${WEAPON_META_MAP[hud.nearWeaponDrop].label} [E]`}
            </button>
          )}

          {hud.gashaponMessage && (
            <div
              data-testid="sanctuary-toast"
              className="bg-[#0e1422]/95 border border-sky-400/75 px-3 py-1.5 text-[11px] font-mono font-bold text-sky-200 shadow-lg text-center"
            >
              {hud.gashaponMessage}
            </div>
          )}
        </div>

        {/* Arriba-Derecha: Oro, Maldiciones, Puntos, Controles y Minimapa */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-2 sm:gap-3 bg-[#0c111b]/92 border border-slate-500/75 px-2 sm:px-3 py-1.5 shadow-lg">
              <div className="text-right">
                <div className="text-[9px] font-mono uppercase tracking-wider text-sky-300/90">Oro</div>
                <div
                  data-testid="hud-gold"
                  className="font-mono font-bold text-xs sm:text-sm text-sky-200 tabular-nums"
                >
                  {hud.gold}
                </div>
              </div>

              {hud.curses > 0 && (
                <div className="text-right border-l border-slate-700 pl-2">
                  <div className="text-[9px] font-mono uppercase tracking-wider text-violet-400">Mald.</div>
                  <div
                    data-testid="hud-curses"
                    className="font-mono font-bold text-xs sm:text-sm text-violet-300 tabular-nums"
                  >
                    {hud.curses}
                  </div>
                </div>
              )}

              <div className="text-right border-l border-slate-700 pl-2">
                <div className="text-[9px] font-mono uppercase tracking-wider text-slate-400">Pts</div>
                <div className="font-mono font-bold text-xs sm:text-sm text-slate-100 tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>

              <div className="text-right border-l border-slate-700 pl-2 hidden sm:block">
                <div className="text-[9px] font-mono uppercase tracking-wider text-slate-400">Combo</div>
                <div
                  className={`font-mono font-bold text-sm tabular-nums ${
                    hud.combo >= 2.5 ? 'text-violet-300' : 'text-sky-300'
                  }`}
                >
                  {hud.combo.toFixed(1)}x
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 pointer-events-auto">
              <button
                type="button"
                data-testid="toggle-music-button"
                aria-label={hud.musicMuted ? 'Activar música de fondo' : 'Silenciar música de fondo'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMusicMute();
                }}
                className={`min-w-[44px] min-h-[44px] flex items-center justify-center border transition-colors cursor-pointer ${
                  hud.musicMuted
                    ? 'bg-[#0c111b]/92 border-slate-700 text-slate-500 hover:bg-[#1b2438]'
                    : 'bg-[#0c111b]/92 border-violet-400/75 text-violet-300 hover:bg-[#1b2438]'
                }`}
                title={hud.musicMuted ? 'Activar música de fondo' : 'Silenciar música de fondo'}
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 18V5l12-2v13" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="16" r="3" />
                  {hud.musicMuted && <line x1="3" y1="3" x2="21" y2="21" />}
                </svg>
              </button>

              <button
                type="button"
                aria-label={hud.muted ? 'Activar sonido' : 'Silenciar sonido'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-[#0c111b]/92 hover:bg-[#1b2438] border border-slate-500/75 text-slate-200 transition-colors cursor-pointer"
                title={hud.muted ? 'Activar sonido (M)' : 'Silenciar (M)'}
              >
                {hud.muted ? (
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                aria-label="Pausar juego"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-[#0c111b]/92 hover:bg-[#1b2438] border border-slate-500/75 text-slate-200 transition-colors cursor-pointer"
                title="Pausar (Esc)"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
              </button>
            </div>
          </div>

          <div className="hidden sm:block">
            <Minimap hud={hud} />
          </div>
        </div>
      </div>

      {/* Barra inferior de escritorio: 2 Ranuras de Arma + Espada + Pulso */}
      {!showTouchControls && (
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

              const active = hud.activeWeapon === w.id;
              const forgeLevel = hud.weaponLevels[w.id] ?? 0;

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
                  {hud.meleeReadyPct >= 0.99 ? '0 Maná' : 'Recarg.'}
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
                hud.hyperReflexActive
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
                  {hud.hyperReflexActive
                    ? 'REFLEJO'
                    : abilityReady
                      ? 'Listo'
                      : `${Math.round(hud.abilityReadyPct * 100)}%`}
                </div>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
