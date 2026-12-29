import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyPlayerDamageSoftCap,
  BOSS_BALANCE,
  computeBossClampedDamage,
  ECONOMY_BALANCE,
  getBossHpStageMultiplier,
  getStageEnemyHpMultiplier,
  getStageEnemyProjSpeedMultiplier,
} from '../data/balance';
import { BIOME_PALETTES } from '../data/biomes';
import { getHeroVisualTraits, RELIC_CATALOG, TAG_SYNERGIES } from '../data/relics';
import { EXPANDED_WEAPON_FORGE_PATHS } from '../data/weaponUpgrades';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { getObstaclePropVariant, getRoomCornerLightAnchors } from '../renderer/layers/arenaPropsLayer';
import { collectRoomLightSources } from '../renderer/layers/lightingLayer';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import {
  getPlayerCampingPressure,
  resetCampingTracker,
  updatePlayerCampingState,
} from '../systems/enemyAI/enemyAITactics';
import { computeAdaptiveLeadAngle } from '../systems/enemyAI/reactiveEnemyBehaviors';
import { updateMovementSystem } from '../systems/MovementSystem';
import { grantRelic } from '../systems/RelicSystem';
import { prepareShotWithRelics } from '../systems/relicCombatHooks';
import { getCodexSnapshot, recordCodexDiscovery, resetCodexCacheForTest, sanitizeCodex } from './codex';
import type { GameEvents, WeaponId } from './types';
import { World } from './World';
import { applyStingerNeedleHit, tryOpenSecretWallAt } from './world/balanceScaling';
import {
  generateBiomeRunPlan,
  getBiomeForkChoices,
  shouldOfferBiomeForkAfterBoss,
} from './world/runMap';
import { openNarrativeLandmarkModal, transmuteCommonRelicsInSanctuary } from './world/worldEvents';

const DT = 1 / 60;

function createWorld(seed: string, startRoom = 1, startBonus = false): World {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, seed);
  world.resetRun(seed, false, startRoom, startBonus);
  return world;
}

test('Boss durability scaling (2.6 + 0.25/stage capped at 4.6x), 14% single-hit cap, and rolling DPS dampening', () => {
  const s1Mult = getBossHpStageMultiplier(1);
  const s5Mult = getBossHpStageMultiplier(5);
  const s12Mult = getBossHpStageMultiplier(12);
  assert.equal(s1Mult, 2.6, `Stage 1 boss mult expected 2.6x, got ${s1Mult}`);
  assert.equal(s5Mult, 3.6, `Stage 5 boss mult expected 3.6x, got ${s5Mult}`);
  assert.equal(s12Mult, 4.6, `Late boss mult expected hard cap 4.6x, got ${s12Mult}`);

  // Stage enemy HP (+16%/stage moderate anti-sponge curve) and projectile speed (+8%/stage capped) scale monotonically
  assert.ok(getStageEnemyHpMultiplier(2) >= getStageEnemyHpMultiplier(1) + 0.15);
  assert.ok(getStageEnemyProjSpeedMultiplier(3) > getStageEnemyProjSpeedMultiplier(1));
  assert.ok(getStageEnemyProjSpeedMultiplier(20) <= 1.5);

  // Live Boss in Stage 3 room (Room 15 under 5-room stages) cannot be killed or one-shot by 9999 raw damage
  const world = createWorld('BOSSCAP1', 15);
  const boss = world.getLivingBoss();
  assert.ok(boss, 'Boss room must spawn a living stage boss');
  boss.shield = 0;

  const firstHit = world.damageEnemy(boss, 9999, 0, 0, false);
  const maxAllowed = Math.ceil(boss.maxHp * BOSS_BALANCE.singleHitMaxHpRatio);
  assert.ok(firstHit.finalDamage <= maxAllowed, `Single hit ${firstHit.finalDamage} exceeded 14% cap ${maxAllowed}`);
  assert.equal(boss.dying, false, 'Boss must survive a 9999-damage hit');

  // Extreme rolling 1-second burst DPS gets softly dampened
  const freshHit = computeBossClampedDamage(200, 1000, 0);
  const burstDampened = computeBossClampedDamage(200, 1000, 400);
  assert.ok(burstDampened < freshHit, 'Excessive 1s burst damage must be softly dampened');
});

