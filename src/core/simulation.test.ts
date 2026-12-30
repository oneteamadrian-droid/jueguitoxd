import test from 'node:test';
import assert from 'node:assert/strict';
import { AESTHETIC_THEMES, ARENA_CONFIG, MAX_EQUIPPED_WEAPONS } from './config';
import {
  DEFAULT_CHARACTER_APPEARANCE,
  randomizeCharacterAppearance,
  sanitizeAppearance,
  summarizeAppearance,
} from './character';
import {
  describeRoomProgress,
  generateBonusRoomLayout,
  generateRoomLayout,
  shouldSpawnBonusSanctuary,
  validateRoomConnectivity,
} from './RoomGenerator';
import { RunStateMachine } from './RunStateMachine';
import type { GameEvents } from './types';
import {
  buildBlacksmithUpgrades,
  buildHealerServices,
  CURSED_PACT_POOL,
  STAGE_PERK_POOL,
} from './upgrades';
import { World } from './World';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { segmentIntersectsCircle, updateCollisionSystem } from '../systems/CollisionSystem';
import { updatePetSystem } from '../systems/PetSystem';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { ALL_WEAPON_IDS } from '../data/weapons';
import { executeActiveAbility, executeMeleeSlash, updateWeaponSystem } from '../systems/WeaponSystem';

test('RoomGenerator builds deterministic BFS-connected rooms with directional doors (N/S/E/W), crates, traps, and Boss every 3 stages', () => {
  const seenDirections = new Set<string>();
  for (let roomNum = 1; roomNum <= 15; roomNum++) {
    const layoutA = generateRoomLayout('ALPHA9', roomNum, 'south');
    const layoutB = generateRoomLayout('ALPHA9', roomNum, 'south');

    assert.deepEqual(layoutA, layoutB);
    assert.equal(validateRoomConnectivity(layoutA), true);
    seenDirections.add(layoutA.exitGate.direction);
    assert.ok(layoutA.floorDetails.length > 0, 'Rooms should include subtle floor details');

    if (!layoutA.isBossRoom) {
      assert.ok(layoutA.enemySpawns.length >= 3);
      for (const spawn of layoutA.enemySpawns) {
        const dist = Math.hypot(spawn.x - layoutA.playerSpawn.x, spawn.y - layoutA.playerSpawn.y);
        assert.ok(dist >= ARENA_CONFIG.safeSpawnRadius - 1);
      }
    }
  }

  assert.ok(seenDirections.size >= 2, 'Doors must not appear only at the top (north)');

  // 5-room stages: Stage 1 = rooms 1..5 (Boss on 5), Stage 2 = rooms 6..10 (Boss on 10), Stage 3 = rooms 11..15 (Boss on 15)
  assert.equal(describeRoomProgress(4).isLastRoomOfStage, false);
  assert.equal(describeRoomProgress(4).isBossRoom, false);
  assert.equal(describeRoomProgress(5).isLastRoomOfStage, true);
  assert.equal(describeRoomProgress(5).isBossRoom, true);
  assert.equal(describeRoomProgress(6).stageNumber, 2);
  assert.equal(describeRoomProgress(15).stageNumber, 3);
  assert.equal(describeRoomProgress(15).isBossRoom, true);
  assert.equal(describeRoomProgress(16).stageNumber, 4);
  assert.equal(describeRoomProgress(3).isEliteRoom, true);

  // Bonus Sanctuary contains 2 or 3 stations (Gashapon / Cursed Pact Altar / Challenge Obelisk)
  const bonus = generateBonusRoomLayout('ALPHA9', 4, 2, 'south');
  assert.equal(bonus.isBonusRoom, true);
  assert.equal(bonus.exitGate.unlocked, true);
  const stationCount =
    (bonus.bonusAltar ? 1 : 0) + (bonus.gashapon ? 1 : 0) + (bonus.challengeObelisk ? 1 : 0);
  assert.ok(stationCount === 2 || stationCount === 3, `Expected 2 or 3 stations, got ${stationCount}`);
});

