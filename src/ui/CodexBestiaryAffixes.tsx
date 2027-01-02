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
          className="bg-[#131416] border border-[#2f2d29] p-3 text-left"
          style={{ opacity: seen ? 1 : 0.65 }}
        >
          <div className="text-[13px] text-[#a58a5c] mb-0.5">
            {arch.tacticalRoleLabel}
          </div>
          <div className="font-display font-semibold text-base text-[#ece3cf]">
            {seen ? arch.name : 'Enemigo sin registrar'}
          </div>
          <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
            {seen ? arch.codexSummary : 'Enfréntate a este enemigo en combate para anotar su informe.'}
          </p>
          {seen && (
            <div className="mt-2 pt-2 border-t border-[#2f2d29] text-[13px] space-y-1">
              <div className="text-[#d9776c]">Amenaza: {arch.codexThreat}</div>
              <div className="text-[#c9973e]">Táctica: {arch.codexCounterplay}</div>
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
          className="bg-[#131416] border border-[#2f2d29] p-3 text-left"
          style={{ opacity: seen ? 1 : 0.65 }}
        >
          <div className="text-[13px] text-[#c9973e] mb-0.5">
            Rasgo de élite · {affix.shortTag}
          </div>
          <div className="font-display font-semibold text-base text-[#ece3cf]">
            {seen ? affix.name : 'Rasgo desconocido'}
          </div>
          <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
            {seen ? affix.description : 'Encuentra un enemigo de élite con este rasgo para anotarlo.'}
          </p>
          {seen && (
            <div className="mt-2 pt-2 border-t border-[#2f2d29] text-[13px] text-[#a58a5c]">
              Táctica: {affix.counterplayHint}
            </div>
          )}
        </div>
      );
    })}
  </>
);
