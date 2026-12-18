import assert from 'node:assert/strict';
import test from 'node:test';
import { World } from './World';
import type { GameEvents } from './types';
import { EventBus } from '../engine/EventBus';
import { createEnemy } from '../entities/Enemy';
import { commitUnifiedProc, getProcCooldownRemaining } from './combat/procExecutionContext';
import { buildHudRpgSnapshot } from './rpg/rpgHudBuilder';
import { createDefaultWorldSaveV2, HUB_WAYPOINT_ID } from './save/worldSaveTypes';
import { getCachedWorldSaveV2, resetWorldSaveV2CacheForTest } from './save/worldSaveStore';
import { resetCodexCacheForTest } from './codex';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import { clearTransientRoomState } from './world/worldRoomLifecycle';
import { revivePlayer } from './world/worldSquad';
import { buildHudDecisionSnapshot } from '../systems/decisionHudSnapshot';
import { spawnArenaBoss } from '../systems/enemyAI/arenaBossAI';
import { assignRuleEliteAffix } from '../systems/enemyAI/ruleEliteAffixes';
import { purchaseHubSmuggledStash } from '../systems/systemicInterconnect';
import { grantRelic } from '../systems/RelicSystem';
import { onClassSkillEnemyKilled } from '../systems/skills/skillCombatHooks';
import { ARENA_BOSS_MAP } from '../data/arenaBosses';

function makeWorld(seed: string): World {
  resetCodexCacheForTest();
  resetRpgProfileCacheForTest();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1000));
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  return world;
}

test('Allied Hub service discount applies to Blacksmith Forge and Smuggled Stash', () => {
  const world = makeWorld('AUDIT-HUB-01');
  world.rpgProfile.factions.iron_forge = 40;
  world.rpgProfile.factions.abyss_scavengers = 40;
  const rpgHud = buildHudRpgSnapshot(world, world.player);
  assert.equal(rpgHud.equipment?.blacksmithDiscountPct, 0.2);

  const save = createDefaultWorldSaveV2(1000);
  save.codexUnlockedIds = Array.from({ length: 36 }, (_, i) => `entry_${i}`);
  save.securedShards = 100;
  save.discoveredWaypoints = ['wp_slag_crossroads'];
  resetWorldSaveV2CacheForTest(save);

  const decHud = buildHudDecisionSnapshot(world);
  assert.equal(decHud.worldBackbone?.smuggledStashCostShards, 96);
  assert.deepEqual(
    decHud.worldBackbone?.fastTravelDestinations?.map((d) => d.id),
    [HUB_WAYPOINT_ID, 'wp_slag_crossroads'],
  );

  const buy = purchaseHubSmuggledStash(world);
  assert.equal(buy.ok, true);
  assert.equal(getCachedWorldSaveV2().securedShards, 4);
});

test('Rule-affix projectile decoration, Arena Boss HUD metadata, and capped HUD DMG%', () => {
  const world = makeWorld('AUDIT-COMBAT-01');
  const elite = createEnemy(world.allocId(), 'sniper', { x: 420, y: 300 }, 2, world.rngs.ai, { isElite: true });
  assignRuleEliteAffix(elite, 'prismatic_link');
  world.enemies.push(elite);
  const proj = world.spawnProjectile({
    owner: 'enemy', kind: 'bolt', x: elite.x + 8, y: elite.y, vx: 200, vy: 0,
    radius: 5, damage: 1, maxLife: 2, pierceLeft: 0, color: '#f43f5e',
  });
  assert.ok(proj.bouncesLeft >= 1);

  world.enemies = [];
  spawnArenaBoss(world, 'crucible_architect', { x: 480, y: 260 }, 5);
  const hud = world.buildHudSnapshot('playing', false, 1);
  assert.equal(hud.boss?.subtitle, ARENA_BOSS_MAP.crucible_architect.title);
  assert.equal(hud.boss?.accentColor, ARENA_BOSS_MAP.crucible_architect.accentColor);

  for (let i = 0; i < 30; i++) grantRelic(world, world.player, 'power_core');
  const cappedHud = world.buildHudSnapshot('playing', false, 2);
  assert.ok(cappedHud.heroStats.damageMultPct <= 420, `expected <= 420, got ${cappedHud.heroStats.damageMultPct}`);
});

test('Room clear resets proc ICDs; death/revive resets commitment; ember spread primes co-op thermal setup', () => {
  const world = makeWorld('AUDIT-LIFECYCLE-01');
  commitUnifiedProc(world.runtime.procContext, 0, 'gear:test_icd', 12);
  assert.ok(getProcCooldownRemaining(world.runtime.procContext, 0, 'gear:test_icd') > 0);
  clearTransientRoomState(world);
  assert.equal(getProcCooldownRemaining(world.runtime.procContext, 0, 'gear:test_icd'), 0);

  world.player.parryWindowTimer = 0.15;
  world.player.triggerHeat = 0.85;
  world.player.commitmentSlowTimer = 0.4;
  world.player.hp = 1;
  world.player.invulnTimer = 0;
  world.damagePlayer(20, 'test');
  assert.equal(world.player.parryWindowTimer, 0);
  assert.equal(world.player.triggerHeat, 0);
  world.player.triggerHeat = 0.7;
  revivePlayer(world, world.player, 4);
  assert.equal(world.player.triggerHeat, 0);

  // Co-op acolyte_ember_spread primes thermalSetupByEnemyId on non-hit burn spread
  world.players = [world.player, { ...world.player, slot: 1, name: 'P2' }];
  world.rpgProfile.selectedClassId = 'sigil_acolyte';
  world.rpgProfile.unlockedSkills = { ap_ember_spread: 1 };
  world.player.classId = 'sigil_acolyte';
  world.player.classSkillMods = undefined;
  const dead = createEnemy(world.allocId(), 'swarmer', { x: 300, y: 300 }, 1, world.rngs.ai);
  dead.burnTimer = 2;
  const near = createEnemy(world.allocId(), 'swarmer', { x: 340, y: 300 }, 1, world.rngs.ai);
  world.enemies = [dead, near];
  onClassSkillEnemyKilled(world, world.player, dead);
  assert.equal(world.runtime.coopSynergy?.thermalSetupByEnemyId[near.id]?.ownerSlot, world.player.slot);
});