test('Player starts with only 1 ranged weapon, spends mana on fire, and gets 0 free MP on ranged hits', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'MANA1');
  world.resetRun('MANA1', false, 1);

  assert.deepEqual(world.player.unlockedWeapons, ['flick']);
  assert.equal(world.switchWeapon('sniper'), false, 'Locked weapons cannot be equipped at start');

  const input = new InputManager();
  world.player.aimAngle = 0;
  input.setVirtualAim(1, 0, true);
  const manaBefore = world.player.mana;
  updateWeaponSystem(world, input, 1 / 60);
  assert.ok(world.player.mana < manaBefore, 'Firing must spend mana');

  const manaAfterShot = world.player.mana;
  const target = world.enemies[0];
  target.x = world.player.x + 42;
  target.y = world.player.y;
  updateCollisionSystem(world, 1 / 60);
  assert.equal(world.player.mana, manaAfterShot, 'Ranged shots must grant 0 free MP on hit');
});

test('Strict parry melee sword damages enemies, reflects bullets within 0.16s window, costs 0 mana, and restores melee + parry MP', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'SWORD7');
  world.resetRun('SWORD7', false, 1);

  world.player.mana = 20;
  world.player.aimAngle = 0;

  const target = world.enemies[0];
  target.x = world.player.x + 68;
  target.y = world.player.y;
  target.shield = 0;
  const hpBefore = target.hp;

  const enemyBullet = world.spawnProjectile({
    owner: 'enemy',
    x: world.player.x + 56,
    y: world.player.y + 4,
    vx: -220,
    vy: 0,
    radius: 6,
    damage: 1,
    maxLife: 2,
    pierceLeft: 0,
    color: '#ef4444',
  });

  const swung = executeMeleeSlash(world);
  assert.equal(swung, true);
  assert.ok(target.hp < hpBefore, 'Melee slash must hit enemies at safe mid-low range');
  assert.equal(enemyBullet.owner === 'player' && enemyBullet.parryReflected, true, 'Strict parry must reflect incoming enemy bullets with guaranteed crit');
  assert.ok(world.player.mana >= 20 + 14 + 28, 'Melee hit (+14) and Perfect Parry (+28) must restore MP');
});

test('Mechanical synergies trigger Ricochet, Split-on-Hit, and Elemental Reactions (Choque Térmico)', () => {
  const bus = new EventBus<GameEvents>();
  let reactionFired = false;
  bus.on('elementalReaction', ({ kind }) => {
    if (kind === 'thermal_shock') reactionFired = true;
  });

  const world = new World(bus, 'SYN88');
  world.resetRun('SYN88', false, 1);
  world.player.synergies.ricochet = 2;
  world.player.synergies.splitOnHit = true;
  world.player.synergies.chainLightning = true;

  // Test Ricochet off top arena wall
  const bounceBolt = world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: 420,
    y: ARENA_CONFIG.wallThickness + 2,
    vx: 100,
    vy: -600,
    radius: 5,
    damage: 25,
    maxLife: 1.5,
    pierceLeft: 0,
    bouncesLeft: 2,
    color: '#38bdf8',
  });
  updateCollisionSystem(world, 1 / 60);
  assert.equal(bounceBolt.active, true, 'Projectile with bouncesLeft > 0 must ricochet off wall');
  assert.equal(bounceBolt.bouncesLeft, 1);
  assert.ok(bounceBolt.vy > 0, 'Vertical velocity must invert on top wall ricochet');
  assert.ok(bounceBolt.damage > 25, 'Ricochet must amplify projectile damage');

  // Test Split-on-Hit + Cryo/Lightning Choque Térmico reaction (in open space near player)
  const target = world.enemies[0];
  target.x = world.player.x + 60;
  target.y = world.player.y;
  target.shield = 0;
  target.hp = 200;
  target.freezeTimer = 2.0; // Frozen!

  world.spawnProjectile({
    owner: 'player',
    kind: 'plasma',
    x: target.x - 10,
    y: target.y,
    vx: 900,
    vy: 0,
    radius: 6,
    damage: 30,
    maxLife: 1,
    pierceLeft: 0,
    chainLeft: 2,
    color: '#a855f7',
  });

  updateCollisionSystem(world, 1 / 60);
  assert.equal(reactionFired, true, 'Hitting a frozen enemy with lightning/plasma must trigger Choque Térmico');
  let splitCount = 0;
  world.projectiles.forEachActive((pr) => {
    if (pr.isSplitChild) splitCount++;
  });
  assert.ok(splitCount >= 2, 'splitOnHit must spawn secondary shrapnel projectiles');
});

