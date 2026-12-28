import React, { useMemo, useState } from 'react';
import { getCodexSnapshot } from '../core/codex';
import { getCachedRpgProfile } from '../core/rpg/rpgPersistence';
import { describeShotCost } from '../data/ammoTable';
import { BESTIARY_TACTICAL_INTEL } from '../data/campaignWorldLore';
import { WEAPON_LIST, WEAPON_RARITY_META } from '../data/weapons';
import { BOSS_CATALOG } from '../data/bosses';
import { RULE_ELITE_AFFIX_CATALOG } from '../data/eliteAffixes';
import { NEW_ENEMY_ARCHETYPES } from '../data/enemyArchetypesNew';
import { NARRATIVE_EVENTS } from '../data/narrativeEvents';
import { RESONANTE_ENEMY_ARCHETYPES } from '../data/resonanteEntities';
import { RELIC_CATALOG, RELIC_RARITY_META, RELIC_TAG_LABELS, TAG_SYNERGIES } from '../data/relics';
import { CATALYST_CATALOG, RUN_FANTASY_CATALOG } from '../data/runFantasies';
import { CodexBestiaryAffixes } from './CodexBestiaryAffixes';
import { CodexSynergyTab } from './CodexSynergyTab';

interface CodexModalProps {
  onClose: () => void;
}

type CodexTab = 'relics' | 'fantasies' | 'synergies' | 'weapons' | 'bestiary' | 'events' | 'expeditions';

const NORMAL_ENEMY_LABELS: ReadonlyArray<{ id: string; name: string; role: string }> = [
  { id: 'feinter', name: 'Acechador de Hoja', role: 'Asesino encapuchado de cuchillas curvas y fintas' },
  { id: 'zigzag', name: 'Sabueso Cibernético', role: 'Flanqueador veloz de ráfagas diagonales' },
  { id: 'swarmer', name: 'Garrapata Ósea', role: 'Drone arácnido de presión en enjambre' },
  { id: 'bulwark', name: 'Juggernaut Acorazado', role: 'Coloso de escudo metálico y carga sísmica' },
  { id: 'blinker', name: 'Acólito de Fase', role: 'Teletransportador ocultista de abanico rúnico' },
  { id: 'mortar', name: 'Artillero de Asedio', role: 'Trípode de mortero dorsal con bombardeo AoE' },
  { id: 'sniper', name: 'Vigía de Torre', role: 'Rifle largo óptico con línea de mira tensa' },
  { id: 'censor', name: 'Capataz de Línea', role: 'Marca con ceniza el suelo por donde no se pasa' },
  { id: 'lancer', name: 'Lancero de Hierro', role: 'Flanqueador agresivo de lanza neumática telescópica' },
  { id: 'aegis_warden', name: 'Guardián Égida', role: 'Ancla de falange con barrera frontal y golpe sísmico' },
  { id: 'rift_weaver', name: 'Tejedor de Grietas', role: 'Disruptor ocultista que corta la arena con haces de vacío' },
  { id: 'harrier', name: 'Hostigador Orbital', role: 'Interceptor curvo que castiga retiradas en línea recta' },
];

