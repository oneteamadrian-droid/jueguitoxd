import React, { useEffect, useState } from 'react';
import type { HudSnapshot } from '../core/types';
import type { EquipmentSlot } from '../data/equipment';
import { RELIC_RARITY_META, RELIC_TAG_LABELS, type RelicTag } from '../data/relics';
import type { RpgAbilityModId, RpgAttributeId } from '../data/rpgCore';
import { WEAPON_MECHANIC_LABELS, WEAPON_META_MAP, WEAPON_RARITY_META } from '../data/weapons';
import { CharacterSheetTab } from './rpg/CharacterSheetTab';
import { BuildSynergyPanel } from './rpg/BuildSynergyPanel';
import { EquipmentPaperDollTab } from './rpg/EquipmentPaperDollTab';
import { RunRouteMapPanel } from './rpg/RunRouteMapModal';
import { SkillTreeTab } from './rpg/SkillTreeTab';
import { stepTab, useModalNav } from './useGamepadUi';
import { isOnlineMode } from '../systems/localCoop';

const MAIN_TABS = ['build', 'character', 'skills', 'equipment', 'route'] as const;
export type InspectorMainTab = (typeof MAIN_TABS)[number];

interface BuildInspectorDrawerProps {
  hud: HudSnapshot;
  initialTab?: InspectorMainTab;
  onAllocateAttribute: (attr: RpgAttributeId) => void;
  onSelectAbilityMod: (modId: RpgAbilityModId) => void;
  onAllocateSkill: (nodeId: string) => void;
  onResetSkills: () => void;
  onEquipGear?: (uid: string, targetSlot?: EquipmentSlot) => void;
  onUnequipGear?: (slot: EquipmentSlot) => void;
  onOpenBlacksmith?: () => void;
  onVoteDoor?: (doorId: string) => void;
  onClose: () => void;
}

type BuildSubTab = 'relics' | 'synergies' | 'stats';

const ALL_TAGS: readonly RelicTag[] = [
  'fire', 'poison', 'frost', 'chain', 'bounce', 'split', 'crit', 'dash', 'orbit', 'vampiric', 'explosive', 'glass',
];

function nextTagThreshold(count: number): number {
  return count < 2 ? 2 : count < 4 ? 4 : 6;
}

/**
 * Y2K Industrial / Cyber-Oculto [TAB] Inspector Drawer with 5 clean tabs:
 * 1. BUILD (equipped weapons w/ affixes & evolution, relics, active sets, synergies, effective stats)
 * 2. PERSONAJE RPG (Level, XP, 5 spendable attributes, active bonuses, 3 factions, masteries, Pulso mods)
 * 3. HABILIDADES (Class active [Q], 3 specialization branches, 12 unlockable nodes & 100% Respec)
 * 4. EQUIPO (8-slot persistent gear paper doll, inventory & side-by-side delta comparison)
 * 5. RUTA (Interactive Act Route DAG, biome history, co-op door voting).
 */