test('Economy & Gambling: Reroll spends Oro, Gashapon deducts Oro & yields valid outcome, and 3-Wave Challenge Obelisk works end-to-end', () => {
  const bus = new EventBus<GameEvents>();
  // Pick a deterministic seed whose Bonus Sanctuary includes both Gashapon and Challenge Obelisk
  let testSeed = 'GAMBLE42';
  for (let i = 0; i < 60; i++) {
    const candidate = `GAMBLE${i}`;
    const probe = generateBonusRoomLayout(candidate, 4, 2, 'south');
    if (probe.gashapon && probe.challengeObelisk) {
      testSeed = candidate;
      break;
    }
  }

  const world = new World(bus, testSeed);
  world.resetRun(testSeed, false, 1, true); // Start directly in Bonus Sanctuary

  assert.equal(world.room.isBonusRoom, true);
  assert.ok(world.gold >= 90, 'Sanctuary test run should have starting Oro');

  // Test Reroll
  world.rollStagePerks(false);
  const goldBeforeReroll = world.gold;
  const cost = world.getRerollCost();
  const rerolled = world.rerollUpgradeChoices();
  assert.equal(rerolled, true);
  assert.equal(world.gold, goldBeforeReroll - cost);
  assert.ok(world.getRerollCost() > cost, 'Reroll cost should escalate per reroll');

  // Test Gashapon spin (with progressive cost inflation)
  const gash = world.room.gashapon;
  assert.ok(gash);
  const goldBeforeGash = world.gold;
  const gashCostBefore = gash.cost;
  const usesBefore = gash.usesLeft;
  const result = world.spinGashapon();
  assert.ok(result !== null, 'Gashapon spin should succeed with sufficient Oro');
  assert.equal(world.gold, goldBeforeGash - gashCostBefore);
  assert.ok(gash.cost > gashCostBefore, 'Gashapon cost should inflate progressively after each spin');
  assert.ok(gash.usesLeft < usesBefore);

  // Test 3-Wave Challenge Obelisk
  const obelisk = world.room.challengeObelisk;
  assert.ok(obelisk);
  assert.equal(world.startChallengeWaves(), true);
  assert.equal(obelisk.state, 'active');
  assert.equal(obelisk.currentWave, 1);
  assert.equal(world.room.exitGate.unlocked, false, 'Challenge must lock exit gate until cleared');
  assert.ok(world.enemies.length >= 3, 'Wave 1 must spawn enemies');

  // Clear Wave 1 -> Wave 2 -> Wave 3 -> Completed!
  const goldBeforeReward = world.gold;
  for (let w = 1; w <= 3; w++) {
    world.enemies = [];
    for (let i = 0; i < 60; i++) {
      updateProgressionSystem(world, 1 / 60);
    }
  }
  assert.equal(obelisk.state, 'completed');
  assert.equal(world.room.exitGate.unlocked, true, 'Completing Wave 3 must unlock exit gate');
  assert.ok(world.gold > goldBeforeReward, 'Completing Challenge Obelisk must award Oro');
});

