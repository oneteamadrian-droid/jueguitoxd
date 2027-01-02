/** Mara's side table: one small thing for each ending that has been lived. Nobody explains any of them. */
import type { EndingFactId } from '../../../data/endings';
import { PROP_HEX } from '../../../data/visualPalette';
import { BRASS, box, INK, IRON, IRON_DARK, lighter, PAPER, prop, slab, WOOD, WOOD_DARK } from './propKit';

export const MEMENTO_TABLE = prop<{ readonly seen: readonly string[] }>('memento_table', 60, [], (pen, _m, { seen }) => {
  for (const x of [-42, 37]) slab(pen, WOOD_DARK, x, -20, 5, 22, 0.8);
  box(pen, WOOD, -46, -30, 92, 15, 8);
  const has = (id: EndingFactId): boolean => seen.includes(id);
  // A plate that was never finished.
  if (has('end.table.taken')) {
    pen.oval(PAPER, -34, -24, 9, 4);
    pen.oval(lighter(PAPER, 0.3), -34, -24.6, 5.6, 2.3);
  }
  // A clock that has stopped.
  if (has('end.silence.chosen')) {
    pen.oval(BRASS, -17, -28, 6.6, 6.6);
    pen.oval(PAPER, -17, -28, 4.6, 4.6);
    pen.line(INK, 1, [-17, -31, -17, -28, -14.6, -26.8]);
  }
  // Two sugar lumps in a saucer.
  if (has('end.relief.echo_wakes')) {
    pen.oval(IRON, -2, -23, 7, 3);
    for (const x of [-5.4, -1]) slab(pen, lighter(PAPER, 0.5), x, -28, 4, 4, 0.6);
  }
  // A lamp turned down.
  if (has('end.relief.echo_stays')) {
    slab(pen, IRON_DARK, 8, -26, 9, 3, 0.8);
    pen.shape(IRON, [9, -26, 10, -37, 15, -37, 16, -26], { round: 1 });
    pen.line(PROP_HEX.rim, 1.2, [9.5, -37, 12.5, -43, 15.5, -37], 0.9);
  }
  // The bolt of a door.
  if (has('end.lastwatch.held')) {
    slab(pen, IRON, 19, -22, 15, 4.4, 1.4);
    slab(pen, IRON_DARK, 24, -26, 4, 5, 1);
  }
  // A list folded in four.
  if (has('end.count.finished')) {
    pen.shape(PAPER, [33, -29, 43, -31, 45, -22, 35, -20], { round: 0.6 });
    pen.line(INK, 0.9, [34, -25, 44, -27], 0.6);
  }
}, { width: 120, height: 72, originX: 60, originY: 56 });
