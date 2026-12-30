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

export type InspectorMainTab = 'build' | 'character' | 'skills' | 'equipment' | 'route';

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
  useEffect(() => {
    setMainTab(initialTab);
  }, [initialTab]);

  const { relics, tagSynergies, activeSynergies, heroStats, pet, curses, rpg, actRoute } = hud;
  const sortedTags = [...ALL_TAGS].sort((a, b) => (heroStats.tagCounts[b] ?? 0) - (heroStats.tagCounts[a] ?? 0));
  const visibleTags = sortedTags.filter((tag, idx) => (heroStats.tagCounts[tag] ?? 0) > 0 || idx < 6);
  const unspent = rpg?.unspentPoints ?? 0;
  const skillPts = rpg?.skillPointsAvailable ?? 0;

  const statRows: Array<{ label: string; value: string; accent?: string }> = [
    { label: 'DAÑO EFECTIVO', value: `${heroStats.damageMultPct}%`, accent: '#e5dfd2' },
    { label: 'PROB. CRÍTICO', value: `${heroStats.critChancePct}%`, accent: '#c9973e' },
    { label: 'MULT. CRÍTICO', value: `x${heroStats.critMult.toFixed(2)}`, accent: '#c9973e' },
    { label: 'CADENCIA', value: `${heroStats.fireRatePct}%`, accent: '#e5dfd2' },
    { label: 'VELOCIDAD', value: `${heroStats.moveSpeed}`, accent: '#e5dfd2' },
    { label: 'CD DASH', value: `${heroStats.dashCooldownSec.toFixed(2)}s`, accent: '#c26c38' },
    { label: 'CD PULSO [C]', value: `${heroStats.abilityCooldownSec.toFixed(1)}s`, accent: '#c9973e' },
    { label: 'PERFORACIÓN', value: `${heroStats.pierceCount}`, accent: '#38bdf8' },
    { label: 'REBOTES', value: `${heroStats.ricochetCount}`, accent: '#38bdf8' },
    { label: 'REG. MANÁ', value: `${heroStats.manaRegen.toFixed(1)}/s`, accent: '#d6d1c4' },
    {
      label: 'ESCUDO / MALD.',
      value: `${heroStats.hasManaShield ? 'MANÁ-SHD · ' : ''}${curses} MLD`,
      accent: curses > 0 ? '#d92638' : '#2ea893',
    },
    ...(heroStats.extraDamageTaken > 0
      ? [{ label: 'DAÑO RECIBIDO', value: `+${heroStats.extraDamageTaken} EXTRA`, accent: '#d92638' }]
      : []),
  ];

  return (
    <div
      data-testid="build-inspector-drawer"
      className="fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-6 safe-pad-overlay bg-[#060609]/78 backdrop-blur-[2px] select-none"
      onClick={onClose}
    >
      <div
        className="y2k-frame y2k-frame-reticle w-full max-w-5xl max-h-[86dvh] modal-card-compact flex flex-col bg-[#0b0c10]/96 border-[#c9973e]/80 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 landscape-short-compact-header border-b border-[#32353f] bg-[#101218] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-1.5 py-0.5 bg-[#c9973e] text-[#060609] font-mono text-[10px] font-bold">TAB</span>
            <h2 className="font-display font-bold text-sm sm:text-base uppercase tracking-[0.12em] text-[#e5dfd2] truncate">
              TERMINAL TÁCTICA // ETAPA {hud.floorNumber} · SALA {hud.roomInStage}/{hud.roomsInCurrentStage}
            </h2>
          </div>
          <button
            type="button"
            data-testid="close-build-drawer"
            onClick={onClose}
            className="y2k-cut-sm px-2.5 py-1 border border-[#4a4e59] hover:border-[#e5dfd2] text-[#dad5c7] hover:text-[#e5dfd2] font-mono text-[10px] font-bold uppercase tracking-wider cursor-pointer shrink-0"
          >
            CERRAR [TAB]
          </button>
        </div>

        {/* 5 Pestañas Principales Y2K */}
        <div className="flex border-b border-[#32353f] bg-[#0d0f15] font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider overflow-x-auto shrink-0">
          <button
            type="button"
            data-testid="tab-build"
            onClick={() => setMainTab('build')}
            className={`flex-1 py-2.5 px-2.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mainTab === 'build'
                ? 'border-[#c9973e] bg-[#171923] text-[#e5dfd2]'
                : 'border-transparent text-[#8d887d] hover:text-[#d6d1c4]'
            }`}
          >
            01 // BUILD ({relics.length})
          </button>
          <button
            type="button"
            data-testid="tab-character"
            onClick={() => setMainTab('character')}
            className={`flex-1 py-2.5 px-2.5 border-b-2 transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
              mainTab === 'character'
                ? 'border-[#c9973e] bg-[#171923] text-[#e5dfd2]'
                : 'border-transparent text-[#8d887d] hover:text-[#d6d1c4]'
            }`}
          >
            <span>02 // RPG · NVL {rpg?.level ?? 1}</span>
            {unspent > 0 && (
              <span className="px-1.5 py-0.5 bg-[#c9973e] text-[#060609] text-[9px] font-extrabold animate-pulse">
                +{unspent}
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="tab-skills"
            onClick={() => setMainTab('skills')}
            className={`flex-1 py-2.5 px-2.5 border-b-2 transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
              mainTab === 'skills'
                ? 'border-[#c9973e] bg-[#171923] text-[#e5dfd2]'
                : 'border-transparent text-[#8d887d] hover:text-[#d6d1c4]'
            }`}
          >
            <span>03 // HABILIDADES</span>
            {skillPts > 0 && (
              <span
                data-testid="tab-skills-badge"
                className="px-1.5 py-0.5 bg-[#fde047] text-[#060609] text-[9px] font-extrabold animate-pulse"
              >
                +{skillPts}
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="tab-equipment"
            onClick={() => setMainTab('equipment')}
            className={`flex-1 py-2.5 px-2.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mainTab === 'equipment'
                ? 'border-[#c9973e] bg-[#171923] text-[#e5dfd2]'
                : 'border-transparent text-[#8d887d] hover:text-[#d6d1c4]'
            }`}
          >
            04 // EQUIPO ({rpg?.equipment?.modifiers.equippedCount ?? 0}/8)
          </button>
          <button
            type="button"
            data-testid="tab-route"
            onClick={() => setMainTab('route')}
            className={`flex-1 py-2.5 px-2.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mainTab === 'route'
                ? 'border-[#c9973e] bg-[#171923] text-[#e5dfd2]'
                : 'border-transparent text-[#8d887d] hover:text-[#d6d1c4]'
            }`}
          >
            05 // RUTA [M]
          </button>
        </div>

        {/* Pestaña 2: Personaje RPG */}
        {mainTab === 'character' && rpg && (
          <CharacterSheetTab
            rpg={rpg}
            onAllocateAttribute={onAllocateAttribute}
            onSelectAbilityMod={onSelectAbilityMod}
          />
        )}

        {/* Pestaña 3: Árbol de Habilidades y Especializaciones */}
        {mainTab === 'skills' && rpg && (
          <SkillTreeTab
            rpg={rpg}
            onAllocateSkill={onAllocateSkill}
            onResetSkills={onResetSkills}
          />
        )}

        {/* Pestaña 4: Equipo Persistente de 8 Ranuras */}
        {mainTab === 'equipment' && rpg?.equipment && (
          <EquipmentPaperDollTab
            equipment={rpg.equipment}
            onEquipGear={onEquipGear}
            onUnequipGear={onUnequipGear}
            onOpenBlacksmith={onOpenBlacksmith}
          />
        )}

        {/* Pestaña 5: Grafo de Ruta */}
        {mainTab === 'route' && actRoute && (
          <RunRouteMapPanel
            actRoute={actRoute}
            isMultiplayer={hud.multiplayerMode !== 'solo'}
            onVoteDoor={onVoteDoor}
          />
        )}

        {/* Pestaña 1: Build (Reliquias, Sets, Sinergias, Armamento con afijos, Stats efectivos) */}
        {mainTab === 'build' && (
          <>
            <div className="flex md:hidden border-b border-[#32353f] bg-[#0d0f14] font-mono text-[10px] font-bold uppercase shrink-0">
              {([
                ['relics', `Reliquias (${relics.length})`],
                ['synergies', `Sinergias (${tagSynergies.length + activeSynergies.length})`],
                ['stats', 'Stats & Teclas'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMobileTab(key)}
                  className={`flex-1 py-2 border-b-2 transition-colors ${
                    mobileTab === key ? 'border-[#c9973e] text-[#e5dfd2] bg-[#161922]' : 'border-transparent text-[#8d887d]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#2c303a] overflow-y-auto safe-overlay-scroll flex-1 min-h-0">
              {/* Columna 1: Reliquias y Sets Activos */}
              <section className={`p-3.5 flex flex-col gap-2 ${mobileTab !== 'relics' ? 'hidden md:flex' : 'flex'}`}>
                <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[#c9973e]">
                  <span>01 // RELIQUIAS ({relics.length})</span>
                  <span className="text-[#8d887d]">{hud.gold} AU</span>
                </div>

                {rpg && rpg.activeRelicSets.length > 0 && (
                  <div className="flex flex-col gap-1.5 mb-1">
                    {rpg.activeRelicSets.map((set) => (
                      <div
                        key={set.id}
                        className="y2k-cut-sm bg-[#14131c] border px-2 py-1.5 font-mono text-[10px]"
                        style={{ borderColor: set.accentColor }}
                      >
                        <div className="flex items-center justify-between font-bold" style={{ color: set.accentColor }}>
                          <span>{set.glyph} SET: {set.name}</span>
                          <span>{set.ownedPieces}/{set.totalPieces}</span>
                        </div>
                        {set.activeSummaries.map((s) => (
                          <div key={s} className="text-[9px] text-[#d6d1c4] mt-0.5">{s}</div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {relics.length === 0 ? (
                  <div className="y2k-cut-sm border border-dashed border-[#343843] bg-[#0e1015] p-3 text-xs font-mono text-[#8d887d] leading-relaxed">
                    Sin reliquias activas todavía. Derrota Jefes, abre Salas Secretas o compra una Reliquia Sellada.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 overflow-y-auto pr-1 max-h-[52vh]">
                    {relics.map((relic) => {
                      const rarity = RELIC_RARITY_META[relic.rarity];
                      return (
                        <div
                          key={relic.id}
                          className="y2k-cut-sm bg-[#101218] border p-2.5 flex items-start gap-2.5"
                          style={{ borderColor: rarity.border }}
                        >
                          <div
                            className="w-8 h-8 shrink-0 flex items-center justify-center border bg-[#07080b] text-sm font-bold"
                            style={{ borderColor: rarity.border, color: relic.accentColor }}
                          >
                            {relic.glyph}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-display font-bold text-xs uppercase text-[#e5dfd2] truncate">
                                {relic.name}
                              </span>
                              <span className="font-mono text-[10px] font-bold shrink-0" style={{ color: rarity.color }}>
                                {rarity.label.toUpperCase()}{relic.stacks > 1 ? ` ×${relic.stacks}` : ''}
                              </span>
                            </div>
                            <p className="text-[11px] font-mono text-[#a39e93] leading-snug mt-1">{relic.shortDesc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Columna 2: Sinergias & Armamento con Afijos/Evolución */}
              <section className={`p-3.5 flex flex-col gap-3 ${mobileTab !== 'synergies' ? 'hidden md:flex' : 'flex'}`}>
                <div className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[#c9973e]">
                  02 // SINERGIAS Y ARSENAL
                </div>

                <BuildSynergyPanel matrix={rpg?.synergyMatrix} />

                {tagSynergies.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {tagSynergies.map((syn) => (
                      <div key={syn.id} className="y2k-cut-sm bg-[#12141b] border px-2.5 py-2" style={{ borderColor: syn.accentColor }}>
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-bold uppercase">
                          <span style={{ color: syn.accentColor }}>{syn.glyph} {syn.name}</span>
                          <span className="text-[9px] text-[#c7c2b6]">{syn.requirementLabel}</span>
                        </div>
                        <p className="text-[10px] font-mono text-[#b5b0a4] mt-0.5 leading-snug">{syn.shortDesc}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  {visibleTags.map((tag) => {
                    const count = heroStats.tagCounts[tag] ?? 0;
                    const target = nextTagThreshold(count);
                    const pct = Math.min(100, Math.round((count / target) * 100));
                    const unlocked = count >= 2;
                    return (
                      <div key={tag} className={`y2k-cut-sm px-2 py-1 border bg-[#0e1015] ${unlocked ? 'border-[#c9973e]/80' : 'border-[#2c303a]'}`}>
                        <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                          <span className={unlocked ? 'text-[#e5dfd2]' : 'text-[#8d887d]'}>{RELIC_TAG_LABELS[tag]}</span>
                          <span className={unlocked ? 'text-[#c9973e]' : 'text-[#6c6962]'}>{count}/{target}</span>
                        </div>
                        <div className="h-1 mt-1 bg-[#181a22] overflow-hidden">
                          <div className="h-full" style={{ width: `${pct}%`, backgroundColor: unlocked ? '#c9973e' : '#575c6a' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <div className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[#c9973e] mb-1.5">
                    ARMAMENTO EQUIPADO ({hud.unlockedWeapons.length}/2)
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {hud.unlockedWeapons.map((wid) => {
                      const wm = WEAPON_META_MAP[wid];
                      const rarity = WEAPON_RARITY_META[wm.rarity];
                      const rolled = rpg?.weaponItems[wid];
                      const forgeLvl = hud.weaponLevels[wid] ?? 0;
                      return (
                        <div
                          key={wid}
                          className="y2k-cut-sm bg-[#0e1015] border px-2 py-1.5"
                          style={{ borderColor: wid === hud.activeWeapon ? rarity.color : '#2c303a' }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-xs font-bold uppercase text-[#e5dfd2] truncate">
                              {rolled?.displayTitle ?? wm.name} {forgeLvl > 0 ? `+${forgeLvl}` : ''}
                            </span>
                            <span className="font-mono text-[9px] font-bold uppercase px-1 border shrink-0" style={{ color: rarity.color, borderColor: `${rarity.color}66` }}>
                              {rolled?.tier ?? rarity.label}
                            </span>
                          </div>
                          <div className="font-mono text-[9px] text-[#9b968a] mt-0.5">
                            {WEAPON_MECHANIC_LABELS[wm.mechanic]} · Origen: {rolled?.originLabel ?? 'Estándar'}
                          </div>
                          {rolled && rolled.affixLabels.length > 0 && (
                            <div className="mt-1 flex flex-col gap-0.5 font-mono text-[9px] text-[#38bdf8]">
                              {rolled.affixLabels.map((af) => <div key={af}>+ {af}</div>)}
                            </div>
                          )}
                          {rolled?.curseNote && (
                            <div className="font-mono text-[9px] text-[#fb7185] mt-0.5">☠ {rolled.curseNote}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {pet && (
                  <div className="y2k-cut-sm bg-[#101218] border border-[#4a4e59] border-l-2 border-l-[#c9973e] px-2.5 py-2">
                    <div className="text-[10px] font-mono font-bold uppercase text-[#e5dfd2]">COMPAÑERO // {pet.name}</div>
                    <div className="text-[11px] font-mono text-[#9b968a] mt-0.5">{pet.abilityLabel}</div>
                  </div>
                )}
              </section>

              {/* Columna 3: Stats Efectivos & Controles */}
              <section className={`p-3.5 flex flex-col gap-3 ${mobileTab !== 'stats' ? 'hidden md:flex' : 'flex'}`}>
                <div className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[#c9973e]">
                  03 // ESTADÍSTICAS EFECTIVAS
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {statRows.map((row) => (
                    <div key={row.label} className="y2k-cut-sm bg-[#0e1015] border border-[#2c303a] px-2 py-1.5 flex flex-col">
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[#8d887d]">{row.label}</span>
                      <span className="font-mono-tabular text-xs font-bold mt-0.5" style={{ color: row.accent ?? '#e5dfd2' }}>
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-auto pt-2 border-t border-[#2c303a]">
                  <div className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[#8d887d] mb-1.5">
                    CONTROLES RÁPIDOS
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[10px] text-[#b5b0a4]">
                    <span><strong className="text-[#e5dfd2]">WASD</strong> Moverse</span>
                    <span><strong className="text-[#e5dfd2]">LMB</strong> Disparar</span>
                    <span><strong className="text-[#e5dfd2]">RMB</strong> Espada</span>
                    <span><strong className="text-[#e5dfd2]">ESPACIO</strong> Dash</span>
                    <span><strong className="text-[#c9973e]">Q</strong> Hab. Clase</span>
                    <span><strong className="text-[#c9973e]">C</strong> Pulso</span>
                    <span><strong className="text-[#e5dfd2]">E</strong> Interactuar</span>
                    <span><strong className="text-[#e5dfd2]">TAB</strong> Build/RPG/Hab</span>
                    <span><strong className="text-[#c9973e]">M</strong> Mapa Ruta</span>
                    <span><strong className="text-[#e5dfd2]">T</strong> Radio (mantén)</span>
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
