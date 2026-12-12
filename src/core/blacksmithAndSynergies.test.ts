import assert from 'node:assert/strict';
import test from 'node:test';
import { BLACKSMITH_BALANCE, BOSS_BALANCE, EQUIPMENT_BALANCE, PLAYER_DAMAGE_SOFT_CAP } from '../data/balance';
import {
  EQUIPMENT_RARITY_META,
  EQUIPMENT_TAG_META,
  EQUIPMENT_TEMPLATE_MAP,
  type EquipmentInstance,
  type EquipmentRarity,
  type EquipmentTag,
  type EquipmentTriggerEvent,
} from '../data/equipment';
import { DOCTRINE_CATALOG, RUNE_CATALOG, RUNE_MAP, type RuneId } from '../data/runes';
import { EventBus } from '../engine/EventBus';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import {
  applyEquipmentStartingLoadout,
  onEquipmentDamageTaken,
  onEquipmentEnemyKilled,
  onEquipmentPlayerDash,
  onEquipmentRoomClear,
  onEquipmentRoomEnter,
  onEquipmentShotFired,
  tickPlayerEquipmentTimers,
} from '../systems/rpg/equipmentCombatHooks';
import { onRuneAndDoctrineClassSkillUsed } from '../systems/rpg/runeAndDoctrineHooks';
import { grantRelic } from '../systems/RelicSystem';
import { getRoomCombatHealBudget } from './combat/combatCaps';
import {
  computeDismantleReturn,
  computeUpgradeCost,
  dismantleGearByRarity,
  dismantleGearItem,
  grantCraftMaterials,
  grantRuneToInventory,
  previewUpgradeGear,
  rollDeterministicRuneDrop,
  socketRuneIntoGear,
  toggleGearLock,
  unsocketRuneFromGear,
  upgradeGearItem,
} from './rpg/blacksmithCrafting';
import { computeBuildSynergyMatrix } from './rpg/buildSynergyMatrix';
import { computeBuildCombatSnapshot } from './rpg/rpgBuilds';
import { createEmptyRpgProfile, syncRpgBonusesToPlayer } from './rpg/rpgCharacter';
import { allocateSkillNode, selectRpgClass } from './rpg/rpgClasses';
import { addGearToInventory, computeEquipmentModifiers, equipGear } from './rpg/rpgEquipment';
import { loadRpgProfile, resetRpgProfileCacheForTest, RPG_PROFILE_STORAGE_KEY_V4, sanitizeRpgProfile } from './rpg/rpgPersistence';
import { tryBreachSecretWall } from './world/secretRooms';
import type { GameEvents } from './types';
import { World } from './World';

const DT = 1 / 60;