test('Tense economy: 15 AU start, controlled Stage 1 Room 1 gold (~12-25 AU), and progressive NPC/Gashapon/Reroll inflation', () => {
  const world = createWorld('ECON01', 1);
  assert.equal(world.gold, ECONOMY_BALANCE.startingGold, 'Standard run must start with reduced tense gold (15 AU)');

  // Kill every normal enemy in Stage 1 Room 1 and sum dropped shard pickups
  const enemies = [...world.enemies];
  for (const e of enemies) {
    e.isElite = false;
    e.shield = 0;
    world.damageEnemy(e, e.maxHp + 50, 0, 0, false);
  }
  const droppedGold = world.pickups
    .filter((p) => p.kind === 'shard')
    .reduce((sum, p) => sum + p.value, 0);
  assert.ok(
    droppedGold >= 10 && droppedGold <= 32,
    `Stage 1 Room 1 gold drop should be tightly controlled (~12-20 AU), got ${droppedGold}`,
  );

  // Reroll inflation
  world.gold = 900;
  world.rollStagePerks(false);
  const r0 = world.getRerollCost();
  assert.equal(world.rerollUpgradeChoices(), true);
  const r1 = world.getRerollCost();
  assert.ok(r1 >= Math.round(r0 * 1.35), `Reroll cost must inflate by >=35%: ${r0} -> ${r1}`);

  // Blacksmith progressive +40% per-use inflation
  const bsWorld = createWorld('BSINFL', 2);
  bsWorld.resetRun('BSINFL', false, 2, false, 'blacksmith');
  bsWorld.gold = 900;
  bsWorld.enemies = [];
  assert.equal(bsWorld.openNpcOffers(), true);
  const firstBsPrice = bsWorld.upgradeChoices[0].goldCost ?? 0;
  assert.ok(firstBsPrice >= 45);
  assert.equal(bsWorld.applyUpgradeById(bsWorld.upgradeChoices[0].id), true);
  const secondBsPrice = bsWorld.upgradeChoices[0]?.goldCost ?? 0;
  assert.ok(secondBsPrice > firstBsPrice, `Blacksmith price must inflate after purchase: ${firstBsPrice} -> ${secondBsPrice}`);

  // Healer progressive +40% per-use inflation
  const healWorld = createWorld('HEALINFL', 2);
  healWorld.resetRun('HEALINFL', false, 2, false, 'healer');
  healWorld.gold = 900;
  healWorld.player.hp = 2;
  healWorld.enemies = [];
  assert.equal(healWorld.openNpcOffers(), true);
  const mendBefore = healWorld.upgradeChoices.find((o) => o.id === 'healer-mend')?.goldCost ?? 0;
  assert.equal(healWorld.applyUpgradeById('healer-mend'), true);
  const mendAfter = healWorld.upgradeChoices.find((o) => o.id === 'healer-mend')?.goldCost ?? 0;
  assert.ok(mendAfter > mendBefore, `Healer price must inflate after purchase: ${mendBefore} -> ${mendAfter}`);
});

test('Player damage soft cap preserves linear scaling <=1.8x and applies monotonic bounded diminishing returns capped at 4.2x', () => {
  assert.equal(applyPlayerDamageSoftCap(1.0), 1.0);
  assert.equal(applyPlayerDamageSoftCap(1.7), 1.7);
  assert.equal(applyPlayerDamageSoftCap(1.8), 1.8);

  const at4 = applyPlayerDamageSoftCap(4.0);
  const at10 = applyPlayerDamageSoftCap(10.0);
  const at100 = applyPlayerDamageSoftCap(100.0);
  assert.ok(at4 > 1.8 && at4 < 4.0, `4x raw should be damped between 1.8 and 4.0, got ${at4}`);
  assert.ok(at10 > at4 && at10 < 10.0);
  assert.ok(at100 >= at10 && at100 <= 4.2);
  assert.equal(applyPlayerDamageSoftCap(NaN), 1);
  assert.equal(applyPlayerDamageSoftCap(-5), 1);
  assert.equal(applyPlayerDamageSoftCap(Infinity), 1);
});

test('Deterministic props & 2D lighting produce repeatable outputs with ZERO SeededRng mutations', () => {
  const world = createWorld('LIGHTDET', 2);
  const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
  const rngMirror = new SeededRng('PROBERNG');
  world.rng = new SeededRng('PROBERNG');

  const anchorsA = getRoomCornerLightAnchors(world.room);
  const anchorsB = getRoomCornerLightAnchors(world.room);
  assert.deepEqual(anchorsA, anchorsB);
  assert.equal(anchorsA.length, 4);

  const variantsA = world.room.obstacles.map((ob) => getObstaclePropVariant(ob, world.room.roomNumber));
  const variantsB = world.room.obstacles.map((ob) => getObstaclePropVariant(ob, world.room.roomNumber));
  assert.deepEqual(variantsA, variantsB);

  const lightsA = collectRoomLightSources(world, palette, 1.5);
  const lightsB = collectRoomLightSources(world, palette, 1.5);
  assert.deepEqual(lightsA, lightsB);
  assert.ok(lightsA.length >= 5, 'Room must collect corner braziers + player light sources');

  // Verify SeededRng state was NEVER touched by prop or lighting evaluation
  for (let i = 0; i < 6; i++) {
    assert.equal(world.rng.next(), rngMirror.next(), 'Rendering helpers must NEVER mutate world.rng');
  }
});

