import test from 'node:test';
import { isTradeTool } from '../systems/skills/tradeTools';
import assert from 'node:assert/strict';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from './netSnapshot';
import {
  allocateSkillNode,
  applyClassStartingLoadout,
  computeClassSkillModifiers,
  computeTotalSkillPointsForLevel,
  resetClassSkills,
  selectRpgClass,
} from './rpg/rpgClasses';
import { createEmptyRpgProfile, grantRpgXp, syncRpgBonusesToPlayer } from './rpg/rpgCharacter';
import {
  loadRpgProfile,
  migrateProfileV1ToV2,
  migrateProfileV2ToV3,
  resetRpgProfileCacheForTest,
  RPG_PROFILE_STORAGE_KEY_V2,
  sanitizeRpgProfile,
} from './rpg/rpgPersistence';
import { computeBuildCombatSnapshot } from './rpg/rpgBuilds';
import type { BossArchetypeId, GameEvents } from './types';
import { World } from './World';
import { BOSS_CATALOG, BOSS_MAP, pickBossForStage } from '../data/bosses';
import { EXTRA_BOSS_CATALOG } from '../data/bossesExtra';
import {
  CLASS_CATALOG,
  CLASS_IDS,
  CLASS_MAP,
  getBranchesForClass,
  getSkillsForBranch,
  getSkillsForClass,
  SKILL_NODE_MAP,
  SKILL_NODES,
  SPEC_BRANCH_CATALOG,
  type RpgClassId,
} from '../data/skills';
import { WEAPON_META_MAP } from '../data/weapons';
import { createEnemy } from '../entities/Enemy';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import { executeClassActiveSkill, updateClassSkillRuntime } from '../systems/skills/classActiveSkills';

const DT = 1 / 60;

function makeTestWorld(seed: string, classId: RpgClassId = 'abyss_stalker', room = 1): World {
  resetRpgProfileCacheForTest();
  const bus = new EventBus<GameEvents>(4);
  const world = new World(bus, seed);
  world.rpgProfile = selectRpgClass(createEmptyRpgProfile(), classId);
  world.resetRun(seed, false, room);
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.player.x = 640;
  world.player.y = 520;
  world.player.prevX = 640;
  world.player.prevY = 520;
  world.player.mana = world.player.maxMana;
  world.player.aimAngle = 0;
  return world;
}

test('Catalog integrity: 5 classes, 15 branches (3/class), 60 unique nodes, acyclic valid prereqs, active_mod & keystone per branch, valid 32-weapon starters', () => {
  assert.equal(CLASS_CATALOG.length, 5);
  assert.equal(CLASS_IDS.length, 5);
  assert.equal(SPEC_BRANCH_CATALOG.length, 15);
  assert.equal(SKILL_NODES.length, 60);

  const seenNodeIds = new Set<string>();
  for (const cls of CLASS_CATALOG) {
    assert.equal(CLASS_MAP[cls.id], cls);
    assert.ok(WEAPON_META_MAP[cls.startingWeapon], `Invalid starting weapon for ${cls.id}`);
    assert.ok(WEAPON_META_MAP[cls.secondaryHintWeapon], `Invalid secondary hint weapon for ${cls.id}`);
    assert.ok(cls.activeSkill.cooldownSec >= 4 && cls.activeSkill.manaCost >= 10);

    const branches = getBranchesForClass(cls.id);
    assert.equal(branches.length, 3, `${cls.id} must have 3 branches`);
    const classNodes = getSkillsForClass(cls.id);
    assert.equal(classNodes.length, 12, `${cls.id} must have 12 skill nodes`);

    for (const branch of branches) {
      const bNodes = getSkillsForBranch(branch.id);
      assert.equal(bNodes.length, 4, `${branch.id} must have 4 nodes`);
      assert.equal(bNodes.filter((n) => n.tier === 1).length, 2);
      assert.equal(bNodes.filter((n) => n.kind === 'active_mod').length, 1);
      assert.equal(bNodes.filter((n) => n.kind === 'keystone').length, 1);
    }
  }

  for (const node of SKILL_NODES) {
    assert.equal(seenNodeIds.has(node.id), false, `Duplicate skill node ID: ${node.id}`);
    seenNodeIds.add(node.id);
    assert.ok(node.maxRank >= 1 && node.maxRank <= 3);
    assert.ok(node.description.trim().length > 15);
    for (const reqId of node.requires) {
      const req = SKILL_NODE_MAP[reqId];
      assert.ok(req, `Missing prerequisite ${reqId} on ${node.id}`);
      assert.equal(req.classId, node.classId, `Cross-class prerequisite on ${node.id}`);
      assert.ok(req.tier < node.tier, `Prerequisite ${reqId} must be lower tier than ${node.id}`);
    }
  }
});