function makeWorld(seed: string, room = 1): World {
  resetRpgProfileCacheForTest();
  const world = new World(new EventBus<GameEvents>(4), seed);
  world.rpgProfile = createEmptyRpgProfile();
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

function makeItem(uid: string, templateId: string, rarityOverride?: EquipmentRarity): EquipmentInstance {
  const tpl = EQUIPMENT_TEMPLATE_MAP[templateId];
  assert.ok(tpl, `Missing template ${templateId}`);
  const rarity = rarityOverride ?? tpl.rarity;
  const maxSockets = EQUIPMENT_RARITY_META[rarity].maxSockets;
  return {
    uid, templateId: tpl.id, slot: tpl.slot, rarity, tags: [...tpl.tags], affixes: [],
    upgradeLevel: 0, maxSockets, sockets: Array.from({ length: maxSockets }, () => null),
  };
}

test('Catalog integrity: 16-18 runes covering all 9 tags & 7 events (ICD >= 0.45s) + 6 multi-source Doctrines', () => {
  assert.ok(RUNE_CATALOG.length >= 16 && RUNE_CATALOG.length <= 18);
  assert.equal(DOCTRINE_CATALOG.length, 6);
  const seen = new Set<string>(), tags = new Set<EquipmentTag>(), events = new Set<EquipmentTriggerEvent>();

  for (const r of RUNE_CATALOG) {
    assert.equal(seen.has(r.id), false);
    seen.add(r.id);
    assert.ok(r.tag in EQUIPMENT_TAG_META);
    assert.ok(r.cooldownSec >= EQUIPMENT_BALANCE.minTriggerCooldownSec);
    assert.ok(r.ruleSummary.length > 12);
    tags.add(r.tag);
    events.add(r.event);
  }
  assert.equal(tags.size, 9);
  for (const ev of ['onFire', 'onHit', 'onKill', 'onDamageTaken', 'onDash', 'onRoomClear', 'onRoomEnter'] as const) {
    assert.equal(events.has(ev), true, `Missing rune coverage for ${ev}`);
  }
  for (const doc of DOCTRINE_CATALOG) {
    assert.deepEqual(doc.tiers.map((t) => t.tagThreshold), [...BLACKSMITH_BALANCE.doctrineThresholds]);
    assert.deepEqual(doc.tiers.map((t) => t.minSources), [...BLACKSMITH_BALANCE.doctrineMinSources]);
  }
});

test('RpgProfileV4 backwards compatibility (no v5) and corrupt JSON / duplicate socket sanitization', () => {
  resetRpgProfileCacheForTest();
  const legacyV4 = {
    version: 4, level: 5, xp: 40, totalXp: 900, unspentPoints: 2,
    attributes: { strength: 3, dexterity: 2, intellect: 1, vigor: 1, luck: 1 },
    factions: { iron_forge: 30, sigil_conclave: 0, abyss_scavengers: 0 },
    masteries: {}, selectedAbilityMod: 'pulse_standard', selectedClassId: 'iron_vanguard',
    skillPointsAvailable: 5, unlockedSkills: {}, levelHistory: [{ level: 1, totalXp: 0 }],
    equippedGear: { helmet: 'starter_helmet' }, gearInventory: [makeItem('starter_helmet', 'starter_helmet')],
    craftMaterials: { slag_shard: 25 }, runs: 3, coopRuns: 0, bestStage: 2, bestRoom: 3, kills: 80, playSeconds: 300, daily: {},
  };
  const store = new Map<string, string>([[RPG_PROFILE_STORAGE_KEY_V4, JSON.stringify(legacyV4)]]);
  const loaded = loadRpgProfile({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } });
  assert.equal(loaded.version, 4);
  assert.equal(loaded.craftMaterials.slag_shard, 25);
  assert.deepEqual(loaded.runeInventory, {});
  assert.deepEqual(loaded.lockedGearUids, []);

  const sanitized = sanitizeRpgProfile({
    version: 4,
    craftMaterials: { slag_shard: 50.9, bad: -10, nan: Number.NaN },
    runeInventory: { rune_cinder_detonator: 3.7, fake_rune: 9, rune_pyre_wake: -2 },
    lockedGearUids: ['valid_epic', 'valid_epic', 'ghost_uid'],
    gearInventory: [{
      uid: 'valid_epic', templateId: 'helm_cowl_veil', slot: 'helmet', rarity: 'epic', upgradeLevel: 99,
      sockets: ['rune_cinder_detonator', 'rune_cinder_detonator', 'invalid_rune_id'],
    }],
    equippedGear: { helmet: 'valid_epic' },
  });
  assert.equal(sanitized.version, 4);
  assert.equal(sanitized.gearInventory[0].upgradeLevel, BLACKSMITH_BALANCE.maxUpgradeLevel);
  assert.equal(sanitized.gearInventory[0].maxSockets, 3);
  assert.deepEqual(sanitized.gearInventory[0].sockets, ['rune_cinder_detonator', null, null]);
  assert.deepEqual(sanitized.runeInventory, { rune_cinder_detonator: 3 });
  assert.deepEqual(sanitized.lockedGearUids, ['valid_epic']);
});

