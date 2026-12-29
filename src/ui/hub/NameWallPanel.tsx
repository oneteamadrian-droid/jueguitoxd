/**
 * Muro de Nombres (`name_wall`) — City-Hub memorial wall reading strictly from the player's own local save.
 * Three states with zero counters or collectible-tracker UI:
 * - Rested: etched name + its recognition line (animates live etching the first time opened in the session)
 * - Known, not rested: hanging metallic plate, unetched stone
 * - Unknown: quiet smooth stone
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  consumeNewlyRestedForWall,
  markEchoNameRestedThisSession,
  resetNameWallSessionForTest,
} from '../../core/narrative/echoNamesCues';
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import { hasStoryFact } from '../../core/narrative/storyFacts';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import {
  AMARRA_CIVILIAN_WALL_NAMES,
  MONTES_WALL_PENCIL_ENTRY,
  type NameWallCivilianEntry,
  type NameWallMontesNote,
} from '../../data/amarraScenes';
import { ECHO_NAME_LIST, type EchoNameDef, type EchoNameId } from '../../data/echoNames';
import { PICKUP_ROLE_HEX, UI_ROLE_HEX } from '../../data/visualPalette';

export { consumeNewlyRestedForWall, markEchoNameRestedThisSession, resetNameWallSessionForTest };

export type NameWallEntryState = 'rested' | 'known' | 'unknown';

export interface NameWallEntry {
  readonly def: EchoNameDef;
  readonly state: NameWallEntryState;
}

export type NameWallMemorySlice = Pick<NarrativeMemory, 'knownNames' | 'restedNames' | 'fallenAllies'> &
  Partial<Pick<NarrativeMemory, 'facts'>>;

export interface NameWallExtras {
  readonly montesRelievedNote: NameWallMontesNote | null;
  readonly civilianNames: readonly NameWallCivilianEntry[];
}

const ETCH_DURATION_MS = 1400;
const ETCH_TICK_MS = 45;

/** Resolves all wall slots into rested / known-unetched / unknown smooth stone. */
export function resolveNameWallEntries(memory: NameWallMemorySlice): NameWallEntry[] {
  const rested = new Set(memory.restedNames ?? []);
  const known = new Set([...(memory.knownNames ?? []), ...(memory.fallenAllies ?? [])]);
  return ECHO_NAME_LIST.map((def) => {
    if (rested.has(def.id)) return { def, state: 'rested' };
    if (known.has(def.id)) return { def, state: 'known' };
    return { def, state: 'unknown' };
  });
}

/** Resolves Act 1 post-Centinela Muro additions: Montes «relevo» pencil note & 3 civilian names on gate hold. */
export function resolveNameWallExtras(memory: NameWallMemorySlice): NameWallExtras {
  const factLedger = { facts: memory.facts ?? [] };
  const montesRelievedNote = hasStoryFact(factLedger, 'act1.montes.relieved')
    ? MONTES_WALL_PENCIL_ENTRY
    : null;
  const civilianNames = hasStoryFact(factLedger, 'act1.gate.preserved')
    ? AMARRA_CIVILIAN_WALL_NAMES
    : [];
  return { montesRelievedNote, civilianNames };
}

interface NameWallPanelProps {
  /** Optional override for tests; defaults to the local player's own save. */
  memory?: NameWallMemorySlice;
  /** Optional audio callback for soft scraping strokes while a newly rested name etches live. */
  onEtchStroke?: (progress: number) => void;
}

