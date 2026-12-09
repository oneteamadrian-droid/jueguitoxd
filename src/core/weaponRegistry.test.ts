import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameEvents, WeaponCommitmentFamily, WeaponId } from './types';
import { World } from './World';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from './netSnapshot';
import { buildHudSnapshot } from './world/worldHudSnapshot';
import { ALL_WEAPON_IDS, WEAPON_LIST, WEAPON_META_MAP } from '../data/weapons';
import { createEnemy } from '../entities/Enemy';
import { EventBus } from '../engine/EventBus';
import type { InputSnapshot, PlayerInputSource } from '../engine/InputManager';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { beginRelicTick, getEffectiveFireCooldown, grantRelic } from '../systems/RelicSystem';
import { updateWeaponSystem } from '../systems/WeaponSystem';
import { getWeaponCommitmentProfile, PARRY_CONFIG } from '../systems/weapons/combatCommitmentAndParry';
import { getWeaponFireHandler, WEAPON_DISPATCH_REGISTRY } from '../systems/weapons/weaponDispatchRegistry';
import {
  capWeaponCooldown,
  getEffectiveWeaponBaseCooldown,
  getEffectiveWeaponBaseDamage,
  getWeaponCooldown,
  resetWeaponCooldowns,
  setWeaponCooldown,
  tickWeaponCooldowns,
} from '../systems/weapons/weaponStats';

class ScriptedInput implements PlayerInputSource {
  held = false;
  private snap: InputSnapshot = {
    moveX: 0,
    moveY: 0,
    dashBuffered: false,
    meleeBuffered: false,
    abilityBuffered: false,
    primaryHeld: false,
    primaryJustPressed: false,
    secondaryHeld: false,
    virtualAimActive: true,
    virtualAimAngle: 0,
    pointer: { screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false },
  };
  tickBuffers(): void {}
  consumeDashBuffer(): boolean { return false; }
  consumeFlickBuffer(): boolean { return false; }
  consumeMeleeBuffer(): boolean { return false; }
  consumeAbilityBuffer(): boolean { return false; }
  getSnapshot(): InputSnapshot {
    this.snap.primaryHeld = this.held;
    this.snap.primaryJustPressed = this.held;
    return this.snap;
  }
}

function createCleanArena(seed: string, weapons: WeaponId[]): World {
  const world = new World(new EventBus<GameEvents>(4), seed);
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.room.npc = null;
  world.player.x = 420;
  world.player.y = 360;
  world.player.prevX = 420;
  world.player.prevY = 360;
  world.player.aimAngle = 0;
  world.player.invulnTimer = 999;
  world.player.unlockedWeapons = [...weapons];
  world.player.activeWeapon = weapons[0];
  world.player.maxMana = 999;
  world.player.mana = 999;
  return world;
}

test('Exhaustive 32/32 weapon coverage across catalog, declarative commitmentClass, and dispatch registry', () => {
  assert.equal(WEAPON_LIST.length, 32);
  assert.equal(ALL_WEAPON_IDS.length, 32);

  const registryKeys = Object.keys(WEAPON_DISPATCH_REGISTRY) as WeaponId[];
  assert.equal(registryKeys.length, 32, 'Dispatch registry must declare exactly 32 weapon handlers');
  assert.deepEqual(new Set(registryKeys), new Set(ALL_WEAPON_IDS), 'Registry keys must match ALL_WEAPON_IDS 1:1');

  const expectedHeavy = new Set<WeaponId>([
    'shotgun', 'rocket', 'singularity', 'acid_lobber', 'clockwork_bomb',
    'turret_pod', 'blood_siphon', 'sacrificial_chalice',
  ]);
  const expectedPrecision = new Set<WeaponId>([
    'sniper', 'railgun', 'cryo_bow', 'brimstone_eye', 'plasma',
    'tesla_staff', 'sawblade', 'chakram', 'void_harvester',
  ]);
  const validFamilies = new Set<WeaponCommitmentFamily>(['rapid', 'heavy', 'precision', 'melee']);

  for (const id of ALL_WEAPON_IDS) {
    const meta = WEAPON_META_MAP[id];
    assert.ok(meta, `Missing WeaponMeta for ${id}`);
    assert.ok(validFamilies.has(meta.commitmentClass), `Invalid commitmentClass for ${id}: ${meta.commitmentClass}`);

    const expectedFamily: WeaponCommitmentFamily =
      meta.isMeleeWeapon || meta.mechanic === 'melee_wave'
        ? 'melee'
        : expectedHeavy.has(id)
          ? 'heavy'
          : expectedPrecision.has(id)
            ? 'precision'
            : 'rapid';
    assert.equal(meta.commitmentClass, expectedFamily, `${id} commitmentClass must match legacy family`);
    assert.equal(getWeaponCommitmentProfile(id).family, expectedFamily, `${id} profile family must match`);

    const handler = getWeaponFireHandler(id);
    assert.equal(typeof handler, 'function', `Missing dispatch handler for ${id}`);
  }
});

