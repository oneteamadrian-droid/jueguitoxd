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
import { stepTab, useModalNav } from './useGamepadUi';

interface CodexModalProps {
  onClose: () => void;
}

const CODEX_TABS = ['relics', 'fantasies', 'synergies', 'weapons', 'bestiary', 'events', 'expeditions'] as const;
type CodexTab = (typeof CODEX_TABS)[number];

const NORMAL_ENEMY_LABELS: ReadonlyArray<{ id: string; name: string; role: string }> = [
  { id: 'feinter', name: 'Acechador de Hoja', role: 'Asesino encapuchado de cuchillas curvas y fintas' },
  { id: 'zigzag', name: 'Sabueso Cibernético', role: 'Flanqueador veloz de ráfagas diagonales' },
  { id: 'swarmer', name: 'Garrapata Ósea', role: 'Dron arácnido de presión en enjambre' },
  { id: 'bulwark', name: 'Juggernaut Acorazado', role: 'Coloso de escudo metálico y carga sísmica' },
  { id: 'blinker', name: 'Acólito de Fase', role: 'Teletransportador ocultista de abanico rúnico' },
  { id: 'mortar', name: 'Artillero de Asedio', role: 'Trípode de mortero dorsal con bombardeo de área' },
  { id: 'sniper', name: 'Vigía de Torre', role: 'Rifle largo óptico con línea de mira tensa' },
  { id: 'censor', name: 'Capataz de Línea', role: 'Marca con ceniza el suelo por donde no se pasa' },
  { id: 'lancer', name: 'Lancero de Hierro', role: 'Flanqueador agresivo de lanza neumática telescópica' },
  { id: 'aegis_warden', name: 'Guardián Égida', role: 'Ancla de falange con barrera frontal y golpe sísmico' },
  { id: 'rift_weaver', name: 'Tejedor de Grietas', role: 'Disruptor ocultista que corta la arena con haces de vacío' },
  { id: 'harrier', name: 'Hostigador Orbital', role: 'Interceptor curvo que castiga retiradas en línea recta' },
];

function toSentenceCaseIfAllCaps(text: string): string {
  const clean = text.replace(/\s*\/\/\s*/g, ' · ').trim();
  if (clean.length > 1 && clean === clean.toUpperCase()) {
    return clean.charAt(0) + clean.slice(1).toLowerCase();
  }
  return clean;
}

