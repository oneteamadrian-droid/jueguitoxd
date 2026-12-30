import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { EventBus } from '../../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../../engine/net/netSnapshotCodec';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { brokenPartsOf, isKneeling } from '../../systems/bossBreaking';
import { VERTIDO_STATUE } from '../../systems/enemyAI/oddArchetypesAI';
import { hasWound } from '../../systems/wounds';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../save/worldSaveStore';
import type { GameEvents } from '../types';
import { World } from '../World';
import { WOUND } from '../woundTypes';
import { applyNetSnapshot, ClientMirrorState } from './snapshotApplier';
import { buildNetSnapshot } from './snapshotSerializer';
import {
  applyNetEnemyWounds,
  buildNetEnemyWounds,
  decodeWoundWire,
  encodeWoundWire,
  type CompactWireWound,
  type NetWoundState,
} from './woundNetCodec';

beforeEach(() => resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1)));
afterEach(() => resetWorldSaveV2CacheForTest(null));

function makeHostAndGuest(seed: string): {
  host: World;
  guest: World;
  encoder: SnapshotDeltaEncoder;
  decoder: SnapshotDeltaDecoder;
  mirror: ClientMirrorState;
} {
  const host = new World(new EventBus<GameEvents>(), seed);
  host.netRole = 'host';
  host.resetRun(seed, false, 1);
  host.enemies = [];

  const guest = new World(new EventBus<GameEvents>(), seed);
  guest.localSlot = 1;
  guest.netRole = 'client';
  guest.resetRun(seed, false, 1);
  guest.enterClientMirror();

  return {
    host,
    guest,
    encoder: new SnapshotDeltaEncoder(),
    decoder: new SnapshotDeltaDecoder(),
    mirror: new ClientMirrorState(),
  };
}

test('1) encodeWoundWire / decodeWoundWire round-trips all masks 0..7, kneeling, and oddStage 0..3', () => {
  assert.equal(encodeWoundWire(undefined), undefined);
  assert.deepEqual(decodeWoundWire(undefined), {});

  for (let mask = 0; mask <= 7; mask++) {
    for (const kneeling of [false, true]) {
      for (let oddStage = 0; oddStage <= 3; oddStage++) {
        const input: NetWoundState = {
          mask,
          ...(kneeling ? { kneeling: true } : {}),
          ...(oddStage > 0 ? { oddStage } : {}),
        };
        const wire = encodeWoundWire(input);
        assert.ok(wire, `wire must be defined for mask=${mask} kneeling=${kneeling} oddStage=${oddStage}`);
        const decoded = decodeWoundWire(wire);
        assert.deepEqual(
          decoded,
          { wounds: input },
          `mismatch for mask=${mask} kneeling=${kneeling} oddStage=${oddStage}`,
        );
      }
    }
  }

  // Whole-body helper skips empty state cleanly
  const clean = createEnemy(1, 'feinter', { x: 300, y: 300 }, 1, new SeededRng('clean'));
  assert.deepEqual(buildNetEnemyWounds(clean), {});
  applyNetEnemyWounds(clean, undefined);
  assert.equal(clean.wounds, undefined);
  assert.equal(clean.oddStage, undefined);
});

