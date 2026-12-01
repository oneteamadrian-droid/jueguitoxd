import React from 'react';
import { WEAPON_META_MAP } from '../core/config';
import type { UpgradeModalMode, UpgradeOption, WeaponId } from '../core/types';

interface UpgradeModalProps {
  mode: UpgradeModalMode;
  stageNumber: number;
  bossWeaponOffer: WeaponId | null;
  pendingWeaponOffer: WeaponId | null;
  unlockedWeapons: WeaponId[];
  weaponLevels: Record<WeaponId, number>;
  npcUsesLeft: number;
  choices: UpgradeOption[];
  gold: number;
  rerollCost: number;
  onSelect: (upgradeId: string) => void;
  onReroll: () => void;
  onSkipCursedPact: () => void;
  onReplaceWeaponSlot: (slotIndex: 0 | 1) => void;
  onDeclineWeaponOffer: () => void;
}

const TAG_ACCENT: Record<UpgradeOption['tag'], string> = {
  Sinergia: 'text-sky-300',
  Elemental: 'text-blue-300',
  Espada: 'text-indigo-300',
  Balística: 'text-slate-200',
  Sangre: 'text-fuchsia-300',
  'Pacto Oscuro': 'text-violet-300',
  Forja: 'text-violet-300',
  Curación: 'text-sky-300',
};

/**
 * Modal táctico estilo Halo CE (Escala de grises + Azules y Morados) para:
 * Reliquias Generales, Jefe, Altar de Sacrificio, Herrero, Curandero e Intercambio de 2 Armas.
 */
