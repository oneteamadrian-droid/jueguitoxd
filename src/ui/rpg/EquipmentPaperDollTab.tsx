import React, { useMemo, useState } from 'react';
import { compareEquipmentInstances, formatEquipmentInstanceTitle } from '../../core/rpg/rpgEquipment';
import type { HudEquipmentSnapshot } from '../../core/types';
import { EQUIPMENT_BALANCE } from '../../data/balance';
import {
  EQUIPMENT_AFFIX_MAP,
  EQUIPMENT_RARITY_META,
  EQUIPMENT_SLOTS,
  EQUIPMENT_SLOT_META,
  EQUIPMENT_TAG_META,
  EQUIPMENT_TEMPLATE_MAP,
  isRingSlot,
  type EquipmentInstance,
  type EquipmentSlot,
  type EquipmentStatMods,
} from '../../data/equipment';

import { isRuneId, RUNE_MAP } from '../../data/runes';

interface EquipmentPaperDollTabProps {
  equipment: HudEquipmentSnapshot;
  onEquipGear?: (uid: string, targetSlot?: EquipmentSlot) => void;
  onUnequipGear?: (slot: EquipmentSlot) => void;
  onOpenBlacksmith?: () => void;
}

const STAT_LABELS: ReadonlyArray<{ key: keyof Required<EquipmentStatMods>; label: string }> = [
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

function SocketPips({ max, sockets }: { max: number; sockets: ReadonlyArray<string | null> }) {
  if (max <= 0) return <span className="text-[13px] text-[#a39e93]">Sin ranuras</span>;
  const filled = sockets.filter(Boolean).length;
  return (
    <span
      className={`text-[13px] font-mono-tabular ${filled > 0 ? 'text-[#c9973e]' : 'text-[#a39e93]'}`}
      title="Ranuras de runas en la forja"
    >
      {filled}/{max} runas
    </span>
  );
}

/** Persistent 8-slot equipment panel with inventory and side-by-side comparison. */
export const EquipmentPaperDollTab: React.FC<EquipmentPaperDollTabProps> = ({ equipment, onEquipGear, onUnequipGear, onOpenBlacksmith }) => {
  const [slotFilter, setSlotFilter] = useState<EquipmentSlot | 'all'>('all');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const byUid = useMemo(() => new Map(equipment.gearInventory.map((i) => [i.uid, i])), [equipment.gearInventory]);
  const equippedSlotByUid = useMemo(() => {
    const map = new Map<string, EquipmentSlot>();
    for (const slot of EQUIPMENT_SLOTS) {
      const uid = equipment.equippedGear[slot];
      if (uid) map.set(uid, slot);
    }
    return map;
  }, [equipment.equippedGear]);

  const sortedInventory = useMemo(() => {
    const filtered = slotFilter === 'all'
      ? equipment.gearInventory
      : equipment.gearInventory.filter((i) => (isRingSlot(slotFilter) ? isRingSlot(i.slot) : i.slot === slotFilter));
    return [...filtered].sort((a, b) => {
      const eqDiff = Number(equippedSlotByUid.has(b.uid)) - Number(equippedSlotByUid.has(a.uid));
      return eqDiff !== 0 ? eqDiff : EQUIPMENT_RARITY_META[b.rarity].rank - EQUIPMENT_RARITY_META[a.rarity].rank;
    });
  }, [equipment.gearInventory, slotFilter, equippedSlotByUid]);

  const selectedItem: EquipmentInstance | null = (selectedUid ? byUid.get(selectedUid) : undefined) ?? sortedInventory[0] ?? null;
  const compareSlot: EquipmentSlot | null = selectedItem
    ? isRingSlot(selectedItem.slot) && slotFilter !== 'all' && isRingSlot(slotFilter) ? slotFilter : selectedItem.slot
    : null;
  const currentInSlot = compareSlot ? byUid.get(equipment.equippedGear[compareSlot] ?? '') ?? null : null;
  const comparison = selectedItem
    ? compareEquipmentInstances(selectedItem, currentInSlot && currentInSlot.uid !== selectedItem.uid ? currentInSlot : null)
    : null;

  const mods = equipment.modifiers;
  const summaryStats = [
    { label: 'Daño', val: mods.damagePct },
    { label: 'Cadencia', val: mods.fireRatePct },
    { label: 'Crítico', val: mods.critChanceBonus },
    { label: 'Recarga', val: mods.cdrPct },
    { label: 'Mitigación', val: mods.mitigationPct },
    { label: 'Velocidad', val: mods.moveSpeedPct },
  ];
  const activeTags = Object.entries(mods.tagCounts).filter(([, c]) => (c ?? 0) > 0);

  return (
    <div data-testid="equipment-paperdoll-tab" className="flex flex-col flex-1 overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#2f2d29] bg-[#131416] flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-[#ece3cf] font-mono-tabular">
            Equipo {mods.equippedCount}/8, bolsa {equipment.gearInventory.length}/{EQUIPMENT_BALANCE.maxInventorySize}
          </span>
          {summaryStats.map((s) => (
            <span key={s.label} className="text-[#a39e93] font-mono-tabular">
              {s.label}{' '}
              <strong className={s.val > 0 ? 'text-[#c9973e]' : s.val < 0 ? 'text-[#d9776c]' : 'text-[#a39e93]'}>
                {fmtPct(s.val)}
              </strong>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeTags.map(([tag, count]) => {
            const meta = EQUIPMENT_TAG_META[tag as keyof typeof EQUIPMENT_TAG_META];
            return meta ? (
              <span key={tag} className="font-semibold" style={{ color: meta.color }}>
                {meta.label} x{count}
              </span>
            ) : null;
          })}
          {onOpenBlacksmith && (
            <button
              type="button"
              data-testid="open-paperdoll-blacksmith"
              onClick={onOpenBlacksmith}
              className="y2k-btn-primary min-h-[44px] px-3 text-[13px] font-semibold cursor-pointer"
            >
              La forja ({equipment.craftMaterials.slag_shard ?? 0} de escoria)
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#2f2d29] overflow-y-auto safe-overlay-scroll flex-1 min-h-0">
        <section className="lg:col-span-5 p-4 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-[#c9973e]">Ranuras de equipo</span>
            <span className="text-[13px] text-[#a39e93]">Pulsa para filtrar</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {EQUIPMENT_SLOTS.map((slot) => {
              const slotMeta = EQUIPMENT_SLOT_META[slot];
              const uid = equipment.equippedGear[slot];
              const item = uid ? byUid.get(uid) : undefined;
              const tpl = item ? EQUIPMENT_TEMPLATE_MAP[item.templateId] : undefined;
              const rar = item ? EQUIPMENT_RARITY_META[item.rarity] : null;
              const toggleSlot = () => {
                setSlotFilter((prev) => (prev === slot ? 'all' : slot));
                if (item) setSelectedUid(item.uid);
              };
              return (
                <div
                  key={slot}
                  role="button"
                  tabIndex={0}
                  data-testid={`gear-slot-${slot}`}
                  onClick={toggleSlot}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSlot(); } }}
                  className="y2k-cut-sm p-2.5 border flex flex-col gap-1 transition-colors cursor-pointer text-left"
                  style={{
                    borderColor: slotFilter === slot ? '#a47c43' : rar ? rar.border : '#2f2d29',
                    backgroundColor: slotFilter === slot ? '#1a1a1b' : '#131416',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[13px]">
                    <span className="text-[#a58a5c] font-semibold">{slotMeta.label}</span>
                    {item ? <SocketPips max={item.maxSockets} sockets={item.sockets} /> : <span className="text-[#a39e93]">Vacía</span>}
                  </div>
                  {item && tpl && rar ? (
                    <>
                      <div className="font-display font-semibold text-sm leading-snug" style={{ color: rar.color }}>
                        {formatEquipmentInstanceTitle(item)}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mt-1">
                        <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[13px]">
                          {item.tags.slice(0, 2).map((t) => (
                            <span key={t} style={{ color: EQUIPMENT_TAG_META[t].color }}>
                              {EQUIPMENT_TAG_META[t].label}
                            </span>
                          ))}
                        </div>
                        {onUnequipGear && (
                          <button
                            type="button"
                            data-testid={`unequip-${slot}`}
                            onClick={(e) => { e.stopPropagation(); onUnequipGear(slot); }}
                            className="min-h-[44px] px-2.5 bg-[#1a1212] border border-[#d9776c]/60 hover:border-[#d9776c] text-[#d9776c] hover:text-[#ece3cf] text-[13px] font-semibold cursor-pointer shrink-0"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="text-[13px] text-[#a39e93] leading-snug">{slotMeta.roleDesc}</div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-7 p-4 flex flex-col gap-3 overflow-hidden">
          <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
            <button
              type="button"
              onClick={() => setSlotFilter('all')}
              className={`min-h-[44px] px-2.5 border cursor-pointer ${
                slotFilter === 'all'
                  ? 'border-[#a47c43] bg-[#1a1a1b] text-[#ece3cf] font-semibold'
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

          <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[28vh] pr-1">
            {sortedInventory.map((item) => {
              const rar = EQUIPMENT_RARITY_META[item.rarity];
              const equippedSlot = equippedSlotByUid.get(item.uid);
              const isSelected = selectedItem?.uid === item.uid;
              return (
                <div
                  key={item.uid}
                  data-testid={`gear-item-${item.uid}`}
                  onClick={() => setSelectedUid(item.uid)}
                  onMouseEnter={() => setSelectedUid(item.uid)}
                  className="y2k-cut-sm px-3 py-2 border flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors"
                  style={{
                    borderColor: isSelected ? '#a47c43' : equippedSlot ? '#6b5a3a' : '#2f2d29',
                    backgroundColor: isSelected ? '#1a1a1b' : '#131416',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: rar.color }} />
                      <span className="font-display font-semibold text-sm" style={{ color: rar.color }}>
                        {formatEquipmentInstanceTitle(item)}
                      </span>
                      <span className="text-[#a39e93]">{EQUIPMENT_SLOT_META[item.slot].label}</span>
                      <SocketPips max={item.maxSockets} sockets={item.sockets} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[13px]">
                      {item.tags.map((t) => (
                        <span key={t} style={{ color: EQUIPMENT_TAG_META[t].color }}>
                          {EQUIPMENT_TAG_META[t].label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {equippedSlot && (
                      <>
                        <span className="text-[13px] font-semibold text-[#c9973e]">
                          Equipado ({EQUIPMENT_SLOT_META[equippedSlot].label})
                        </span>
                        {onUnequipGear && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onUnequipGear(equippedSlot); }}
                            className="min-h-[44px] px-2.5 border border-[#d9776c]/60 hover:border-[#d9776c] bg-[#1a1212] text-[#d9776c] hover:text-[#ece3cf] text-[13px] font-semibold cursor-pointer"
                          >
                            Quitar
                          </button>
                        )}
                      </>
                    )}
                    {isRingSlot(item.slot) ? (
                      (['ring_1', 'ring_2'] as const).map((rSlot, idx) => {
                        const inThis = equipment.equippedGear[rSlot] === item.uid;
                        const inOther = equipment.equippedGear[rSlot === 'ring_1' ? 'ring_2' : 'ring_1'] === item.uid;
                        return (
                          <button
                            key={rSlot}
                            type="button"
                            disabled={!onEquipGear || inOther || inThis}
                            data-testid={`equip-${item.uid}-${rSlot}`}
                            onClick={(e) => { e.stopPropagation(); onEquipGear?.(item.uid, rSlot); }}
                            className={`min-h-[44px] px-2.5 text-[13px] font-semibold ${
                              inThis
                                ? 'border border-[#a47c43] bg-[#1a1a1b] text-[#c9973e] cursor-default'
                                : inOther
                                  ? 'y2k-btn-ghost opacity-40 cursor-not-allowed'
                                  : 'y2k-btn-primary cursor-pointer'
                            }`}
                          >
                            {idx === 0 ? 'Anillo I' : 'Anillo II'}
                          </button>
                        );
                      })
                    ) : !equippedSlot && (
                      <button
                        type="button"
                        disabled={!onEquipGear}
                        data-testid={`equip-${item.uid}`}
                        onClick={(e) => { e.stopPropagation(); onEquipGear?.(item.uid, item.slot); }}
                        className="y2k-btn-primary min-h-[44px] px-3 text-[13px] font-semibold cursor-pointer"
                      >
                        Equipar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedItem && comparison && (
            <div data-testid="gear-comparison-panel" className="border-t border-[#2f2d29] pt-3 flex flex-col gap-2 mt-auto text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display font-semibold text-sm text-[#ece3cf]">
                  {formatEquipmentInstanceTitle(selectedItem)}
                </span>
                <span className="text-[13px] text-[#c9973e] font-mono-tabular shrink-0">
                  Ranuras: {selectedItem.maxSockets} ({comparison.socketDiff >= 0 ? `+${comparison.socketDiff}` : comparison.socketDiff})
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-[13px]">
                {STAT_LABELS.map(({ key, label }) => {
                  const delta = comparison.deltas[key];
                  return (
                    <div key={key} className="flex justify-between gap-2">
                      <span className="text-[#a39e93]">{label}</span>
                      <span className={`font-mono-tabular ${delta > 0 ? 'text-[#c9973e] font-semibold' : delta < 0 ? 'text-[#d9776c] font-semibold' : 'text-[#a39e93]'}`}>
                        {fmtPct(delta)}
                      </span>
                    </div>
                  );
                })}
              </div>
              {(comparison.gainedTags.length > 0 || comparison.lostTags.length > 0) && (
                <div className="flex flex-wrap gap-2 text-[13px]">
                  {comparison.gainedTags.map((t) => (
                    <span key={`+${t}`} className="text-[#c9973e] font-semibold">+{EQUIPMENT_TAG_META[t].label}</span>
                  ))}
                  {comparison.lostTags.map((t) => (
                    <span key={`-${t}`} className="text-[#d9776c] font-semibold">-{EQUIPMENT_TAG_META[t].label}</span>
                  ))}
                </div>
              )}
              {comparison.candidateTriggerDesc && (
                <div className="text-[13px] text-[#c7bfae] leading-snug">
                  <strong className="text-[#c9973e] font-semibold">Efecto:</strong> {comparison.candidateTriggerDesc}
                </div>
              )}
              {currentInSlot && currentInSlot.uid !== selectedItem.uid && comparison.currentTriggerDesc && (
                <div className="text-[13px] text-[#a39e93] leading-snug">
                  <strong className="text-[#ece3cf] font-semibold">Sustituye a:</strong> {formatEquipmentInstanceTitle(currentInSlot)} — {comparison.currentTriggerDesc}
                </div>
              )}
              {selectedItem.affixes.map((afId) => {
                const af = EQUIPMENT_AFFIX_MAP[afId];
                return af ? (
                  <div key={afId} className="text-[13px] text-[#a58a5c]">
                    {af.name}: {af.shortDesc}
                  </div>
                ) : null;
              })}
              {selectedItem.sockets.map((sock, idx) => {
                const rune = isRuneId(sock) ? RUNE_MAP[sock] : null;
                return rune ? (
                  <div key={`${sock}_${idx}`} className="text-[13px]" style={{ color: rune.accentColor }}>
                    Runa: {rune.name} — {rune.ruleSummary}
                  </div>
                ) : null;
              })}
              {EQUIPMENT_TEMPLATE_MAP[selectedItem.templateId]?.tradeoffNote && (
                <div className="text-[13px] text-[#d9776c]">
                  Contrapartida: {EQUIPMENT_TEMPLATE_MAP[selectedItem.templateId]?.tradeoffNote}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
