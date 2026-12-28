/**
 * What the save says about the notebook of Sergeant Reyes: which pages are loose, which have been read and whether
 * the report Kael wrote about her has been corrected. A co-op guest never writes.
 */
import { REYES_FACT_ID } from '../../data/reyes';
import { REPORT_CORRECTED_FACT_ID, REYES_NOTEBOOK_PAGES, REYES_NOTEBOOK_RULES } from '../../data/reyesNotebook';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../save/worldSaveStore';
import type { World } from '../World';
import type { NarrativeMemory } from './narrativeMemory';
import { hasStoryFact, recordStoryFact } from './storyFacts';

/** Far more than there are pages: only keeps the number small. */
const MAX_OUTINGS = 99;

export type NotebookMemory = Pick<NarrativeMemory, 'facts' | 'notebookOutings' | 'notebookPagesRead'>;
type Writer = Pick<World, 'netRole'>;

export function countLoosePages(memory: NotebookMemory): number {
  if (!hasStoryFact(memory, REYES_FACT_ID)) return 0;
  return Math.min(REYES_NOTEBOOK_PAGES.length, REYES_NOTEBOOK_RULES.firstPages + memory.notebookOutings);
}

export function hasUnreadPage(memory: NotebookMemory): boolean {
  return countLoosePages(memory) > memory.notebookPagesRead;
}

/** The first loose page still unread; with all of them read, the last loose one. */
export function getOpeningPage(memory: NotebookMemory): number {
  return Math.max(0, Math.min(memory.notebookPagesRead, countLoosePages(memory) - 1));
}

export function isReportCorrected(memory: NotebookMemory): boolean {
  return hasStoryFact(memory, REPORT_CORRECTED_FACT_ID);
}

export function canCorrectReport(memory: NotebookMemory): boolean {
  return memory.notebookPagesRead >= REYES_NOTEBOOK_PAGES.length && !isReportCorrected(memory);
}

/** An expedition starts: if she had already fallen, one more page dries. */
export function noteNotebookOuting(world: Writer, storage?: RunSaveStorageLike | null): void {
  if (world.netRole === 'client') return;
  const memory = getNarrativeMemory(storage);
  if (!hasStoryFact(memory, REYES_FACT_ID) || memory.notebookOutings >= MAX_OUTINGS) return;
  updateNarrativeMemory({ notebookOutings: memory.notebookOutings + 1 }, storage);
}

export function readNotebookPage(world: Writer, index: number, storage?: RunSaveStorageLike | null): void {
  if (world.netRole === 'client') return;
  const memory = getNarrativeMemory(storage);
  if (index >= countLoosePages(memory) || index < memory.notebookPagesRead) return;
  updateNarrativeMemory({ notebookPagesRead: index + 1 }, storage);
}

/** True only the time it is corrected. */
export function correctReport(world: Writer, storage?: RunSaveStorageLike | null): boolean {
  if (world.netRole === 'client' || !canCorrectReport(getNarrativeMemory(storage))) return false;
  recordStoryFact(world, REPORT_CORRECTED_FACT_ID, storage);
  return true;
}