test('Persistence v3 & lossless v1 -> v2 -> v3 migration with retroactive skill points and corrupt-JSON sanitization', () => {
  resetRpgProfileCacheForTest();
  const fresh = createEmptyRpgProfile();
  assert.equal(fresh.version, 4);
  assert.equal(fresh.level, 1);
  assert.equal(fresh.skillPointsAvailable, 1);

  const v2 = migrateProfileV1ToV2({
    runs: 18,
    coopRuns: 4,
    bestStage: 6,
    bestRoom: 3,
    kills: 420,
    playSeconds: 1820,
    daily: { '2026-10-12': 54000 },
  });
  assert.equal(v2.version, 2);

  const level5V2 = {
    ...v2,
    level: 5,
    totalXp: 2400,
    unspentPoints: 8,
  };
  const v3FromV2 = migrateProfileV2ToV3(level5V2);
  assert.equal(v3FromV2.version, 3);
  assert.equal(v3FromV2.level, 5);
  assert.equal(v3FromV2.runs, 18);
  assert.equal(v3FromV2.kills, 420);
  assert.equal(v3FromV2.skillPointsAvailable, computeTotalSkillPointsForLevel(5));
  assert.equal(v3FromV2.skillPointsAvailable, 5);

  const store = new Map<string, string>();
  store.set(RPG_PROFILE_STORAGE_KEY_V2, JSON.stringify(level5V2));
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  resetRpgProfileCacheForTest();
  const loaded = loadRpgProfile(mockStorage);
  assert.equal(loaded.version, 4);
  assert.equal(loaded.level, 5);
  assert.equal(loaded.skillPointsAvailable, 5);

  const sanitized = sanitizeRpgProfile({
    version: 3,
    level: 2,
    selectedClassId: 'nonexistent_class',
    unlockedSkills: {
      forged_id: 99,
      vb_retribution_keystone: 1,
      vb_parry_surge: 99,
      vb_ally_bulwark: 2,
    },
  });
  assert.equal(sanitized.version, 4);
  assert.equal(sanitized.unlockedSkills.forged_id, undefined);
  assert.equal(sanitized.unlockedSkills.vb_retribution_keystone, undefined);
  const spentVanguard =
    (sanitized.unlockedSkills.vb_parry_surge ?? 0) + (sanitized.unlockedSkills.vb_ally_bulwark ?? 0);
  assert.ok(spentVanguard <= 2, 'Overspent points must be trimmed to level budget');
});

