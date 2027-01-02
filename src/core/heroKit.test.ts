import assert from 'node:assert/strict';
import test from 'node:test';
import { KIT_OPTIONS, NOTCH_RULES, type KitPartKey } from '../data/heroKit';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { CHARACTER_PRESETS, HELMET_OPTIONS, sanitizeAppearance, SHOULDER_OPTIONS, BACK_GEAR_OPTIONS } from './character';
import { getHeroKit, randomKit, wearKit } from './heroKit';
import { cleanPlayerName, loadPlayerName, OUTFIT_HOOKS, PLAYER_NAME_MAX, sanitizeOutfits, savePlayerName, UNNAMED_SEAT } from './outfits';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from './netSnapshot';
import type { CharacterAppearance, GameEvents } from './types';
import { World } from './World';

const OLD: CharacterAppearance = { helmet: 'oni', backGear: 'halo_ring', shoulderStyle: 'spiked', armorColor: '#dc2626', visorColor: '#fbbf24' };

test('A look saved before the kit keeps the same pieces, and gains nothing by being loaded', () => {
  const look = sanitizeAppearance({ ...OLD, armorColor: '#475569' });
  assert.equal(look.kit, undefined);
  const kit = getHeroKit(look);
  assert.deepEqual([kit.head, kit.back, kit.shoulders], ['oni', 'halo_ring', 'spiked']);
  assert.deepEqual([kit.chest, kit.camo, kit.mark, kit.wear, kit.muzzle, kit.under, kit.magazine], ['line', 'plain', 'none', 'issue', 'none', 'none', 'none']);
  assert.equal(kit.second, look.armorColor);
});

test('Every piece survives the trip through a save, and leaves a known piece in the original fields', () => {
  const heads = new Set<string>(HELMET_OPTIONS.map((o) => o.id));
  const backs = new Set<string>(BACK_GEAR_OPTIONS.map((o) => o.id));
  const shoulders = new Set<string>(SHOULDER_OPTIONS.map((o) => o.id));
  for (const part of Object.keys(KIT_OPTIONS) as KitPartKey[]) {
    for (const option of KIT_OPTIONS[part]) {
      const worn = sanitizeAppearance(JSON.parse(JSON.stringify(wearKit(CHARACTER_PRESETS[0].appearance, { [part]: option.id }))));
      assert.equal(getHeroKit(worn)[part], option.id);
      assert.ok(heads.has(worn.helmet) && backs.has(worn.backGear) && shoulders.has(worn.shoulderStyle), `${part} ${option.id}`);
    }
  }
});

test('A kit that nobody could have made is cleaned piece by piece', () => {
  const dirty = { ...CHARACTER_PRESETS[1].appearance, kit: { head: 'crown', back: 'shovel', second: 'url(x)', muzzle: 7, extra: 'x' } };
  const kit = getHeroKit(sanitizeAppearance(dirty as unknown as CharacterAppearance));
  assert.equal(kit.head, CHARACTER_PRESETS[1].appearance.helmet);
  assert.equal(kit.back, 'shovel');
  assert.match(kit.second, /^#[0-9a-f]{6}$/);
  assert.equal(kit.muzzle, 'none');
  assert.equal('extra' in kit, false);
});

test('Clothes at random never touch the parts of the weapon', () => {
  const armed = wearKit(OLD, { muzzle: 'bayonet', under: 'lamp', magazine: 'taped' });
  const rng = new SeededRng('KIT');
  for (let i = 0; i < 20; i++) {
    const { muzzle, under, magazine } = getHeroKit(randomKit(armed, rng));
    assert.deepEqual([muzzle, under, magazine], ['bayonet', 'lamp', 'taped']);
  }
});

test('The rack of outfits always has the same hooks and only valid looks', () => {
  assert.deepEqual(sanitizeOutfits('nope'), Array.from({ length: OUTFIT_HOOKS }, () => null));
  const rack = sanitizeOutfits([CHARACTER_PRESETS[2].appearance, 4, null, {}, OLD, OLD]);
  assert.equal(rack.length, OUTFIT_HOOKS);
  assert.deepEqual(rack[0], CHARACTER_PRESETS[2].appearance);
  assert.equal(rack[1], null);
});

test('The name on the plate is kept clean on this device, and it is the one of whoever plays alone', () => {
  assert.equal(cleanPlayerName('  Ana\u0000  <b>María</b> '), 'Ana bMaríab');
  assert.equal(cleanPlayerName('x'.repeat(40)).length, PLAYER_NAME_MAX);
  const kept = new Map<string, string>();
  const scope = globalThis as unknown as { window?: unknown };
  const before = scope.window;
  const alone = (): string => {
    const world = new World(new EventBus<GameEvents>(), 'PLACA');
    world.resetRun('PLACA', false);
    return world.player.name;
  };
  assert.equal(alone(), UNNAMED_SEAT);
  scope.window = { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } };
  try {
    savePlayerName('Adrián');
    assert.equal(loadPlayerName(), 'Adrián');
    assert.equal(alone(), 'Adrián');
  } finally {
    if (before === undefined) delete scope.window;
    else scope.window = before;
  }
});

test('A guest sees the clothes, the parts and the notches of whoever hosts', () => {
  const make = (role: 'host' | 'client'): World => {
    const world = new World(new EventBus<GameEvents>(), 'KIT_COOP');
    world.squadRoster = [0, 1].map((slot) => ({ slot, name: `P${slot + 1}`, appearance: CHARACTER_PRESETS[4 - slot].appearance }));
    world.localSlot = role === 'host' ? 0 : 1;
    world.netRole = role;
    world.resetRun('KIT_COOP', false);
    if (role === 'client') world.enterClientMirror();
    return world;
  };
  const host = make('host');
  const guest = make('client');
  host.enemies = [];
  const worn = wearKit(CHARACTER_PRESETS[4].appearance, { muzzle: 'quiet', under: 'bipod' });
  host.players[0].appearance = worn;
  host.players[0].weaponKills = { [host.players[0].activeWeapon]: 80 };
  const snap = buildNetSnapshot(host, { tick: 2, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
  const wire = new SnapshotDeltaDecoder().decode(JSON.parse(JSON.stringify(new SnapshotDeltaEncoder().encode(snap))));
  applyNetSnapshot(guest, wire, new ClientMirrorState(), 0.1);
  assert.deepEqual(guest.players[0].appearance, worn);
  assert.equal(Math.floor((guest.players[0].weaponKills?.[host.players[0].activeWeapon] ?? 0) / NOTCH_RULES.killsPerNotch), 3);
});