test('Shotgun, Plasma, Active Ability (Pulso de Ruptura), and Destructible Crates work cleanly', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'ARSENAL5');
  world.resetRun('ARSENAL5', false, 1);

  world.player.unlockedWeapons.push('shotgun', 'plasma');
  const input = new InputManager();
  world.player.aimAngle = 0;
  input.setVirtualAim(1, 0, true);

  // Shotgun fires 5 pellets
  world.switchWeapon('shotgun');
  updateWeaponSystem(world, input, 1 / 60);
  let pelletCount = 0;
  world.projectiles.forEachActive((pr) => {
    if (pr.kind === 'pellet') pelletCount++;
  });
  assert.equal(pelletCount, 5, 'Shotgun must fire 5 pellets');

  // Plasma fires chain-capable plasma bolt
  world.switchWeapon('plasma');
  updateWeaponSystem(world, input, 1 / 60);
  let foundPlasmaChain = false;
  world.projectiles.forEachActive((pr) => {
    if (pr.kind === 'plasma' && pr.chainLeft >= 2) foundPlasmaChain = true;
  });
  assert.equal(foundPlasmaChain, true, 'Plasma weapon must fire chaining bolt');

  // Active Ability converts nearby enemy bullets to Gold + Mana and activates Hyper-Reflex
  world.player.mana = 30;
  const goldBefore = world.gold;
  const enemyBullet = world.spawnProjectile({
    owner: 'enemy',
    x: world.player.x + 80,
    y: world.player.y,
    vx: -100,
    vy: 0,
    radius: 6,
    damage: 1,
    maxLife: 2,
    pierceLeft: 0,
    color: '#ff2a55',
  });
  const firedAbility = executeActiveAbility(world);
  assert.equal(firedAbility, true);
  assert.equal(enemyBullet.active, false, 'Pulso de Ruptura must erase nearby enemy bullets');
  assert.ok(world.gold > goldBefore, 'Converted enemy bullets must grant Oro');
  assert.ok(world.player.mana > 30, 'Converted enemy bullets must restore Maná');
  assert.ok(world.player.hyperReflexTimer > 0, 'Pulso de Ruptura must activate Hyper-Reflex window');

  // Destructible Crate drops pickups when broken
  const crate = {
    id: 9999,
    kind: 'crate' as const,
    x: 500,
    y: 400,
    radius: 20,
    hp: 10,
    maxHp: 22,
    hitFlashTimer: 0,
    detonated: false,
  };
  world.hazards.push(crate);
  const pickupsBefore = world.pickups.length;
  world.damageHazard(crate, 40);
  assert.ok(world.pickups.length > pickupsBefore, 'Breaking a destructible crate must drop pickups');
});

test('Perks occur only at end of stage; Boss at Stage 3 grants perk + unlocks a new weapon; Bonus room offers Cursed Pacts', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'BOSS13');
  world.resetRun('BOSS13', false, 1);

  world.enemies = [];
  const p = world.player;
  for (let step = 0; step < 4 && !world.room.exitGate.unlocked; step++) {
    updateProgressionSystem(world, 0.95);
    world.enemies = [];
  }
  updateProgressionSystem(world, 1 / 60);
  assert.equal(world.room.exitGate.unlocked, true);

  const g = world.room.exitGate;
  if (g.direction === 'north') {
    p.x = g.x + g.width * 0.5;
    p.y = ARENA_CONFIG.wallThickness + 2;
  } else if (g.direction === 'south') {
    p.x = g.x + g.width * 0.5;
    p.y = world.room.height - ARENA_CONFIG.wallThickness - 2;
  } else if (g.direction === 'east') {
    p.x = world.room.width - ARENA_CONFIG.wallThickness - 2;
    p.y = g.y + g.height * 0.5;
  } else {
    p.x = ARENA_CONFIG.wallThickness + 2;
    p.y = g.y + g.height * 0.5;
  }
  const midOutcome = updateProgressionSystem(world, 1 / 60);
  assert.equal(midOutcome.advanceDirectRoom, true);
  assert.equal(midOutcome.enterUpgradeDraft, false);

  world.resetRun('BOSS13', false, 15);
  const boss = world.getLivingBoss();
  assert.ok(boss, 'Room 15 must spawn the Stage 3 Boss');
  assert.ok(world.pet, 'Stage 3 must include an active companion pet');

  const equippedBeforeBoss = [...world.player.unlockedWeapons];
  world.rollStagePerks(true);
  assert.equal(world.upgradeMode, 'boss_reward');
  assert.ok(
    world.bossWeaponOffer !== null &&
      ALL_WEAPON_IDS.includes(world.bossWeaponOffer) &&
      !equippedBeforeBoss.includes(world.bossWeaponOffer),
    'Boss chest must offer a rarity-weighted catalog weapon not already equipped',
  );
  const offered = world.bossWeaponOffer;
  world.applyUpgradeById(world.upgradeChoices[0].id);
  assert.ok(offered && world.player.unlockedWeapons.includes(offered), 'Boss reward must unlock offered weapon');

  world.loadBonusRoom();
  assert.equal(world.room.isBonusRoom, true);
  world.rollCursedPacts();
  assert.equal(world.upgradeMode, 'cursed_pact');
  assert.ok(world.upgradeChoices.every((u) => u.isCursed && u.buffText && u.nerfText));
});

