import React from 'react';
import { RULE_ELITE_AFFIX_CATALOG } from '../data/eliteAffixes';
import { NEW_ENEMY_ARCHETYPES } from '../data/enemyArchetypesNew';
import { RESONANTE_ENEMY_ARCHETYPES } from '../data/resonanteEntities';

interface CodexBestiaryAffixesProps {
  discoveredEnemies: ReadonlySet<string>;
  discoveredAffixes: ReadonlySet<string>;
}

/** Displays the 6 High-Verb Enemy Archetypes, the 2 Resonantes and 6 Rule-Altering Elite Affixes in the Codex Bestiary tab. */
export const CodexBestiaryAffixes: React.FC<CodexBestiaryAffixesProps> = ({
  discoveredEnemies,
  discoveredAffixes,
}) => (
  <>
    {[...NEW_ENEMY_ARCHETYPES, ...RESONANTE_ENEMY_ARCHETYPES].map((arch) => {
      const seen = discoveredEnemies.has(arch.id);
      return (
        <div
          key={arch.id}
          className="bg-[#0c0d11] border p-3 text-left"
          style={{ borderColor: seen ? arch.color : '#262933', opacity: seen ? 1 : 0.6 }}
        >
          <div className="flex items-center justify-between text-[10px] font-mono uppercase mb-1">
            <span style={{ color: seen ? arch.accentColor : '#6d6a63' }}>
              {arch.tacticalRoleLabel}
            </span>
            <span className="text-[#9b968a]">{arch.primaryTelegraphTier}</span>
          </div>
          <div className="font-display font-bold text-sm uppercase text-[#e5dfd2]">
            {seen ? arch.name : 'ARQUETIPO TÁCTICO NO REGISTRADO'}
          </div>
          <p className="text-[11px] text-[#9b968a] mt-1">
            {seen ? arch.codexSummary : 'Enfréntate a esta unidad en combate para desbloquear su informe.'}
          </p>
          {seen && (
            <div className="mt-1.5 pt-1.5 border-t border-[#232630] font-mono text-[10px] space-y-0.5">
              <div className="text-[#fbbf24]">Amenaza: {arch.codexThreat}</div>
              <div className="text-[#2ea893]">Táctica: {arch.codexCounterplay}</div>
            </div>
          )}
        </div>
      );
    })}

    {RULE_ELITE_AFFIX_CATALOG.map((affix) => {
      const seen = discoveredAffixes.has(affix.id);
      return (
        <div
          key={affix.id}
          className="bg-[#110f16] border p-3 text-left"
          style={{ borderColor: seen ? affix.accentColor : '#2c2638', opacity: seen ? 1 : 0.6 }}
        >
          <div className="flex items-center justify-between text-[10px] font-mono uppercase mb-1">
            <span style={{ color: seen ? affix.accentColor : '#6d6a63' }}>
              AFIJO DE ÉLITE // {affix.shortTag}
            </span>
            <span>{seen ? affix.glyph : '?'}</span>
          </div>
          <div className="font-display font-bold text-sm uppercase text-[#e5dfd2]">
            {seen ? affix.name : 'AFIJO DESCONOCIDO'}
          </div>
          <p className="text-[11px] text-[#9b968a] mt-1">
            {seen ? affix.description : 'Encuentra un Élite con este afijo para registrar su regla.'}
          </p>
          {seen && (
            <div className="mt-1.5 pt-1.5 border-t border-[#232630] font-mono text-[10px] text-[#2ea893]">
              Táctica: {affix.counterplayHint}
            </div>
          )}
        </div>
      );
    })}
  </>
);