test('2) Whole snapshot round-trip host -> guest replicates broken boss, wounded soldier, and statue, and clears when host clears', () => {
  const { host, guest, encoder, decoder, mirror } = makeHostAndGuest('WOUND-COOP-SYNC');

  const hBoss = createEnemy(host.allocId(), 'boss', { x: 560, y: 280 }, 1, new SeededRng('boss'), {
    bossArchetype: 'iron_warden',
    bossName: 'CENTINELA DE HIERRO',
  });
  hBoss.wounds = { mask: 0b101, kneelSec: 2.2, taken: [200, 10, 200] };

  const hSoldier = createEnemy(host.allocId(), 'feinter', { x: 420, y: 360 }, 1, new SeededRng('soldier'), {
    noHpBloat: true,
  });
  hSoldier.wounds = { mask: WOUND.legs, kneelSec: 1.4, bleedSec: 16 };

  const hStatue = createEnemy(host.allocId(), 'vertido', { x: 640, y: 400 }, 1, new SeededRng('statue'), {
    noHpBloat: true,
  });
  hStatue.oddStage = VERTIDO_STATUE;

  host.enemies.push(hBoss, hSoldier, hStatue);

  const syncTick = (tick: number, now: number): void => {
    const snap = buildNetSnapshot(host, { tick, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
    const wire = JSON.parse(JSON.stringify(encoder.encode(snap)));
    const decoded = decoder.decode(wire);
    applyNetSnapshot(guest, decoded, mirror, now);
  };

  // Initial sync: all three states arrive intact on the guest
  syncTick(10, 1000);
  const gBoss = guest.enemies.find((e) => e.id === hBoss.id);
  const gSoldier = guest.enemies.find((e) => e.id === hSoldier.id);
  const gStatue = guest.enemies.find((e) => e.id === hStatue.id);
  assert.ok(gBoss && gSoldier && gStatue);

  assert.equal(brokenPartsOf(gBoss), 0b101, 'guest boss must receive broken piece mask');
  assert.equal(isKneeling(gBoss), true, 'guest boss must receive kneeling state');
  assert.equal(gBoss.wounds?.taken, undefined, 'host-only taken array must not leak to guest');

  assert.equal(hasWound(gSoldier, WOUND.legs), true, 'guest soldier must receive wound mask');
  assert.equal(isKneeling(gSoldier), true, 'guest soldier must receive kneeling state');

  assert.equal(gStatue.oddStage, VERTIDO_STATUE, 'guest vertido must receive statue oddStage');
  assert.equal(gStatue.wounds, undefined, 'statue without wounds must keep wounds undefined');

  // Host clears kneeling on boss, clears wounds on soldier, melts statue to 0
  hBoss.wounds.kneelSec = 0;
  delete hSoldier.wounds;
  hStatue.oddStage = 0;

  syncTick(11, 1050);
  assert.equal(brokenPartsOf(gBoss), 0b101, 'guest boss keeps broken piece mask after rising');
  assert.equal(isKneeling(gBoss), false, 'guest boss kneeling clears when host clears it');
  assert.equal(gSoldier.wounds, undefined, 'guest soldier wounds clear when host clears them');
  assert.equal(gStatue.oddStage, undefined, 'guest statue oddStage clears when host clears it');

  // Clearing boss wounds completely also clears guest boss wounds
  delete hBoss.wounds;
  syncTick(12, 1100);
  assert.equal(gBoss.wounds, undefined, 'guest boss wounds clear completely when cleared on host');
});

test('3) Malformed wire values do not throw in decodeWoundWire or full snapshot decode', () => {
  const malformedInputs: readonly unknown[] = [
    undefined,
    null,
    [],
    [NaN, NaN],
    [Infinity, -Infinity],
    [-1, 999],
    [255, 255],
    ['bad', 'wire'],
    {},
    42,
    [null, undefined],
  ];

  for (const raw of malformedInputs) {
    assert.doesNotThrow(() => {
      const res = decodeWoundWire(raw as CompactWireWound | undefined);
      if (res.wounds) {
        assert.ok(Number.isInteger(res.wounds.mask) && res.wounds.mask >= 0 && res.wounds.mask <= 7);
        if (res.wounds.oddStage !== undefined) {
          assert.ok(Number.isInteger(res.wounds.oddStage) && res.wounds.oddStage >= 1 && res.wounds.oddStage <= 3);
        }
      }
    }, `decodeWoundWire threw on malformed input: ${JSON.stringify(raw)}`);
  }

  // Also test malformed `wd` inside a full wire snapshot decode + applyNetSnapshot
  const { host, guest, encoder, decoder, mirror } = makeHostAndGuest('WOUND-MALFORMED');
  const soldier = createEnemy(host.allocId(), 'feinter', { x: 400, y: 360 }, 1, new SeededRng('m'));
  host.enemies.push(soldier);
  const snap = buildNetSnapshot(host, { tick: 1, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
  const wire = encoder.encode(snap);
  wire.en[0].wd = ['oops', NaN] as unknown as CompactWireWound;

  assert.doesNotThrow(() => {
    const decoded = decoder.decode(wire);
    applyNetSnapshot(guest, decoded, mirror, 1000);
  });
  assert.equal(guest.enemies[0]?.wounds, undefined);
});
