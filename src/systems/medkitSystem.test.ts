import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyRpgProfile } from '../core/rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from '../core/rpg/rpgPersistence';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import {
  cancelMedkitChannel,
  getMedkitMoveSpeedMultiplier,
  getPlayerMedkitState,
  isPlayerChannelingMedkit,
  MEDKIT_CONFIG,
  refillPlayerMedkits,
  stepMedkitChannel,
} from './medkitSystem';
import { getMovementFeelRuntime, MOVEMENT_FEEL } from './movementFeel';
import { getEffectiveDashCooldown } from './RelicSystem';
import { updateMovementSystem } from './MovementSystem';
import { createSquadAllyEntity, sanitizeSquadAllyRunState, updateSquadAllySystem } from './squadAllySystem';
import {
  openStrictParryWindow,
  PARRY_CONFIG,
  tryInterceptProjectileWithParry,
} from './weapons/combatCommitmentAndParry';
import { executeMeleeSlash } from './weapons/weaponMeleeAndAbility';
import { firePrimaryMeleeWeapon } from './weapons/weaponPrimaryMelee';
import { WEAPON_META_MAP } from '../data/weapons';

const DT = 1 / 60;

function makeWorld(seed = 'MEDKIT01'): World {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const world = new World(new EventBus<GameEvents>(8), seed);
  world.setDifficultyMode('asedio');
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.pickups = [];
  world.projectiles.clear();
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  return world;
}

test('1. Slow manual medkit channels ~1.6 s, slows movement, and restores meaningful HP on completion', () => {
  const world = makeWorld('MED_CHAN');
  const p = world.player;
  p.maxHp = 6;
  p.hp = 2;

  const st = getPlayerMedkitState(world, p);
  assert.equal(st.charges, 2, 'Asedio starts with 2 medkit charges');
  assert.equal(st.maxCharges, 3, 'Asedio caps at 3 medkit charges');

  // Begin channeling for 0.8 s (halfway): still channeling, no heal yet, movement slowed
  for (let i = 0; i < 48; i++) {
    stepMedkitChannel(world, p, true, false, DT);
  }
  assert.equal(isPlayerChannelingMedkit(world, p.slot), true);
  assert.equal(getMedkitMoveSpeedMultiplier(world, p.slot), MEDKIT_CONFIG.channelMoveSpeedMult);
  assert.equal(p.hp, 2, 'must not heal before channel finishes');
  assert.equal(st.charges, 2, 'must not consume charge before completion');

  // Complete remaining ~0.8 s and release key upon completion
  let completed = false;
  for (let i = 0; i < 54; i++) {
    const res = stepMedkitChannel(world, p, true, false, DT);
    if (res.completedNow) {
      completed = true;
      break;
    }
  }
  assert.equal(completed, true);
  assert.equal(isPlayerChannelingMedkit(world, p.slot), false);
  assert.equal(p.hp, 2 + MEDKIT_CONFIG.healAmount);
  assert.equal(st.charges, 1);

  // Refill at refuge/supply cache/Compuerta up to maxCharges (3)
  assert.equal(refillPlayerMedkits(world, p, 1, 'refuge'), 1);
  assert.equal(refillPlayerMedkits(world, p, 1, 'compuerta_gift'), 1);
  assert.equal(refillPlayerMedkits(world, p, 1, 'supply_cache'), 0, 'capped at maxCharges');
  assert.equal(st.charges, 3);
});

test('2. Medkit channel is canceled cleanly on dash, attack, or heavy hit without spending charge', () => {
  const world = makeWorld('MED_CANCEL');
  const p = world.player;
  p.maxHp = 6;
  p.hp = 3;

  // Cancel on attack
  stepMedkitChannel(world, p, true, false, 0.4);
  assert.equal(isPlayerChannelingMedkit(world, p.slot), true);
  const atkCancel = stepMedkitChannel(world, p, true, true, DT);
  assert.equal(atkCancel.canceledNow, true);
  assert.equal(isPlayerChannelingMedkit(world, p.slot), false);
  assert.equal(getPlayerMedkitState(world, p).charges, 2);

  // Cancel on dash via MovementSystem
  stepMedkitChannel(world, p, true, false, 0.5);
  assert.equal(isPlayerChannelingMedkit(world, p.slot), true);
  const input = new InputManager();
  input.triggerVirtualDash();
  updateMovementSystem(world, input, DT);
  assert.equal(isPlayerChannelingMedkit(world, p.slot), false);
  assert.equal(getPlayerMedkitState(world, p).charges, 2);

  // Cancel on heavy hit (2 HP damage)
  p.dashTimer = 0;
  p.invulnTimer = 0;
  stepMedkitChannel(world, p, true, false, 0.5);
  assert.equal(isPlayerChannelingMedkit(world, p.slot), true);
  world.damagePlayer(2, 'Golpe pesado');
  assert.equal(isPlayerChannelingMedkit(world, p.slot), false);
  assert.equal(getPlayerMedkitState(world, p).charges, 2);

  // Explicit cancel helper returns false when not channeling
  assert.equal(cancelMedkitChannel(world, p, 'released'), false);
});