test('Blacksmith crafting: dismantle protection, rune recovery, +1..+5 milestones, anti-exploit economy & no rune duplication', () => {
  let profile = createEmptyRpgProfile();
  profile = grantCraftMaterials(profile, { slag_shard: 2000, rune_essence: 200 });
  profile = grantRuneToInventory(profile, 'rune_cinder_detonator', 2);
  profile = grantRuneToInventory(profile, 'rune_verdict_spark', 1);
  profile = grantRuneToInventory(profile, 'rune_aegis_temper', 1);

  assert.equal(dismantleGearItem(profile, 'starter_helmet').ok, false, 'Equipped item cannot be dismantled');

  const rareBoots = makeItem('boots_test', 'boots_frost_thrusters', 'rare');
  const commonSpare = makeItem('spare_common', 'starter_armor', 'common');
  const lockedSpare = makeItem('locked_common', 'starter_boots', 'common');
  profile = addGearToInventory(addGearToInventory(addGearToInventory(profile, rareBoots).profile, commonSpare).profile, lockedSpare).profile;
  profile = toggleGearLock(profile, lockedSpare.uid).profile;
  assert.equal(dismantleGearItem(profile, lockedSpare.uid).ok, false);

  const modsAt0 = previewUpgradeGear(rareBoots).currentMods;
  for (let target = 1; target <= 5; target++) {
    const up = upgradeGearItem(profile, rareBoots.uid);
    assert.equal(up.ok, true);
    assert.equal(up.newLevel, target);
    if (target === 3) assert.equal(up.unlockedSocket, true);
    profile = up.profile;
  }
  assert.equal(upgradeGearItem(profile, rareBoots.uid).ok, false, 'Cannot upgrade past +5');

  const upgradedBoots = profile.gearInventory.find((g) => g.uid === rareBoots.uid)!;
  assert.equal(upgradedBoots.maxSockets, 2);
  assert.ok(previewUpgradeGear(upgradedBoots).currentMods.moveSpeedPct > modsAt0.moveSpeedPct);

  assert.equal(socketRuneIntoGear(profile, upgradedBoots.uid, 'rune_aegis_temper').ok, false);
  profile = socketRuneIntoGear(profile, upgradedBoots.uid, 'rune_cinder_detonator', 0).profile;
  assert.equal(profile.runeInventory?.rune_cinder_detonator, 1);
  assert.equal(socketRuneIntoGear(profile, upgradedBoots.uid, 'rune_cinder_detonator', 1).ok, false, 'Duplicate rune blocked');

  profile = socketRuneIntoGear(profile, upgradedBoots.uid, 'rune_verdict_spark', 1).profile;
  assert.equal(profile.runeInventory?.rune_verdict_spark, undefined);

  const slagBefore = profile.craftMaterials.slag_shard;
  const unsock = unsocketRuneFromGear(profile, upgradedBoots.uid, 1);
  assert.equal(unsock.ok, true);
  profile = unsock.profile;
  assert.equal(profile.craftMaterials.slag_shard, slagBefore - unsock.costPaid);
  assert.equal(profile.runeInventory?.rune_verdict_spark, 1);

  const disRes = dismantleGearItem(profile, upgradedBoots.uid);
  assert.equal(disRes.ok, true);
  assert.deepEqual(disRes.recoveredRunes, ['rune_cinder_detonator']);
  profile = disRes.profile;
  assert.equal(profile.runeInventory?.rune_cinder_detonator, 2, 'Zero rune duplication on dismantle');

  const batch = dismantleGearByRarity(profile, 'common');
  assert.equal(batch.ok, true);
  assert.equal(batch.dismantledCount, 1);
  profile = batch.profile;
  assert.equal(profile.gearInventory.some((g) => g.uid === commonSpare.uid), false);
  assert.equal(profile.gearInventory.some((g) => g.uid === lockedSpare.uid), true);
  assert.equal(profile.gearInventory.some((g) => g.uid === 'starter_helmet'), true);

  for (const rar of ['common', 'uncommon', 'rare', 'epic', 'legendary'] as EquipmentRarity[]) {
    const baseItem = makeItem(`ae_${rar}`, 'starter_armor', rar);
    const baseReturn = computeDismantleReturn(baseItem);
    let paidSlag = 0, paidEss = 0;
    const probe: EquipmentInstance = { ...baseItem, sockets: [...baseItem.sockets] };
    for (let lvl = 1; lvl <= BLACKSMITH_BALANCE.maxUpgradeLevel; lvl++) {
      const costMaxDisc = computeUpgradeCost(probe, 0.25)!;
      paidSlag += costMaxDisc.slag_shard;
      paidEss += costMaxDisc.rune_essence;
      probe.upgradeLevel = lvl;
      const ret = computeDismantleReturn(probe);
      assert.ok(ret.slag_shard - baseReturn.slag_shard < paidSlag, `Anti-exploit slag fail ${rar}+${lvl}`);
      if (paidEss > 0) assert.ok(ret.rune_essence - baseReturn.rune_essence <= paidEss);
    }
  }
});

