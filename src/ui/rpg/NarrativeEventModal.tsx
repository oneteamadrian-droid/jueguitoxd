import React from 'react';
import type { HudSnapshot, UpgradeOption } from '../../core/types';
import { RPG_ATTRIBUTE_META, RPG_FACTION_META, type RpgFactionId } from '../../data/rpgCore';

interface NarrativeEventModalProps {
  hud: HudSnapshot;
  choices: UpgradeOption[];
  onSelect: (choiceId: string) => void;
  onDismiss: () => void;
}

/**
 * Grimdark Y2K Narrative Event Modal (`?` rooms):
 * - Concise 2-3 line grimdark lore prompt
 * - Explicit RPG Attribute Checks ([FUE/DES/INT/VIG/SUE current/min])
 * - Real 3-Faction Reputation consequence chips
 * - Unaffordable / unmet-check choices are clearly explained and safely disabled without freezing co-op.
 */
export const NarrativeEventModal: React.FC<NarrativeEventModalProps> = ({
  hud,
  choices,
  onSelect,
  onDismiss,
}) => {
  const ev = hud.activeNarrativeEvent;
  const accent = ev?.accentColor ?? '#c9973e';

  return (
    <div
      data-testid="narrative-event-modal"
      className="fixed inset-0 z-30 flex flex-col items-center justify-start bg-[#060609]/84 backdrop-blur-[2px] select-none modal-backdrop-scroll"
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
      <div
        className="y2k-frame y2k-frame-reticle w-full max-w-4xl bg-[#0b0c10]/98 border-2 p-4 sm:p-5 flex flex-col gap-4 my-auto shrink-0 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll"
        style={{ borderColor: accent }}
      >
        {/* Cabecera del Evento */}
        <div className="flex items-start justify-between gap-3 border-b border-[#2c303a] pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 shrink-0 flex items-center justify-center border bg-[#07080b] text-xl font-bold"
              style={{ borderColor: accent, color: accent }}
            >
              {ev?.glyph ?? '?'}
            </div>
            <div className="min-w-0">
              <div className="y2k-label text-[10px] font-bold tracking-[0.18em]" style={{ color: accent }}>
                {ev?.eyebrow ?? 'EVENTO // ENCUENTRO'}
              </div>
              <h2 className="font-display font-extrabold text-lg sm:text-xl uppercase tracking-[0.1em] text-[#e5dfd2] truncate">
                {ev?.title ?? 'Encuentro Oculto'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
            <span className="px-2 py-1 bg-[#14161e] border border-[#3a3e47] text-[#c9973e] font-bold">
              {hud.gold} AU
            </span>
            <span className="px-2 py-1 bg-[#14161e] border border-[#3a3e47] text-[#e5dfd2] font-bold">
              {hud.hp}/{hud.maxHp} HP
            </span>
          </div>
        </div>

        {/* Prosa Grimdark (2-3 líneas) */}
        <p className="font-mono text-xs sm:text-sm text-[#d6d1c4] leading-relaxed bg-[#101218] border-l-2 px-3.5 py-2.5" style={{ borderLeftColor: accent }}>
          {ev?.prompt ?? 'Un altar olvidado espera una decisión antes de continuar la expedición.'}
        </p>

        {/* Opciones */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {choices.map((opt) => {
            const check = opt.attributeCheck;
            const cantAffordGold = Boolean(opt.goldCost && hud.gold < opt.goldCost);
            const lowHp = Boolean(opt.minHp && hud.hp < opt.minHp);
            const blocked = Boolean(opt.disabledReason || (check && !check.passed) || cantAffordGold || lowHp);
            const cardAccent = opt.accentColor ?? accent;
            const factionEntries = opt.factionDeltas
              ? (Object.entries(opt.factionDeltas) as Array<[RpgFactionId, number]>).filter(([, d]) => d !== 0)
              : [];

            return (
              <button
                key={opt.id}
                type="button"
                disabled={blocked}
                data-testid={`event-choice-${opt.id}`}
                onClick={() => onSelect(opt.id)}
                className={`y2k-cut-sm text-left p-3.5 border flex flex-col justify-between gap-2.5 transition-all ${
                  blocked
                    ? 'bg-[#0c0d11]/70 border-[#2b2e37] opacity-60 cursor-not-allowed'
                    : 'bg-[#11131b] hover:bg-[#191d28] border-[#424754] hover:border-[#e5dfd2] cursor-pointer'
                }`}
                style={!blocked ? { borderTopColor: cardAccent, borderTopWidth: 3 } : undefined}
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-display font-bold text-sm uppercase tracking-wide text-[#e5dfd2] leading-snug">
                      <span className="mr-1.5" style={{ color: cardAccent }}>
                        {opt.glyph ?? '◈'}
                      </span>
                      {opt.title}
                    </span>
                  </div>

                  {/* Prueba de atributo */}
                  {check && (
                    <div
                      className={`inline-flex items-center gap-1.5 self-start px-2 py-0.5 border font-mono text-[10px] font-bold uppercase ${
                        check.passed
                          ? 'bg-[#0e2620] border-[#2ea893] text-[#34d399]'
                          : 'bg-[#251014] border-[#d92638] text-[#fb7185]'
                      }`}
                    >
                      <span>
                        [{RPG_ATTRIBUTE_META[check.attr].shortCode} {check.current}/{check.min}]
                      </span>
                      <span>{check.passed ? 'PRUEBA SUPERADA' : 'ATRIBUTO INSUFICIENTE'}</span>
                    </div>
                  )}

                  {/* Coste de oro / HP si aplica */}
                  {(opt.goldCost || opt.minHp) && (
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px] font-bold">
                      {opt.goldCost ? (
                        <span className={cantAffordGold ? 'text-[#fb7185]' : 'text-[#c9973e]'}>
                          COSTE: {opt.goldCost} AU
                        </span>
                      ) : null}
                      {opt.minHp ? (
                        <span className={lowHp ? 'text-[#fb7185]' : 'text-[#a39e93]'}>
                          MÍN. {opt.minHp} HP
                        </span>
                      ) : null}
                    </div>
                  )}

                  <p className="font-mono text-[11px] text-[#b5b0a4] leading-snug">{opt.summary}</p>
                </div>

                <div className="flex flex-col gap-1.5 pt-2 border-t border-[#262a34] font-mono text-[10px]">
                  {opt.buffText && <div className="text-[#34d399] font-bold">+ {opt.buffText}</div>}
                  {opt.nerfText && <div className="text-[#fb7185]">- {opt.nerfText}</div>}

                  {/* Consecuencias de Facción */}
                  {factionEntries.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-0.5">
                      {factionEntries.map(([fId, delta]) => {
                        const fm = RPG_FACTION_META[fId];
                        return (
                          <span
                            key={fId}
                            className={`px-1.5 py-0.5 border text-[9px] font-bold ${
                              delta > 0
                                ? 'bg-[#121e1b] border-[#2ea893]/70 text-[#34d399]'
                                : 'bg-[#211115] border-[#d92638]/70 text-[#fb7185]'
                            }`}
                          >
                            {fm.glyph} {delta > 0 ? `+${delta}` : delta} {fm.shortName}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {blocked && opt.disabledReason && (
                    <div className="mt-1 px-2 py-0.5 bg-[#1e1014] border border-[#d92638]/80 text-[#fb7185] font-bold uppercase text-center">
                      BLOQUEADO · {opt.disabledReason}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Pie: salir sin actuar si todas las opciones son indeseables */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#262a34] font-mono text-[11px]">
          <span className="text-[#8d887d]">
            Atributos actuales: FUE {hud.rpg?.attributes.strength ?? 0} · DES {hud.rpg?.attributes.dexterity ?? 0} · INT{' '}
            {hud.rpg?.attributes.intellect ?? 0} · VIG {hud.rpg?.attributes.vigor ?? 0} · SUE {hud.rpg?.attributes.luck ?? 0}
          </span>
          <button
            type="button"
            onClick={onDismiss}
            className="y2k-cut-sm px-3 py-1.5 bg-[#161922] hover:bg-[#222634] border border-[#4a4e59] text-[#dad5c7] font-bold uppercase tracking-wider cursor-pointer"
          >
            Retirarse sin actuar
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