test('3. Active squad ally shifts into protective cover stance while Tres channels a medkit', () => {
  const world = makeWorld('MED_COVER');
  const p = world.player;
  p.maxHp = 6;
  p.hp = 2;
  const ally = createSquadAllyEntity('ilsa', p.x - 50, p.y);
  ally.actionCooldown = 5.0; // Normally on cooldown
  world.runtime.squadAlly = sanitizeSquadAllyRunState({ assignedAllyId: 'ilsa', activeAlly: ally });
  const threat = createEnemy(world.allocId(), 'lancer', { x: p.x + 220, y: p.y }, 1, new SeededRng('t'));
  world.enemies.push(threat);

  // Start medkit channel
  stepMedkitChannel(world, p, true, false, 0.2);
  for (let i = 0; i < 40; i++) {
    updateSquadAllySystem(world, DT);
  }
  const liveAlly = world.runtime.squadAlly!.activeAlly!;
  assert.equal(liveAlly.coverStanceActive, true, 'ally must enter cover stance during medkit channel');
  assert.ok(liveAlly.shieldPulseTimer > 0, 'Ilsa must project cover shield while Tres heals');
  assert.ok(liveAlly.x > p.x, 'ally must step between Tres and the threat to the east');

  // Stop channeling -> ally leaves cover stance
  cancelMedkitChannel(world, p, 'released');
  updateSquadAllySystem(world, DT);
  assert.equal(liveAlly.coverStanceActive, false);
});

test('4. Enemy deaths drop zero instant HP/vitality orbs while keeping gold & ammo drops intact', () => {
  const world = makeWorld('NO_HP_ORBS');
  world.player.hp = 1;
  world.player.unlockedWeapons = ['shotgun'];
  world.player.activeWeapon = 'shotgun';

  for (let i = 0; i < 12; i++) {
    const e = createEnemy(world.allocId(), 'lancer', { x: 400 + i * 20, y: 360 }, 2, world.rng, { isElite: i % 2 === 0 });
    world.enemies.push(e);
    finalizeEnemyDeath(world, e, e.hp, 1, 0);
  }
  const boss = createEnemy(world.allocId(), 'boss', { x: 520, y: 360 }, 3, world.rng);
  world.enemies.push(boss);
  finalizeEnemyDeath(world, boss, boss.hp, 1, 0);

  const vitalityOrbs = world.pickups.filter((pk) => pk.kind === 'vitality');
  const goldOrbs = world.pickups.filter((pk) => pk.kind === 'shard');
  const ammoOrbs = world.pickups.filter((pk) => pk.kind === 'ammo_heavy');
  assert.equal(vitalityOrbs.length, 0, 'combat enemy deaths must drop 0 instant HP/vitality orbs');
  assert.ok(goldOrbs.length > 0, 'gold drops must remain intact');
  assert.ok(ammoOrbs.length > 0, 'ammo drops must remain intact');
});