test('Anti-camping AI pressure escalates when stationary >1.4s, and new censor/lancer enemies simulate cleanly', () => {
  const world = createWorld('CAMP01', 3);
  const player = world.player;
  resetCampingTracker(player);

  // Stay completely still for 2.2 seconds -> camping pressure rises significantly
  for (let i = 0; i < 132; i++) {
    updatePlayerCampingState(player, DT);
  }
  const pressureStill = getPlayerCampingPressure(player);
  assert.ok(pressureStill > 0.4, `Expected camping pressure > 0.4 after 2.2s stillness, got ${pressureStill}`);

  // Lead-shot shifts aim ahead of velocity
  player.vx = 280;
  player.vy = 0;
  const rawAngle = Math.atan2(player.y - 200, player.x - 200);
  const leadAngle = computeAdaptiveLeadAngle(200, 200, player, 400, pressureStill);
  assert.notEqual(leadAngle, rawAngle, 'Predictive lead aim must adjust angle for moving targets under pressure');

  // Moving >=160px genuinely relieves anti-static pressure
  player.x += 180;
  for (let i = 0; i < 30; i++) {
    updatePlayerCampingState(player, DT);
  }
  assert.ok(getPlayerCampingPressure(player) < pressureStill);

  // Simulate new tactical archetypes (censor & lancer) for 3s without NaN
  const rng = new SeededRng('NEWARCH');
  world.enemies = [
    createEnemy(world.allocId(), 'censor', { x: 420, y: 360 }, 5, rng),
    createEnemy(world.allocId(), 'lancer', { x: 760, y: 420 }, 5, rng),
  ];
  const input = new InputManager();
  for (let tick = 0; tick < 180; tick++) {
    world.roomElapsedTime += DT;
    updateEnemyAISystem(world, input.pointer, DT, false);
    updateCollisionSystem(world, DT);
  }
  for (const e of world.enemies) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `${e.archetype} must keep finite coordinates`);
  }
});

test('Stinger weapon supercombine detonates at threshold with Cryo/Venom synergies & Blacksmith has 3 paths per weapon', () => {
  // All 6 weapons have 3 distinct Blacksmith forge paths
  const weapons: WeaponId[] = ['flick', 'shotgun', 'sniper', 'plasma', 'rocket', 'stinger'];
  for (const w of weapons) {
    assert.equal(EXPANDED_WEAPON_FORGE_PATHS[w].length, 3, `Weapon ${w} must define 3 distinct forge upgrade paths`);
  }

  const world = createWorld('STINGER01', 2);
  const enemy = world.enemies[0];
  assert.ok(enemy);
  enemy.maxHp = 500;
  enemy.hp = 500;
  enemy.shield = 0;
  enemy.freezeTimer = 3.0; // Pre-chill target so Supercombine triggers thermal_shock!

  let reactions = 0;
  world.bus.on('elementalReaction', () => {
    reactions += 1;
  });

  // Apply 4 needles -> not detonated yet
  for (let n = 0; n < 4; n++) {
    assert.equal(applyStingerNeedleHit(world, world.player, enemy), false);
  }
  assert.equal(enemy.stingerStacks, 4);

  // 5th needle detonates Supercombine + consumes Cryo into Thermal Shock!
  assert.equal(applyStingerNeedleHit(world, world.player, enemy), true);
  assert.equal(enemy.stingerStacks, 0);
  assert.ok(enemy.hp < 500, 'Supercombine explosion must deal damage');
  assert.ok(reactions >= 1, 'Supercombine must detonate Cryo/Venom elemental reactions');
});

