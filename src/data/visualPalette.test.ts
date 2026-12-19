import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeAestheticStyle, sanitizeBloomQuality } from '../core/world/worldPersistence';
import {
  AESTHETIC_OPTIONS,
  AESTHETIC_THEMES,
  LEGACY_AESTHETIC_IDS,
  migrateAestheticStyle,
} from './aesthetics';
import {
  ALL_BIOME_IDS,
  getPalette,
  hexToHue,
  hueDistanceDeg,
  relativeLuminance,
  VISUAL_PALETTE_BALANCE,
  VISUAL_ROLES,
} from './visualPalette';

const HEX_RE = /^#[0-9a-f]{6}$/i;

test('Role palette invariants hold across every BiomeId', () => {
  const baselineHero = getPalette(ALL_BIOME_IDS[0]).hero;
  for (const biomeId of ALL_BIOME_IDS) {
    const pal = getPalette(biomeId);
    for (const role of VISUAL_ROLES) {
      assert.match(pal[role], HEX_RE, `${biomeId}.${role} must be a 6-digit hex color`);
    }
    const hueSep = hueDistanceDeg(hexToHue(pal.hero), hexToHue(pal.construct));
    assert.ok(
      hueSep >= VISUAL_PALETTE_BALANCE.minHeroConstructHueDeg,
      `${biomeId}: hero vs construct hue distance ${hueSep.toFixed(1)}° < ${VISUAL_PALETTE_BALANCE.minHeroConstructHueDeg}°`,
    );
    const dangerLum = relativeLuminance(pal.danger);
    for (const role of VISUAL_ROLES) {
      if (role === 'danger') continue;
      assert.ok(
        dangerLum > relativeLuminance(pal[role]),
        `${biomeId}: danger luminance (${dangerLum.toFixed(3)}) must exceed ${role}`,
      );
    }
    assert.equal(pal.hero, baselineHero, `${biomeId}: hero color must be constant across biomes`);
  }
});

test('All 8 legacy aesthetics migrate to plano and bloom quality defaults by viewport', () => {
  assert.deepEqual(AESTHETIC_OPTIONS.map((o) => o.id), ['plano']);
  assert.deepEqual(Object.keys(AESTHETIC_THEMES), ['plano']);
  assert.equal(LEGACY_AESTHETIC_IDS.length, 8);
  for (const legacyId of LEGACY_AESTHETIC_IDS) {
    assert.equal(migrateAestheticStyle(legacyId), 'plano');
    assert.equal(sanitizeAestheticStyle(legacyId), 'plano');
  }
  assert.equal(sanitizeBloomQuality(null, true), 'low');
  assert.equal(sanitizeBloomQuality(null, false), 'high');
  assert.equal(sanitizeBloomQuality('off', false), 'off');
});