test('5. Parry and Finisher (remate) each grant a small capped vitality trickle (+1 HP pip)', () => {
  const world = makeWorld('TRICKLE');
  const p = world.player;
  p.maxHp = 6;
  p.hp = 3;
  p.aimAngle = 0;

  // Parry reflection -> +1 HP trickle
  const proj = world.spawnProjectile({
    owner: 'enemy',
    kind: 'enemy',
    x: p.x + 28,
    y: p.y,
    vx: -260,
    vy: 0,
    radius: 6,
    damage: 1,
    damageAmount: 1,
    maxLife: 2,
    pierceLeft: 0,
    color: '#f43f5e',
  });
  openStrictParryWindow(world, p, p.stats.meleeRange, 1.2, p.stats.meleeDamage, 0);
  assert.ok(p.parryWindowTimer! >= PARRY_CONFIG.windowSec - 1e-4);
  if (proj.owner === 'enemy') {
    assert.equal(tryInterceptProjectileWithParry(world, p, proj), true);
  }
  assert.equal(p.hp, 4, 'perfect parry must grant +1 HP trickle');

  // 3rd-hit melee combo finisher (remate) -> +1 HP trickle
  const foe = createEnemy(world.allocId(), 'lancer', { x: p.x + 56, y: p.y }, 1, new SeededRng('fin'));
  foe.hp = 500;
  foe.maxHp = 500;
  world.enemies.push(foe);
  p.activeWeapon = 'rust_cleaver';
  p.unlockedWeapons = ['rust_cleaver'];
  p.meleeComboStep = 2;
  p.mana = p.maxMana;
  firePrimaryMeleeWeapon(world, p, WEAPON_META_MAP.rust_cleaver, 1, 0, 0, 0);
  assert.equal(p.hp, 5, '3rd-hit melee finisher (remate) must grant +1 HP trickle');

  // Room cap (2 per room) prevents infinite trickle farming in one room
  const foe2 = createEnemy(world.allocId(), 'lancer', { x: p.x + 48, y: p.y }, 1, new SeededRng('fin2'));
  foe2.hp = 10;
  world.enemies.push(foe2);
  p.meleeCooldownTimer = 0;
  executeMeleeSlash(world);
  assert.equal(p.hp, 5, 'room trickle cap must prevent farming past 2 HP per room');
});

test('6. 3rd consecutive dash incurs stamina fatigue and exposed recovery while 1st and 2nd stay snappy', () => {
  const world = makeWorld('DASH_EXPOSURE');
  const p = world.player;
  const input = new InputManager();
  p.mana = 100;
  p.maxMana = 100;

  const baseCd = getEffectiveDashCooldown(p);

  // Dash 1: snappy, no exposure, no fatigue
  input.triggerVirtualDash();
  updateMovementSystem(world, input, DT);
  const cd1 = p.dashCooldownTimer;
  const feel1 = getMovementFeelRuntime(world, p.slot);
  assert.ok(cd1 <= baseCd + 1e-4, `1st dash cooldown (${cd1}) must stay snappy (<= ${baseCd})`);
  assert.equal(feel1.dashChain, 1);
  assert.equal(feel1.dashExposed, false);
  assert.equal(p.mana, 100);

  // Dash 2 (inside chain window): still snappy, no exposure, no fatigue
  p.dashTimer = 0;
  p.dashCooldownTimer = 0;
  input.triggerVirtualDash();
  updateMovementSystem(world, input, DT);
  const cd2 = p.dashCooldownTimer;
  assert.ok(cd2 <= baseCd + 1e-4, `2nd dash cooldown (${cd2}) must stay snappy (<= ${baseCd})`);
  assert.equal(feel1.dashChain, 2);
  assert.equal(feel1.dashExposed, false);
  assert.equal(p.mana, 100);

  // Dash 3 (consecutive): longer cooldown, stamina/MP fatigue, exposed recovery flag
  p.dashTimer = 0;
  p.dashCooldownTimer = 0;
  input.triggerVirtualDash();
  updateMovementSystem(world, input, DT);
  const cd3 = p.dashCooldownTimer;
  assert.equal(feel1.dashChain, 3);
  assert.equal(feel1.dashExposed, true, '3rd consecutive dash must expose readable recovery flag');
  assert.ok(cd3 > baseCd * 1.4, `3rd dash cooldown (${cd3}) must incur exposure penalty over base (${baseCd})`);
  assert.equal(p.mana, 100 - MOVEMENT_FEEL.thirdDashFatigueMana);

  // Input buffering preserved: pressing dash slightly before cooldown expires is NOT dropped while on cooldown
  p.dashTimer = 0;
  p.dashCooldownTimer = 0.05;
  input.triggerVirtualDash();
  updateMovementSystem(world, input, DT);
  assert.equal(input.getSnapshot().dashBuffered, true, 'buffered dash must be preserved until cooldown expires');
});
