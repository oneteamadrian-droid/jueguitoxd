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
  { key: 'damagePct', label: 'Daño' },
  { key: 'fireRatePct', label: 'Cadencia' },
  { key: 'critChance', label: 'Crítico' },
  { key: 'cdrPct', label: 'Recarga [Q]' },
  { key: 'mitigationPct', label: 'Mitigación' },
  { key: 'moveSpeedPct', label: 'Velocidad' },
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
  <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] font-semibold text-[#c9973e]">
      <span>Antes y después</span>
      <span className="font-mono-tabular">
        +{preview.currentLevel} {preview.nextLevel !== null ? `a +${preview.nextLevel}` : '(máximo)'}
      </span>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-[13px] py-2 border-y border-[#2f2d29]">
      {STAT_ROWS.map(({ key, label }) => {
        const cur = preview.currentMods[key];
        const nxt = preview.nextMods[key];
        const improved = nxt > cur + 1e-5;
        return (
          <div key={key} className="flex items-center justify-between gap-2">
            <span className="text-[#a39e93]">{label}</span>
            <span className="font-mono-tabular">
              <span className="text-[#c7bfae]">{fmtPct(cur)}</span>
              {improved && <span className="text-[#c9973e] font-semibold"> a {fmtPct(nxt)}</span>}
            </span>
          </div>
        );
      })}
    </div>
    <div className="text-[13px] flex flex-wrap items-center justify-between gap-2 text-[#c7bfae]">
      <span>
        Ranuras de runa: <strong className="font-mono-tabular text-[#ece3cf]">{preview.currentMaxSockets}</strong>
        {preview.nextMaxSockets > preview.currentMaxSockets && (
          <strong className="font-mono-tabular text-[#c9973e]"> a {preview.nextMaxSockets} (+1 ranura)</strong>
        )}
      </span>
      {preview.milestoneNote && <span className="text-[#c9973e] font-semibold">{preview.milestoneNote}</span>}
    </div>
    {preview.cost ? (
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="text-sm text-[#c7bfae]">
          Coste:{' '}
          <strong className={`font-mono-tabular ${slag >= preview.cost.slag_shard ? 'text-[#c9973e]' : 'text-[#d9776c]'}`}>
            {preview.cost.slag_shard} de escoria
          </strong>
          {preview.cost.rune_essence > 0 && (
            <>
              {' y '}
              <strong className={`font-mono-tabular ${essence >= preview.cost.rune_essence ? 'text-[#ece3cf]' : 'text-[#d9776c]'}`}>
                {preview.cost.rune_essence} de esencia
              </strong>
            </>
          )}
        </div>
        <button
          type="button"
          data-testid="forge-upgrade-button"
          disabled={slag < preview.cost.slag_shard || essence < preview.cost.rune_essence}
          onClick={onUpgrade}
          className={`min-h-[44px] px-4 text-sm font-semibold ${
            slag >= preview.cost.slag_shard && essence >= preview.cost.rune_essence
              ? 'y2k-btn-primary cursor-pointer'
              : 'y2k-btn-ghost opacity-45 cursor-not-allowed'
          }`}
        >
          Mejorar a +{preview.nextLevel}
        </button>
      </div>
    ) : (
      <div className="text-[13px] font-semibold text-[#c9973e] border border-[#a47c43] bg-[#131416] px-3 py-2">
        Nivel máximo alcanzado (+5). Todos los hitos están activos.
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
  <div className="flex flex-col gap-3">
    <div className="text-sm font-semibold text-[#c9973e]">
      Ranuras de la pieza ({selectedItem.maxSockets})
    </div>
    {selectedItem.maxSockets <= 0 ? (
      <div className="border border-[#2f2d29] bg-[#131416] p-3 text-[13px] text-[#a39e93]">
        Esta pieza común no tiene ranuras. Mejórala a <strong className="text-[#ece3cf]">+3</strong> para abrir su primera ranura de runa.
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
                selectedSocketIdx === idx ? 'border-[#a47c43] bg-[#1a1a1b]' : 'border-[#2f2d29] bg-[#131416]'
              }`}
            >
              <div className="flex items-center justify-between text-[13px] font-semibold">
                <span className="text-[#a58a5c]">Ranura {idx + 1}</span>
                <span className="text-[#a39e93] font-normal">{rune ? 'Ocupada' : 'Vacía'}</span>
              </div>
              {rune ? (
                <>
                  <div className="text-sm font-semibold" style={{ color: rune.accentColor }}>
                    {rune.name}
                  </div>
                  <div className="text-[13px] text-[#c7bfae] leading-snug">{rune.ruleSummary}</div>
                  <button
                    type="button"
                    data-testid={`forge-unsocket-${idx}`}
                    disabled={slag < unsocketCost}
                    onClick={(e) => { e.stopPropagation(); onUnsocket(idx); }}
                    className={`mt-auto min-h-[44px] px-2.5 border text-[13px] font-semibold ${
                      slag >= unsocketCost
                        ? 'border-[#d9776c]/70 bg-[#1a1212] text-[#d9776c] hover:border-[#d9776c] hover:text-[#ece3cf] cursor-pointer'
                        : 'border-[#2f2d29] bg-[#0e0f11] text-[#a39e93]/60 cursor-not-allowed'
                    }`}
                  >
                    Desengarzar ({unsocketCost} de escoria)
                  </button>
                </>
              ) : (
                <div className="text-[13px] text-[#a39e93]">Vacía. Elige una runa abajo.</div>
              )}
            </div>
          );
        })}
      </div>
    )}
    <div className="text-sm font-semibold text-[#c9973e] mt-1">
      Bolsa de runas ({totalRunesInBag})
    </div>
    {ownedRunes.length === 0 ? (
      <div className="border border-[#2f2d29] bg-[#131416] p-3 text-[13px] text-[#a39e93]">
        Aún no tienes runas sueltas. Derrota élites, jefes o abre salas secretas para conseguirlas.
      </div>
    ) : (
      <div className="flex flex-col divide-y divide-[#2f2d29] border border-[#2f2d29] bg-[#131416] max-h-[26dvh] overflow-y-auto">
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
            <div key={rune.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  <span style={{ color: rune.accentColor }}>{rune.name}</span>
                  <span className="font-mono-tabular text-[13px] text-[#a39e93] font-normal">x{count}</span>
                  <span className="text-[13px] font-normal" style={{ color: EQUIPMENT_TAG_META[rune.tag].color }}>
                    {EQUIPMENT_TAG_META[rune.tag].label}
                  </span>
                </div>
                <div className="text-[13px] text-[#c7bfae] leading-snug mt-0.5">{rune.ruleSummary}</div>
              </div>
              <button
                type="button"
                data-testid={`forge-socket-${rune.id}`}
                disabled={disabled}
                onClick={() => onSocket(rune.id, selectedItem.sockets[selectedSocketIdx] === null ? selectedSocketIdx : undefined)}
                className={`min-h-[44px] px-3 text-[13px] font-semibold shrink-0 ${
                  disabled
                    ? 'y2k-btn-ghost opacity-45 cursor-not-allowed'
                    : 'y2k-btn-primary cursor-pointer'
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
  <div className="flex flex-col gap-4">
    <div className="flex flex-col gap-2 pb-3 border-b border-[#2f2d29]">
      <div className="text-sm font-semibold text-[#c9973e]">
        Desmontaje individual (recupera las runas)
      </div>
      <div className="text-sm text-[#c7bfae]">
        Obtienes:{' '}
        <strong className="font-mono-tabular text-[#c9973e]">+{preview.slag_shard} de escoria</strong>
        {preview.rune_essence > 0 && (
          <strong className="font-mono-tabular text-[#ece3cf]">, +{preview.rune_essence} de esencia</strong>
        )}
        {preview.recoveredRunes.length > 0 && (
          <strong className="text-[#c7bfae]">
            , recuperas {preview.recoveredRunes.length} {preview.recoveredRunes.length === 1 ? 'runa' : 'runas'}
          </strong>
        )}
      </div>
      <button
        type="button"
        data-testid="forge-dismantle-single"
        disabled={selectedEquipped || selectedLocked}
        onClick={onDismantleSingle}
        className={`y2k-cut-sm min-h-[44px] px-4 border text-sm font-semibold ${
          selectedEquipped || selectedLocked
            ? 'border-[#2f2d29] bg-[#131416] text-[#a39e93]/60 cursor-not-allowed'
            : 'border-[#d9776c]/80 bg-[#1a1212] hover:border-[#d9776c] text-[#d9776c] hover:text-[#ece3cf] cursor-pointer'
        }`}
      >
        {selectedEquipped
          ? 'Equipada (quítala primero)'
          : selectedLocked
            ? 'Protegida (desprotégela primero)'
            : 'Desmontar pieza seleccionada'}
      </button>
    </div>
    <div className="flex flex-col gap-2">
      <div className="text-sm font-semibold text-[#c9973e]">
        Desmontaje por rareza
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {([
          ['common', 'Comunes', batchCounts.common],
          ['uncommon', 'Hasta inusuales', batchCounts.uncommon],
          ['rare', 'Hasta raras', batchCounts.rare],
        ] as const).map(([rar, label, count]) => (
          <button
            key={rar}
            type="button"
            data-testid={`forge-batch-dismantle-${rar}`}
            disabled={count <= 0}
            onClick={() => onDismantleBatch(rar)}
            className={`min-h-[44px] px-3 text-[13px] font-semibold ${
              count > 0 ? 'y2k-btn-primary cursor-pointer' : 'y2k-btn-ghost opacity-45 cursor-not-allowed'
            }`}
          >
            {label} ({count})
          </button>
        ))}
      </div>
      <div className="text-[13px] text-[#a39e93]">
        Las piezas equipadas y las protegidas nunca se destruyen al desmontar en lote.
      </div>
    </div>
  </div>
);