test('Skill tree validation (prereqs, cross-class, 0-pt rejection), Tier 1->2->3 progression & clean 100% Respec', () => {
  let profile = selectRpgClass(createEmptyRpgProfile(), 'iron_vanguard');
  profile = grantRpgXp(profile, 6000).profile;
  assert.ok(profile.level >= 5);
  const startPts = profile.skillPointsAvailable;
  assert.equal(startPts, computeTotalSkillPointsForLevel(profile.level));

  assert.equal(allocateSkillNode(profile, 'vb_reflective_aegis').ok, false);
  assert.equal(allocateSkillNode(profile, 'vb_retribution_keystone').ok, false);
  assert.equal(allocateSkillNode(profile, 'ap_ember_spread').ok, false);

  for (const id of ['vb_parry_surge', 'vb_ally_bulwark', 'vb_reflective_aegis', 'vb_retribution_keystone']) {
    const res = allocateSkillNode(profile, id);
    assert.equal(res.ok, true, `Should unlock ${id}: ${res.reason}`);
    profile = res.profile;
  }
  assert.equal(profile.skillPointsAvailable, startPts - 4);
  assert.equal(profile.activeSpecBranchByClass?.iron_vanguard, 'vanguard_bastion');

  const modsActive = computeClassSkillModifiers(profile);
  assert.equal(modsActive.flags.has('q_vanguard_reflect'), true);
  assert.equal(modsActive.flags.has('keystone_retribution_wall'), true);
  assert.ok(modsActive.maxHpBonus >= 1);

  const respec = resetClassSkills(profile);
  assert.equal(respec.refundedPoints, 4);
  assert.equal(respec.profile.skillPointsAvailable, startPts);
  const modsAfter = computeClassSkillModifiers(respec.profile);
  assert.equal(modsAfter.flags.has('q_vanguard_reflect'), false);
  assert.equal(modsAfter.flags.has('keystone_retribution_wall'), false);
  assert.equal(modsAfter.maxHpBonus, 0);

  const zeroPtProfile = { ...createEmptyRpgProfile(), selectedClassId: 'iron_vanguard' as const };
  const spendOne = allocateSkillNode(zeroPtProfile, 'vb_parry_surge');
  assert.equal(spendOne.ok, true);
  assert.equal(spendOne.profile.skillPointsAvailable, 0);
  assert.equal(allocateSkillNode(spendOne.profile, 'vb_ally_bulwark').ok, false);
});

test('Headless simulation: all 5 [Q] active skills execute, active_mods alter behavior, and soft caps / 14% boss ceiling hold', () => {
  for (const classId of CLASS_IDS) {
    const world = makeTestWorld(`Q_EXEC_${classId}`, classId, 1);
    const enemy = createEnemy(world.allocId(), 'feinter', { x: 730, y: 520 }, 1, world.rng);
    enemy.hp = 240;
    enemy.maxHp = 240;
    world.enemies = [enemy];

    const startMana = world.player.mana;
    const fired = executeClassActiveSkill(world, 730, 520);
    assert.equal(fired, true, `${classId} [Q] must execute cleanly`);
    assert.ok(world.player.mana < startMana, `${classId} [Q] must consume MP`);
    assert.ok((world.player.classSkillCooldownTimer ?? 0) > 0, `${classId} [Q] must start cooldown`);

    for (let i = 0; i < 48; i++) {
      updateClassSkillRuntime(world, DT);
    }
    assert.ok(Number.isFinite(world.player.x) && Number.isFinite(world.player.y));
    assert.ok(Number.isFinite(enemy.hp));
    assert.ok(
      enemy.hp < 240 || world.classSkillZones.length > 0 || (world.player.classShieldCharges ?? 0) > 0,
      `${classId} [Q] must produce measurable combat impact`,
    );
  }

  const sealCount = (w: World): number => w.classSkillZones.filter((z) => !isTradeTool(z)).length;
  // Measurable active_mod delta 1: Acolyte Twin Pyre spawns 2 delayed sigils vs 1 base sigil
  const acoBase = makeTestWorld('ACO_MOD', 'sigil_acolyte', 1);
  assert.equal(executeClassActiveSkill(acoBase, 760, 520), true);
  assert.equal(sealCount(acoBase), 1);

  const acoMod = makeTestWorld('ACO_MOD', 'sigil_acolyte', 1);
  let acoProf = grantRpgXp(selectRpgClass(createEmptyRpgProfile(), 'sigil_acolyte'), 4000).profile;
  acoProf = allocateSkillNode(acoProf, 'ap_ember_spread').profile;
  acoProf = allocateSkillNode(acoProf, 'ap_twin_pyre').profile;
  acoMod.rpgProfile = acoProf;
  acoMod.player.classSkillMods = computeClassSkillModifiers(acoProf);
  assert.equal(executeClassActiveSkill(acoMod, 760, 520), true);
  assert.equal(sealCount(acoMod), 2, 'ap_twin_pyre MOD [Q] must spawn 2 sigil zones');

  // Measurable active_mod delta 2: Vanguard Reflective Aegis extends window from 0.45s to 0.75s
  const vanBase = makeTestWorld('VAN_MOD', 'iron_vanguard', 1);
  executeClassActiveSkill(vanBase, 700, 520);
  const baseAegisTimer = vanBase.player.aegisReflectTimer ?? 0;

  const vanMod = makeTestWorld('VAN_MOD', 'iron_vanguard', 1);
  let vanProf = grantRpgXp(selectRpgClass(createEmptyRpgProfile(), 'iron_vanguard'), 4000).profile;
  vanProf = allocateSkillNode(vanProf, 'vb_parry_surge').profile;
  vanProf = allocateSkillNode(vanProf, 'vb_reflective_aegis').profile;
  vanMod.rpgProfile = vanProf;
  vanMod.player.classSkillMods = computeClassSkillModifiers(vanProf);
  executeClassActiveSkill(vanMod, 700, 520);
  assert.ok((vanMod.player.aegisReflectTimer ?? 0) > baseAegisTimer + 0.25, 'vb_reflective_aegis must extend block duration');

  // Soft-cap & 14% Boss ceiling check under stacked attributes + skill tree
  const bossWorld = makeTestWorld('BOSS_CAP', 'abyss_stalker', 15);
  let stacked = grantRpgXp(selectRpgClass(createEmptyRpgProfile(), 'abyss_stalker'), 25000).profile;
  stacked = {
    ...stacked,
    attributes: { strength: 25, dexterity: 25, intellect: 25, vigor: 20, luck: 25 },
  };
  for (const id of ['se_deadeye_mark', 'se_charge_tempo', 'se_pierce_blink', 'se_apex_keystone']) {
    stacked = allocateSkillNode(stacked, id).profile;
  }
  bossWorld.rpgProfile = stacked;
  syncRpgBonusesToPlayer(bossWorld.player, stacked);
  const snap = computeBuildCombatSnapshot(bossWorld.player, stacked);
  assert.ok(snap.damageMult <= 3.1, `Stacked build damage multiplier must stay soft-capped (got ${snap.damageMult})`);

  const boss = bossWorld.getLivingBoss();
  assert.ok(boss);
  boss.shield = 0;
  boss.markTimer = 5;
  boss.fractureTimer = 5;
  bossWorld.player.predatorBuffTimer = 3;
  const hpBefore = boss.hp;
  bossWorld.damageEnemy(boss, 9999, 0, 0, true);
  const dealt = hpBefore - boss.hp;
  assert.ok(
    dealt <= Math.ceil(boss.maxHp * 0.145),
    `Boss single-hit cap (~14%) must hold even with class keystones (dealt ${dealt} / maxHp ${boss.maxHp})`,
  );
});