test('Stage 2 companion pet assists in combat and follows hero', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'PET2');
  world.resetRun('PET2', false, 6);

  assert.ok(world.pet && world.pet.kind === 'hound', 'Stage 2 should spawn Mastín de Acero');
  const enemy = world.enemies[0];
  enemy.x = world.pet.x + 10;
  enemy.y = world.pet.y;
  enemy.shield = 0;
  world.pet.actionCooldown = 0;
  const hpBefore = enemy.hp;

  updatePetSystem(world, 1 / 60);
  assert.ok(enemy.hp < hpBefore, 'Companion hound pet should bite nearby enemies');
});

test('Unified plano aesthetic resolves cleanly across biomes and Boss Intro FSM transitions work', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'STYLE8');
  assert.equal(world.aestheticMode, 'plano');

  const seenStyles = new Set<string>();
  for (let roomNum = 1; roomNum <= 16; roomNum++) {
    world.resetRun('STYLE8', false, roomNum);
    const resolved = world.resolveAesthetic();
    assert.equal(resolved, world.room.resolvedAesthetic);
    assert.ok(AESTHETIC_THEMES[resolved], `Resolved aesthetic ${resolved} must exist in AESTHETIC_THEMES`);
    seenStyles.add(resolved);
  }
  assert.deepEqual([...seenStyles], ['plano'], 'All rooms must resolve to the unified plano aesthetic');

  assert.equal(segmentIntersectsCircle(0, 0, 100, 0, 50, 4, 14), true);
  assert.equal(segmentIntersectsCircle(0, 0, 100, 0, 50, 40, 14), false);

  const fsm = new RunStateMachine(bus, 'title');
  assert.equal(fsm.transition('paused'), false);
  assert.equal(fsm.transition('boss_intro'), true);
  assert.equal(fsm.transition('playing'), true);
  assert.equal(fsm.transition('upgrade'), true);
  assert.equal(fsm.transition('playing'), true);
  assert.equal(fsm.transition('gameover'), true);
});

test('Character customization validates, randomizes, and propagates to HUD snapshot', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'HERO1');

  const sanitized = sanitizeAppearance({
    helmet: 'invalid' as never,
    backGear: 'halo_ring',
    shoulderStyle: 'spiked',
    armorColor: '#notvalid',
    visorColor: '#c084fc',
  });
  assert.equal(sanitized.helmet, DEFAULT_CHARACTER_APPEARANCE.helmet);
  assert.equal(sanitized.backGear, 'halo_ring');
  assert.equal(sanitized.shoulderStyle, 'spiked');
  assert.equal(sanitized.armorColor, DEFAULT_CHARACTER_APPEARANCE.armorColor);
  assert.equal(sanitized.visorColor, '#c084fc');

  world.setCharacterAppearance({
    helmet: 'oni',
    backGear: 'halo_ring',
    shoulderStyle: 'spiked',
    armorColor: '#7c3aed',
    visorColor: '#38bdf8',
  });
  const hud = world.buildHudSnapshot('playing', false, 60);
  assert.equal(hud.appearance.helmet, 'oni');
  assert.equal(hud.appearance.backGear, 'halo_ring');
  assert.equal(hud.appearance.shoulderStyle, 'spiked');
  assert.equal(summarizeAppearance(hud.appearance), 'Careta de asalto · Bobina de cable');

  const randomHero = randomizeCharacterAppearance();
  assert.ok(summarizeAppearance(randomHero).includes('·'));
});

