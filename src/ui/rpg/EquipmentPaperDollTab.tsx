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

function SocketPips({ max, sockets }: { max: number; sockets: ReadonlyArray<string | null> }) {
  if (max <= 0) return <span className="text-[9px] text-[#5e6270]">0 ◇</span>;
  return (
    <span className="inline-flex items-center gap-0.5 text-[10px]" title="Ranuras de Runas (Herrero)">
      {Array.from({ length: max }, (_, idx) => (
        <span key={idx} className={sockets[idx] ? 'text-[#c9973e]' : 'text-[#6a6f7e]'}>{sockets[idx] ? '◆' : '◇'}</span>
      ))}
    </span>
  );
}

/** Y2K Persistent 8-Slot Equipment Paper Doll + Inventory & Comparison Panel (Phase 4.6A). */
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
    { label: 'DMG', val: mods.damagePct }, { label: 'CAD', val: mods.fireRatePct },
    { label: 'CRÍT', val: mods.critChanceBonus }, { label: 'CDR', val: mods.cdrPct },
    { label: 'MIT', val: mods.mitigationPct }, { label: 'VEL', val: mods.moveSpeedPct },
  ];
  const activeTags = Object.entries(mods.tagCounts).filter(([, c]) => (c ?? 0) > 0);

  return (
    <div data-testid="equipment-paperdoll-tab" className="flex flex-col flex-1 overflow-hidden">
      <div className="px-3.5 py-2 border-b border-[#2c303a] bg-[#0e1017] flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="px-1.5 py-0.5 bg-[#191c26] border border-[#c9973e]/70 text-[#e5dfd2] font-bold">
            EQUIPO {mods.equippedCount}/8 · INV {equipment.gearInventory.length}/{EQUIPMENT_BALANCE.maxInventorySize}
          </span>
          {summaryStats.map((s) => (
            <span key={s.label} className="px-1.5 py-0.5 bg-[#12141c] border border-[#2c303a] text-[#c7c2b6] tabular-nums">
              {s.label} <strong className={s.val > 0 ? 'text-[#2ea893]' : s.val < 0 ? 'text-[#f43f5e]' : 'text-[#8d887d]'}>{fmtPct(s.val)}</strong>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {activeTags.map(([tag, count]) => {
            const meta = EQUIPMENT_TAG_META[tag as keyof typeof EQUIPMENT_TAG_META];
            return meta ? (
              <span key={tag} className="px-1.5 py-0.5 border bg-[#0b0c10] font-bold" style={{ borderColor: `${meta.color}66`, color: meta.color }}>
                {meta.label} ×{count}
              </span>
            ) : null;
          })}
          {onOpenBlacksmith && (
            <button
              type="button"
              data-testid="open-paperdoll-blacksmith"
              onClick={onOpenBlacksmith}
              className="y2k-cut-sm min-h-[36px] px-2.5 py-1 border border-[#fb923c]/85 bg-[#24150a] hover:bg-[#fb923c] hover:text-[#060609] text-[#fb923c] font-bold uppercase tracking-wider cursor-pointer"
            >
              ⚒ HERRERO ({equipment.craftMaterials.slag_shard ?? 0} Esc.)
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#2c303a] overflow-y-auto safe-overlay-scroll flex-1 min-h-0">
        <section className="lg:col-span-5 p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9973e]">
            <span>01 // RANURAS DE DESPLIEGUE (8)</span>
            <span className="text-[#8d887d]">CLIC PARA FILTRAR</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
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
                  className="y2k-cut-sm p-2 border flex flex-col gap-1 transition-colors cursor-pointer text-left"
                  style={{ borderColor: slotFilter === slot ? '#e5dfd2' : rar ? rar.border : '#2f3340', backgroundColor: rar ? rar.bgTint : '#0d0f14' }}
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[9px] font-bold uppercase">
                    <span className="text-[#c9973e] truncate">{slotMeta.glyph} {slotMeta.shortLabel}</span>
                    {item ? <SocketPips max={item.maxSockets} sockets={item.sockets} /> : <span className="text-[#5e6270]">VACÍA</span>}
                  </div>
                  {item && tpl && rar ? (
                    <>
                      <div className="font-display font-bold text-[11px] uppercase leading-tight truncate" style={{ color: rar.color }}>
                        {formatEquipmentInstanceTitle(item)}
                      </div>
                      <div className="flex items-center justify-between gap-1 mt-0.5">
                        <div className="flex flex-wrap gap-1 min-w-0">
                          {item.tags.slice(0, 2).map((t) => (
                            <span key={t} className="px-1 bg-[#090a0e] border border-[#2f3340] font-mono text-[8px] uppercase" style={{ color: EQUIPMENT_TAG_META[t].color }}>
                              {EQUIPMENT_TAG_META[t].label}
                            </span>
                          ))}
                        </div>
                        {onUnequipGear && (
                          <button
                            type="button"
                            data-testid={`unequip-${slot}`}
                            onClick={(e) => { e.stopPropagation(); onUnequipGear(slot); }}
                            className="px-1.5 py-0.5 bg-[#1b1416] border border-[#f43f5e]/60 hover:border-[#f43f5e] text-[#fda4af] font-mono text-[8px] font-bold uppercase cursor-pointer shrink-0"
                          >Quitar</button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="font-mono text-[9px] text-[#7a766d] leading-snug line-clamp-2">{slotMeta.roleDesc}</div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-7 p-3.5 flex flex-col gap-2.5 overflow-hidden">
          <div className="flex flex-wrap items-center gap-1 font-mono text-[9px] font-bold uppercase">
            <button
              type="button"
              onClick={() => setSlotFilter('all')}
              className={`px-2 py-1 border cursor-pointer ${slotFilter === 'all' ? 'border-[#c9973e] bg-[#211b10] text-[#e5dfd2]' : 'border-[#2c303a] bg-[#0e1016] text-[#8d887d]'}`}
            >TODO ({equipment.gearInventory.length})</button>
            {EQUIPMENT_SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => setSlotFilter(slot)}
                className={`px-1.5 py-1 border cursor-pointer ${slotFilter === slot ? 'border-[#c9973e] bg-[#211b10] text-[#e5dfd2]' : 'border-[#2c303a] bg-[#0e1016] text-[#8d887d]'}`}
              >{EQUIPMENT_SLOT_META[slot].shortLabel}</button>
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
                  className="y2k-cut-sm px-2.5 py-1.5 border flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  style={{ borderColor: isSelected ? '#e5dfd2' : equippedSlot ? '#c9973e' : '#2e323d', backgroundColor: isSelected ? '#171a24' : '#0f1118' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-mono text-[10px]">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: rar.color }} />
                      <span className="font-display font-bold text-xs uppercase truncate" style={{ color: rar.color }}>{formatEquipmentInstanceTitle(item)}</span>
                      <span className="px-1 border border-[#323642] text-[8px] text-[#9b968a] shrink-0">{EQUIPMENT_SLOT_META[item.slot].shortLabel}</span>
                      <SocketPips max={item.maxSockets} sockets={item.sockets} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-0.5 font-mono text-[9px]">
                      {item.tags.map((t) => <span key={t} style={{ color: EQUIPMENT_TAG_META[t].color }}>#{EQUIPMENT_TAG_META[t].label}</span>)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {equippedSlot && (
                      <>
                        <span className="px-1.5 py-0.5 bg-[#211b10] border border-[#c9973e] font-mono text-[8px] font-bold text-[#fde047]">
                          EQUIPADO ({EQUIPMENT_SLOT_META[equippedSlot].shortLabel})
                        </span>
                        {onUnequipGear && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); onUnequipGear(equippedSlot); }} className="px-2 py-1 border border-[#f43f5e]/60 hover:border-[#f43f5e] text-[#fda4af] font-mono text-[9px] font-bold uppercase cursor-pointer">Quitar</button>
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
                            className={`px-1.5 py-1 border font-mono text-[9px] font-bold uppercase ${inThis ? 'border-[#c9973e] bg-[#211b10] text-[#fde047] cursor-default' : inOther ? 'border-[#2c303a] bg-[#0b0c10] text-[#4e525d] cursor-not-allowed' : 'border-[#2ea893] bg-[#0d1917] text-[#34d399] hover:bg-[#132925] cursor-pointer'}`}
                          >{idx === 0 ? 'A-I' : 'A-II'}</button>
                        );
                      })
                    ) : !equippedSlot && (
                      <button
                        type="button"
                        disabled={!onEquipGear}
                        data-testid={`equip-${item.uid}`}
                        onClick={(e) => { e.stopPropagation(); onEquipGear?.(item.uid, item.slot); }}
                        className="px-2.5 py-1 border border-[#2ea893] bg-[#0d1917] hover:bg-[#132925] text-[#34d399] font-mono text-[9px] font-bold uppercase cursor-pointer"
                      >Equipar</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedItem && comparison && (
            <div data-testid="gear-comparison-panel" className="y2k-cut-sm border border-[#343846] bg-[#0b0d13] p-2.5 flex flex-col gap-1.5 mt-auto font-mono text-[10px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-xs uppercase text-[#e5dfd2] truncate">INSPECCIÓN // {formatEquipmentInstanceTitle(selectedItem)}</span>
                <span className="text-[9px] text-[#c9973e] shrink-0">
                  Ranuras Herrero: {selectedItem.maxSockets} ◇ ({comparison.socketDiff >= 0 ? `+${comparison.socketDiff}` : comparison.socketDiff})
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 text-[9px]">
                {STAT_LABELS.map(({ key, label }) => {
                  const delta = comparison.deltas[key];
                  return (
                    <div key={key} className="bg-[#11131b] border border-[#262a35] px-1.5 py-1 flex justify-between tabular-nums">
                      <span className="text-[#8d887d]">{label}</span>
                      <span className={delta > 0 ? 'text-[#2ea893] font-bold' : delta < 0 ? 'text-[#f43f5e] font-bold' : 'text-[#6c6f7a]'}>{fmtPct(delta)}</span>
                    </div>
                  );
                })}
              </div>
              {(comparison.gainedTags.length > 0 || comparison.lostTags.length > 0) && (
                <div className="flex flex-wrap gap-1.5 text-[9px]">
                  {comparison.gainedTags.map((t) => <span key={`+${t}`} className="px-1 bg-[#0d1917] border border-[#2ea893]/70 text-[#34d399]">+{EQUIPMENT_TAG_META[t].label}</span>)}
                  {comparison.lostTags.map((t) => <span key={`-${t}`} className="px-1 bg-[#210c13] border border-[#f43f5e]/70 text-[#fda4af]">-{EQUIPMENT_TAG_META[t].label}</span>)}
                </div>
              )}
              {comparison.candidateTriggerDesc && (
                <div className="text-[10px] text-[#d6d1c4] leading-snug"><strong className="text-[#38bdf8]">EFECTO:</strong> {comparison.candidateTriggerDesc}</div>
              )}
              {currentInSlot && currentInSlot.uid !== selectedItem.uid && comparison.currentTriggerDesc && (
                <div className="text-[9px] text-[#8d887d] leading-snug"><strong>REEMPLAZA:</strong> {formatEquipmentInstanceTitle(currentInSlot)} — {comparison.currentTriggerDesc}</div>
              )}
              {selectedItem.affixes.map((afId) => {
                const af = EQUIPMENT_AFFIX_MAP[afId];
                return af ? <div key={afId} className="text-[9px] text-[#c9973e]">◆ {af.name}: {af.shortDesc}</div> : null;
              })}
              {selectedItem.sockets.map((sock, idx) => {
                const rune = isRuneId(sock) ? RUNE_MAP[sock] : null;
                return rune ? (
                  <div key={`${sock}_${idx}`} className="text-[9px]" style={{ color: rune.accentColor }}>
                    {rune.glyph} RUNA: {rune.name} — {rune.ruleSummary}
                  </div>
                ) : null;
              })}
              {EQUIPMENT_TEMPLATE_MAP[selectedItem.templateId]?.tradeoffNote && (
                <div className="text-[9px] text-[#fb7185]">⚠ {EQUIPMENT_TEMPLATE_MAP[selectedItem.templateId]?.tradeoffNote}</div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

interface TitleEquipmentModalProps extends EquipmentPaperDollTabProps {
  onClose: () => void;
}

export const TitleEquipmentModal: React.FC<TitleEquipmentModalProps> = ({ equipment, onEquipGear, onUnequipGear, onOpenBlacksmith, onClose }) => (
  <div data-testid="title-equipment-modal" className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 safe-pad-overlay bg-[#060609]/82 backdrop-blur-[2px] select-none" onClick={onClose}>
    <div className="y2k-frame y2k-frame-reticle w-full max-w-5xl max-h-[88dvh] modal-card-compact flex flex-col bg-[#0b0c10]/96 border-[#c9973e]/85 overflow-hidden" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 landscape-short-compact-header border-b border-[#32353f] bg-[#101218] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="px-1.5 py-0.5 bg-[#c9973e] text-[#060609] font-mono text-[10px] font-bold">8-SLOT</span>
          <h2 className="font-display font-bold text-sm sm:text-base uppercase tracking-[0.12em] text-[#e5dfd2] truncate">EQUIPO PERSISTENTE // ARSENAL DE DESPLIEGUE</h2>
        </div>
        <button type="button" data-testid="close-title-equipment" onClick={onClose} className="y2k-cut-sm px-2.5 py-1 border border-[#4a4e59] hover:border-[#e5dfd2] text-[#dad5c7] font-mono text-[10px] font-bold uppercase tracking-wider cursor-pointer shrink-0">
          CERRAR [ESC]
        </button>
      </div>
      <EquipmentPaperDollTab equipment={equipment} onEquipGear={onEquipGear} onUnequipGear={onUnequipGear} onOpenBlacksmith={onOpenBlacksmith} />
    </div>
  </div>
);