export const BuildInspectorDrawer: React.FC<BuildInspectorDrawerProps> = ({
  hud,
  initialTab = 'build',
  onAllocateAttribute,
  onSelectAbilityMod,
  onAllocateSkill,
  onResetSkills,
  onEquipGear,
  onUnequipGear,
  onOpenBlacksmith,
  onVoteDoor,
  onClose,
}) => {
  const [mainTab, setMainTab] = useState<InspectorMainTab>(initialTab);
  const [mobileTab, setMobileTab] = useState<BuildSubTab>('relics');
  const navRef = useModalNav('build-inspector-drawer', onClose, { onTabSwitch: (dir) => setMainTab((tab) => stepTab(MAIN_TABS, tab, dir)) });
  useEffect(() => {
    setMainTab(initialTab);
  }, [initialTab]);

  const { relics, tagSynergies, activeSynergies, heroStats, pet, curses, rpg, actRoute } = hud;
  const sortedTags = [...ALL_TAGS].sort((a, b) => (heroStats.tagCounts[b] ?? 0) - (heroStats.tagCounts[a] ?? 0));
  const visibleTags = sortedTags.filter((tag, idx) => (heroStats.tagCounts[tag] ?? 0) > 0 || idx < 6);
  const unspent = rpg?.unspentPoints ?? 0;
  const skillPts = rpg?.skillPointsAvailable ?? 0;

  const statRows: Array<{ label: string; value: string; accent?: string }> = [
    { label: 'Daño', value: `${heroStats.damageMultPct}%`, accent: '#ece3cf' },
    { label: 'Probabilidad de crítico', value: `${heroStats.critChancePct}%`, accent: '#c9973e' },
    { label: 'Daño crítico', value: `x${heroStats.critMult.toFixed(2)}`, accent: '#c9973e' },
    { label: 'Cadencia', value: `${heroStats.fireRatePct}%`, accent: '#ece3cf' },
    { label: 'Velocidad', value: `${heroStats.moveSpeed}`, accent: '#ece3cf' },
    { label: 'Recarga de esquiva', value: `${heroStats.dashCooldownSec.toFixed(2)} s`, accent: '#c7bfae' },
    { label: 'Recarga de pulso [C]', value: `${heroStats.abilityCooldownSec.toFixed(1)} s`, accent: '#c9973e' },
    { label: 'Perforación', value: `${heroStats.pierceCount}`, accent: '#ece3cf' },
    { label: 'Rebotes', value: `${heroStats.ricochetCount}`, accent: '#ece3cf' },
    { label: 'Regeneración de maná', value: `${heroStats.manaRegen.toFixed(1)}/s`, accent: '#c7bfae' },
    {
      label: 'Maldiciones',
      value: `${heroStats.hasManaShield ? 'Escudo de maná, ' : ''}${curses === 1 ? '1 maldición' : `${curses} maldiciones`}`,
      accent: curses > 0 ? '#d9776c' : '#c7bfae',
    },
    ...(heroStats.extraDamageTaken > 0
      ? [{ label: 'Daño recibido', value: `+${heroStats.extraDamageTaken} adicional`, accent: '#d9776c' }]
      : []),
  ];

  return (
    <div
      data-testid="build-inspector-drawer"
      className="fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-6 safe-pad-overlay bg-[#05060b]/84 select-none"
      onClick={onClose}
    >
      <div
        ref={navRef}
        className="crucible-modal-shell w-full max-w-5xl max-h-[86dvh] modal-card-compact flex flex-col overflow-hidden text-[#ece3cf]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3 pb-2.5 landscape-short-compact-header border-b border-[#2f2d29] shrink-0">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-[#c9973e]">Expedición [Tab]</div>
            <h2 className="m-0 font-display font-semibold text-[22px] text-[#ece3cf] mt-0.5">
              Etapa {hud.floorNumber}, sala {hud.roomInStage}/{hud.roomsInCurrentStage}
            </h2>
          </div>
          <button
            type="button"
            data-testid="close-build-drawer"
            onClick={onClose}
            className="y2k-btn-ghost min-w-[44px] min-h-[44px] px-3 text-sm cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>

        <div className="flex border-b border-[#2f2d29] bg-[#0e0f11] text-sm font-semibold overflow-x-auto shrink-0">
          <button
            type="button"
            data-testid="tab-build"
            onClick={() => setMainTab('build')}
            className={`flex-1 min-h-[44px] px-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mainTab === 'build'
                ? 'border-[#c9973e] bg-[#1a1a1b] text-[#ece3cf]'
                : 'border-transparent text-[#a39e93] hover:text-[#ece3cf]'
            }`}
          >
            Lo que llevas ({relics.length})
          </button>
          <button
            type="button"
            data-testid="tab-character"
            onClick={() => setMainTab('character')}
            className={`flex-1 min-h-[44px] px-3 border-b-2 transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
              mainTab === 'character'
                ? 'border-[#c9973e] bg-[#1a1a1b] text-[#ece3cf]'
                : 'border-transparent text-[#a39e93] hover:text-[#ece3cf]'
            }`}
          >
            <span>Personaje (nivel {rpg?.level ?? 1})</span>
            {unspent > 0 && (
              <span className="px-1.5 py-0.5 bg-[#33270f] border border-[#a47c43] text-[#c9973e] text-[13px] font-semibold font-mono-tabular">
                +{unspent}
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="tab-skills"
            onClick={() => setMainTab('skills')}
            className={`flex-1 min-h-[44px] px-3 border-b-2 transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
              mainTab === 'skills'
                ? 'border-[#c9973e] bg-[#1a1a1b] text-[#ece3cf]'
                : 'border-transparent text-[#a39e93] hover:text-[#ece3cf]'
            }`}
          >
            <span>Habilidades</span>
            {skillPts > 0 && (
              <span
                data-testid="tab-skills-badge"
                className="px-1.5 py-0.5 bg-[#33270f] border border-[#a47c43] text-[#c9973e] text-[13px] font-semibold font-mono-tabular"
              >
                +{skillPts}
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="tab-equipment"
            onClick={() => setMainTab('equipment')}
            className={`flex-1 min-h-[44px] px-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mainTab === 'equipment'
                ? 'border-[#c9973e] bg-[#1a1a1b] text-[#ece3cf]'
                : 'border-transparent text-[#a39e93] hover:text-[#ece3cf]'
            }`}
          >
            Equipo ({rpg?.equipment?.modifiers.equippedCount ?? 0}/8)
          </button>
          <button
            type="button"
            data-testid="tab-route"
            onClick={() => setMainTab('route')}
            className={`flex-1 min-h-[44px] px-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mainTab === 'route'
                ? 'border-[#c9973e] bg-[#1a1a1b] text-[#ece3cf]'
                : 'border-transparent text-[#a39e93] hover:text-[#ece3cf]'
            }`}
          >
            Ruta [M]
          </button>
        </div>

        {mainTab === 'character' && rpg && (
          <CharacterSheetTab
            rpg={rpg}
            onAllocateAttribute={onAllocateAttribute}
            onSelectAbilityMod={onSelectAbilityMod}
          />
        )}

        {mainTab === 'skills' && rpg && (
          <SkillTreeTab
            rpg={rpg}
            onAllocateSkill={onAllocateSkill}
            onResetSkills={onResetSkills}
          />
        )}

        {mainTab === 'equipment' && rpg?.equipment && (
          <EquipmentPaperDollTab
            equipment={rpg.equipment}
            onEquipGear={onEquipGear}
            onUnequipGear={onUnequipGear}
            onOpenBlacksmith={onOpenBlacksmith}
          />
        )}

        {mainTab === 'route' && actRoute && (
          <RunRouteMapPanel
            actRoute={actRoute}
            isMultiplayer={isOnlineMode(hud.multiplayerMode)}
            onVoteDoor={onVoteDoor}
          />
        )}

        {mainTab === 'build' && (
          <>
            <div className="flex md:hidden border-b border-[#2f2d29] bg-[#131416] text-[13px] font-semibold shrink-0">
              {([
                ['relics', `Reliquias (${relics.length})`],
                ['synergies', `Sinergias (${tagSynergies.length + activeSynergies.length})`],
                ['stats', 'Datos y controles'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMobileTab(key)}
                  className={`flex-1 min-h-[44px] px-2 border-b-2 transition-colors ${
                    mobileTab === key ? 'border-[#c9973e] text-[#ece3cf] bg-[#1a1a1b]' : 'border-transparent text-[#a39e93]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#2f2d29] overflow-y-auto safe-overlay-scroll flex-1 min-h-0">
              <section className={`p-4 flex flex-col gap-2.5 ${mobileTab !== 'relics' ? 'hidden md:flex' : 'flex'}`}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-[#c9973e]">Reliquias ({relics.length})</span>
                  <span className="text-[13px] text-[#a58a5c] font-mono-tabular">{hud.gold} de oro</span>
                </div>

                {rpg && rpg.activeRelicSets.length > 0 && (
                  <div className="flex flex-col gap-2 mb-1">
                    {rpg.activeRelicSets.map((set) => (
                      <div
                        key={set.id}
                        className="y2k-cut-sm bg-[#131416] border px-3 py-2 text-[13px]"
                        style={{ borderColor: set.accentColor }}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold" style={{ color: set.accentColor }}>
                          <span>Conjunto: {set.name}</span>
                          <span className="font-mono-tabular">{set.ownedPieces}/{set.totalPieces}</span>
                        </div>
                        {set.activeSummaries.map((s) => (
                          <div key={s} className="text-[13px] text-[#c7bfae] mt-0.5 leading-snug">{s}</div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {relics.length === 0 ? (
                  <div className="border border-[#2f2d29] bg-[#131416] p-3 text-[13px] text-[#a39e93] leading-relaxed">
                    Sin reliquias todavía. Derrota jefes, abre salas secretas o compra una reliquia sellada.
                  </div>
                ) : (
                  <div className="flex flex-col divide-y divide-[#2f2d29] overflow-y-auto pr-1 max-h-[52vh]">
                    {relics.map((relic) => {
                      const rarity = RELIC_RARITY_META[relic.rarity];
                      return (
                        <div key={relic.id} className="py-2.5 first:pt-0 flex flex-col gap-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="font-display font-semibold text-sm text-[#ece3cf]">
                              {relic.name}
                            </span>
                            <span className="text-[13px] font-semibold shrink-0" style={{ color: rarity.color }}>
                              {rarity.label}{relic.stacks > 1 ? ` x${relic.stacks}` : ''}
                            </span>
                          </div>
                          <p className="m-0 text-[13px] text-[#c7bfae] leading-snug">{relic.shortDesc}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className={`p-4 flex flex-col gap-3 ${mobileTab !== 'synergies' ? 'hidden md:flex' : 'flex'}`}>
                <div className="text-sm font-semibold text-[#c9973e]">
                  Sinergias y armas
                </div>

                <BuildSynergyPanel matrix={rpg?.synergyMatrix} />

                {tagSynergies.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {tagSynergies.map((syn) => (
                      <div key={syn.id} className="y2k-cut-sm bg-[#131416] border px-3 py-2" style={{ borderColor: syn.accentColor }}>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
                          <span style={{ color: syn.accentColor }}>{syn.name}</span>
                          <span className="text-[13px] font-normal text-[#c7bfae]">{syn.requirementLabel}</span>
                        </div>
                        <p className="m-0 text-[13px] text-[#c7bfae] mt-0.5 leading-snug">{syn.shortDesc}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {visibleTags.map((tag) => {
                    const count = heroStats.tagCounts[tag] ?? 0;
                    const target = nextTagThreshold(count);
                    const pct = Math.min(100, Math.round((count / target) * 100));
                    const unlocked = count >= 2;
                    return (
                      <div key={tag} className="py-1">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className={unlocked ? 'text-[#ece3cf] font-semibold' : 'text-[#a39e93]'}>
                            {RELIC_TAG_LABELS[tag]}
                          </span>
                          <span className={`font-mono-tabular ${unlocked ? 'text-[#c9973e] font-semibold' : 'text-[#a39e93]'}`}>
                            {count}/{target}
                          </span>
                        </div>
                        <div className="h-1 mt-1 bg-[#1a1a1b] overflow-hidden">
                          <div className="h-full" style={{ width: `${pct}%`, backgroundColor: unlocked ? '#c9973e' : '#3a352c' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-[#2f2d29]">
                  <div className="text-sm font-semibold text-[#c9973e] mb-2">
                    Armas ({hud.unlockedWeapons.length}/2)
                  </div>
                  <div className="flex flex-col gap-2">
                    {hud.unlockedWeapons.map((wid) => {
                      const wm = WEAPON_META_MAP[wid];
                      const rarity = WEAPON_RARITY_META[wm.rarity];
                      const rolled = rpg?.weaponItems[wid];
                      const forgeLvl = hud.weaponLevels[wid] ?? 0;
                      return (
                        <div
                          key={wid}
                          className="y2k-cut-sm bg-[#131416] border px-3 py-2"
                          style={{ borderColor: wid === hud.activeWeapon ? '#a47c43' : '#2f2d29' }}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="font-display text-sm font-semibold text-[#ece3cf]">
                              {rolled?.displayTitle ?? wm.name} {forgeLvl > 0 ? `+${forgeLvl}` : ''}
                            </span>
                            <span className="text-[13px] font-semibold shrink-0" style={{ color: rarity.color }}>
                              {rolled?.tier ?? rarity.label}
                            </span>
                          </div>
                          <div className="text-[13px] text-[#a39e93] mt-0.5">
                            {WEAPON_MECHANIC_LABELS[wm.mechanic]}. Origen: {rolled?.originLabel ?? 'Estándar'}
                          </div>
                          {rolled && rolled.affixLabels.length > 0 && (
                            <div className="mt-1 flex flex-col gap-0.5 text-[13px] text-[#c7bfae]">
                              {rolled.affixLabels.map((af) => <div key={af}>+ {af}</div>)}
                            </div>
                          )}
                          {rolled?.curseNote && (
                            <div className="text-[13px] text-[#d9776c] mt-0.5">{rolled.curseNote}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {pet && (
                  <div className="pt-2 border-t border-[#2f2d29]">
                    <div className="text-sm font-semibold text-[#ece3cf]">Compañero: {pet.name}</div>
                    <div className="text-[13px] text-[#a39e93] mt-0.5">{pet.abilityLabel}</div>
                  </div>
                )}
              </section>

              <section className={`p-4 flex flex-col gap-3 ${mobileTab !== 'stats' ? 'hidden md:flex' : 'flex'}`}>
                <div className="text-sm font-semibold text-[#c9973e]">
                  Estadísticas
                </div>
                <div className="flex flex-col divide-y divide-[#2f2d29]">
                  {statRows.map((row) => (
                    <div key={row.label} className="py-1.5 first:pt-0 flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="text-[#a39e93]">{row.label}</span>
                      <span className="font-mono-tabular font-semibold" style={{ color: row.accent ?? '#ece3cf' }}>
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-auto pt-3 border-t border-[#2f2d29]">
                  <div className="text-sm font-semibold text-[#a58a5c] mb-2">
                    Controles
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[13px] text-[#c7bfae]">
                    <span><strong className="text-[#ece3cf] font-semibold">[WASD]</strong> Moverse</span>
                    <span><strong className="text-[#ece3cf] font-semibold">Clic izq.</strong> Disparar</span>
                    <span><strong className="text-[#ece3cf] font-semibold">Clic der.</strong> Espada</span>
                    <span><strong className="text-[#ece3cf] font-semibold">[Espacio]</strong> Esquivar</span>
                    <span><strong className="text-[#c9973e] font-semibold">[Q]</strong> Habilidad de oficio</span>
                    <span><strong className="text-[#c9973e] font-semibold">[C]</strong> Pulso</span>
                    <span><strong className="text-[#ece3cf] font-semibold">[E]</strong> Interactuar</span>
                    <span><strong className="text-[#ece3cf] font-semibold">[Tab]</strong> Este panel</span>
                    <span><strong className="text-[#c9973e] font-semibold">[M]</strong> Mapa de ruta</span>
                    <span><strong className="text-[#ece3cf] font-semibold">[T]</strong> Radio (mantén)</span>
                  </div>
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