test('Determinism, co-op net snapshot round-trip, and co-op class synergies (Vanguard Bulwark & Alchemist Panacea)', () => {
  const runOnce = () => {
    const w = makeTestWorld('DET_Q_SEED', 'plague_alchemist', 1);
    const e = createEnemy(w.allocId(), 'censor', { x: 720, y: 520 }, 1, w.rng);
    e.hp = 300;
    e.maxHp = 300;
    w.enemies = [e];
    executeClassActiveSkill(w, 720, 520);
    for (let i = 0; i < 60; i++) updateClassSkillRuntime(w, DT);
    return { hp: e.hp, zones: w.classSkillZones.length, x: w.classSkillZones[0]?.x ?? 0 };
  };
  assert.deepEqual(runOnce(), runOnce(), 'Class skill simulation must be strictly deterministic');

  // Co-op Vanguard Bulwark shields nearby ally + snapshot round-trip preserves classId & classSkillCooldownTimer
  const coopWorld = makeTestWorld('COOP_SYN', 'iron_vanguard', 1);
  coopWorld.squadRoster = [
    { slot: 0, name: 'Vanguard', appearance: coopWorld.appearance },
    { slot: 1, name: 'Ally', appearance: coopWorld.appearance },
  ];
  coopWorld.localSlot = 0;
  coopWorld.netRole = 'host';
  coopWorld.resetRun('COOP_SYN', false, 1);

  let vProf = grantRpgXp(selectRpgClass(createEmptyRpgProfile(), 'iron_vanguard'), 2000).profile;
  vProf = allocateSkillNode(vProf, 'vb_ally_bulwark').profile;
  coopWorld.rpgProfile = vProf;
  applyClassStartingLoadout(coopWorld.players[0], vProf);
  coopWorld.players[0].x = 600;
  coopWorld.players[0].y = 500;
  coopWorld.players[0].mana = coopWorld.players[0].maxMana;
  coopWorld.players[1].x = 670;
  coopWorld.players[1].y = 500;
  coopWorld.players[1].classShieldCharges = 0;

  assert.equal(
    coopWorld.withPlayer(coopWorld.players[0], () => executeClassActiveSkill(coopWorld, 680, 500)),
    true,
  );
  assert.ok((coopWorld.players[1].classShieldCharges ?? 0) >= 1, 'Vanguard Bulwark must grant shield charge to nearby co-op ally');

  const netSnap = buildNetSnapshot(coopWorld, {
    tick: 120,
    phase: 'playing',
    roomSerial: 1,
    modalSecondsLeft: 0,
    fx: [],
  });
  assert.equal(netSnap.players[0].classId, 'iron_vanguard');
  assert.ok((netSnap.players[0].classSkillCooldownTimer ?? 0) > 0);

  const clientWorld = makeTestWorld('COOP_SYN', 'abyss_stalker', 1);
  clientWorld.squadRoster = coopWorld.squadRoster;
  clientWorld.localSlot = 1;
  clientWorld.netRole = 'client';
  clientWorld.resetRun('COOP_SYN', false, 1);
  const mirror = new ClientMirrorState();
  applyNetSnapshot(clientWorld, netSnap, mirror, 100);
  const syncedHost = clientWorld.getPlayerBySlot(0);
  assert.ok(syncedHost);
  assert.equal(syncedHost.classId, 'iron_vanguard');
  assert.ok((syncedHost.classSkillCooldownTimer ?? 0) > 0);
});

