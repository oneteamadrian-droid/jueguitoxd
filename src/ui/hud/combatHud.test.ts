import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { HudDecisionSnapshot } from '../../core/types';
import { BUILD_CHIPS_MAX, fitInTopStrip, HUD_TOP_STRIP, topStripPx } from '../../data/hudLayout';
import type { HudRunSynergySnapshot } from '../../systems/synergyEvaluator';
import { BuildChipRow } from './BuildChipRow';
import { collectBuildChips, splitBuildChips } from './buildChips';

const fantasy = (id: string) => ({ id, name: id, shortLabel: id, glyph: '◆', accentColor: '#38bdf8', count: 2, tier: 2, nextThreshold: 4 });
const SYNERGIES = {
  tagCounts: {},
  topFantasies: ['a', 'b', 'c'].map(fantasy),
  activeCatalysts: [{ id: 'cat', name: 'Cat', shortLabel: 'CAT', ruleSummary: 'regla', accentColor: '#fbbf24' }],
  activePeak: { id: 'p', name: 'Pico', glyph: '✹', accentColor: '#fbbf24', remainingSec: 2, durationSec: 4 },
} as unknown as HudRunSynergySnapshot;
const DECISIONS = {
  activePacts: [{ pactId: 'x', name: 'Pacto', glyph: '✦', accentColor: '#fb7185', remainingStages: 2 }],
  activeRiskPact: null, activeWager: null, rivalAlertText: 'RIVAL CERCA',
} as unknown as HudDecisionSnapshot;

test('build chips are one list, the urgent ones first, and nothing is lost in the +N', () => {
  const chips = collectBuildChips(SYNERGIES, DECISIONS);
  assert.deepEqual(chips.map((c) => c.id), ['rival', 'peak', 'fantasy-a', 'fantasy-b', 'fantasy-c', 'catalyst-cat', 'pact-x']);
  for (const max of [0, 2, 4, 7, 20]) {
    const { visible, hidden } = splitBuildChips(chips, max);
    assert.equal(visible.length, Math.min(max, chips.length));
    assert.deepEqual([...visible, ...hidden], chips);
  }
  assert.deepEqual(collectBuildChips(undefined, undefined), []);
});

test('the build row never wraps and says how many chips it hides', () => {
  const row = renderToStaticMarkup(createElement(BuildChipRow, { synergies: SYNERGIES, decisions: DECISIONS, hp: 6, max: BUILD_CHIPS_MAX.desktop }));
  assert.ok(row.includes('flex-nowrap') && !row.includes('flex-wrap'));
  assert.equal(row.split('data-testid="hud-chip-').length - 1, BUILD_CHIPS_MAX.desktop + 1);
  assert.match(row, /hud-chip-overflow[^>]*>\+3</);
  assert.equal(renderToStaticMarkup(createElement(BuildChipRow, { hp: 6, max: 4 })), '');
});

test('banners end inside the top strip and far from the hero at any height', () => {
  for (const height of [360, 390, 720, 1080, 1440]) {
    assert.ok(topStripPx(height) <= HUD_TOP_STRIP.maxPx);
    // Preferred place and height of the sub-biome, boss and combo banners.
    for (const [y, h] of [[78, 64], [74, 54], [42, 30]]) {
      const top = fitInTopStrip(y, h, height);
      assert.ok(top >= 0 && top <= y);
      assert.ok(top + h <= topStripPx(height) + 1e-9, `${h} px banner at ${height}`);
      assert.ok(top + h < height * 0.3, 'the hero is at half the height');
    }
  }
  assert.equal(fitInTopStrip(78, 64, 1080), 78);
});
