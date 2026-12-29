import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../../core/save/worldSaveStore';
import { AMARRA_CIVILIAN_WALL_NAMES, MONTES_WALL_PENCIL_ENTRY } from '../../data/amarraScenes';
import { ECHO_NAME_LIST, ECHO_NAMES } from '../../data/echoNames';
import { NameWallPanel, resetNameWallSessionForTest } from './NameWallPanel';

test('1) name_wall renders all 3 states accurately (rested, known-not-rested, unknown) with no counters', () => {
  resetNameWallSessionForTest();
  const html = renderToStaticMarkup(
    React.createElement(NameWallPanel, {
      memory: {
        knownNames: ['rosa_uran', 'tomas_beltran'],
        restedNames: ['tomas_beltran'],
        fallenAllies: ['ilsa'],
      },
    }),
  );

  // Rested: etched name + its recognition line
  assert.match(html, /data-testid="name-wall-slot-tomas_beltran"[^>]*data-wall-state="rested"/);
  assert.ok(html.includes(ECHO_NAMES.tomas_beltran.name));
  assert.ok(html.includes(ECHO_NAMES.tomas_beltran.recognition));

  // Known, not rested (both lost plate and fallen squadmate): hanging plate with name, unetched (no recognition line)
  assert.match(html, /data-testid="name-wall-slot-rosa_uran"[^>]*data-wall-state="known"/);
  assert.ok(html.includes(ECHO_NAMES.rosa_uran.name));
  assert.equal(html.includes(ECHO_NAMES.rosa_uran.recognition), false);

  assert.match(html, /data-testid="name-wall-slot-ilsa"[^>]*data-wall-state="known"/);
  assert.ok(html.includes(ECHO_NAMES.ilsa.name));
  assert.equal(html.includes(ECHO_NAMES.ilsa.recognition), false);

  // Unknown: smooth stone (no name, no recognition line, no placeholder)
  for (const id of ['nuria_paz', 'elias_moncada', 'sami_orta', 'vera_lund', 'teo'] as const) {
    assert.match(html, new RegExp(`data-testid="name-wall-slot-${id}"[^>]*data-wall-state="unknown"`));
    assert.equal(html.includes(ECHO_NAMES[id].name), false);
    assert.equal(html.includes(ECHO_NAMES[id].recognition), false);
  }

  // Zero counters or collectible-tracker ratios (e.g., "1/8", "3/8", "0%")
  const visibleText = html.replace(/<[^>]+>/g, ' ');
  assert.equal(/\d+\s*\/\s*\d+/.test(visibleText), false, `unexpected counter in: ${visibleText}`);
  assert.equal(/%/.test(visibleText), false, `unexpected percentage in: ${visibleText}`);
  assert.equal(/\?\?\?/.test(visibleText), false, `unexpected placeholder in: ${visibleText}`);
});

test('2) A save with no names opens name_wall without errors', () => {
  resetNameWallSessionForTest();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  try {
    const html = renderToStaticMarkup(React.createElement(NameWallPanel));
    assert.ok(html.includes('data-testid="name-wall-panel"'));
    for (const def of ECHO_NAME_LIST) {
      assert.match(html, new RegExp(`data-testid="name-wall-slot-${def.id}"[^>]*data-wall-state="unknown"`));
      assert.equal(html.includes(def.name), false);
      assert.equal(html.includes(def.recognition), false);
    }
    const visibleText = html.replace(/<[^>]+>/g, ' ').trim();
    assert.equal(visibleText, '', 'an empty save shows only quiet smooth stone with zero counters or text');
  } finally {
    resetWorldSaveV2CacheForTest(null);
  }
});

test('3) Montes pencil «relevo» note and 3 civilian names appear on matching Act 1 facts', () => {
  resetNameWallSessionForTest();
  const html = renderToStaticMarkup(
    React.createElement(NameWallPanel, {
      memory: {
        knownNames: [],
        restedNames: [],
        fallenAllies: [],
        facts: ['act1.montes.relieved', 'act1.gate.preserved'],
      },
    }),
  );

  assert.match(html, /data-testid="name-wall-slot-elvira_montes"[^>]*data-wall-state="relieved"/);
  assert.ok(html.includes(MONTES_WALL_PENCIL_ENTRY.name));
  assert.match(html, /data-testid="name-wall-montes-pencil"[^>]*>relevo</);

  assert.equal(AMARRA_CIVILIAN_WALL_NAMES.length, 3);
  for (const civ of AMARRA_CIVILIAN_WALL_NAMES) {
    assert.match(html, new RegExp(`data-testid="name-wall-slot-civilian-${civ.id}"[^>]*data-wall-state="civilian"`));
    assert.ok(html.includes(civ.name));
  }
});