test('Default aesthetic is always Eco del Abismo (plano); Bonus Sanctuaries appear sometimes with 2 or 3 stations', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'DYN1');
  assert.equal(world.aestheticMode, 'plano', 'Aesthetic mode must default to plano');

  // Bonus Sanctuary probability must return both true and false across stages/seeds
  let sawTrue = false;
  let sawFalse = false;
  for (let s = 1; s <= 25; s++) {
    const spawns = shouldSpawnBonusSanctuary('RUNSEED', s);
    if (spawns) sawTrue = true;
    else sawFalse = true;
  }
  assert.equal(sawTrue, true, 'Bonus Sanctuary should appear on some stages');
  assert.equal(sawFalse, true, 'Bonus Sanctuary must NOT appear on every single stage');

  // Sanctuaries must sometimes spawn only 2 stations and sometimes all 3
  let sawTwoStations = false;
  let sawThreeStations = false;
  for (let i = 1; i <= 40; i++) {
    const layout = generateBonusRoomLayout(`SANC${i}`, i * 4, i, 'south');
    const count =
      (layout.gashapon ? 1 : 0) + (layout.bonusAltar ? 1 : 0) + (layout.challengeObelisk ? 1 : 0);
    assert.ok(count === 2 || count === 3, 'Sanctuary must spawn 2 or 3 stations');
    if (count === 2) sawTwoStations = true;
    if (count === 3) sawThreeStations = true;
  }
  assert.equal(sawTwoStations, true, 'Some Sanctuaries must contain only 2 stations');
  assert.equal(sawThreeStations, true, 'Some Sanctuaries must contain all 3 stations');
});

test('Stage rooms occasionally spawn Blacksmith or Healer NPCs; strict 2-weapon cap enforces weapon swap', () => {
  let sawBlacksmith = false;
  let sawHealer = false;
  let sawNone = false;
  for (let room = 2; room <= 30; room++) {
    const layout = generateRoomLayout('NPCSEED9', room, 'south');
    if (layout.isBossRoom) continue;
    if (layout.npc?.kind === 'blacksmith') sawBlacksmith = true;
    else if (layout.npc?.kind === 'healer') sawHealer = true;
    else sawNone = true;
  }
  assert.equal(sawBlacksmith, true, 'Some rooms must spawn a Blacksmith');
  assert.equal(sawHealer, true, 'Some rooms must spawn a Healer');
  assert.equal(sawNone, true, 'Not every room should have an NPC');

  // Strict 2-weapon loadout limit
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'TWO2');
  world.resetRun('TWO2', false, 1);
  assert.equal(world.player.unlockedWeapons.length, 1);

  // 2nd weapon equips directly without swap modal
  const res2 = world.offerWeapon('shotgun');
  assert.equal(res2.equipped, true);
  assert.equal(res2.needsSwap, false);
  assert.equal(world.player.unlockedWeapons.length, MAX_EQUIPPED_WEAPONS);
  assert.deepEqual(world.player.unlockedWeapons, ['flick', 'shotgun']);

  // 3rd weapon triggers swap modal
  const res3 = world.offerWeapon('sniper');
  assert.equal(res3.needsSwap, true);
  assert.equal(world.upgradeMode, 'weapon_swap');
  assert.equal(world.pendingWeaponOffer, 'sniper');

  // Replacing slot 1 keeps total at 2 weapons
  const replaced = world.replaceWeaponSlot(1);
  assert.equal(replaced, true);
  assert.deepEqual(world.player.unlockedWeapons, ['flick', 'sniper']);
  assert.equal(world.player.activeWeapon, 'sniper');

  // Offering a 4th weapon and declining grants +20 Oro scrap
  const goldBefore = world.gold;
  assert.equal(world.offerWeapon('rocket').needsSwap, true);
  world.declineWeaponOffer();
  assert.equal(world.gold, goldBefore + 20);
  assert.deepEqual(world.player.unlockedWeapons, ['flick', 'sniper']);
});