export const CodexModal: React.FC<CodexModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<CodexTab>('relics');
  const navRef = useModalNav('codex-modal', onClose, { onTabSwitch: (dir) => setTab((t) => stepTab(CODEX_TABS, t, dir)) });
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
    { id: 'weapons', label: 'Armas', count: `${codex.weapons.length}/${WEAPON_LIST.length}` },
    {
      id: 'bestiary',
      label: 'Bestiario',
      count: `${codex.enemies.length + codex.affixes.length + codex.bosses.length}/${NORMAL_ENEMY_LABELS.length + NEW_ENEMY_ARCHETYPES.length + RESONANTE_ENEMY_ARCHETYPES.length + RULE_ELITE_AFFIX_CATALOG.length + BOSS_CATALOG.length}`,
    },
    { id: 'events', label: 'Encuentros', count: `${codex.events.length}/${NARRATIVE_EVENTS.length}` },
    { id: 'expeditions', label: 'Salidas', count: `${expeditionLog.length}` },
  ];

  return (
    <div
      data-testid="codex-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 safe-pad-overlay bg-[#05060b]/88 select-none"
    >
      <div ref={navRef} className="crucible-modal-shell w-full max-w-4xl max-h-[86dvh] modal-card-compact modal-pad-tight flex flex-col p-4 sm:p-5 overflow-hidden">
        <div className="flex items-start justify-between gap-3 mb-3 pb-3 border-b border-[#2f2d29] shrink-0">
          <div>
            <div className="text-[13px] text-[#c9973e]">
              Archivo · Salas secretas encontradas: <span className="font-mono-tabular">{codex.secretRoomsFound}</span>
            </div>
            <h2 className="m-0 font-display font-semibold text-[22px] text-[#ece3cf] mt-0.5">
              Códice
            </h2>
          </div>
          <button
            type="button"
            data-testid="close-codex-button"
            onClick={onClose}
            className="y2k-btn-ghost min-w-[44px] min-h-[44px] px-3 text-sm cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5 mb-3 pb-2 border-b border-[#2f2d29] shrink-0">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`y2k-cut-sm min-h-[44px] px-3 py-1.5 text-sm font-medium border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#211b10] border-[#a47c43] text-[#ece3cf]'
                    : 'bg-[#131416] border-[#2f2d29] text-[#a39e93] hover:text-[#ece3cf]'
                }`}
              >
                {t.label} <span className="text-[#c9973e] font-mono-tabular">{t.count}</span>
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
                  className="bg-[#131416] border p-3 text-left"
                  style={{ borderColor: seen ? rm.border : '#2f2d29', opacity: seen ? 1 : 0.65 }}
                >
                  <div className="text-[13px] mb-0.5" style={{ color: seen ? rm.color : '#a39e93' }}>
                    {rm.label}
                    {r.isAnchor ? ' · Ancla' : ''}
                  </div>
                  <div className="font-display font-semibold text-base text-[#ece3cf]">
                    {seen ? r.name : 'Sin descubrir'}
                  </div>
                  <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
                    {seen ? r.shortDesc : 'Encuéntrala en una salida para anotar sus efectos.'}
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
                  className="bg-[#131416] border border-[#2f2d29] p-3 text-left"
                  style={{ borderColor: seen ? '#3a352c' : '#2f2d29', opacity: seen ? 1 : 0.65 }}
                >
                  <div className="text-[13px] text-[#c9973e] mb-0.5">
                    Nivel {syn.tier} · {syn.requirementLabel}
                  </div>
                  <div className="font-display font-semibold text-base text-[#ece3cf]">
                    {seen ? syn.name : 'Sinergia oculta'}
                  </div>
                  <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
                    {seen ? syn.shortDesc : `Combina ${syn.requirementLabel} en la misma salida.`}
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
                  className="bg-[#131416] border p-3 text-left"
                  style={{ borderColor: seen ? rarity.color : '#2f2d29', opacity: seen ? 1 : 0.65 }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] mb-0.5">
                    <span style={{ color: rarity.color }}>{rarity.label}</span>
                    <span className="text-[#a39e93]">
                      {describeShotCost(w.id)} · {w.tags.map((t) => RELIC_TAG_LABELS[t]).join(', ')}
                    </span>
                  </div>
                  <div className="font-display font-semibold text-base text-[#ece3cf]">
                    {seen ? w.name : 'Arma desconocida'}
                  </div>
                  <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
                    {seen ? w.shortDesc : 'Recógela durante una salida para anotarla.'}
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
                    className="bg-[#131416] border border-[#2f2d29] p-3 text-left"
                    style={{ opacity: seen ? 1 : 0.65 }}
                  >
                    <div className="text-[13px] text-[#a39e93] mb-0.5">Enemigo</div>
                    <div className="font-display font-semibold text-base text-[#ece3cf]">
                      {seen ? e.name : 'Enemigo sin registrar'}
                    </div>
                    <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
                      {seen ? e.role : 'Enfréntate a este enemigo para anotarlo.'}
                    </p>
                    {seen && intel && (
                      <div className="mt-2 pt-2 border-t border-[#2f2d29] text-[13px] space-y-1">
                        <div className="text-[#d9776c]">Amenaza: {intel.mainThreat}</div>
                        <div className="text-[#c9973e]">Táctica: {intel.counterplay}</div>
                        <div className="text-[#a58a5c]">Botín: {intel.associatedMaterials}</div>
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
                    className="bg-[#131416] border border-[#3a352c] p-3 text-left"
                    style={{ opacity: seen ? 1 : 0.65 }}
                  >
                    <div className="text-[13px] text-[#d9776c] mb-0.5">Jefe</div>
                    <div className="font-display font-semibold text-base text-[#ece3cf]">
                      {seen ? b.name : 'Jefe desconocido'}
                    </div>
                    <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
                      {seen ? b.title : 'Derrota a este jefe en su acto correspondiente.'}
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
                  className="bg-[#131416] border border-[#2f2d29] p-3 text-left"
                  style={{ opacity: seen ? 1 : 0.65 }}
                >
                  <div className="text-[13px] text-[#c9973e] mb-0.5">
                    {toSentenceCaseIfAllCaps(ev.eyebrow)}
                  </div>
                  <div className="font-display font-semibold text-base text-[#ece3cf]">
                    {seen ? ev.title : 'Encuentro desconocido'}
                  </div>
                  <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
                    {seen ? ev.prompt : 'Interactúa con estos encuentros durante una salida.'}
                  </p>
                </div>
              );
            })}

          {tab === 'expeditions' &&
            (expeditionLog.length === 0 ? (
              <div className="col-span-full bg-[#131416] border border-[#2f2d29] p-4 text-sm text-[#a39e93]">
                Sin salidas registradas todavía.
              </div>
            ) : (
              expeditionLog.map((entry) => (
                <div key={entry.id} className="bg-[#131416] border border-[#2f2d29] p-3 text-left text-sm">
                  <div className={entry.outcome === 'victory' ? 'text-[#c9973e] font-semibold' : 'text-[#d9776c] font-semibold'}>
                    {entry.outcome === 'victory' ? 'Victoria' : 'Caída'} · <span className="font-mono-tabular">{entry.seed}</span>
                  </div>
                  <div className="font-display font-semibold text-base text-[#ece3cf] mt-0.5">{entry.actName}</div>
                  <div className="text-[13px] text-[#a39e93] font-mono-tabular mt-1">
                    Salas {entry.roomsCleared} · Bajas {entry.kills} · {entry.score.toLocaleString('es')} puntos
                  </div>
                </div>
              ))
            ))}
        </div>
      </div>
    </div>
  );
};
