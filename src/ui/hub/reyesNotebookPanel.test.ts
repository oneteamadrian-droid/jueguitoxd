import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { NotebookMemory } from '../../core/narrative/reyesNotebook';
import { REYES_FACT_ID } from '../../data/reyes';
import { KAEL_REPORT_INDEX, REPORT_CORRECTED_FACT_ID, REYES_NOTEBOOK_PAGES, REYES_NOTEBOOK_TEXTS } from '../../data/reyesNotebook';
import { ReyesNotebookPanel } from './ReyesNotebookPanel';

const LAST = REYES_NOTEBOOK_PAGES.length - 1;
const memory = (patch: Partial<NotebookMemory> = {}): NotebookMemory => ({
  facts: [REYES_FACT_ID], notebookOutings: 0, notebookPagesRead: 0, ...patch,
});
const render = (page: number, saved: NotebookMemory): string =>
  renderToStaticMarkup(React.createElement(ReyesNotebookPanel, { page, memory: saved }));
const visible = (html: string): string => html.replace(/<[^>]+>/g, '');
const count = (html: string, tag: string): number => html.split(`<${tag}`).length - 1;

test('the report of Kael shows only the wrong words until the player corrects it', () => {
  const before = render(KAEL_REPORT_INDEX, memory());
  assert.equal(count(before, 'ins'), 0);
  assert.equal(count(before, 'del'), 0);
  assert.ok(visible(before).includes('Sargento Amparo Reyes. Cayo en la trinchera a las 18:40.'));
  assert.ok(visible(before).includes('No habia medico.'));
  assert.ok(visible(before).includes('Sin corregir'));

  const after = render(KAEL_REPORT_INDEX, memory({
    facts: [REYES_FACT_ID, REPORT_CORRECTED_FACT_ID], notebookOutings: 4, notebookPagesRead: 6,
  }));
  assert.equal(count(after, 'ins'), 4);
  assert.equal(count(after, 'del'), 4);
  for (const right of ['Cayó', 'había', 'médico', 'lápiz']) assert.ok(visible(after).includes(right));
  assert.equal(visible(after).includes('Sin corregir'), false);
  assert.equal(after.includes(REYES_NOTEBOOK_TEXTS.pencil), false, 'the pencil does not come back');
});

test('the red pencil is on the report of Kael for whoever read everything, and nowhere before', () => {
  const read = memory({ notebookOutings: 4, notebookPagesRead: 6 });
  assert.ok(render(KAEL_REPORT_INDEX, read).includes(REYES_NOTEBOOK_TEXTS.pencil));
  assert.equal(render(LAST, read).includes(REYES_NOTEBOOK_TEXTS.pencil), false, 'the last page is alone at first');
  assert.equal(render(KAEL_REPORT_INDEX, memory({ notebookOutings: 4, notebookPagesRead: 5 })).includes(REYES_NOTEBOOK_TEXTS.pencil), false);
});

test('the last loose page says that the rest are stuck, and the sixth one closes the notebook', () => {
  const first = render(0, memory());
  assert.ok(first.includes(REYES_NOTEBOOK_TEXTS.next));
  assert.equal(first.includes(REYES_NOTEBOOK_TEXTS.previous), false);
  assert.equal(first.includes(REYES_NOTEBOOK_TEXTS.stuck), false);

  const lastLoose = render(1, memory());
  assert.ok(lastLoose.includes(REYES_NOTEBOOK_TEXTS.stuck));
  assert.ok(lastLoose.includes(REYES_NOTEBOOK_TEXTS.previous));
  assert.equal(lastLoose.includes(REYES_NOTEBOOK_TEXTS.next), false);
  assert.equal(render(2, memory()), '', 'a stuck page cannot be shown');

  const sixth = render(LAST, memory({ notebookOutings: 4 }));
  assert.equal(sixth.includes(REYES_NOTEBOOK_TEXTS.stuck), false);
  assert.equal(sixth.includes(REYES_NOTEBOOK_TEXTS.next), false);
  assert.ok(visible(sixth.slice(0, sixth.indexOf('</article>'))).endsWith('Mejor. Repítelo.'));
});

test('no page shows a counter or a percentage', () => {
  for (let page = 0; page <= LAST; page++) {
    const text = visible(render(page, memory({ notebookOutings: 4 })));
    assert.ok(text.length > 0);
    assert.doesNotMatch(text, /\d+\s*\/\s*\d+|%/);
  }
});