test('Unified Build Synergy Matrix enforces multi-source Doctrines (single-source blocked, 2/3-source unlocks Tiers I-III)', () => {
  const bare = selectRpgClass(createEmptyRpgProfile(), 'chrono_warden');
  bare.equippedGear = {};
  const single = computeBuildSynergyMatrix({
    profile: bare, activeWeapon: 'chakram', relics: { necrotic_spores: 3, napalm_trail: 3 },
  });
  const plague = single.allDoctrines.find((d) => d.id === 'doctrine_plague_crucible')!;
  assert.ok(plague.totalTagScore >= 5);
  assert.equal(plague.contributingSources.length, 1);
  assert.equal(plague.activeTier, 0, 'Single-source stacking MUST NOT activate any Doctrine');

  let stalker = selectRpgClass(createEmptyRpgProfile(), 'abyss_stalker');
  stalker.level = 6;
  stalker.skillPointsAvailable = 6;
  stalker = allocateSkillNode(stalker, 'se_mark_crit').profile;
  stalker = grantRuneToInventory(grantRuneToInventory(stalker, 'rune_verdict_spark', 1), 'rune_phantom_reap', 1);
  const veil = makeItem('syn_helm', 'helm_cowl_veil', 'epic');
  const rail = makeItem('syn_wpn', 'wpn_brutal_rail', 'legendary');
  stalker = addGearToInventory(addGearToInventory(stalker, veil).profile, rail).profile;
  stalker = equipGear(equipGear(stalker, veil.uid, 'helmet').profile, rail.uid, 'base_weapon').profile;
  stalker = socketRuneIntoGear(stalker, veil.uid, 'rune_verdict_spark', 0).profile;
  stalker = socketRuneIntoGear(stalker, rail.uid, 'rune_phantom_reap', 0).profile;

  const multi = computeBuildSynergyMatrix({ profile: stalker, activeWeapon: 'railgun', relics: { glass_cannon: 1 } });
  const verdict = multi.activeDoctrines.find((d) => d.id === 'doctrine_verdict_execution');
  assert.ok(verdict && verdict.activeTier === 3 && verdict.contributingSources.length >= 4);
  assert.equal(multi.socketedRunes.length, 2);
});