test('Unified weaponCooldowns: pure helpers, sparse cleanup, and isolation across core & exotic weapon swaps', () => {
  const world = createCleanArena('CD-ISO', ['sniper', 'sawblade']);
  const p = world.player;

  // Helper unit checks
  assert.equal(getWeaponCooldown(p, 'sniper'), 0);
  setWeaponCooldown(p, 'sniper', 0.5);
  setWeaponCooldown(p, 'sawblade', 0.2);
  assert.equal(getWeaponCooldown(p, 'sniper'), 0.5);
  assert.equal(getWeaponCooldown(p, 'sawblade'), 0.2);
  assert.equal(getWeaponCooldown(p, 'flick'), 0);

  tickWeaponCooldowns(p, 0.25);
  assert.ok(Math.abs(getWeaponCooldown(p, 'sniper') - 0.25) < 1e-6);
  assert.equal(getWeaponCooldown(p, 'sawblade'), 0);
  assert.equal('sawblade' in p.weaponCooldowns, false, 'Expired cooldown entry must be pruned');

  capWeaponCooldown(p, 'sniper', PARRY_CONFIG.chainMeleeCdCapSec);
  assert.equal(getWeaponCooldown(p, 'sniper'), PARRY_CONFIG.chainMeleeCdCapSec);

  resetWeaponCooldowns(p);
  assert.deepEqual(p.weaponCooldowns, {});

  // Live simulation: fire core sniper -> switch to exotic sawblade -> sawblade fires immediately while sniper stays on CD
  const input = new ScriptedInput();
  input.held = true;
  beginRelicTick(world);
  updateWeaponSystem(world, input, 1 / 60);

  const sniperCdAfterFire = getWeaponCooldown(p, 'sniper');
  assert.ok(sniperCdAfterFire > 0.5, `Expected sniper cooldown > 0.5, got ${sniperCdAfterFire}`);
  assert.equal(getWeaponCooldown(p, 'sawblade'), 0, 'Unfired exotic weapon must remain ready');

  const shotsAfterSniper = world.shotsFired;
  p.activeWeapon = 'sawblade';
  beginRelicTick(world);
  updateWeaponSystem(world, input, 1 / 60);

  assert.equal(world.shotsFired, shotsAfterSniper + 1, 'Exotic weapon must fire immediately after switching from core weapon');
  assert.ok(getWeaponCooldown(p, 'sawblade') > 0.25, 'Sawblade must set its own isolated cooldown');
  assert.ok(
    getWeaponCooldown(p, 'sniper') < sniperCdAfterFire && getWeaponCooldown(p, 'sniper') > 0.4,
    'Sniper cooldown must continue ticking independently while inactive',
  );

  // Exotic-to-exotic isolation: switching to flamethrower allows firing right away
  p.unlockedWeapons = ['sawblade', 'flamethrower'];
  p.activeWeapon = 'flamethrower';
  const shotsAfterSaw = world.shotsFired;
  beginRelicTick(world);
  updateWeaponSystem(world, input, 1 / 60);
  assert.equal(world.shotsFired, shotsAfterSaw + 1, 'Flamethrower must not share cooldown with sawblade');
  assert.ok(getWeaponCooldown(p, 'flamethrower') > 0.05);
  assert.ok(getWeaponCooldown(p, 'sawblade') > 0.2);

  // HUD cooldown percentage reflects active weapon's isolated cooldown
  const hud = buildHudSnapshot(world, 'playing', false, 10);
  assert.ok(hud.weaponCooldownPct >= 0 && hud.weaponCooldownPct < 1, 'HUD must reflect active weapon cooldown');
  p.activeWeapon = 'flick';
  const hudReady = buildHudSnapshot(world, 'playing', false, 11);
  assert.equal(hudReady.weaponCooldownPct, 1, 'HUD must report ready (1) for weapon with 0 cooldown');
});

