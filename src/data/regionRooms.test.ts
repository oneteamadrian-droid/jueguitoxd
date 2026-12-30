import assert from 'node:assert/strict';
import test from 'node:test';
import { getBaseWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { PATIO_MUNICION_ID } from './regionYards';
import { getRoomBreach, getRoomLook, hasOwnRoomLook } from './regionRooms';
import { parseBreach, type RegionTheme, type TileKind } from './regionThemes';
import { ARENA_LOOKS } from './arenaLooks';
import { isInBreach, resolveRoomLook } from '../renderer/regionArt/roomLook';

const SECTORS = ['bastionAct1', 'crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5', 'interlude_diques', 'interlude_cal', 'interlude_pozo'].flatMap((id) => getBaseWorldRegionById(id)?.sectors ?? []);
const HOMELY: ReadonlySet<TileKind> = new Set(['plank', 'cobble', 'brick', 'parquet', 'deck']);
/** Rooms that are not a home and still have wood or brick, and who brought it. */
const REASONS: Readonly<Record<string, string>> = {
  cenizas_r2_puesto_lluvia: 'a barn: the farmers put the boards down',
};
const tilesOf = (t: RegionTheme): readonly TileKind[] => [t.ground, t.path, ...t.patches, t.face, t.trim, t.bridge, t.top];
const isHome = (t: RegionTheme): boolean => t.cover === 'home' || t.cover === 'table';

test('wood, cobble and brick only appear in homes or with a written reason', () => {
  assert.equal(SECTORS.length, 56);
  for (const s of SECTORS) {
    assert.ok(hasOwnRoomLook(s.id), s.id);
    const look = getRoomLook(s.id);
    if (!isHome(look) && !REASONS[s.id]) assert.deepEqual(tilesOf(look).filter((k) => HOMELY.has(k)), [], s.id);
  }
  for (const [id, look] of Object.entries(ARENA_LOOKS)) if (!isHome(look)) assert.deepEqual(tilesOf(look).filter((k) => HOMELY.has(k)), [], id);
});

test('each other shape of a room brings a different place in, never its own', () => {
  for (const s of SECTORS) {
    assert.equal(getRoomBreach(s.id, 0), null);
    if (s.id === PATIO_MUNICION_ID) continue;
    const places = [1, 2, 3].map((n) => getRoomBreach(s.id, n) ?? assert.fail(s.id));
    assert.equal(new Set(places.map((p) => p.split(':')[0])).size, 3, s.id);
    for (const p of places) {
      const { theme, reach } = parseBreach(p);
      assert.ok(reach >= 0.25 && reach <= 0.5, `${s.id} ${p}`);
      assert.notEqual(theme.ground + theme.face + theme.cover, getRoomLook(s.id).ground + getRoomLook(s.id).face + getRoomLook(s.id).cover, s.id);
    }
  }
});

test('a breach takes its side of the room and leaves the other one', () => {
  const sector = SECTORS.find((s) => s.id === 'bastion_r1_casamata_sur') ?? assert.fail();
  assert.equal(resolveRoomLook(sector).breach, undefined);
  const look = { ...getRoomLook(sector.id), breach: parseBreach('port:w:40') };
  assert.ok(isInBreach(sector, look, 8, sector.heightPx / 2));
  assert.ok(!isInBreach(sector, look, sector.widthPx - 8, sector.heightPx / 2));
});