export const CodexModal: React.FC<CodexModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<CodexTab>('relics');
  const codex = useMemo(() => getCodexSnapshot(), []);
  const expeditionLog = useMemo(() => getCachedRpgProfile().campaignState?.expeditionLog ?? [], []);

  const relicSet = useMemo(() => new Set(codex.relics), [codex.relics]);
  const fantasySet = useMemo(() => new Set(codex.fantasies), [codex.fantasies]);
  const catalystSet = useMemo(() => new Set(codex.catalysts), [codex.catalysts]);
  const peakSet = useMemo(() => new Set(codex.peakMoments), [codex.peakMoments]);
  const synSet = useMemo(() => new Set(codex.synergies), [codex.synergies]);
  const weapSet = useMemo(() => new Set(codex.weapons), [codex.weapons]);
  const enemySet = useMemo(() => new Set(codex.enemies), [codex.enemies]);
  const affixSet = useMemo(() => new Set(codex.affixes), [codex.affixes]);
  const bossSet = useMemo(() => new Set(codex.bosses), [codex.bosses]);
  const eventSet = useMemo(() => new Set(codex.events), [codex.events]);

  const tabs: Array<{ id: CodexTab; label: string; count: string }> = [
    { id: 'relics', label: 'Reliquias', count: `${codex.relics.length}/${RELIC_CATALOG.length}` },
    {
      id: 'fantasies',
      label: 'Fantasías',
      count: `${codex.fantasies.length + codex.catalysts.length}/${RUN_FANTASY_CATALOG.length + CATALYST_CATALOG.length}`,
    },
    { id: 'synergies', label: 'Sinergias', count: `${codex.synergies.length}/${TAG_SYNERGIES.length}` },
    { id: 'weapons', label: 'Arsenal', count: `${codex.weapons.length}/${WEAPON_LIST.length}` },
    {
      id: 'bestiary',
      label: 'Bestiario',
      count: `${codex.enemies.length + codex.affixes.length + codex.bosses.length}/${NORMAL_ENEMY_LABELS.length + NEW_ENEMY_ARCHETYPES.length + RESONANTE_ENEMY_ARCHETYPES.length + RULE_ELITE_AFFIX_CATALOG.length + BOSS_CATALOG.length}`,
    },
    { id: 'events', label: 'Eventos', count: `${codex.events.length}/${NARRATIVE_EVENTS.length}` },
    { id: 'expeditions', label: 'Expediciones', count: `${expeditionLog.length}` },
  ];

  return (
    <div
      data-testid="codex-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 safe-pad-overlay bg-[#060609]/92 y2k-scanlines select-none"
    >
      <div className="y2k-frame y2k-frame-reticle w-full max-w-4xl max-h-[86dvh] modal-card-compact modal-pad-tight flex flex-col p-4 sm:p-6 border-[#c9973e] overflow-hidden">
        <div className="flex items-start justify-between gap-3 mb-3 shrink-0">
          <div>
            <div className="y2k-label text-[10px] font-bold text-[#c9973e]">
              ARCHIVO PERSISTENTE // SALAS SECRETAS: {codex.secretRoomsFound}
            </div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-[0.08em] text-[#e5dfd2]">
              Códice de la Mazmorra
            </h2>
          </div>
          <button
            type="button"
            data-testid="close-codex-button"
            onClick={onClose}
            className="y2k-btn-ghost min-h-[38px] px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-[0.14em] cursor-pointer shrink-0"
          >
            Cerrar [Esc]
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5 mb-3 pb-2 border-b border-[#32353f] shrink-0">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`y2k-cut-sm px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.12em] border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
                    : 'bg-[#0c0d11] border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2]'
                }`}
              >
                {t.label} <span className="text-[#c9973e]">{t.count}</span>
              </button>
            );
          })}
        </div>

        {/* Content Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto safe-overlay-scroll pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {tab === 'relics' &&
            RELIC_CATALOG.map((r) => {
              const seen = relicSet.has(r.id);
              const rm = RELIC_RARITY_META[r.rarity];
              return (
                <div
                  key={r.id}
                  className="bg-[#0c0d11] border p-2.5 text-left"
                  style={{ borderColor: seen ? rm.border : '#262933', opacity: seen ? 1 : 0.6 }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase mb-1">
                    <span style={{ color: seen ? rm.color : '#6d6a63' }}>
                      {rm.label}
                      {r.isAnchor ? ' // ANCLA' : ''}
                    </span>
                    <span className="text-[#c9973e]">{seen ? r.glyph : '?'}</span>
                  </div>
                  <div className="font-display font-bold text-sm text-[#e5dfd2] uppercase">
                    {seen ? r.name : '???'}
                  </div>
                  <p className="text-[11px] text-[#9b968a] mt-1 leading-snug">
                    {seen ? r.shortDesc : 'Descúbrela en una incursión para registrar sus propiedades.'}
                  </p>
                </div>
              );
            })}

          {tab === 'fantasies' && (
            <CodexSynergyTab
              discoveredFantasies={fantasySet}
              discoveredCatalysts={catalystSet}
              discoveredPeaks={peakSet}
            />
          )}

          {tab === 'synergies' &&
            TAG_SYNERGIES.map((syn) => {
              const seen = synSet.has(syn.id);
              return (
                <div
                  key={syn.id}
                  className="bg-[#0c0d11] border p-3 text-left"
                  style={{ borderColor: seen ? syn.accentColor : '#262933', opacity: seen ? 1 : 0.65 }}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase mb-1">
                    <span style={{ color: syn.accentColor }}>
                      NIVEL {syn.tier} // {syn.requirementLabel}
                    </span>
                    <span>{syn.glyph}</span>
                  </div>
                  <div className="font-display font-bold text-sm uppercase text-[#e5dfd2]">
                    {seen ? syn.name : 'SINERGIA OCULTA'}
                  </div>
                  <p className="text-[11px] text-[#9b968a] mt-1">
                    {seen ? syn.shortDesc : `Combina ${syn.requirementLabel} en la misma build.`}
                  </p>
                </div>
              );
            })}

          {tab === 'weapons' &&
            WEAPON_LIST.map((w) => {
              const seen = weapSet.has(w.id);
              const rarity = WEAPON_RARITY_META[w.rarity];
              return (
                <div
                  key={w.id}
                  className="bg-[#0c0d11] border p-3 text-left"
                  style={{ borderColor: seen ? rarity.color : '#262933', opacity: seen ? 1 : 0.6 }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase mb-1">
                    <span style={{ color: rarity.color }}>{rarity.label}</span>
                    <span className="text-[#8d887d]">
                      {describeShotCost(w.id)} · {w.tags.map((t) => RELIC_TAG_LABELS[t]).join('/')}
                    </span>
                  </div>
                  <div className="font-display font-bold text-base uppercase text-[#e5dfd2]">
                    {seen ? w.name : 'ARMA DESCONOCIDA'}
                  </div>
                  <p className="text-[11px] text-[#9b968a] mt-1">
                    {seen ? w.shortDesc : 'Equípala en un pedestal, gachapón o cofre de jefe.'}
                  </p>
                </div>
              );
            })}

          {tab === 'bestiary' && (
            <>
              <CodexBestiaryAffixes discoveredEnemies={enemySet} discoveredAffixes={affixSet} />
              {NORMAL_ENEMY_LABELS.map((e) => {
                const seen = enemySet.has(e.id);
                const intel = BESTIARY_TACTICAL_INTEL[e.id];
                return (
                  <div
                    key={e.id}
                    className="bg-[#0c0d11] border border-[#3a3e47] p-3 text-left"
                    style={{ opacity: seen ? 1 : 0.6 }}
                  >
                    <div className="text-[10px] font-mono uppercase text-[#9b968a] mb-1">HOSTIL NORMAL</div>
                    <div className="font-display font-bold text-sm uppercase text-[#e5dfd2]">
                      {seen ? e.name : 'HOSTIL NO REGISTRADO'}
                    </div>
                    <p className="text-[11px] text-[#9b968a] mt-1">{seen ? e.role : 'Abate a esta unidad.'}</p>
                    {seen && intel && (
                      <div className="mt-1.5 pt-1.5 border-t border-[#232630] font-mono text-[10px] space-y-0.5">
                        <div className="text-[#fbbf24]">Amenaza: {intel.mainThreat}</div>
                        <div className="text-[#2ea893]">Táctica: {intel.counterplay}</div>
                        <div className="text-[#c9973e]">Botín: {intel.associatedMaterials}</div>
                      </div>
                    )}
                  </div>
                );
              })}
              {BOSS_CATALOG.map((b) => {
                const seen = bossSet.has(b.id);
                return (
                  <div
                    key={b.id}
                    className="bg-[#120d11] border p-3 text-left"
                    style={{ borderColor: seen ? b.accentColor : '#3a2229', opacity: seen ? 1 : 0.6 }}
                  >
                    <div className="text-[10px] font-mono uppercase text-[#d92638] mb-1">JEFE DE 3 FASES</div>
                    <div className="font-display font-bold text-sm uppercase text-[#e5dfd2]">
                      {seen ? b.name : 'JEFE DESCONOCIDO'}
                    </div>
                    <p className="text-[11px] text-[#9b968a] mt-1">
                      {seen ? b.title : 'Derrota a este jefe en su bioma correspondiente.'}
                    </p>
                  </div>
                );
              })}
            </>
          )}

          {tab === 'events' &&
            NARRATIVE_EVENTS.map((ev) => {
              const seen = eventSet.has(ev.id);
              return (
                <div
                  key={ev.id}
                  className="bg-[#0c0d11] border p-3 text-left"
                  style={{ borderColor: seen ? ev.accentColor : '#262933', opacity: seen ? 1 : 0.6 }}
                >
                  <div className="text-[10px] font-mono uppercase mb-1" style={{ color: ev.accentColor }}>
                    {ev.eyebrow}
                  </div>
                  <div className="font-display font-bold text-sm uppercase text-[#e5dfd2]">
                    {seen ? ev.title : 'ENCUENTRO DESCONOCIDO'}
                  </div>
                  <p className="text-[11px] text-[#9b968a] mt-1">
                    {seen ? ev.prompt : 'Interactúa con hitos narrativos en la mazmorra.'}
                  </p>
                </div>
              );
            })}

          {tab === 'expeditions' &&
            (expeditionLog.length === 0 ? (
              <div className="col-span-full bg-[#0c0d11] border border-[#2c303a] p-4 font-mono text-xs text-[#9b968a]">
                Sin expediciones de campaña registradas todavía.
              </div>
            ) : (
              expeditionLog.map((entry) => (
                <div key={entry.id} className="bg-[#0c0d11] border border-[#3a3e47] p-3 text-left font-mono text-xs">
                  <div className={entry.outcome === 'victory' ? 'text-[#2ea893] font-bold' : 'text-[#d92638] font-bold'}>
                    {entry.outcome === 'victory' ? '★ VICTORIA' : '☠ DERROTA'} · {entry.seed}
                  </div>
                  <div className="font-display font-bold text-sm uppercase text-[#e5dfd2] mt-0.5">{entry.actName}</div>
                  <div className="text-[11px] text-[#9b968a] mt-1">
                    Salas {entry.roomsCleared} · Bajas {entry.kills} · {entry.score.toLocaleString()} pts
                  </div>
                </div>
              ))
            ))}
        </div>
      </div>
    </div>
  );
};
