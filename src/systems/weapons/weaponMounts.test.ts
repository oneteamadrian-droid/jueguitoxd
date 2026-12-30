import assert from 'node:assert/strict';
import test from 'node:test';
import { wearKit } from '../../core/heroKit';
import type { GameEvents, WeaponId } from '../../core/types';
import { World } from '../../core/World';
import type { HeroKit } from '../../data/heroKit';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import { WEAPON_LIST } from '../../data/weapons';
import { EventBus } from '../../engine/EventBus';
import { createEnemy } from '../../entities/Enemy';
import { getAmmoReadout, loadRounds, getPlayerAmmo } from '../ammo';
import {
  acceptsMounts, getMagazineSize, getMountDamageMult, getMountFireStats, getMountRecoilMult, hasBayonet, isBipodPlanted, markLitTarget, MOUNT_RULES, takeReloadSeconds, tickMounts,
} from './weaponMounts';

function armed(weapon: WeaponId, parts: Partial<HeroKit>): World {
  const world = new World(new EventBus<GameEvents>(4), 'MOUNTS');
  world.resetRun('MOUNTS', false, 1);
  world.enemies = [];
  world.player.unlockedWeapons = [weapon];
  world.player.activeWeapon = weapon;
  world.player.appearance = wearKit(world.player.appearance, parts);
  return world;
}

test('Without parts every weapon keeps its approved numbers', () => {
  for (const { id } of WEAPON_LIST) {
    const { player } = armed(id, {});
    const impact = getWeaponImpact(id);
    assert.equal(getMagazineSize(player, id), impact.magSize, id);
    assert.equal(takeReloadSeconds(player), impact.reloadSec, id);
    assert.equal(getMountDamageMult(player), 1, id);
    assert.equal(getMountRecoilMult(player), 1, id);
    assert.deepEqual(getMountFireStats(player), { shotLifeMult: 1, cooldownMult: 1, heatMult: 1, freesStep: false }, id);
  }
});

test('Blades and staves ignore the parts', () => {
  const blade = WEAPON_LIST.find((w) => !acceptsMounts(w.id));
  assert.ok(blade);
  const { player } = armed(blade.id, { muzzle: 'bayonet', under: 'grip', magazine: 'taped' });
  assert.equal(hasBayonet(player), false);
  assert.equal(getMountFireStats(player).freesStep, false);
  assert.equal(takeReloadSeconds(player), getWeaponImpact(blade.id).reloadSec);
});

test('Magazines: the drum holds more, the short one less, and taped ones take turns', () => {
  const base = getWeaponImpact('shotgun');
  assert.equal(getMagazineSize(armed('shotgun', { magazine: 'drum' }).player, 'shotgun'), Math.ceil(base.magSize * 1.6));
  assert.ok(getMagazineSize(armed('shotgun', { magazine: 'short' }).player, 'shotgun') < base.magSize);
  const { player } = armed('shotgun', { magazine: 'taped' });
  const [first, second, third] = [takeReloadSeconds(player), takeReloadSeconds(player), takeReloadSeconds(player)];
  assert.ok(first < base.reloadSec && second > base.reloadSec);
  assert.equal(third, first);
});

test('The bipod helps whoever stands still and bothers whoever walks', () => {
  const { player } = armed('flick', { under: 'bipod' });
  player.vx = 200;
  tickMounts(player, 1);
  assert.equal(getMountDamageMult(player), MOUNT_RULES.bipod.movingDamageMult);
  player.vx = 0;
  tickMounts(player, 0.3);
  assert.equal(isBipodPlanted(player), false);
  tickMounts(player, 0.3);
  assert.equal(getMountDamageMult(player), MOUNT_RULES.bipod.stillDamageMult);
});

test('Rounds taken with the bayonet come out of the reserve and never overflow', () => {
  const world = armed('shotgun', { muzzle: 'bayonet' });
  assert.equal(hasBayonet(world.player), true);
  const ammo = getPlayerAmmo(world, world.player);
  ammo.rounds.shotgun = 5;
  ammo.reserve.heavy = 9;
  loadRounds(world, world.player, MOUNT_RULES.bayonet.roundsPerKill);
  const after = getAmmoReadout(world, world.player, 'shotgun');
  assert.deepEqual([after?.rounds, after?.reserve], [6, 8]);
});

test('The lamp marks only what is hurt from close', () => {
  const world = armed('flick', { under: 'lamp' });
  const near = createEnemy(world.allocId(), 'feinter', { x: world.player.x + 100, y: world.player.y }, 1, world.rng);
  const far = createEnemy(world.allocId(), 'feinter', { x: world.player.x + 500, y: world.player.y }, 1, world.rng);
  for (const e of [near, far]) markLitTarget(world, e);
  assert.ok((near.markTimer ?? 0) > 0);
  assert.equal(far.markTimer ?? 0, 0);
});