test('Relics 2.0 (144+ relics, Anchor rule, Sanctuary transmutation, hero traits), runMap forks, secret rooms, events & Codex', () => {
  assert.ok(RELIC_CATALOG.length >= 140);
  assert.ok(TAG_SYNERGIES.some((s) => s.threshold === 4));
  assert.ok(TAG_SYNERGIES.some((s) => s.threshold === 6));

  // Anchor rule: anchor_immobile_twin blocks dash and guarantees parallel twin shots every fire
  const world = createWorld('ANCHOR01', 1, true);
  grantRelic(world, world.player, 'anchor_immobile_twin');
  const shotPlan = prepareShotWithRelics(world, world.player, 8);
  assert.equal(shotPlan.extraParallel, true, 'Anchor Fortaleza Gemela must grant twin shots on every fire');

  const input = new InputManager();
  input.triggerVirtualDash();
  updateMovementSystem(world, input, DT);
  assert.equal(world.player.dashTimer, 0, 'Anchor Fortaleza Gemela must disable dash');

  // Visible hero traits activate from relics (halo/wings/horns/trail)
  grantRelic(world, world.player, 'void_horns');
  grantRelic(world, world.player, 'voltaic_wings');
  grantRelic(world, world.player, 'obsidian_halo');
  grantRelic(world, world.player, 'solar_lance');
  const traits = getHeroVisualTraits(world.player.relics);
  assert.equal(traits.horns, true);
  assert.equal(traits.wings, true);
  assert.equal(traits.halo, true);
  assert.equal(traits.trail, true);

  // Sanctuary 3-common -> 1-rare transmutation
  const commons = RELIC_CATALOG.filter((r) => r.rarity === 'common').slice(0, 3);
  for (const c of commons) grantRelic(world, world.player, c.id);
  const rareBefore = Object.keys(world.player.relics).filter(
    (id) => RELIC_CATALOG.find((r) => r.id === id)?.rarity === 'rare',
  ).length;
  assert.equal(transmuteCommonRelicsInSanctuary(world), true);
  const rareAfter = Object.keys(world.player.relics).filter(
    (id) => RELIC_CATALOG.find((r) => r.id === id)?.rarity === 'rare',
  ).length;
  assert.ok(rareAfter > rareBefore, 'Sanctuary transmutation must grant a guaranteed Rare relic');

  // RunMap probabilistic Shop & Sanctuary (both true and false across seeds) + Boss #2/#4 biome forks
  let seenShopTrue = false;
  let seenShopFalse = false;
  let seenSancTrue = false;
  let seenSancFalse = false;
  for (let i = 0; i < 40; i++) {
    const plan = generateBiomeRunPlan(`PLAN-${i}`, 2);
    if (plan.hasShop) seenShopTrue = true;
    else seenShopFalse = true;
    if (plan.hasSanctuary) seenSancTrue = true;
    else seenSancFalse = true;
    for (const node of plan.nodes) {
      assert.ok(node.riskSkulls >= 0 && node.riskSkulls <= 3);
    }
  }
  assert.ok(seenShopTrue && seenShopFalse, 'Shop must probabilistically appear or not appear across biomes');
  assert.ok(seenSancTrue && seenSancFalse, 'Sanctuary must probabilistically appear or not appear across biomes');

  assert.equal(shouldOfferBiomeForkAfterBoss(1), false);
  assert.equal(shouldOfferBiomeForkAfterBoss(2), true);
  assert.equal(shouldOfferBiomeForkAfterBoss(4), true);
  const [forkA, forkB] = getBiomeForkChoices('FORKSEED', 2, 'tech');
  assert.notEqual(forkA.biomeId, forkB.biomeId);
  assert.notEqual(forkA.boss.id, forkB.boss.id);

  // Secret wall breach by dash/explosion + Narrative event choices + Persistent Codex
  resetCodexCacheForTest();
  const sWorld = createWorld('SECRET01', 2);
  sWorld.room.secretWall = { x: 400, y: 0, w: 76, h: 48, side: 'north', opened: false, rewardClaimed: false };
  assert.equal(tryOpenSecretWallAt(sWorld, 438, 48, 30), true);
  assert.equal(sWorld.room.secretWall.opened, true);
  assert.equal(sWorld.pendingRelicDraft, true);
  assert.ok(getCodexSnapshot().secretRoomsFound >= 1);

  sWorld.enemies = [];
  sWorld.room.narrativeLandmark = { eventId: 'blood_altar', x: 500, y: 400, radius: 28, used: false };
  sWorld.player.x = 500;
  sWorld.player.y = 435;
  assert.equal(openNarrativeLandmarkModal(sWorld), true);
  assert.equal(sWorld.upgradeMode, 'narrative_event');
  assert.equal(sWorld.upgradeChoices.length, 3);
  assert.equal(sWorld.applyUpgradeById(sWorld.upgradeChoices[0].id), true);
  assert.equal(sWorld.room.narrativeLandmark.used, true);

  recordCodexDiscovery('enemies', 'lancer');
  assert.ok(getCodexSnapshot().enemies.includes('lancer'));
  assert.ok(sanitizeCodex({ weapons: ['stinger'], secretRoomsFound: -3 }).weapons.includes('flick'));
});
