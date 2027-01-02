/**
 * The notebook of Sergeant Reyes (`reyes_notebook`): one sheet at a time, read from the player's own save. After her
 * six pages the player corrects in red the report Kael wrote about her. No page numbers and no counters.
 */
import React, { useEffect, useRef, useState } from 'react';
import { canCorrectReport, countLoosePages, isReportCorrected, type NotebookMemory } from '../../core/narrative/reyesNotebook';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import {
  countCorrections,
  KAEL_REPORT_INDEX,
  REYES_NOTEBOOK_PAGES,
  REYES_NOTEBOOK_RULES as RULES,
  REYES_NOTEBOOK_TEXTS as TEXTS,
} from '../../data/reyesNotebook';
import { TITLE_TABLE_HEX } from '../../data/titleTable';
import { getReduceMotionPreference } from '../../systems/atmosphereAndCamera';

const KAEL_CORRECTIONS = countCorrections(REYES_NOTEBOOK_PAGES[KAEL_REPORT_INDEX]);
const FIRST_REPORT_INDEX = REYES_NOTEBOOK_PAGES.findIndex((p) => p.id === 'first_report');

interface ReyesNotebookPanelProps {
  page: number;
  /** Optional override for tests; defaults to the local player's own save. */
  memory?: NotebookMemory;
  onTurnTo?: (page: number) => void;
  onReadPage?: (page: number) => void;
  /** Records the correction; true when it has just been made. */
  onCorrect?: () => boolean;
  onPencilStroke?: () => void;
}

export const ReyesNotebookPanel: React.FC<ReyesNotebookPanelProps> = ({
  page,
  memory,
  onTurnTo,
  onReadPage,
  onCorrect,
  onPencilStroke,
}) => {
  const [pencilOffered, setPencilOffered] = useState(false);
  /** Corrections already drawn while the player corrects; null when nobody is correcting. */
  const [strokes, setStrokes] = useState<number | null>(null);
  const correcting = strokes !== null;
  const callbacks = useRef({ onReadPage, onPencilStroke });
  callbacks.current = { onReadPage, onPencilStroke };

  useEffect(() => {
    callbacks.current.onReadPage?.(page);
    setPencilOffered(false);
    if (page !== FIRST_REPORT_INDEX) return;
    const timer = window.setTimeout(() => setPencilOffered(true), RULES.pencilDelayMs);
    return () => window.clearTimeout(timer);
  }, [page]);

  useEffect(() => {
    if (!correcting) return;
    if (page !== KAEL_REPORT_INDEX) {
      setStrokes(null); // Turned away halfway: it is already recorded, so it will be there corrected.
      return;
    }
    if (getReduceMotionPreference()) {
      setStrokes(KAEL_CORRECTIONS);
      callbacks.current.onPencilStroke?.();
      return;
    }
    const timers = Array.from({ length: KAEL_CORRECTIONS }, (_, i) =>
      window.setTimeout(() => {
        setStrokes(i + 1);
        callbacks.current.onPencilStroke?.();
      }, RULES.strokeFirstMs + i * RULES.strokeEveryMs),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [correcting, page]);

  const saved = memory ?? getNarrativeMemory();
  const loose = countLoosePages(saved);
  const sheet = page < loose ? REYES_NOTEBOOK_PAGES[page] : undefined;
  if (!sheet) return null;

  const isKaelReport = page === KAEL_REPORT_INDEX;
  const shown = !isKaelReport ? Infinity : strokes ?? (isReportCorrected(saved) ? KAEL_CORRECTIONS : 0);
  const heading = isKaelReport && shown >= KAEL_CORRECTIONS ? TEXTS.kaelCorrectedHeading : sheet.heading;
  const isLastLoose = page === loose - 1;
  const canTakePencil = canCorrectReport(saved) && (isKaelReport || (page === FIRST_REPORT_INDEX && pencilOffered));

  const takePencil = (): void => {
    if (!onCorrect?.()) return;
    setStrokes(0);
    onTurnTo?.(KAEL_REPORT_INDEX);
  };

  let correctionIndex = 0;
  return (
    <div data-testid="reyes-notebook-panel" className="flex flex-col items-center gap-3 text-left">
      <article
        data-testid={`reyes-notebook-page-${sheet.id}`}
        className="w-full max-w-[560px] min-h-[300px] border px-6 py-6 sm:px-9 flex flex-col gap-3"
        style={{
          backgroundColor: TITLE_TABLE_HEX.paper,
          borderColor: TITLE_TABLE_HEX.paperShade,
          color: TITLE_TABLE_HEX.ink,
          fontFamily: "Georgia, 'Times New Roman', serif",
        }}
      >
        <h3 className="mb-1" style={{ fontFamily: 'inherit', fontSize: 13 }}>{heading}</h3>
        {sheet.lines.map((line, lineIdx) => (
          <p
            key={lineIdx}
            className="leading-snug"
            style={line.hand === 'red'
              ? { fontSize: 20, fontStyle: 'italic', fontWeight: 700, color: TITLE_TABLE_HEX.redPencil }
              : { fontSize: 18 }}
          >
            {line.parts.map((part, partIdx) => {
              if (typeof part === 'string') return part;
              if (correctionIndex++ >= shown) return part.wrong;
              return (
                <React.Fragment key={partIdx}>
                  <del style={{ textDecoration: `line-through 2px ${TITLE_TABLE_HEX.redPencil}` }}>{part.wrong}</del>{' '}
                  <ins style={{ color: TITLE_TABLE_HEX.redPencil, textDecoration: 'none' }}>{part.right}</ins>
                </React.Fragment>
              );
            })}
          </p>
        ))}
      </article>

      <div className="w-full max-w-[560px] flex flex-wrap items-center justify-between gap-2">
        {page > 0 && (
          <button
            type="button"
            data-testid="reyes-notebook-previous"
            onClick={() => onTurnTo?.(page - 1)}
            className="y2k-btn-ghost min-h-[44px] px-4 py-2 text-sm cursor-pointer"
          >
            {TEXTS.previous}
          </button>
        )}
        {canTakePencil && (
          <button
            type="button"
            data-testid="reyes-notebook-pencil"
            onClick={takePencil}
            className="y2k-btn-primary min-h-[44px] px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            {TEXTS.pencil}
          </button>
        )}
        {!isLastLoose && (
          <button
            type="button"
            data-testid="reyes-notebook-next"
            onClick={() => onTurnTo?.(page + 1)}
            className="y2k-btn-ghost min-h-[44px] px-4 py-2 text-sm cursor-pointer ml-auto"
          >
            {TEXTS.next}
          </button>
        )}
        {isLastLoose && loose < REYES_NOTEBOOK_PAGES.length && (
          <p className="ml-auto text-sm italic text-[#c7bfae]">{TEXTS.stuck}</p>
        )}
      </div>
    </div>
  );
};
