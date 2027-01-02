import React, { useState } from 'react';
import type { GameController } from '../../core/GameController';
import { SOLDIER_NAME_MAX } from '../../core/narrative/narrativeMemory';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { summarizeAppearance } from '../../core/character';
import type { HudSnapshot } from '../../core/types';
import { CLASS_MAP, DEFAULT_RPG_CLASS_ID } from '../../data/classes';
import { EQUIPMENT_TEMPLATE_MAP } from '../../data/equipment';
import { HeroPreviewCanvas } from '../wardrobe/HeroPicture';
import { ClassSelectorPanel } from '../rpg/ClassSelectorPanel';
import { EquipmentPaperDollTab } from '../rpg/EquipmentPaperDollTab';

type LockerTab = 'hero' | 'gear';

const TABS: ReadonlyArray<{ id: LockerTab; label: string }> = [
  { id: 'hero', label: 'Oficio y ropa' },
  { id: 'gear', label: 'Equipo' },
];

interface LockerPanelProps {
  hud: HudSnapshot;
  controller: GameController;
  onOpenAppearance: () => void;
  onOpenBlacksmith: () => void;
}

/** The weapon in the preview: the one worn, or the one the class starts with. */
export function resolvePreviewWeapon(hud: HudSnapshot) {
  const equipment = hud.rpg?.equipment;
  const worn = equipment?.gearInventory.find((item) => item.uid === equipment.equippedGear.base_weapon);
  const template = worn ? EQUIPMENT_TEMPLATE_MAP[worn.templateId] : undefined;
  if (template?.weaponId && template.id !== 'starter_base_weapon') return template.weaponId;
  return CLASS_MAP[hud.rpg?.selectedClassId ?? DEFAULT_RPG_CLASS_ID].startingWeapon;
}

/** Tres's locker: who goes out, dressed how, and carrying what. */
export const LockerPanel: React.FC<LockerPanelProps> = ({ hud, controller, onOpenAppearance, onOpenBlacksmith }) => {
  const [tab, setTab] = useState<LockerTab>('hero');
  const solo = hud.multiplayerMode === 'solo';
  const equipment = hud.rpg?.equipment;
  const previewWeapon = resolvePreviewWeapon(hud);
  const weaponMemoryLines = controller.describeWeaponMemory(previewWeapon);

  return (
    <div data-testid="locker-panel" className="flex flex-col gap-3 text-left">
      <div className="flex gap-1.5">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            data-testid={`locker-tab-${entry.id}`}
            aria-pressed={tab === entry.id}
            onClick={() => setTab(entry.id)}
            className={`y2k-cut-sm min-h-[44px] px-4 text-sm font-bold border cursor-pointer ${
              tab === entry.id ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]' : 'bg-[#0b0c10] border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2]'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === 'hero' && (
        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-3">
          <div className="bg-[#0b0c10] border border-[#2c303a] p-3 flex md:flex-col items-center gap-3">
            <HeroPreviewCanvas
              appearance={hud.appearance}
              width={194}
              height={230}
              weapon={previewWeapon}
              classId={hud.rpg?.selectedClassId ?? DEFAULT_RPG_CLASS_ID}
              className="shrink-0"
            />
            <div className="flex-1 flex flex-col gap-2 md:text-center">
              <span className="text-sm text-[#e5dfd2]">{summarizeAppearance(hud.appearance)}</span>
              {weaponMemoryLines.length > 0 && (
                <div data-testid="locker-weapon-memory" className="text-xs italic text-[#b7b0a2] leading-snug space-y-0.5">
                  {weaponMemoryLines.map((line) => (
                    <p key={line} className="m-0">{line}</p>
                  ))}
                </div>
              )}
              <label className="flex flex-col gap-1 text-xs text-[#9b968a] text-left">
                Nombre de la chapa
                <input
                  data-testid="soldier-name-input"
                  defaultValue={getNarrativeMemory().soldierName ?? ''}
                  placeholder="Tres"
                  maxLength={SOLDIER_NAME_MAX}
                  onChange={(e) => controller.setSoldierName(e.target.value)}
                  onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
                  className="min-h-[44px] px-2 bg-[#0b0c10] border border-[#3a3e47] text-base text-[#e5dfd2]"
                />
              </label>
              {solo && (
                <button type="button" data-testid="open-customizer-button" onClick={onOpenAppearance} className="y2k-btn-ghost min-h-[44px] px-3 border-[#c9973e]/75 text-sm font-bold cursor-pointer">
                  Vestir a Tres
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {!solo && <p className="m-0 text-sm text-[#c9973e]">En cooperativo entras como vienes. El oficio se elige en la sala.</p>}
            <ClassSelectorPanel rpg={hud.rpg} appearance={hud.appearance} onSelectClass={solo ? (classId) => controller.selectRpgClass(classId) : undefined} />
          </div>
        </div>
      )}

      {tab === 'gear' && equipment && (
        <EquipmentPaperDollTab
          equipment={equipment}
          onEquipGear={(uid, slot) => controller.equipRpgGear(uid, slot)}
          onUnequipGear={(slot) => controller.unequipRpgGear(slot)}
          onOpenBlacksmith={onOpenBlacksmith}
        />
      )}
    </div>
  );
};