test('8 extra high-difficulty 3-phase bosses (including Act 1 Breach Foreman): catalog integrity, deterministic stage selection & 3-phase headless stability', () => {
  assert.equal(EXTRA_BOSS_CATALOG.length, 8);
  assert.equal(BOSS_CATALOG.length, 13);

  const newIds: BossArchetypeId[] = [
    'obsidian_pendulum',
    'glass_sovereign',
    'cinder_seraph',
    'ashen_tyrant',
    'mithrix_colossus',
    'blight_matriarch',
    'breach_foreman',
  ];

  const pickedSet = new Set<BossArchetypeId>();
  for (let i = 0; i < 40; i++) {
    const a = pickBossForStage(i % 5, `SEED_${i}`, (i % 5) + 1);
    const b = pickBossForStage(i % 5, `SEED_${i}`, (i % 5) + 1);
    assert.equal(a.id, b.id, 'pickBossForStage must be deterministic');
    pickedSet.add(a.id);
  }
  assert.ok(pickedSet.size >= 8, `Expected broad boss variety across runs (got ${pickedSet.size}/11)`);

  for (const bossId of newIds) {
    assert.ok(BOSS_MAP[bossId], `Missing boss ${bossId} in BOSS_MAP`);
    const world = makeTestWorld(`NEWBOSS_${bossId}`, 'abyss_stalker', 15);
    const boss = world.getLivingBoss();
    assert.ok(boss);
    boss.bossArchetype = bossId;
    boss.shield = 0;
    const input = new InputManager();

    world.roomElapsedTime = 2.0;
    let sawCombatActivity = false;
    for (const phase of [1, 2, 3] as const) {
      boss.bossPhase = phase;
      boss.phaseTransitionTimer = 0;
      boss.attackCooldown = 0;
      boss.attackState = 'idle';
      for (let tick = 0; tick < 180; tick++) {
        world.roomElapsedTime += DT;
        updateEnemyAISystem(world, input.pointer, DT, false);
        let activeProj = 0;
        world.projectiles.forEachActive(() => {
          activeProj += 1;
        });
        if (
          activeProj > 0 ||
          world.bossBeams.length > 0 ||
          world.mortarTelegraphs.length > 0 ||
          world.statusZones.length > 0 ||
          world.enemies.length > 1
        ) {
          sawCombatActivity = true;
        }
      }
      assert.ok(Number.isFinite(boss.x) && Number.isFinite(boss.y), `${bossId} phase ${phase} produced NaN position`);
    }
    assert.equal(sawCombatActivity, true, `${bossId} must emit attacks/hazards across its 3 phases`);
  }
});
