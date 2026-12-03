import React from 'react';
import type { HudSnapshot } from '../core/types';
import { SHAKE_SCALE_OPTIONS, type ShakeScale } from '../data/feel';
import { ShareSeedButton } from './ShareSeedButton';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
  onOpenCustomizer: () => void;
  onSetShakeScale: (scale: ShakeScale) => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnToTitle,
  onOpenCustomizer,
  onSetShakeScale,
}) => {
  const isGameOver = hud.phase === 'gameover';

  return (
    <div
      data-testid={isGameOver ? 'gameover-modal' : 'pause-modal'}
      className="fixed inset-0 z-30 flex items-center justify-center p-4 select-none overflow-y-auto"
      style={{ backgroundColor: 'rgba(7, 10, 17, 0.88)' }}
    >
      <div className="w-full max-w-md bg-[#0e131f] border border-blue-400/60 p-5 sm:p-6 shadow-2xl my-auto">
        <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-violet-300 mb-1">
          {isGameOver ? 'Fin de la Incursión' : `Pausa · ${hud.biomeName}`}
        </div>

        <h2 className="font-display font-bold text-3xl uppercase text-slate-100 mb-1">
          {isGameOver ? 'Has Caído' : 'Pausa Táctica'}
        </h2>

        {isGameOver && hud.defeatReason && (
          <p className="text-sm text-fuchsia-300 mb-3">{hud.defeatReason}</p>
        )}

        <div className="grid grid-cols-2 gap-2 my-4">
          <div className="bg-[#090d16] border border-slate-700 p-2.5">
            <div className="text-[10px] font-mono uppercase text-slate-400">Puntos</div>
            <div className="font-mono font-bold text-base text-slate-100 tabular-nums">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#090d16] border border-slate-700 p-2.5">
            <div className="text-[10px] font-mono uppercase text-slate-400">Récord</div>
            <div className="font-mono font-bold text-base text-sky-300 tabular-nums">
              {hud.bestScore.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#090d16] border border-slate-700 p-2.5">
            <div className="text-[10px] font-mono uppercase text-slate-400">Progreso</div>
            <div className="font-mono font-bold text-sm text-violet-300 tabular-nums">
              E{hud.floorNumber} · Sala {hud.roomInStage || 1}
            </div>
          </div>
          <div className="bg-[#090d16] border border-slate-700 p-2.5">
            <div className="text-[10px] font-mono uppercase text-slate-400">Oro / Mald.</div>
            <div className="font-mono font-bold text-sm tabular-nums">
              <span className="text-sky-300">{hud.gold}</span>
              <span className="text-slate-500"> / </span>
              <span className={hud.curses > 0 ? 'text-fuchsia-400' : 'text-slate-400'}>{hud.curses}</span>
            </div>
          </div>
        </div>

        {hud.appliedUpgrades.length > 0 && (
          <div className="mb-4">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Reliquias y Pactos
            </div>
            <div className="text-xs font-mono text-sky-200 bg-[#090d16] border border-slate-700 p-2 leading-relaxed">
              {hud.appliedUpgrades.join(' · ')}
            </div>
          </div>
        )}

        {!isGameOver && (
          <div className="mb-4 bg-[#090d16] border border-slate-700 p-2.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Sacudida de Pantalla
              </span>
              <span className="text-[10px] font-mono font-bold text-sky-300">
                {SHAKE_SCALE_OPTIONS.find((opt) => opt.value === hud.shakeScale)?.label ?? '100%'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Sacudida de Pantalla">
              {SHAKE_SCALE_OPTIONS.map((opt) => {
                const active = hud.shakeScale === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    data-testid={`shake-scale-${opt.label.toLowerCase()}`}
                    aria-pressed={active}
                    onClick={() => onSetShakeScale(opt.value)}
                    className={`min-h-[36px] font-mono text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/25 border-sky-300 text-sky-100'
                        : 'bg-[#121927] hover:bg-[#1a2438] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {!isGameOver && (
            <button
              type="button"
              onClick={onResume}
              className="w-full min-h-[46px] bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 border border-sky-300/80 text-white font-display font-bold uppercase tracking-wider text-base transition-colors cursor-pointer"
            >
              Reanudar Partida
            </button>
          )}

          {!isGameOver && (
            <button
              type="button"
              onClick={onOpenCustomizer}
              className="w-full min-h-[44px] bg-[#161e30] hover:bg-violet-600/30 border border-violet-400/70 text-slate-100 font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              Personalizar Personaje
            </button>
          )}

          <button
            type="button"
            onClick={onRestart}
            className={`w-full min-h-[46px] font-display font-bold uppercase tracking-wider text-base transition-colors cursor-pointer ${
              isGameOver
                ? 'bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 border border-sky-300/80 text-white'
                : 'bg-[#141b2a] hover:bg-[#1e283e] text-slate-100 border border-slate-600'
            }`}
          >
            {isGameOver ? 'Intentar de Nuevo' : 'Reiniciar Partida'}
          </button>

          <ShareSeedButton
            seed={hud.seed}
            score={isGameOver ? hud.score : undefined}
            room={isGameOver ? hud.roomNumber : undefined}
            label={isGameOver ? 'Retar a un Amigo' : 'Compartir Semilla'}
            fullWidth
          />

          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full min-h-[42px] bg-transparent hover:bg-[#172034] text-slate-400 hover:text-slate-100 font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
          >
            Volver al Menú Principal
          </button>
        </div>
      </div>
    </div>
  );
};
