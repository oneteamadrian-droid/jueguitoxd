import React, { useMemo, useState } from 'react';
import { FURNACE_RULES } from '../../data/furnace';
import { getFurnaceFate } from '../../systems/furnace';
import {
  computeDismantleReturn,
  computeUnsocketCost,
  previewUpgradeGear,
} from '../../core/rpg/blacksmithCrafting';
import { formatEquipmentInstanceTitle } from '../../core/rpg/rpgEquipment';
import type { HudEquipmentSnapshot } from '../../core/types';
import { BLACKSMITH_BALANCE, EQUIPMENT_BALANCE } from '../../data/balance';
import {
  EQUIPMENT_RARITY_META,
  EQUIPMENT_SLOTS,
  EQUIPMENT_SLOT_META,
  EQUIPMENT_TAG_META,
  EQUIPMENT_TEMPLATE_MAP,
  type EquipmentInstance,
  type EquipmentRarity,
  type EquipmentSlot,
} from '../../data/equipment';
import { CRAFT_MATERIAL_META, RUNE_CATALOG, type RuneId } from '../../data/runes';
import {
  ForgeDismantleTabPanel,
  ForgeRunesTabPanel,
  ForgeUpgradeTabPanel,
} from './BlacksmithForgePanels';

export type ForgeTab = 'upgrade' | 'runes' | 'dismantle';

interface BlacksmithForgeModalProps {
  equipment: HudEquipmentSnapshot;
  onUpgradeGear: (uid: string) => { ok: boolean; reason?: string } | undefined;
  onSocketRune: (uid: string, runeId: RuneId, socketIndex?: number) => { ok: boolean; reason?: string } | undefined;
  onUnsocketRune: (uid: string, socketIndex: number) => { ok: boolean; reason?: string } | undefined;
  onDismantleGear: (uid: string) => { ok: boolean; reason?: string } | undefined;
  onDismantleByRarity: (maxRarity: EquipmentRarity) => { ok: boolean; dismantledCount: number; reason?: string } | undefined;
  onToggleLockGear: (uid: string) => boolean | undefined;
  onClose: () => void;
}

/**
 * Persistent Blacksmith Forge Modal (Upgrade +1..+5, Socket/Unsocket Runes, Single/Batch Dismantle).
 * Strictly follows PR #27.1 mobile scroll rules (.modal-backdrop-scroll + .modal-scroll-stage + >=44px targets).
 */