test('General perks are never weapon-specific; Blacksmith upgrades target equipped weapons for Oro and Healer restores HP/purifies curses', () => {
  // All stage perks and cursed pacts must be weapon-agnostic
  for (const perk of [...STAGE_PERK_POOL, ...CURSED_PACT_POOL]) {
    assert.equal(perk.targetWeapon, undefined, `Perk ${perk.id} must NOT be tied to a specific weapon`);
  }

  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'FORGE99');
  world.resetRun('FORGE99', false, 2, false, 'blacksmith', true); // starts with flick + shotgun
  world.gold = 200;
  world.enemies = [];
  world.room.exitGate.unlocked = true;

  const blacksmithOffers = buildBlacksmithUpgrades(world.player);
  assert.ok(blacksmithOffers.length >= 2);
  const forgeOffers = blacksmithOffers.filter((o) => o.serviceKey !== 'sealed_relic');
  const sealedOffer = blacksmithOffers.find((o) => o.serviceKey === 'sealed_relic');
  assert.ok(forgeOffers.length >= 2, 'Blacksmith must offer weapon forge upgrades');
  assert.ok(sealedOffer && (sealedOffer.goldCost ?? 0) >= 85, 'Blacksmith must include Paid Sealed Relic sink');
  for (const offer of forgeOffers) {
    assert.ok(
      offer.targetWeapon && world.player.unlockedWeapons.includes(offer.targetWeapon),
      'Blacksmith forge upgrades must ONLY target currently equipped weapons',
    );
    assert.ok((offer.goldCost ?? 0) > 0, 'Blacksmith upgrades must cost Oro');
  }

  assert.equal(world.openNpcOffers(), true);
  assert.equal(world.upgradeMode, 'blacksmith');
  const firstOffer = world.upgradeChoices[0];
  const goldBeforeForge = world.gold;
  const targetWeapon = firstOffer.targetWeapon!;
  const lvlBefore = world.player.weaponLevels[targetWeapon];

  const applied = world.applyUpgradeById(firstOffer.id);
  assert.equal(applied, true);
  assert.equal(world.gold, goldBeforeForge - (firstOffer.goldCost ?? 0));
  assert.equal(world.player.weaponLevels[targetWeapon], lvlBefore + 1);

  // Test Healer services
  world.resetRun('HEAL99', false, 2, false, 'healer', false);
  world.gold = 200;
  world.player.hp = 2;
  world.curses = 2;
  world.enemies = [];
  world.room.exitGate.unlocked = true;

  const healerOffers = buildHealerServices(world.player, world.curses);
  assert.ok(healerOffers.some((o) => o.serviceKey === 'heal_hp'));
  assert.ok(healerOffers.some((o) => o.serviceKey === 'purify_curse'));

  assert.equal(world.openNpcOffers(), true);
  assert.equal(world.upgradeMode, 'healer');
  const purify = world.upgradeChoices.find((o) => o.serviceKey === 'purify_curse');
  assert.ok(purify);
  const goldBeforeHeal = world.gold;
  world.applyUpgradeById(purify.id);
  assert.equal(world.curses, 1);
  assert.equal(world.gold, goldBeforeHeal - (purify.goldCost ?? 0));
});

test('Atmospheric muzzle flashes, dash ghosts, and archetype enemy audio events work cleanly', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'ATMOS1');
  world.resetRun('ATMOS1', false, 1);

  const shotEvents: string[] = [];
  bus.on('shotFired', ({ weapon }) => shotEvents.push(weapon));

  const input = new InputManager();
  input.setVirtualAim(1, 0, true);
  updateWeaponSystem(world, input, 1 / 60);

  assert.equal(shotEvents.length, 1);
  assert.equal(world.muzzleFlashes.length, 1, 'Firing a weapon must spawn a geometric muzzle flash');

  world.spawnDashGhost(world.player.x, world.player.y, 0, world.appearance.visorColor);
  assert.equal(world.dashGhosts.length, 1);

  world.updateVisualPools(0.25);
  assert.equal(world.muzzleFlashes.length, 0, 'Muzzle flashes must expire cleanly');
  assert.equal(world.dashGhosts.length, 0, 'Dash ghosts must expire cleanly');

  const hudWithMusicMuted = world.buildHudSnapshot('playing', false, 120, true);
  assert.equal(hudWithMusicMuted.musicMuted, true);
});
