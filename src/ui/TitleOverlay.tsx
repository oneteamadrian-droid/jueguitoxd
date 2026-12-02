import React, { useState } from 'react';
import { summarizeAppearance } from '../core/character';
import type { FriendChallenge } from '../core/challenge';
import { dailyKey, formatPlayTime, type Profile } from '../core/profile';
import type { CharacterAppearance } from '../core/types';
import { HeroPreviewCanvas } from './CharacterCustomizer';
import { PWAInstallButton } from './PWAInstallButton';
import { ShareSeedButton } from './ShareSeedButton';

interface TitleOverlayProps {
  seed: string;
  bestScore: number;
  challenge: FriendChallenge | null;
  appearance: CharacterAppearance;
  isTouchDevice: boolean;
  onStart: (seed?: string) => void;
  onRerollSeed: () => string;
  onSeedChange: (seed: string) => void;
  onOpenCustomizer: () => void;
  onOpenMultiplayer: () => void;
  onStartDaily: () => void;
  profile: Profile;
  dailySeedCode: string;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  seed,
  bestScore,
  challenge,
  appearance,
  isTouchDevice,
  onStart,
  onRerollSeed,
  onSeedChange,
  onOpenCustomizer,
  onOpenMultiplayer,
  onStartDaily,
  profile,
  dailySeedCode,
}) => {
  const [seedInput, setSeedInput] = useState(seed);

  const handleReroll = () => {
    const next = onRerollSeed();
    setSeedInput(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart(seedInput);
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-center px-4 py-5 select-none overflow-y-auto"
      style={{
        background:
          'radial-gradient(circle at 50% 38%, rgba(28, 39, 68, 0.52) 0%, rgba(12, 16, 28, 0.86) 58%, rgba(7, 10, 18, 0.96) 100%)',
      }}
    >
      <div className="w-full max-w-2xl flex flex-col items-center text-center my-auto">
        {/* Reto de amigo si viene desde enlace compartido */}
        {challenge && (
          <div className="mb-3 bg-[#101624] border border-violet-400/70 px-4 py-2 text-xs sm:text-sm text-slate-200 font-medium">
            {challenge.targetScore ? (
              <>
                Reto de amigo: supera{' '}
                <strong className="font-mono text-sky-300 tabular-nums">
                  {challenge.targetScore.toLocaleString()} pts
                </strong>
                {challenge.targetRoom ? ` (Sala ${challenge.targetRoom})` : ''} en semilla{' '}
                <strong className="font-mono text-violet-300">{challenge.seed}</strong>
              </>
            ) : (
              <>
                Semilla compartida activa:{' '}
                <strong className="font-mono text-sky-300">{challenge.seed}</strong>
              </>
            )}
          </div>
        )}

        {/* Título principal estilo Halo CE: "SOLO UN ROGUELIKE NORMAL" EXACTAMENTE del mismo tamaño */}
        <div className="w-full max-w-xl mb-3">
          <div className="flex items-center justify-center gap-3 mb-2.5">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent via-blue-400/75 to-violet-400/90" />
            <span className="text-[11px] font-mono uppercase tracking-[0.28em] text-slate-400 whitespace-nowrap">
              oneteamadrian
            </span>
            <span className="h-px flex-1 bg-gradient-to-l from-transparent via-blue-400/75 to-violet-400/90" />
          </div>

          <h1
            data-testid="game-title"
            className="font-display font-bold uppercase tracking-[0.14em] text-2xl sm:text-3xl md:text-[34px] leading-tight text-transparent bg-clip-text bg-gradient-to-r from-slate-100 via-sky-200 to-violet-300 drop-shadow-[0_4px_18px_rgba(59,130,246,0.35)]"
            style={{ textWrap: 'balance' }}
          >
            SOLO UN ROGUELIKE NORMAL
          </h1>

          <div className="mt-2.5 h-[2px] w-full bg-gradient-to-r from-transparent via-sky-400/70 to-transparent" />
        </div>

        <p className="text-xs sm:text-sm text-slate-300 max-w-lg leading-relaxed mb-4">
          Combate táctico procedural con sinergias elementales, economía de Oro y biomas que cambian dinámicamente en cada sala.
        </p>

        {/* Tarjeta compacta del Personaje Personalizable */}
        <div
          data-testid="hero-summary-card"
          className="w-full max-w-md halo-panel p-3 mb-4 flex items-center justify-between gap-3.5 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <HeroPreviewCanvas appearance={appearance} size={74} zoom={1.38} weapon="flick" className="shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-sky-300">
                Unidad Activa
              </div>
              <div className="font-display font-bold text-sm sm:text-base text-slate-100 truncate">
                {summarizeAppearance(appearance)}
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                Casco, dorsal, hombreras y colores
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="open-customizer-button"
            onClick={onOpenCustomizer}
            className="min-h-[44px] px-3.5 py-2 bg-[#1a2236] hover:bg-violet-600/35 border border-violet-400/75 hover:border-sky-300 text-slate-100 font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Personalizar
          </button>
        </div>

        {/* Formulario principal de inicio y semilla */}
        <form onSubmit={handleSubmit} className="w-full max-w-md flex flex-col gap-2.5">
          <button
            type="submit"
            data-testid="play-button"
            className="w-full min-h-[52px] bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-500 hover:via-indigo-500 hover:to-violet-500 active:scale-[0.99] text-slate-50 font-display font-bold text-lg uppercase tracking-[0.14em] transition-all cursor-pointer border border-sky-300/85 shadow-[0_8px_28px_rgba(79,142,247,0.34)]"
          >
            {challenge ? 'Aceptar Reto y Jugar' : 'Iniciar Partida'}
          </button>

          <button
            type="button"
            data-testid="multiplayer-button"
            onClick={onOpenMultiplayer}
            className="w-full min-h-[46px] bg-[#101828] hover:bg-emerald-600/25 active:scale-[0.99] text-slate-50 font-display font-bold text-base uppercase tracking-[0.12em] transition-all cursor-pointer border border-emerald-300/70"
          >
            Multijugador · hasta 6 · LAN / Online
          </button>

          <button
            type="button"
            data-testid="daily-button"
            onClick={onStartDaily}
            className="w-full min-h-[46px] bg-[#101828] hover:bg-amber-500/20 active:scale-[0.99] text-slate-50 font-display font-bold text-base uppercase tracking-[0.12em] transition-all cursor-pointer border border-amber-300/70 flex items-center justify-center gap-2"
          >
            Reto diario
            <span className="text-[11px] font-mono font-bold tracking-wider text-amber-300 normal-case">
              {dailySeedCode}
              {profile.daily[dailyKey()] ? ` · tu mejor: ${profile.daily[dailyKey()].toLocaleString()}` : ' · misma mazmorra para todos hoy'}
            </span>
          </button>

          {profile.runs > 0 && (
            <div data-testid="profile-row" className="grid grid-cols-4 gap-1 text-center text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <div className="bg-[#0b101a] border border-slate-700 py-1.5">
                <div className="text-slate-100 text-sm font-bold tabular-nums">{profile.runs}</div>partidas
              </div>
              <div className="bg-[#0b101a] border border-slate-700 py-1.5">
                <div className="text-slate-100 text-sm font-bold tabular-nums">E{profile.bestStage}·{profile.bestRoom}</div>mejor
              </div>
              <div className="bg-[#0b101a] border border-slate-700 py-1.5">
                <div className="text-slate-100 text-sm font-bold tabular-nums">{profile.kills.toLocaleString()}</div>bajas
              </div>
              <div className="bg-[#0b101a] border border-slate-700 py-1.5">
                <div className="text-slate-100 text-sm font-bold tabular-nums">{formatPlayTime(profile.playSeconds)}</div>jugado
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 bg-[#0e131e] border border-slate-600/80 px-3 py-1.5">
            <label htmlFor="seed-field" className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">
              Semilla
            </label>
            <input
              id="seed-field"
              type="text"
              value={seedInput}
              maxLength={12}
              onChange={(e) => {
                const val = e.target.value.toUpperCase();
                setSeedInput(val);
                onSeedChange(val);
              }}
              className="flex-1 bg-transparent font-mono text-sm font-bold text-sky-200 tracking-widest focus:outline-none min-w-0"
              aria-label="Semilla de mazmorra"
            />
            <button
              type="button"
              onClick={handleReroll}
              className="min-h-[34px] px-3 bg-[#1a2234] hover:bg-[#25314a] border border-slate-500/80 text-[11px] font-mono font-bold uppercase text-slate-200 transition-colors cursor-pointer"
            >
              Cambiar
            </button>
          </div>
        </form>

        {/* Botones de compartir e instalar app + récord */}
        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
          <ShareSeedButton seed={seedInput} label="Compartir con Amigos" />
          <PWAInstallButton />
          {bestScore > 0 && (
            <div className="px-3 py-1.5 bg-[#0e131e] border border-slate-600/80 text-xs font-mono text-violet-300 tabular-nums">
              Récord: <span className="font-bold text-slate-100">{bestScore.toLocaleString()}</span>
            </div>
          )}
        </div>

        {/* Controles compactos */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[11px] font-mono text-slate-400">
          {isTouchDevice ? (
            <>
              <span><strong className="text-slate-200">Izq.</strong> Mover</span>
              <span>·</span>
              <span><strong className="text-slate-200">Der.</strong> Disparar</span>
              <span>·</span>
              <span><strong className="text-violet-300">Espada</strong> 0 Maná</span>
              <span>·</span>
              <span><strong className="text-sky-300">Pulso</strong> Rompebalas</span>
            </>
          ) : (
            <>
              <span><strong className="text-slate-200">WASD</strong> Mover</span>
              <span>·</span>
              <span><strong className="text-slate-200">Clic Izq.</strong> Disparar</span>
              <span>·</span>
              <span><strong className="text-violet-300">Clic Der./E</strong> Espada</span>
              <span>·</span>
              <span><strong className="text-sky-300">C</strong> Pulso</span>
              <span>·</span>
              <span><strong className="text-slate-200">Espacio</strong> Dash</span>
              <span>·</span>
              <span><strong className="text-slate-200">1-2/Q</strong> Armas (máx. 2)</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