export const NameWallPanel: React.FC<NameWallPanelProps> = ({ memory, onEtchStroke }) => {
  const resolvedMemory = memory ?? getNarrativeMemory();
  const entries = useMemo(() => resolveNameWallEntries(resolvedMemory), [resolvedMemory]);
  const extras = useMemo(() => resolveNameWallExtras(resolvedMemory), [resolvedMemory]);
  const [etchingIds] = useState<readonly EchoNameId[]>(() => consumeNewlyRestedForWall(resolvedMemory.restedNames ?? []));
  const [etchProgress, setEtchProgress] = useState<number>(() => (etchingIds.length > 0 ? 0 : 1));
  const lastStrokeCountRef = useRef(0);
  const onEtchStrokeRef = useRef(onEtchStroke);
  onEtchStrokeRef.current = onEtchStroke;

  useEffect(() => {
    if (etchingIds.length === 0) return;
    const startMs = Date.now();
    lastStrokeCountRef.current = 0;
    const maxLen = Math.max(1, ...entries.filter((e) => etchingIds.includes(e.def.id)).map((e) => e.def.name.length));
    const timer = window.setInterval(() => {
      const ratio = Math.min(1, (Date.now() - startMs) / ETCH_DURATION_MS);
      setEtchProgress(ratio);
      const stepCount = Math.floor(ratio * maxLen);
      if (stepCount > lastStrokeCountRef.current) {
        lastStrokeCountRef.current = stepCount;
        onEtchStrokeRef.current?.(ratio);
      }
      if (ratio >= 1) window.clearInterval(timer);
    }, ETCH_TICK_MS);
    return () => window.clearInterval(timer);
  }, [etchingIds, entries]);

  return (
    <div data-testid="name-wall-panel" className="flex flex-col gap-3 text-left">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {entries.map(({ def, state }) => {
          if (state === 'rested') {
            const isEtching = etchingIds.includes(def.id) && etchProgress < 1;
            const visibleCount = isEtching
              ? Math.max(1, Math.ceil(etchProgress * def.name.length))
              : def.name.length;
            const displayedName = def.name.slice(0, visibleCount);
            const lineVisible = !isEtching || etchProgress >= 0.88;
            return (
              <div
                key={def.id}
                data-testid={`name-wall-slot-${def.id}`}
                data-wall-state="rested"
                data-etching={isEtching ? 'true' : 'false'}
                className="min-h-[82px] bg-[#0b0e14] border px-4 py-3 flex flex-col justify-center gap-1.5"
                style={{ borderColor: isEtching ? PICKUP_ROLE_HEX : 'rgba(207, 214, 224, 0.32)' }}
              >
                <div
                  className="font-display font-bold text-base tracking-[0.08em] uppercase leading-tight"
                  style={{ color: UI_ROLE_HEX }}
                >
                  {displayedName}
                  {isEtching && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[2px] h-[14px] ml-1 align-middle"
                      style={{ backgroundColor: PICKUP_ROLE_HEX }}
                    />
                  )}
                </div>
                <div
                  className="font-mono text-xs italic leading-snug transition-opacity duration-500"
                  style={{ color: '#a8b0bc', opacity: lineVisible ? 1 : 0 }}
                >
                  {def.recognition}
                </div>
              </div>
            );
          }

          if (state === 'known') {
            return (
              <div
                key={def.id}
                data-testid={`name-wall-slot-${def.id}`}
                data-wall-state="known"
                className="min-h-[82px] bg-[#0a0c11] border border-[#232836] px-4 py-3 flex items-center justify-start"
              >
                <div
                  className="inline-flex items-center gap-2.5 bg-[#151820] border px-3 py-1.5 shadow-inner"
                  style={{ borderColor: PICKUP_ROLE_HEX }}
                >
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: PICKUP_ROLE_HEX }}
                  />
                  <span
                    className="font-mono text-xs font-bold uppercase tracking-[0.12em]"
                    style={{ color: PICKUP_ROLE_HEX }}
                  >
                    {def.name}
                  </span>
                </div>
              </div>
            );
          }

          return (
            <div
              key={def.id}
              data-testid={`name-wall-slot-${def.id}`}
              data-wall-state="unknown"
              aria-hidden="true"
              className="min-h-[82px] bg-[#090b10] border border-[#1a1f2b] px-4 py-3"
            />
          );
        })}

        {extras.montesRelievedNote && (
          <div
            data-testid="name-wall-slot-elvira_montes"
            data-wall-state="relieved"
            className="min-h-[82px] bg-[#0b0e14] border px-4 py-3 flex flex-col justify-center gap-1"
            style={{ borderColor: 'rgba(207, 214, 224, 0.36)' }}
          >
            <div
              className="font-display font-bold text-base tracking-[0.08em] uppercase leading-tight"
              style={{ color: UI_ROLE_HEX }}
            >
              {extras.montesRelievedNote.name}
            </div>
            <div
              data-testid="name-wall-montes-pencil"
              className="font-mono text-xs italic tracking-[0.14em]"
              style={{ color: '#9ca3af' }}
            >
              {extras.montesRelievedNote.pencilNote}
            </div>
          </div>
        )}

        {extras.civilianNames.map((civ) => (
          <div
            key={civ.id}
            data-testid={`name-wall-slot-civilian-${civ.id}`}
            data-wall-state="civilian"
            className="min-h-[82px] bg-[#0b0e14] border px-4 py-3 flex flex-col justify-center gap-1.5"
            style={{ borderColor: 'rgba(207, 214, 224, 0.24)' }}
          >
            <div
              className="font-display font-bold text-base tracking-[0.08em] uppercase leading-tight"
              style={{ color: UI_ROLE_HEX }}
            >
              {civ.name}
            </div>
            <div
              className="font-mono text-xs italic leading-snug"
              style={{ color: '#a8b0bc' }}
            >
              {civ.detail}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