export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  mode,
  stageNumber,
  bossWeaponOffer,
  pendingWeaponOffer,
  unlockedWeapons,
  weaponLevels,
  npcUsesLeft,
  choices,
  gold,
  rerollCost,
  onSelect,
  onReroll,
  onSkipCursedPact,
  onReplaceWeaponSlot,
  onDeclineWeaponOffer,
}) => {
  if (mode === 'weapon_swap' && pendingWeaponOffer) {
    const incomingMeta = WEAPON_META_MAP[pendingWeaponOffer];
    const slot0Id = unlockedWeapons[0];
    const slot1Id = unlockedWeapons[1];
    const slot0Meta = slot0Id ? WEAPON_META_MAP[slot0Id] : null;
    const slot1Meta = slot1Id ? WEAPON_META_MAP[slot1Id] : null;

    return (
      <div
        data-testid="weapon-swap-modal"
        className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 select-none overflow-y-auto"
        style={{ backgroundColor: 'rgba(7, 10, 17, 0.92)' }}
      >
        <div className="w-full max-w-2xl flex flex-col items-center my-auto bg-[#0e131f] border border-blue-400/75 p-5 sm:p-6 shadow-2xl">
          <div className="text-xs font-mono font-bold uppercase tracking-[0.22em] text-sky-300 mb-1">
            Límite de 2 Armas Alcanzado
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase text-slate-100 tracking-tight text-center mb-2">
            Elige Qué Arma Conservar
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 text-center max-w-lg mb-4">
            Solo puedes llevar 2 armas a la vez. Reemplaza una ranura para equipar la nueva arma o descártala por +20 Oro.
          </p>

          <div className="w-full bg-[#151d2e] border border-violet-400/70 p-4 mb-4 flex items-center justify-between gap-3">
            <div className="text-left">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-violet-300">
                Arma Encontrada
              </div>
              <div className="font-display font-bold text-lg sm:text-xl text-slate-50">
                {incomingMeta.label}
              </div>
              <div className="text-xs font-mono text-slate-300 mt-0.5">{incomingMeta.tagline}</div>
            </div>
            <div className="text-right shrink-0 font-mono">
              <div className="text-xs font-bold text-sky-300 tabular-nums">{incomingMeta.manaCost} Maná</div>
              <div className="text-[10px] text-slate-400 uppercase">Coste tiro</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full mb-4">
            {[
              { idx: 0 as const, meta: slot0Meta, id: slot0Id },
              { idx: 1 as const, meta: slot1Meta, id: slot1Id },
            ].map(({ idx, meta, id }) => {
              if (!meta || !id) return null;
              const lvl = weaponLevels[id] ?? 0;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`replace-slot-${idx + 1}`}
                  onClick={() => onReplaceWeaponSlot(idx)}
                  className="group flex flex-col justify-between text-left p-4 bg-[#121826] hover:bg-[#1a243a] border border-slate-600 hover:border-sky-400 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono uppercase mb-1.5">
                      <span className="text-violet-300 font-bold">Reemplazar Ranura {idx + 1}</span>
                      <span className="text-slate-400 group-hover:text-sky-300 font-bold">[{idx + 1}]</span>
                    </div>
                    <div className="font-display font-bold text-base text-slate-100">
                      {meta.label}{' '}
                      {lvl > 0 && <span className="font-mono text-xs text-violet-300">Forja +{lvl}</span>}
                    </div>
                    <div className="text-xs font-mono text-slate-400 mt-1">{meta.tagline}</div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-700 text-[11px] font-mono font-bold uppercase text-sky-300 flex items-center justify-between">
                    <span>Equipar {incomingMeta.shortLabel} aquí</span>
                    <span>→</span>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="decline-weapon-button"
            onClick={onDeclineWeaponOffer}
            className="w-full min-h-[44px] px-5 py-2 bg-[#161e2e] hover:bg-[#212d45] border border-slate-600 text-slate-200 font-mono font-bold uppercase text-xs tracking-wider transition-colors cursor-pointer"
          >
            Conservar mis 2 Armas Actuales (+20 Oro por chatarra) [Esc]
          </button>
        </div>
      </div>
    );
  }

  const isBoss = mode === 'boss_reward';
  const isPact = mode === 'cursed_pact';
  const isBlacksmith = mode === 'blacksmith';
  const isHealer = mode === 'healer';
  const isNpcMode = isBlacksmith || isHealer;
  const offeredWeaponMeta = bossWeaponOffer ? WEAPON_META_MAP[bossWeaponOffer] : null;
  const canReroll = !isNpcMode && gold >= rerollCost;

  const eyebrow = isBoss
    ? `Jefe de Etapa ${stageNumber} Eliminado`
    : isPact
      ? 'Santuario Bonus · Altar de Sacrificio'
      : isBlacksmith
        ? 'Herrero de Campo · Forja de Armas'
        : isHealer
          ? 'Curandero Errante · Alquimia y Purificación'
          : `Etapa ${stageNumber} Superada · Reliquias Generales`;

  const heading = isBoss
    ? 'Elige tu Reliquia de Victoria'
    : isPact
      ? 'Sella un Pacto de Sangre'
      : isBlacksmith
        ? 'Mejora tus Armas Equipadas'
        : isHealer
          ? 'Servicios de Curación'
          : 'Altera tus Mecánicas de Combate';

  const subtitle = isBoss
    ? 'Todas las reliquias funcionan con cualquier arma que lleves. Además recibes una oferta de arma del arsenal del jefe.'
    : isPact
      ? 'Cada pacto otorga poder inmediato aplicable a cualquier arma a cambio de Vida Máxima o Maldición.'
      : isBlacksmith
        ? 'Solo el Herrero ofrece mejoras específicas para las armas que llevas en tus 2 ranuras actuales.'
        : isHealer
          ? 'Paga con Oro para restaurar salud, ampliar tu vida máxima o purificar maldiciones activas.'
          : 'Todas las reliquias son generales y funcionan sin importar qué 2 armas decidas equipar.';

  const eyebrowColor = isPact || isBlacksmith ? 'text-violet-300' : 'text-sky-300';

  return (
    <div
      data-testid="upgrade-modal"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 select-none overflow-y-auto"
      style={{ backgroundColor: 'rgba(7, 10, 17, 0.92)' }}
    >
      <div className="w-full max-w-4xl flex flex-col items-center my-auto">
        <div className={`text-xs font-mono font-bold uppercase tracking-[0.24em] mb-1 ${eyebrowColor}`}>
          {eyebrow}
        </div>

        <h2 className="font-display font-bold text-2xl sm:text-4xl uppercase text-slate-100 tracking-tight text-center mb-1.5">
          {heading}
        </h2>

        <p className="text-xs sm:text-sm text-slate-400 text-center max-w-xl mb-4">{subtitle}</p>

        {/* Barra de Economía + Reroll (o Usos del NPC) */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-4 bg-[#0f1523] border border-slate-600/80 px-3.5 py-2">
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="text-slate-400 uppercase">Tu Oro:</span>
            <span data-testid="modal-gold" className="text-sky-300 font-bold text-sm tabular-nums">
              {gold}
            </span>
          </div>

          {isNpcMode ? (
            <div className="text-xs font-mono font-bold uppercase text-slate-300 tabular-nums">
              Usos restantes:{' '}
              <span className={isBlacksmith ? 'text-violet-300' : 'text-sky-300'}>{npcUsesLeft}</span>
            </div>
          ) : (
            <button
              type="button"
              data-testid="reroll-button"
              disabled={!canReroll}
              onClick={onReroll}
              className={`min-h-[38px] px-4 py-1.5 border font-mono text-xs font-bold uppercase tracking-wider transition-colors ${
                canReroll
                  ? 'bg-[#1a2236] hover:bg-blue-600 hover:text-white border-sky-400 text-sky-200 cursor-pointer'
                  : 'bg-[#111726] border-slate-700 text-slate-500 cursor-not-allowed'
              }`}
            >
              Re-lanzar ({rerollCost} Oro) [R]
            </button>
          )}
        </div>

        {/* Banner de Arma del Jefe */}
        {isBoss && (
          <div
            data-testid="boss-weapon-reward"
            className="w-full mb-4 bg-[#14192a] border border-violet-400/75 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2"
          >
            <div className="flex items-center gap-3">
              <span className="px-2 py-1 bg-violet-600 text-white font-mono font-bold text-[11px] uppercase tracking-wider shrink-0">
                Arsenal Jefe
              </span>
              <div className="text-left">
                <div className="font-display font-bold text-sm sm:text-base text-slate-100">
                  {offeredWeaponMeta
                    ? `Oferta de Arma: ${offeredWeaponMeta.label}`
                    : 'Maestría Total (+15% daño en todo tu arsenal)'}
                </div>
                {offeredWeaponMeta && (
                  <div className="text-xs font-mono text-slate-300">{offeredWeaponMeta.tagline}</div>
                )}
              </div>
            </div>
            <span className="text-[11px] font-mono text-sky-300 font-bold shrink-0 uppercase">
              {unlockedWeapons.length >= 2 && offeredWeaponMeta ? 'Podrás elegir ranura' : 'Incluida al elegir'}
            </span>
          </div>
        )}

        {/* Tarjetas angulares estilo Halo CE */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full">
          {choices.map((opt, idx) => {
            const cost = opt.goldCost ?? 0;
            const unaffordable = cost > 0 && gold < cost;
            const targetMeta = opt.targetWeapon ? WEAPON_META_MAP[opt.targetWeapon] : null;

            return (
              <button
                key={opt.id}
                type="button"
                disabled={unaffordable}
                onClick={() => onSelect(opt.id)}
                className={`group flex flex-col justify-between text-left p-4 sm:p-5 transition-all border ${
                  unaffordable
                    ? 'bg-[#0e131e] border-slate-800 opacity-55 cursor-not-allowed'
                    : opt.isCursed || isBlacksmith
                      ? 'bg-[#121626] hover:bg-[#1b1f38] border-violet-500/65 hover:border-violet-300 cursor-pointer'
                      : 'bg-[#101624] hover:bg-[#182238] border-slate-600/80 hover:border-sky-400 cursor-pointer'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5 font-mono text-[11px] uppercase tracking-wider">
                    <span className={`font-bold ${TAG_ACCENT[opt.tag]}`}>
                      {opt.tag}
                      {targetMeta ? ` · ${targetMeta.shortLabel}` : ''}
                      {opt.curseCost ? ` · +${opt.curseCost} MALD.` : ''}
                    </span>
                    <span className="font-bold text-slate-400 group-hover:text-sky-300">
                      [{idx + 1}]
                    </span>
                  </div>

                  <h3 className="font-display font-bold text-lg text-slate-100 mb-2 group-hover:text-sky-200">
                    {opt.title}
                  </h3>

                  {opt.isCursed ? (
                    <div className="space-y-2 text-xs leading-relaxed">
                      <div className="bg-blue-950/60 border border-sky-400/50 px-2.5 py-2 text-sky-100">
                        <span className="font-mono font-bold text-sky-300">+ Ventaja: </span>
                        {opt.buffText}
                      </div>
                      <div className="bg-violet-950/65 border border-fuchsia-400/50 px-2.5 py-2 text-fuchsia-100">
                        <span className="font-mono font-bold text-fuchsia-300">- Sacrificio: </span>
                        {opt.nerfText}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{opt.summary}</p>
                      {opt.reactionHint && (
                        <div className="bg-[#0b101b] border border-blue-400/40 px-2.5 py-1.5 text-[11px] font-mono text-sky-200 leading-snug">
                          {opt.reactionHint}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-2.5 border-t border-slate-700/80 flex items-center justify-between text-xs font-mono font-bold uppercase">
                  {cost > 0 ? (
                    <span className={unaffordable ? 'text-fuchsia-400' : 'text-sky-300'}>
                      {unaffordable ? `Faltan ${cost - gold} Oro` : `Pagar ${cost} Oro`}
                    </span>
                  ) : (
                    <span className="text-sky-300">
                      {opt.isCursed ? 'Sellar Pacto' : 'Equipar Reliquia'}
                    </span>
                  )}
                  <span className="text-violet-300 transition-transform group-hover:translate-x-1">→</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Botón de salida para Pactos, Herrero y Curandero */}
        {(isPact || isNpcMode) && (
          <button
            type="button"
            data-testid="skip-pact-button"
            onClick={onSkipCursedPact}
            className="mt-4 min-h-[44px] px-6 py-2 bg-[#141b2a] hover:bg-[#1f2940] border border-slate-500/80 text-slate-200 font-mono font-bold uppercase text-xs tracking-wider transition-colors cursor-pointer"
          >
            {isPact ? 'Rechazar Pacto y Volver al Santuario [Esc]' : 'Salir y Volver a la Sala [Esc]'}
          </button>
        )}
      </div>
    </div>
  );
};
