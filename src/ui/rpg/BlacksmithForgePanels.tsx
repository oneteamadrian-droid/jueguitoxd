import React from 'react';
import {
  type DismantlePreview,
  type UpgradePreview,
} from '../../core/rpg/blacksmithCrafting';
import {
  EQUIPMENT_TAG_META,
  type EquipmentInstance,
  type EquipmentRarity,
  type EquipmentStatMods,
} from '../../data/equipment';
import { isRuneId, RUNE_MAP, type RuneDef, type RuneId } from '../../data/runes';

const STAT_ROWS: ReadonlyArray<{ key: keyof Required<EquipmentStatMods>; label: string }> = [
  { key: 'damagePct', label: 'DAÑO' },
  { key: 'fireRatePct', label: 'CADENCIA' },
  { key: 'critChance', label: 'CRÍTICO' },
  { key: 'cdrPct', label: 'CDR [Q]' },
  { key: 'mitigationPct', label: 'MITIG.' },
  { key: 'moveSpeedPct', label: 'VELOC.' },
];

function fmtPct(v: number): string {
  const pct = Math.round(v * 100);
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

export const ForgeUpgradeTabPanel: React.FC<{
  selectedItem: EquipmentInstance;
  preview: UpgradePreview;
  slag: number;
  essence: number;
  onUpgrade: () => void;
}> = ({ preview, slag, essence, onUpgrade }) => (
  <div className="flex flex-col gap-2.5">
    <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#fb923c]">
      <span>COMPARATIVA ANTES → DESPUÉS</span>
      <span>+{preview.currentLevel} {preview.nextLevel !== null ? `→ +${preview.nextLevel}` : '(MÁXIMO)'}</span>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[10px]">
      {STAT_ROWS.map(({ key, label }) => {
        const cur = preview.currentMods[key];
        const nxt = preview.nextMods[key];
        const improved = nxt > cur + 1e-5;
        return (
          <div key={key} className="bg-[#11131b] border border-[#262a35] px-2 py-1.5 flex items-center justify-between tabular-nums">
            <span className="text-[#8d887d]">{label}</span>
            <span>
              <span className="text-[#c7c2b6]">{fmtPct(cur)}</span>
              {improved && <span className="text-[#34d399] font-bold"> → {fmtPct(nxt)}</span>}
            </span>
          </div>
        );
      })}
    </div>
    <div className="bg-[#11131b] border border-[#2b303e] px-3 py-2 text-[10px] flex flex-wrap items-center justify-between gap-2">
      <span className="text-[#c7c2b6]">
        RANURAS DE RUNA: <strong className="text-[#c9973e]">{preview.currentMaxSockets} ◇</strong>
        {preview.nextMaxSockets > preview.currentMaxSockets && (
          <strong className="text-[#34d399]"> → {preview.nextMaxSockets} ◇ (+1 RANURA)</strong>
        )}
      </span>
      {preview.milestoneNote && <span className="text-[#fde047] font-bold">★ {preview.milestoneNote}</span>}
    </div>
    {preview.cost ? (
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="text-[11px] text-[#dad5c7]">
          COSTE:{' '}
          <strong className={slag >= preview.cost.slag_shard ? 'text-[#fb923c]' : 'text-[#f43f5e]'}>
            {preview.cost.slag_shard} Escoria
          </strong>
          {preview.cost.rune_essence > 0 && (
            <>
              {' + '}
              <strong className={essence >= preview.cost.rune_essence ? 'text-[#c084fc]' : 'text-[#f43f5e]'}>
                {preview.cost.rune_essence} Esencia
              </strong>
            </>
          )}
        </div>
        <button
          type="button"
          data-testid="forge-upgrade-button"
          disabled={slag < preview.cost.slag_shard || essence < preview.cost.rune_essence}
          onClick={onUpgrade}
          className={`y2k-cut-sm min-h-[44px] px-4 font-bold uppercase tracking-wider border ${
            slag >= preview.cost.slag_shard && essence >= preview.cost.rune_essence
              ? 'border-[#fb923c] bg-[#2a190d] hover:bg-[#fb923c] hover:text-[#060609] text-[#fb923c] cursor-pointer'
              : 'border-[#32353f] bg-[#101218] text-[#5e5c56] cursor-not-allowed'
          }`}
        >
          ⚒ MEJORAR A +{preview.nextLevel}
        </button>
      </div>
    ) : (
      <div className="text-[11px] font-bold text-[#34d399] border border-[#2ea893]/50 bg-[#0d1917] px-3 py-2">
        ✓ NIVEL MÁXIMO ALCANZADO (+5) · HITOS ACTIVOS
      </div>
    )}
  </div>
);

export const ForgeRunesTabPanel: React.FC<{
  selectedItem: EquipmentInstance;
  selectedSocketIdx: number;
  onSelectSocket: (idx: number) => void;
  ownedRunes: readonly RuneDef[];
  runeInv: Record<string, number>;
  totalRunesInBag: number;
  slag: number;
  unsocketCost: number;
  onSocket: (runeId: RuneId, idx?: number) => void;
  onUnsocket: (idx: number) => void;
}> = ({
  selectedItem,
  selectedSocketIdx,
  onSelectSocket,
  ownedRunes,
  runeInv,
  totalRunesInBag,
  slag,
  unsocketCost,
  onSocket,
  onUnsocket,
}) => (
  <div className="flex flex-col gap-2.5">
    <div className="text-[11px] font-bold uppercase text-[#38bdf8]">
      RANURAS DE LA PIEZA ({selectedItem.maxSockets})
    </div>
    {selectedItem.maxSockets <= 0 ? (
      <div className="border border-dashed border-[#343843] bg-[#0e1015] p-3 text-[11px] text-[#9b968a]">
        Esta pieza común tiene 0 ranuras. Mejórala a <strong>+3</strong> para desbloquear su primera ranura de runa.
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {Array.from({ length: selectedItem.maxSockets }, (_, idx) => {
          const sock = selectedItem.sockets[idx];
          const rune = isRuneId(sock) ? RUNE_MAP[sock] : null;
          return (
            <div
              key={idx}
              onClick={() => onSelectSocket(idx)}
              className={`y2k-cut-sm p-2.5 border cursor-pointer flex flex-col gap-1.5 ${
                selectedSocketIdx === idx ? 'border-[#e5dfd2] bg-[#171b27]' : 'border-[#2f3442] bg-[#0e1016]'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="text-[#c9973e]">RANURA {idx + 1}</span>
                <span>{rune ? '◆' : '◇'}</span>
              </div>
              {rune ? (
                <>
                  <div className="text-[11px] font-bold" style={{ color: rune.accentColor }}>
                    {rune.glyph} {rune.name}
                  </div>
                  <div className="text-[9px] text-[#b5b0a4] leading-snug">{rune.ruleSummary}</div>
                  <button
                    type="button"
                    data-testid={`forge-unsocket-${idx}`}
                    disabled={slag < unsocketCost}
                    onClick={(e) => { e.stopPropagation(); onUnsocket(idx); }}
                    className={`mt-auto min-h-[44px] px-2 border text-[10px] font-bold uppercase ${
                      slag >= unsocketCost
                        ? 'border-[#f43f5e]/70 bg-[#210c13] text-[#fda4af] hover:bg-[#f43f5e] hover:text-[#060609] cursor-pointer'
                        : 'border-[#32353f] bg-[#101218] text-[#5e5c56] cursor-not-allowed'
                    }`}
                  >
                    Desengarzar ({unsocketCost} Esc.)
                  </button>
                </>
              ) : (
                <div className="text-[10px] text-[#7a766d]">Vacía · Elige una runa abajo</div>
              )}
            </div>
          );
        })}
      </div>
    )}
    <div className="text-[11px] font-bold uppercase text-[#c084fc] mt-1">
      BOLSA DE RUNAS ({totalRunesInBag})
    </div>
    {ownedRunes.length === 0 ? (
      <div className="border border-dashed border-[#343843] bg-[#0e1015] p-3 text-[11px] text-[#9b968a]">
        Aún no tienes runas sueltas. Derrota Élites, Jefes o abre Salas Secretas para obtener runas deterministas.
      </div>
    ) : (
      <div className="flex flex-col gap-1.5 max-h-[26dvh] overflow-y-auto pr-1">
        {ownedRunes.map((rune) => {
          const count = runeInv[rune.id] ?? 0;
          const duplicate = selectedItem.sockets.includes(rune.id);
          const wrongSlot = rune.allowedSlots !== 'any' && !rune.allowedSlots.includes(selectedItem.slot);
          const noSpace =
            selectedItem.maxSockets <= 0 ||
            (selectedItem.sockets[selectedSocketIdx] !== null &&
              !selectedItem.sockets.some((s, i) => i < selectedItem.maxSockets && s === null));
          const disabled = duplicate || wrongSlot || noSpace;
          return (
            <div key={rune.id} className="y2k-cut-sm border border-[#2e323d] bg-[#0f1118] px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span style={{ color: rune.accentColor }}>{rune.glyph} {rune.name}</span>
                  <span className="px-1 border border-[#323642] text-[9px] text-[#c7c2b6]">×{count}</span>
                  <span className="px-1 border text-[9px] uppercase" style={{ borderColor: `${EQUIPMENT_TAG_META[rune.tag].color}66`, color: EQUIPMENT_TAG_META[rune.tag].color }}>
                    #{EQUIPMENT_TAG_META[rune.tag].label}
                  </span>
                </div>
                <div className="text-[10px] text-[#b5b0a4] leading-snug mt-0.5">{rune.ruleSummary}</div>
              </div>
              <button
                type="button"
                data-testid={`forge-socket-${rune.id}`}
                disabled={disabled}
                onClick={() => onSocket(rune.id, selectedItem.sockets[selectedSocketIdx] === null ? selectedSocketIdx : undefined)}
                className={`min-h-[44px] px-3 border text-[10px] font-bold uppercase shrink-0 ${
                  disabled
                    ? 'border-[#32353f] bg-[#101218] text-[#5e5c56] cursor-not-allowed'
                    : 'border-[#2ea893] bg-[#0d1917] hover:bg-[#2ea893] hover:text-[#060609] text-[#34d399] cursor-pointer'
                }`}
              >
                {duplicate ? 'Duplicada' : wrongSlot ? 'Otra ranura' : 'Engarzar'}
              </button>
            </div>
          );
        })}
      </div>
    )}
  </div>
);

export const ForgeDismantleTabPanel: React.FC<{
  preview: DismantlePreview;
  selectedEquipped: boolean;
  selectedLocked: boolean;
  batchCounts: { common: number; uncommon: number; rare: number };
  onDismantleSingle: () => void;
  onDismantleBatch: (rar: EquipmentRarity) => void;
}> = ({ preview, selectedEquipped, selectedLocked, batchCounts, onDismantleSingle, onDismantleBatch }) => (
  <div className="flex flex-col gap-3">
    <div className="y2k-cut-sm border border-[#343846] bg-[#10121a] p-3 flex flex-col gap-2">
      <div className="text-[11px] font-bold uppercase text-[#fb923c]">
        DESMONTAJE INDIVIDUAL (RECUPERA RUNAS INTACTAS)
      </div>
      <div className="text-[11px] text-[#dad5c7]">
        RETORNO: <strong className="text-[#fb923c]">+{preview.slag_shard} Escoria</strong>
        {preview.rune_essence > 0 && <strong className="text-[#c084fc]"> · +{preview.rune_essence} Esencia</strong>}
        {preview.recoveredRunes.length > 0 && (
          <strong className="text-[#38bdf8]"> · Recupera {preview.recoveredRunes.length} runa(s)</strong>
        )}
      </div>
      <button
        type="button"
        data-testid="forge-dismantle-single"
        disabled={selectedEquipped || selectedLocked}
        onClick={onDismantleSingle}
        className={`y2k-cut-sm min-h-[44px] px-4 border font-bold uppercase tracking-wider ${
          selectedEquipped || selectedLocked
            ? 'border-[#32353f] bg-[#101218] text-[#6d6a63] cursor-not-allowed'
            : 'border-[#f43f5e] bg-[#240d14] hover:bg-[#f43f5e] hover:text-[#060609] text-[#fda4af] cursor-pointer'
        }`}
      >
        {selectedEquipped ? 'EQUIPADA (DESEQUIPA PRIMERO)' : selectedLocked ? 'BLOQUEADA (DESBLOQUEA PRIMERO)' : '⚒ DESMONTAR PIEZA SELECCIONADA'}
      </button>
    </div>
    <div className="y2k-cut-sm border border-[#343846] bg-[#0e1017] p-3 flex flex-col gap-2">
      <div className="text-[11px] font-bold uppercase text-[#c9973e]">
        DESMONTAJE EN LOTE POR RAREZA (PROTEGE EQUIPADO Y BLOQUEADO)
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {([['common', 'Comunes', batchCounts.common], ['uncommon', '≤ Inusuales', batchCounts.uncommon], ['rare', '≤ Raras', batchCounts.rare]] as const).map(
          ([rar, label, count]) => (
            <button
              key={rar}
              type="button"
              data-testid={`forge-batch-dismantle-${rar}`}
              disabled={count <= 0}
              onClick={() => onDismantleBatch(rar)}
              className={`y2k-cut-sm min-h-[44px] px-3 border text-[10px] font-bold uppercase ${
                count > 0
                  ? 'border-[#c9973e] bg-[#1e180c] hover:bg-[#c9973e] hover:text-[#060609] text-[#fde047] cursor-pointer'
                  : 'border-[#2c303a] bg-[#0c0d12] text-[#5e5c56] cursor-not-allowed'
              }`}
            >
              {label} ({count})
            </button>
          ),
        )}
      </div>
      <div className="text-[9px] text-[#8d887d]">
        Tus piezas equipadas y bloqueadas nunca se destruyen al desmontar en lote.
      </div>
    </div>
  </div>
);