test('Headless combat execution of Runes & Doctrines honors all PR #27 caps (4.2x, 14% boss, heal budget, anti-static, <=4 procs/tick)', () => {
  const world = makeWorld('RUNE_COMBAT_01', 1);
  let profile = grantCraftMaterials(selectRpgClass(createEmptyRpgProfile(), 'iron_vanguard'), { slag_shard: 1000, rune_essence: 100 });
  const armor = makeItem('c_armor', 'armor_bastion_plate', 'epic');
  const boots = makeItem('c_boots', 'boots_frost_thrusters', 'epic');
  const helm = makeItem('c_helm', 'helm_cowl_veil', 'epic');
  for (const piece of [armor, boots, helm]) {
    profile = addGearToInventory(profile, piece).profile;
    profile = equipGear(profile, piece.uid, piece.slot).profile;
  }
  const runesToEquip: Array<[string, RuneId]> = [
    [armor.uid, 'rune_aegis_temper'], [armor.uid, 'rune_bastion_riposte'],
    [boots.uid, 'rune_phase_strider'], [boots.uid, 'rune_glacial_counter'],
    [helm.uid, 'rune_execution_sight'], [helm.uid, 'rune_verdict_spark'],
  ];
  for (const [uid, rId] of runesToEquip) {
    profile = socketRuneIntoGear(grantRuneToInventory(profile, rId, 1), uid, rId).profile;
  }

  world.rpgProfile = profile;
  grantRelic(world, world.player, 'brittle_frost');
  grantRelic(world, world.player, 'orbital_aegis');
  applyEquipmentStartingLoadout(world.player, profile);
  syncRpgBonusesToPlayer(world.player, profile);
  world.player.buildSnapshot = computeBuildCombatSnapshot(world.player, profile);

  const riposte = world.player.buildSnapshot.synergyMatrix.activeDoctrines.find((d) => d.id === 'doctrine_riposte_vanguard');
  assert.ok(riposte && riposte.activeTier >= 3);
  assert.ok(computeEquipmentModifiers(profile).damagePct <= EQUIPMENT_BALANCE.softCaps.damagePct.hard);
  assert.ok(world.player.buildSnapshot.damageMult <= PLAYER_DAMAGE_SOFT_CAP.hardMax);

  const boss = createEnemy(world.allocId(), 'boss', { x: 780, y: 520 }, 1, world.rng, { bossArchetype: 'iron_warden', bossName: 'CENTINELA' });
  boss.shield = 40; boss.maxShield = 40; boss.maxHp = 1500; boss.hp = 1500;
  const foe = createEnemy(world.allocId(), 'bulwark', { x: 700, y: 520 }, 1, world.rng);
  foe.hp = 600; foe.maxHp = 600;
  world.enemies = [boss, foe];

  onEquipmentRoomEnter(world);
  assert.ok((boss.markTimer ?? 0) > 0);

  const bossHpBefore = boss.hp;
  world.damageEnemy(boss, 50_000, 0, 0, true);
  assert.ok(bossHpBefore - boss.hp <= Math.ceil(boss.maxHp * (BOSS_BALANCE.singleHitMaxHpRatio + 0.015)));

  tickPlayerEquipmentTimers(world, world.player, DT);
  assert.equal(getRoomCombatHealBudget(world.room.floorNumber), 1);
  world.player.hp = 2;
  onRuneAndDoctrineClassSkillUsed(world, world.player);
  assert.equal(world.player.hp, 3);
  tickPlayerEquipmentTimers(world, world.player, DT);
  world.bus.emit('meleeSwung', { x: world.player.x, y: world.player.y, angle: 0, hits: 1, deflected: 2 });
  assert.equal(world.player.hp, 3, 'Shared room combat heal budget must block 2nd heal in Stage 1');

  world.player.equipmentShieldCharges = 0;
  world.player.pressureLevel = 0.55;
  tickPlayerEquipmentTimers(world, world.player, DT);
  onEquipmentRoomClear(world);
  assert.equal(world.player.equipmentShieldCharges, 0, 'Anti-static pressure >= 0.45 pauses shield grant');

  world.player.pressureLevel = 0.05;
  tickPlayerEquipmentTimers(world, world.player, 6.0);
  onEquipmentRoomClear(world);
  assert.equal(world.player.equipmentShieldCharges, 1);

  onEquipmentPlayerDash(world, world.player, 1, 0);
  assert.ok(world.player.hyperReflexTimer > 0);

  for (let i = 0; i < 60; i++) {
    tickPlayerEquipmentTimers(world, world.player, DT);
    onEquipmentShotFired(world, world.player);
    world.damageEnemy(foe, 10, 0, 0, i % 3 === 0);
    onEquipmentDamageTaken(world, world.player, 1);
    assert.ok(world.runtime.procContext.procsThisTick <= world.runtime.procContext.maxProcsPerTick);
  }
  assert.ok(world.chainArcs.length <= 20 && world.statusZones.length <= 16);
  assert.ok(Number.isFinite(world.player.hp) && Number.isFinite(foe.hp));
});

test('Deterministic SeededRng drops of craftMaterials & Runes from Boss, Elite, and Secret Rooms', () => {
  const rA = rollDeterministicRuneDrop(new SeededRng('RUNE_DET_99'), 'boss', 3);
  const rB = rollDeterministicRuneDrop(new SeededRng('RUNE_DET_99'), 'boss', 3);
  assert.equal(rA, rB);
  assert.ok(rA in RUNE_MAP);

  const runBossAndSecret = () => {
    const w = makeWorld('CRAFT_LOOT_DET', 5);
    const boss = createEnemy(w.allocId(), 'boss', { x: 740, y: 520 }, 5, w.rng, { bossArchetype: 'iron_warden' });
    boss.dying = true;
    onEquipmentEnemyKilled(w, w.player, boss);
    w.room.secretWall = { x: 100, y: 0, w: 76, h: 32, side: 'north', opened: false, rewardClaimed: false };
    assert.equal(tryBreachSecretWall(w, 138, 20, 80, 'explosion'), true);
    return { materials: { ...w.rpgProfile.craftMaterials }, runes: { ...(w.rpgProfile.runeInventory ?? {}) } };
  };
  const out1 = runBossAndSecret();
  const out2 = runBossAndSecret();
  assert.deepEqual(out1, out2);
  assert.ok((out1.materials.slag_shard ?? 0) >= 24 && (out1.materials.rune_essence ?? 0) >= 4);
  assert.equal(Object.values(out1.runes).reduce((a, b) => a + b, 0), 2);
});
