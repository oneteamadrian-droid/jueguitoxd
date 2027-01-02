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
import { RUNE_CATALOG, type RuneId } from '../../data/runes';
import {
  ForgeDismantleTabPanel,
  ForgeRunesTabPanel,
  ForgeUpgradeTabPanel,
} from './BlacksmithForgePanels';
import { stepTab, useModalNav } from '../useGamepadUi';

const FORGE_TABS = ['upgrade', 'runes', 'dismantle'] as const;
export type ForgeTab = (typeof FORGE_TABS)[number];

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
  const navRef = useModalNav('blacksmith-forge-modal', onClose, { onTabSwitch: (dir) => setTab((t) => stepTab(FORGE_TABS, t, dir)) });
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
      className="fixed inset-0 z-30 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#05060b]/84"
      onClick={onClose}
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
        <div
          ref={navRef}
          className="crucible-modal-shell w-full max-w-5xl my-auto shrink-0 modal-card-compact flex flex-col overflow-hidden text-[#ece3cf]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3 pb-2.5 landscape-short-compact-header border-b border-[#2f2d29] shrink-0">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] text-[#c9973e]">Forja</div>
              <h2 className="m-0 font-display font-semibold text-[22px] text-[#ece3cf] mt-0.5">
                La forja de Korvus
              </h2>
            </div>
            <button
              type="button"
              data-testid="close-blacksmith-modal"
              onClick={onClose}
              className="y2k-btn-ghost min-w-[44px] min-h-[44px] px-3 text-sm cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>

          <div className="px-4 py-2 border-b border-[#2f2d29] bg-[#131416] flex flex-wrap items-center justify-between gap-3 text-[13px] shrink-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-[#c9973e] font-semibold font-mono-tabular">
                Escoria: {slag}
              </span>
              <span className="text-[#ece3cf] font-semibold font-mono-tabular">
                Esencia: {essence}
              </span>
              <span className="text-[#c7bfae] font-mono-tabular">
                Runas: {totalRunesInBag}
              </span>
              <span className="text-[#a39e93] font-mono-tabular">
                Bolsa: {equipment.gearInventory.length}/{EQUIPMENT_BALANCE.maxInventorySize}
              </span>
            </div>
            {discount !== 0 && (
              <span className="text-[13px] font-semibold text-[#c9973e]">
                Forja Férrea: {discount > 0 ? `-${Math.round(discount * 100)}%` : `+${Math.round(Math.abs(discount) * 100)}%`} en el coste
              </span>
            )}
            {fire?.forgeNote && <span className="text-[13px] text-[#a58a5c]">{fire.forgeNote}</span>}
          </div>

          <div className="grid grid-cols-3 border-b border-[#2f2d29] bg-[#0e0f11] text-sm font-semibold shrink-0">
            {([
              ['upgrade', 'Mejorar'],
              ['runes', `Runas (${totalRunesInBag})`],
              ['dismantle', 'Desmontar'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-testid={`forge-tab-${key}`}
                onClick={() => { setTab(key); setNotice(null); }}
                className={`min-h-[44px] px-2 border-b-2 transition-colors cursor-pointer ${
                  tab === key
                    ? 'border-[#c9973e] bg-[#1a1a1b] text-[#ece3cf]'
                    : 'border-transparent text-[#a39e93] hover:text-[#ece3cf]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {notice && (
            <div
              className={`px-4 py-2 text-[13px] font-semibold border-b ${
                notice.tone === 'ok'
                  ? 'bg-[#131416] border-[#a47c43] text-[#c9973e]'
                  : 'bg-[#1a1212] border-[#d9776c]/60 text-[#d9776c]'
              }`}
            >
              {notice.text}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#2f2d29] overflow-y-auto safe-overlay-scroll max-h-[64dvh]">
            <section className="lg:col-span-5 p-3.5 flex flex-col gap-2.5">
              <div className="flex flex-wrap gap-1.5 text-[13px]">
                <button
                  type="button"
                  onClick={() => setSlotFilter('all')}
                  className={`min-h-[44px] px-2.5 border cursor-pointer font-semibold ${
                    slotFilter === 'all'
                      ? 'border-[#a47c43] bg-[#1a1a1b] text-[#ece3cf]'
                      : 'border-[#2f2d29] bg-[#131416] text-[#a39e93] hover:text-[#ece3cf]'
                  }`}
                >
                  Todo ({equipment.gearInventory.length})
                </button>
                {EQUIPMENT_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSlotFilter(slot)}
                    className={`min-h-[44px] px-2.5 border cursor-pointer ${
                      slotFilter === slot
                        ? 'border-[#a47c43] bg-[#1a1a1b] text-[#ece3cf] font-semibold'
                        : 'border-[#2f2d29] bg-[#131416] text-[#a39e93] hover:text-[#ece3cf]'
                    }`}
                  >
                    {EQUIPMENT_SLOT_META[slot].label}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[44dvh] pr-1">
                {sortedItems.map((item) => {
                  const rar = EQUIPMENT_RARITY_META[item.rarity];
                  const isSel = selectedItem?.uid === item.uid;
                  const eq = equippedSet.has(item.uid);
                  const locked = lockedSet.has(item.uid);
                  const filledSockets = item.sockets.filter(Boolean).length;
                  return (
                    <button
                      key={item.uid}
                      type="button"
                      data-testid={`forge-item-${item.uid}`}
                      onClick={() => { setSelectedUid(item.uid); setSelectedSocketIdx(0); setNotice(null); }}
                      className="y2k-cut-sm min-h-[44px] px-3 py-2 border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      style={{
                        borderColor: isSel ? '#a47c43' : eq ? '#6b5a3a' : '#2f2d29',
                        backgroundColor: isSel ? '#1a1a1b' : '#131416',
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: rar.color }} />
                          <span className="font-display font-semibold text-sm leading-snug" style={{ color: rar.color }}>
                            {formatEquipmentInstanceTitle(item)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-[13px] text-[#a39e93]">
                          <span>{EQUIPMENT_SLOT_META[item.slot].label}</span>
                          {eq && <span className="text-[#c9973e] font-semibold">Equipado</span>}
                          {locked && <span className="text-[#a58a5c] font-semibold">Protegida</span>}
                          <span className="font-mono-tabular">
                            {item.maxSockets > 0 ? `${filledSockets}/${item.maxSockets} runas` : 'Sin ranuras'}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-[13px] font-semibold text-[#c7bfae] shrink-0">
                        +{item.upgradeLevel}/{BLACKSMITH_BALANCE.maxUpgradeLevel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="lg:col-span-7 p-4 flex flex-col gap-3 text-sm">
              {!selectedItem ? (
                <div className="text-[#a39e93] p-4 border border-[#2f2d29] bg-[#131416]">
                  Selecciona una pieza de equipo para trabajar en la forja.
                </div>
              ) : (
                <>
                  <div className="pb-3 border-b border-[#2f2d29] flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div
                        className="font-display font-semibold text-base"
                        style={{ color: EQUIPMENT_RARITY_META[selectedItem.rarity].color }}
                      >
                        {formatEquipmentInstanceTitle(selectedItem)}
                      </div>
                      <div className="text-[13px] text-[#a39e93] mt-0.5">
                        {EQUIPMENT_SLOT_META[selectedItem.slot].label}, {EQUIPMENT_RARITY_META[selectedItem.rarity].label}
                        {selectedItem.tags.length > 0
                          ? ` — ${selectedItem.tags.map((t) => EQUIPMENT_TAG_META[t].label).join(', ')}`
                          : ''}
                      </div>
                      {EQUIPMENT_TEMPLATE_MAP[selectedItem.templateId]?.trigger.description && (
                        <div className="text-[13px] text-[#c7bfae] mt-1 leading-snug">
                          <strong className="text-[#c9973e] font-semibold">Efecto:</strong>{' '}
                          {EQUIPMENT_TEMPLATE_MAP[selectedItem.templateId]?.trigger.description}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="forge-toggle-lock"
                      onClick={() => {
                        onToggleLockGear(selectedItem.uid);
                        setNotice({ text: selectedLocked ? 'Pieza desprotegida para desmontaje' : 'Pieza protegida frente al desmontaje', tone: 'ok' });
                      }}
                      className={`y2k-cut-sm min-h-[44px] px-3 border text-[13px] font-semibold cursor-pointer shrink-0 ${
                        selectedLocked
                          ? 'border-[#a47c43] bg-[#1a1a1b] text-[#c9973e]'
                          : 'border-[#3a352c] bg-[#131416] text-[#c7bfae] hover:text-[#ece3cf]'
                      }`}
                    >
                      {selectedLocked ? 'Protegida' : 'Proteger'}
                    </button>
                  </div>

                  {tab === 'upgrade' && upgradePreview && (
                    <ForgeUpgradeTabPanel
                      selectedItem={selectedItem}
                      preview={upgradePreview}
                      slag={slag}
                      essence={essence}
                      onUpgrade={() => report(onUpgradeGear(selectedItem.uid), `Pieza mejorada a +${upgradePreview.nextLevel}`)}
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
                      onUnsocket={(idx) => report(onUnsocketRune(selectedItem.uid, idx), `Runa recuperada (${unsocketCost} de escoria)`)}
                    />
                  )}
                  {tab === 'dismantle' && dismantlePreview && (
                    <ForgeDismantleTabPanel
                      preview={dismantlePreview}
                      selectedEquipped={selectedEquipped}
                      selectedLocked={selectedLocked}
                      batchCounts={batchCounts}
                      onDismantleSingle={() => report(onDismantleGear(selectedItem.uid), `Desmontada: +${dismantlePreview.slag_shard} de escoria`)}
                      onDismantleBatch={(rar) => {
                        const res = onDismantleByRarity(rar);
                        if (res) report(res, `Lote desmontado: ${res.dismantledCount} ${res.dismantledCount === 1 ? 'pieza reciclada' : 'piezas recicladas'}`);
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