export const BlacksmithForgeModal: React.FC<BlacksmithForgeModalProps> = ({
  equipment,
  onUpgradeGear,
  onSocketRune,
  onUnsocketRune,
  onDismantleGear,
  onDismantleByRarity,
  onToggleLockGear,
  onClose,
}) => {
  const [tab, setTab] = useState<ForgeTab>('upgrade');
  const [slotFilter, setSlotFilter] = useState<EquipmentSlot | 'all'>('all');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [selectedSocketIdx, setSelectedSocketIdx] = useState<number>(0);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const slag = equipment.craftMaterials.slag_shard ?? 0;
  const essence = equipment.craftMaterials.rune_essence ?? 0;
  const discount = equipment.blacksmithDiscountPct ?? 0;
  const fate = getFurnaceFate();
  const fire = fate ? FURNACE_RULES[fate] : null;
  const runeInv = equipment.runeInventory ?? {};
  const lockedSet = useMemo(() => new Set(equipment.lockedGearUids ?? []), [equipment.lockedGearUids]);
  const equippedSet = useMemo(
    () => new Set(Object.values(equipment.equippedGear).filter((v): v is string => Boolean(v))),
    [equipment.equippedGear],
  );
  const totalRunesInBag = useMemo(() => Object.values(runeInv).reduce((acc, n) => acc + (n > 0 ? n : 0), 0), [runeInv]);

  const sortedItems = useMemo(() => {
    const base = slotFilter === 'all' ? equipment.gearInventory : equipment.gearInventory.filter((g) => g.slot === slotFilter);
    return [...base].sort((a, b) => {
      const eqDiff = Number(equippedSet.has(b.uid)) - Number(equippedSet.has(a.uid));
      if (eqDiff !== 0) return eqDiff;
      const rarDiff = EQUIPMENT_RARITY_META[b.rarity].rank - EQUIPMENT_RARITY_META[a.rarity].rank;
      return rarDiff !== 0 ? rarDiff : b.upgradeLevel - a.upgradeLevel;
    });
  }, [equipment.gearInventory, slotFilter, equippedSet]);

  const selectedItem: EquipmentInstance | null =
    (selectedUid ? equipment.gearInventory.find((g) => g.uid === selectedUid) : undefined) ?? sortedItems[0] ?? null;
  const selectedEquipped = selectedItem ? equippedSet.has(selectedItem.uid) : false;
  const selectedLocked = selectedItem ? lockedSet.has(selectedItem.uid) : false;
  const upgradePreview = selectedItem ? previewUpgradeGear(selectedItem, discount, fire?.forgeCostMult) : null;
  const dismantlePreview = selectedItem ? computeDismantleReturn(selectedItem) : null;
  const unsocketCost = computeUnsocketCost(discount);
  const ownedRunes = useMemo(() => RUNE_CATALOG.filter((r) => (runeInv[r.id] ?? 0) > 0), [runeInv]);

  const batchCounts = useMemo(() => {
    const countUpTo = (maxRar: EquipmentRarity) => {
      const maxRank = EQUIPMENT_RARITY_META[maxRar].rank;
      return equipment.gearInventory.filter(
        (g) => EQUIPMENT_RARITY_META[g.rarity].rank <= maxRank && !equippedSet.has(g.uid) && !lockedSet.has(g.uid),
      ).length;
    };
    return { common: countUpTo('common'), uncommon: countUpTo('uncommon'), rare: countUpTo('rare') };
  }, [equipment.gearInventory, equippedSet, lockedSet]);

  const report = (res: { ok: boolean; reason?: string } | undefined, okText: string) => {
    if (!res) return;
    setNotice(res.ok ? { text: okText, tone: 'ok' } : { text: res.reason ?? 'Acción no disponible', tone: 'err' });
  };

  return (
    <div
      data-testid="blacksmith-forge-modal"
      className="fixed inset-0 z-30 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#060609]/92 y2k-scanlines"
      onClick={onClose}
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
        <div
          className="y2k-frame y2k-frame-reticle w-full max-w-5xl my-auto shrink-0 modal-card-compact flex flex-col bg-[#0b0c10]/96 border-[#c9973e]/85 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 landscape-short-compact-header border-b border-[#32353f] bg-[#101218] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-1.5 py-0.5 bg-[#fb923c] text-[#060609] font-mono text-[10px] font-bold">FORJA</span>
              <h2 className="font-display font-bold text-sm sm:text-base uppercase tracking-[0.12em] text-[#e5dfd2] truncate">
                HERRERO PERSISTENTE // MEJORAR · RUNAS · DESMONTAR
              </h2>
            </div>
            <button
              type="button"
              data-testid="close-blacksmith-modal"
              onClick={onClose}
              className="y2k-cut-sm min-h-[44px] px-3.5 py-1.5 border border-[#4a4e59] hover:border-[#e5dfd2] text-[#dad5c7] font-mono text-[11px] font-bold uppercase tracking-wider cursor-pointer shrink-0"
            >
              CERRAR [ESC]
            </button>
          </div>

          <div className="px-4 py-2 border-b border-[#2c303a] bg-[#0e1017] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-1 bg-[#161821] border border-[#fb923c]/60 text-[#fb923c] font-bold tabular-nums">
                {CRAFT_MATERIAL_META.slag_shard.glyph} {CRAFT_MATERIAL_META.slag_shard.shortLabel}: {slag}
              </span>
              <span className="px-2 py-1 bg-[#161821] border border-[#c084fc]/60 text-[#c084fc] font-bold tabular-nums">
                {CRAFT_MATERIAL_META.rune_essence.glyph} {CRAFT_MATERIAL_META.rune_essence.shortLabel}: {essence}
              </span>
              <span className="px-2 py-1 bg-[#161821] border border-[#38bdf8]/60 text-[#38bdf8] font-bold tabular-nums">
                ◆ RUNAS: {totalRunesInBag}
              </span>
              <span className="px-2 py-1 bg-[#161821] border border-[#c9973e]/50 text-[#e5dfd2] font-bold tabular-nums">
                INV {equipment.gearInventory.length}/{EQUIPMENT_BALANCE.maxInventorySize}
              </span>
            </div>
            {discount !== 0 && (
              <span className="text-[10px] font-bold text-[#2ea893]">
                FORJA FÉRREA: {discount > 0 ? `-${Math.round(discount * 100)}%` : `+${Math.round(Math.abs(discount) * 100)}%`} COSTE
              </span>
            )}
            {fire?.forgeNote && <span className="text-[10px] font-bold text-[#c9973e]">{fire.forgeNote}</span>}
          </div>

          <div className="grid grid-cols-3 border-b border-[#32353f] bg-[#0d0f15] font-mono text-[11px] font-bold uppercase tracking-wider shrink-0">
            {([['upgrade', '01 // MEJORAR (+1..+5)'], ['runes', `02 // RUNAS (${totalRunesInBag})`], ['dismantle', '03 // DESMONTAR']] as const).map(
              ([key, label]) => (
                <button
                  key={key}
                  type="button"
                  data-testid={`forge-tab-${key}`}
                  onClick={() => { setTab(key); setNotice(null); }}
                  className={`min-h-[44px] px-2 border-b-2 transition-colors cursor-pointer ${
                    tab === key ? 'border-[#fb923c] bg-[#19161b] text-[#e5dfd2]' : 'border-transparent text-[#8d887d] hover:text-[#d6d1c4]'
                  }`}
                >
                  {label}
                </button>
              ),
            )}
          </div>

          {notice && (
            <div className={`px-4 py-1.5 font-mono text-[11px] font-bold border-b ${notice.tone === 'ok' ? 'bg-[#0d1d19] border-[#2ea893]/60 text-[#34d399]' : 'bg-[#220e14] border-[#f43f5e]/60 text-[#fda4af]'}`}>
              {notice.text}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#2c303a] overflow-y-auto safe-overlay-scroll max-h-[64dvh]">
            <section className="lg:col-span-5 p-3.5 flex flex-col gap-2">
              <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                <button
                  type="button"
                  onClick={() => setSlotFilter('all')}
                  className={`min-h-[36px] px-2 border cursor-pointer font-bold ${slotFilter === 'all' ? 'border-[#c9973e] bg-[#211b10] text-[#e5dfd2]' : 'border-[#2c303a] bg-[#0e1016] text-[#8d887d]'}`}
                >
                  TODO ({equipment.gearInventory.length})
                </button>
                {EQUIPMENT_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSlotFilter(slot)}
                    className={`min-h-[36px] px-1.5 border cursor-pointer font-bold ${slotFilter === slot ? 'border-[#c9973e] bg-[#211b10] text-[#e5dfd2]' : 'border-[#2c303a] bg-[#0e1016] text-[#8d887d]'}`}
                  >
                    {EQUIPMENT_SLOT_META[slot].shortLabel}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[44dvh] pr-1">
                {sortedItems.map((item) => {
                  const rar = EQUIPMENT_RARITY_META[item.rarity];
                  const isSel = selectedItem?.uid === item.uid;
                  const eq = equippedSet.has(item.uid);
                  const locked = lockedSet.has(item.uid);
                  return (
                    <button
                      key={item.uid}
                      type="button"
                      data-testid={`forge-item-${item.uid}`}
                      onClick={() => { setSelectedUid(item.uid); setSelectedSocketIdx(0); setNotice(null); }}
                      className="y2k-cut-sm min-h-[44px] px-2.5 py-2 border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      style={{ borderColor: isSel ? '#e5dfd2' : eq ? '#c9973e' : '#2e323d', backgroundColor: isSel ? '#181c28' : '#0f1118' }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: rar.color }} />
                          <span className="font-display font-bold text-xs uppercase truncate" style={{ color: rar.color }}>
                            {formatEquipmentInstanceTitle(item)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 font-mono text-[9px] text-[#9b968a]">
                          <span>{EQUIPMENT_SLOT_META[item.slot].shortLabel}</span>
                          {eq && <span className="text-[#fde047] font-bold">EQUIPADO</span>}
                          {locked && <span className="text-[#38bdf8] font-bold">🔒 FIJADO</span>}
                          <span className="text-[#c9973e]">{item.maxSockets > 0 ? item.sockets.map((s) => (s ? '◆' : '◇')).join('') : '0 ◇'}</span>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-[#c7c2b6] shrink-0">+{item.upgradeLevel}/{BLACKSMITH_BALANCE.maxUpgradeLevel}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="lg:col-span-7 p-3.5 flex flex-col gap-3 font-mono text-xs">
              {!selectedItem ? (
                <div className="text-[#8d887d] p-4 border border-dashed border-[#343843]">
                  Selecciona una pieza de equipo para trabajar en la forja.
                </div>
              ) : (
                <>
                  <div className="y2k-cut-sm border border-[#343846] bg-[#10131c] p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm uppercase truncate" style={{ color: EQUIPMENT_RARITY_META[selectedItem.rarity].color }}>
                        {formatEquipmentInstanceTitle(selectedItem)}
                      </div>
                      <div className="text-[10px] text-[#9b968a] mt-0.5">
                        {EQUIPMENT_SLOT_META[selectedItem.slot].label} · {EQUIPMENT_RARITY_META[selectedItem.rarity].label} ·{' '}
                        {selectedItem.tags.map((t) => `#${EQUIPMENT_TAG_META[t].label}`).join(' ')}
                      </div>
                      {EQUIPMENT_TEMPLATE_MAP[selectedItem.templateId]?.trigger.description && (
                        <div className="text-[10px] text-[#d6d1c4] mt-1">
                          <strong className="text-[#38bdf8]">EFECTO:</strong> {EQUIPMENT_TEMPLATE_MAP[selectedItem.templateId]?.trigger.description}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="forge-toggle-lock"
                      onClick={() => {
                        onToggleLockGear(selectedItem.uid);
                        setNotice({ text: selectedLocked ? 'Pieza desbloqueada para desmontaje' : 'Pieza bloqueada (protegida)', tone: 'ok' });
                      }}
                      className={`y2k-cut-sm min-h-[44px] px-3 border text-[10px] font-bold uppercase cursor-pointer shrink-0 ${selectedLocked ? 'border-[#38bdf8] bg-[#0b1b26] text-[#7dd3fc]' : 'border-[#3c404d] bg-[#13151e] text-[#a39e93] hover:text-[#e5dfd2]'}`}
                    >
                      {selectedLocked ? '🔒 BLOQUEADA' : '🔓 PROTEGER'}
                    </button>
                  </div>

                  {tab === 'upgrade' && upgradePreview && (
                    <ForgeUpgradeTabPanel
                      selectedItem={selectedItem}
                      preview={upgradePreview}
                      slag={slag}
                      essence={essence}
                      onUpgrade={() => report(onUpgradeGear(selectedItem.uid), `Pieza mejorada a +${upgradePreview.nextLevel}!`)}
                    />
                  )}
                  {tab === 'runes' && (
                    <ForgeRunesTabPanel
                      selectedItem={selectedItem}
                      selectedSocketIdx={selectedSocketIdx}
                      onSelectSocket={setSelectedSocketIdx}
                      ownedRunes={ownedRunes}
                      runeInv={runeInv}
                      totalRunesInBag={totalRunesInBag}
                      slag={slag}
                      unsocketCost={unsocketCost}
                      onSocket={(runeId, idx) => report(onSocketRune(selectedItem.uid, runeId, idx), 'Runa engarzada')}
                      onUnsocket={(idx) => report(onUnsocketRune(selectedItem.uid, idx), `Runa recuperada (${unsocketCost} Escoria)`)}
                    />
                  )}
                  {tab === 'dismantle' && dismantlePreview && (
                    <ForgeDismantleTabPanel
                      preview={dismantlePreview}
                      selectedEquipped={selectedEquipped}
                      selectedLocked={selectedLocked}
                      batchCounts={batchCounts}
                      onDismantleSingle={() => report(onDismantleGear(selectedItem.uid), `Desmontada: +${dismantlePreview.slag_shard} Escoria`)}
                      onDismantleBatch={(rar) => {
                        const res = onDismantleByRarity(rar);
                        if (res) report(res, `Lote desmontado: ${res.dismantledCount} pieza(s) recicladas`);
                      }}
                    />
                  )}
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