test('Cooldown & firing parity across all 6 core weapons and representative exotics + net snapshot roundtrip', () => {
  const weaponsToVerify: WeaponId[] = [
    'flick', 'shotgun', 'sniper', 'plasma', 'rocket', 'stinger',
    'sawblade', 'flamethrower', 'turret_pod', 'blood_siphon', 'reaper_scythe', 'tesla_staff', 'gauss_repeater',
  ];

  for (const id of weaponsToVerify) {
    const world = createCleanArena(`PARITY-${id}`, [id]);
    const enemy = createEnemy(world.allocId(), 'feinter', { x: 510, y: 360 }, 1, new SeededRng(`e-${id}`));
    enemy.hp = 5000;
    enemy.maxHp = 5000;
    enemy.shield = 0;
    enemy.maxShield = 0;
    world.enemies.push(enemy);

    const expectedCd = getEffectiveFireCooldown(world.player, getEffectiveWeaponBaseCooldown(world.player, id));
    const expectedBaseDmg = getEffectiveWeaponBaseDamage(world.player, id);
    assert.ok(expectedBaseDmg > 0 && expectedCd > 0, `${id} base stats must be positive`);

    const input = new ScriptedInput();
    input.held = true;
    beginRelicTick(world);
    updateWeaponSystem(world, input, 1 / 60);

    assert.equal(world.shotsFired, 1, `${id} must fire on first ready tick`);
    const actualCd = getWeaponCooldown(world.player, id);
    assert.ok(
      Math.abs(actualCd - expectedCd) < 1e-6,
      `${id} cooldown parity mismatch: expected ${expectedCd}, got ${actualCd}`,
    );

    // Must not refire on immediate next tick while cooldown > 0
    beginRelicTick(world);
    updateWeaponSystem(world, input, 1 / 60);
    assert.equal(world.shotsFired, 1, `${id} must respect its cooldown on subsequent tick`);
  }

  // Verify net snapshot + compact delta codec roundtrip preserves weaponCooldowns
  const host = createCleanArena('NET-CD', ['sniper', 'sawblade']);
  setWeaponCooldown(host.player, 'sniper', 0.45);
  setWeaponCooldown(host.player, 'sawblade', 0.18);
  grantRelic(host, host.player, 'kinetic_ricochet');

  const rawSnap = buildNetSnapshot(host, { tick: 5, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const wire = encoder.encode(rawSnap);
  const decoded = decoder.decode(JSON.parse(JSON.stringify(wire)));

  const client = createCleanArena('NET-CD', ['flick']);
  client.enterClientMirror();
  const mirror = new ClientMirrorState();
  applyNetSnapshot(client, decoded, mirror, 0.1);

  assert.equal(getWeaponCooldown(client.player, 'sniper'), 0.45);
  assert.equal(getWeaponCooldown(client.player, 'sawblade'), 0.18);
  assert.equal(getWeaponCooldown(client.player, 'flick'), 0);
});
