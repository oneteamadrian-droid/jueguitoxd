import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_BALANCE, EQUIPMENT_BALANCE, PLAYER_DAMAGE_SOFT_CAP } from '../data/balance';
import {
  EQUIPMENT_AFFIXES,
  EQUIPMENT_RARITY_META,
  EQUIPMENT_SLOTS,
  EQUIPMENT_TAG_META,
  EQUIPMENT_TEMPLATES,
  EQUIPMENT_TEMPLATE_MAP,
  type EquipmentInstance,
  type EquipmentTriggerEvent,
} from '../data/equipment';
import { WEAPON_META_MAP } from '../data/weapons';
import { EventBus } from '../engine/EventBus';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import {
  applyEquipmentStartingLoadout,
  onEquipmentEnemyKilled,
  onEquipmentPlayerDash,
  onEquipmentRoomClear,
  onEquipmentRoomEnter,
  onEquipmentShotFired,
  tickPlayerEquipmentTimers,
} from '../systems/rpg/equipmentCombatHooks';
import { getEffectiveClassSkillCooldown } from '../systems/skills/skillCombatHooks';
import { computeBuildCombatSnapshot } from './rpg/rpgBuilds';
import { createEmptyRpgProfile, grantRpgXp, syncRpgBonusesToPlayer } from './rpg/rpgCharacter';
import { allocateSkillNode, selectRpgClass } from './rpg/rpgClasses';
import {
  addGearToInventory,
  compareEquipmentInstances,
  computeEquipmentModifiers,
  equipGear,
  rollGearDrop,
  unequipGear,
} from './rpg/rpgEquipment';
import {
  loadRpgProfile,
  migrateProfileV1ToV2,
  migrateProfileV2ToV3,
  migrateProfileV3ToV4,
  resetRpgProfileCacheForTest,
  RPG_PROFILE_STORAGE_KEY_V3,
  sanitizeRpgProfile,
} from './rpg/rpgPersistence';
import type { GameEvents } from './types';
import { World } from './World';

const DT = 1 / 60;

function makeEquipWorld(seed: string, room = 1): World {
  resetRpgProfileCacheForTest();
  const bus = new EventBus<GameEvents>(4);
  const world = new World(bus, seed);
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

function makeInstance(uid: string, templateId: string, affixes: string[] = []): EquipmentInstance {
  const tpl = EQUIPMENT_TEMPLATE_MAP[templateId];
  assert.ok(tpl, `Missing template ${templateId}`);
  const maxSockets = EQUIPMENT_RARITY_META[tpl.rarity].maxSockets;
  return {
    uid,
    templateId: tpl.id,
    slot: tpl.slot,
    rarity: tpl.rarity,
    tags: [...tpl.tags],
    affixes,
    upgradeLevel: 0,
    maxSockets,
    sockets: Array.from({ length: maxSockets }, () => null),
  };
}

test('Catalog integrity: >=24 templates across all 8 slots (>=3 each), valid base_weapon IDs, 9 tags, 7 events & zero HP/filler bloat', () => {
  assert.ok(EQUIPMENT_TEMPLATES.length >= 24, `Expected >=24 templates, got ${EQUIPMENT_TEMPLATES.length}`);
  assert.equal(EQUIPMENT_SLOTS.length, 8);
  assert.equal(Object.keys(EQUIPMENT_TAG_META).length, 9);

  const seenTpl = new Set<string>();
  const eventsSeen = new Set<EquipmentTriggerEvent>();

  for (const slot of EQUIPMENT_SLOTS) {
    const slotItems = EQUIPMENT_TEMPLATES.filter((t) => t.slot === slot);
    assert.ok(slotItems.length >= 3, `Slot ${slot} must have >=3 templates (got ${slotItems.length})`);
  }

  for (const tpl of EQUIPMENT_TEMPLATES) {
    assert.equal(seenTpl.has(tpl.id), false, `Duplicate equipment template ID: ${tpl.id}`);
    seenTpl.add(tpl.id);
    if (tpl.slot === 'base_weapon') {
      assert.ok(tpl.weaponId && WEAPON_META_MAP[tpl.weaponId], `Invalid weaponId on ${tpl.id}`);
    }
    for (const tag of tpl.tags) {
      assert.ok(tag in EQUIPMENT_TAG_META, `Invalid tag ${tag} on ${tpl.id}`);
    }
    assert.ok(tpl.trigger, `Template ${tpl.id} must declare a mechanical trigger (no stat-only filler)`);
    assert.ok(tpl.trigger.cooldownSec >= EQUIPMENT_BALANCE.minTriggerCooldownSec, `Cooldown too low on ${tpl.id}`);
    eventsSeen.add(tpl.trigger.event);

    const modKeys = Object.keys(tpl.mods);
    assert.equal(modKeys.includes('maxHp'), false, `Raw HP bloat forbidden on ${tpl.id}`);
  }

  const seenAf = new Set<string>();
  for (const af of EQUIPMENT_AFFIXES) {
    assert.equal(seenAf.has(af.id), false, `Duplicate affix ID: ${af.id}`);
    seenAf.add(af.id);
    for (const tag of af.tags) assert.ok(tag in EQUIPMENT_TAG_META, `Invalid affix tag ${tag}`);
    assert.ok(af.trigger || af.tradeoffNote, `Affix ${af.id} must have a trigger or trade-off (zero numeric filler)`);
    if (af.trigger) {
      assert.ok(af.trigger.cooldownSec >= EQUIPMENT_BALANCE.minTriggerCooldownSec, `Affix cooldown too low on ${af.id}`);
      eventsSeen.add(af.trigger.event);
    }
  }

  const all7Events: EquipmentTriggerEvent[] = ['onFire', 'onHit', 'onKill', 'onDamageTaken', 'onDash', 'onRoomClear', 'onRoomEnter'];
  for (const ev of all7Events) {
    assert.equal(eventsSeen.has(ev), true, `Missing trigger coverage for event ${ev}`);
  }
});

test('Persistence v4: lossless v1 -> v2 -> v3 -> v4 migration, reserved PR #19B fields & corrupt JSON sanitization', () => {
  resetRpgProfileCacheForTest();
  const fresh = createEmptyRpgProfile();
  assert.equal(fresh.version, 4);
  assert.deepEqual(fresh.craftMaterials, {});
  assert.ok(fresh.gearInventory.length >= 6);
  assert.ok(Object.keys(fresh.equippedGear).length >= 6);
  for (const item of fresh.gearInventory) {
    assert.equal(item.upgradeLevel, 0);
    assert.equal(item.sockets.length, item.maxSockets);
  }

  // Chain v1 -> v2 -> v3 -> v4 preserving level, class, attributes, skills, telemetry
  const v2 = migrateProfileV1ToV2({ runs: 14, coopRuns: 2, bestStage: 5, bestRoom: 2, kills: 310, playSeconds: 1400, daily: { '2026-11-01': 9000 } });
  let v3 = migrateProfileV2ToV3({ ...v2, level: 4, selectedClassId: 'iron_vanguard', attributes: { strength: 5, vigor: 1 } });
  const v3WithClass = allocateSkillNode(selectRpgClass(migrateProfileV3ToV4(v3), 'iron_vanguard'), 'vb_parry_surge').profile;
  const v3Payload = { ...v3, selectedClassId: v3WithClass.selectedClassId, unlockedSkills: v3WithClass.unlockedSkills };

  const store = new Map<string, string>([[RPG_PROFILE_STORAGE_KEY_V3, JSON.stringify(v3Payload)]]);
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, val: string) => { store.set(k, val); },
  };
  const loadedV4 = loadRpgProfile(mockStorage);
  assert.equal(loadedV4.version, 4);
  assert.equal(loadedV4.level, 4);
  assert.equal(loadedV4.selectedClassId, 'iron_vanguard');
  assert.equal(loadedV4.unlockedSkills.vb_parry_surge, 1);
  assert.equal(loadedV4.attributes.strength, 5);
  assert.equal(loadedV4.runs, 14);
  assert.equal(loadedV4.kills, 310);
  assert.ok(loadedV4.equippedGear.base_weapon && loadedV4.gearInventory.length >= 6);

  // Preserve valid craftMaterials on v3 -> v4 even without gearInventory, and sanitize adversarial payloads
  const excessItems = Array.from({ length: 60 }, (_, idx) => makeInstance(`inv_${idx}`, 'starter_ring_1'));
  const corrupted = sanitizeRpgProfile({
    version: 4,
    level: 'bad',
    craftMaterials: { slag_shard: 12.9, bad_mat: -5, nan_mat: Number.NaN },
    gearInventory: [
      { uid: 'bad_tpl', templateId: 'nonexistent', slot: 'helmet', rarity: 'epic' },
      { uid: 'ring_dup', templateId: 'starter_ring_1', slot: 'ring_1', rarity: 'rare', upgradeLevel: 999, sockets: ['s1'] },
      { uid: 'helm_x', templateId: 'starter_helmet', slot: 'helmet', rarity: 'common' },
      ...excessItems,
    ],
    equippedGear: {
      ring_1: 'ring_dup',
      ring_2: 'ring_dup', // duplicate ring UID must be rejected!
      boots: 'helm_x', // wrong slot must be rejected!
      helmet: 'helm_x',
    },
  });
  assert.equal(corrupted.version, 4);
  assert.equal(corrupted.level, 1);
  assert.equal(corrupted.gearInventory.length, EQUIPMENT_BALANCE.maxInventorySize);
  assert.equal(corrupted.equippedGear.ring_1, 'ring_dup');
  assert.equal(corrupted.equippedGear.ring_2, undefined, 'Corrupt duplicate ring UID in ring_2 must be stripped');
  assert.equal(corrupted.equippedGear.boots, undefined, 'Wrong-slot item must not remain equipped in boots');
  assert.equal(corrupted.equippedGear.helmet, 'helm_x');
  assert.equal(corrupted.craftMaterials.slag_shard, 12);
  assert.equal(corrupted.craftMaterials.bad_mat, undefined);

  assert.equal(migrateProfileV3ToV4({ craftMaterials: { core_dust: 4 } }).craftMaterials.core_dust, 4);
  assert.equal(loadRpgProfile({ getItem: () => '{corrupt json!!!', setItem: () => {} }).version, 4);
});

test('Strict slot validation, duplicate-ring blocking, unequip, 48-item cap & comparison deltas', () => {
  let profile = createEmptyRpgProfile();
  assert.equal(equipGear(profile, 'starter_helmet', 'boots').ok, false, 'Incompatible slot must fail');
  assert.equal(equipGear(profile, 'starter_ring_1', 'ring_2').ok, false, 'Same ring UID cannot occupy both ring_1 and ring_2');

  const secondRing = makeInstance('ring_2_custom', 'ring_viper_signet', ['af_ember']);
  const addRes = addGearToInventory(profile, secondRing);
  assert.equal(addRes.added, true);
  profile = addRes.profile;
  const equipRing2 = equipGear(profile, secondRing.uid, 'ring_2');
  assert.equal(equipRing2.ok, true);
  profile = equipRing2.profile;
  assert.equal(profile.equippedGear.ring_1, 'starter_ring_1');
  assert.equal(profile.equippedGear.ring_2, secondRing.uid);

  const unRes = unequipGear(profile, 'helmet');
  assert.equal(unRes.ok, true);
  assert.equal(unRes.profile.equippedGear.helmet, undefined);
  assert.ok(unRes.profile.gearInventory.some((i) => i.uid === 'starter_helmet'), 'Unequipping must keep piece in inventory');

  // Fill to cap 48 and push another item: cap stays 48 and equipped gear is never evicted
  let capProfile = createEmptyRpgProfile();
  for (let i = 0; i < 60; i++) {
    capProfile = addGearToInventory(capProfile, makeInstance(`filler_${i}`, i % 2 === 0 ? 'starter_armor' : 'boots_frost_thrusters')).profile;
  }
  assert.equal(capProfile.gearInventory.length, EQUIPMENT_BALANCE.maxInventorySize);
  const equippedUids = Object.values(capProfile.equippedGear).filter((v): v is string => Boolean(v));
  for (const eqUid of equippedUids) {
    assert.ok(capProfile.gearInventory.some((g) => g.uid === eqUid), `Equipped piece ${eqUid} must never be evicted`);
  }

  // Side-by-side comparison deltas
  const starterHelm = capProfile.gearInventory.find((g) => g.uid === 'starter_helmet')!;
  const veilHelm = makeInstance('cand_veil', 'helm_cowl_veil', ['af_overclock']);
  const cmp = compareEquipmentInstances(veilHelm, starterHelm);
  assert.ok(cmp.deltas.critChance > 0 && cmp.deltas.cdrPct > 0);
  assert.ok(cmp.deltas.mitigationPct < 0, 'Trade-off mitigation penalty must surface in delta');
  assert.ok(cmp.gainedTags.includes('sigilo'));
  assert.ok(cmp.socketDiff >= 2);
});

test('Deterministic SeededRng drops & headless Boss/Elite kills persist to v4 profile', () => {
  const dropA = rollGearDrop(new SeededRng('GEAR_DROP_DET'), 'boss', 4, 0.12);
  const dropB = rollGearDrop(new SeededRng('GEAR_DROP_DET'), 'boss', 4, 0.12);
  assert.deepEqual(dropA, dropB, 'rollGearDrop must be 100% deterministic');
  assert.ok(['rare', 'epic', 'legendary'].includes(dropA.rarity), 'Boss drop rarity floor >= rare');
  assert.equal(dropA.upgradeLevel, 0);
  assert.equal(dropA.sockets.length, EQUIPMENT_RARITY_META[dropA.rarity].maxSockets);

  const simulateBossDrop = () => {
    const world = makeEquipWorld('BOSS_LOOT_RUN', 5);
    const invBefore = world.rpgProfile.gearInventory.length;
    const boss = createEnemy(world.allocId(), 'boss', { x: 760, y: 520 }, 1, world.rng, { bossArchetype: 'iron_warden', bossName: 'CENTINELA' });
    boss.shield = 0;
    boss.hp = 10;
    boss.maxHp = 1000;
    world.enemies = [boss];
    world.damageEnemy(boss, 50, 0, 0, false);
    return {
      invBefore,
      invAfter: world.rpgProfile.gearInventory.length,
      newest: world.rpgProfile.gearInventory[world.rpgProfile.gearInventory.length - 1],
      cachedCount: loadRpgProfile().gearInventory.length,
    };
  };

  const run1 = simulateBossDrop();
  const run2 = simulateBossDrop();
  assert.equal(run1.invAfter, run1.invBefore + 1, 'Defeating a boss must drop 1 gear piece into inventory');
  assert.deepEqual(run1.newest, run2.newest, 'Boss drops inside World must be identical for equal seeds');

  // Verify elite kill drop via deterministic RNG never throws and calls onEquipmentEnemyKilled cleanly
  const eliteWorld = makeEquipWorld('ELITE_DROP_SCAN', 2);
  const countBefore = eliteWorld.rpgProfile.gearInventory.length;
  for (let i = 0; i < 14; i++) {
    const elite = createEnemy(eliteWorld.allocId(), 'bulwark', { x: 700, y: 520 }, 1, eliteWorld.rng, { isElite: true });
    elite.dying = true;
    onEquipmentEnemyKilled(eliteWorld, eliteWorld.player, elite);
  }
  assert.ok(eliteWorld.rpgProfile.gearInventory.length > countBefore, 'Elite kills must drop gear deterministically');
});

test('Headless combat hooks (all 7 events), balance.ts soft caps, 6 HP base, 14% boss cap & anti-loop guard', () => {
  // 1. Soft caps hold even when stacking top-tier items & offensive affixes in all 8 slots
  let stacked = grantRpgXp(selectRpgClass(createEmptyRpgProfile(), 'abyss_stalker'), 15000).profile;
  const maxPieces: EquipmentInstance[] = [
    makeInstance('x_wpn', 'wpn_brutal_rail', ['af_overclock', 'af_glass_edge']),
    makeInstance('x_hlm', 'helm_cowl_veil', ['af_shadow_veil', 'af_precision']),
    makeInstance('x_arm', 'armor_bastion_plate', ['af_bastion', 'af_counter_pulse']),
    makeInstance('x_bts', 'boots_kinetic_springs', ['af_kinetic_dash', 'af_ricochet']),
    makeInstance('x_rn1', 'ring_volt_dynamo', ['af_overclock', 'af_voltaic']),
    makeInstance('x_rn2', 'ring_ricochet_gyro', ['af_glass_edge', 'af_precision']),
    makeInstance('x_amu', 'amulet_sigil_heart', ['af_chrono_haste', 'af_siphon_mana']),
    makeInstance('x_rel', 'mrel_ash_monolith', ['af_glass_edge', 'af_bastion']),
  ];
  for (const piece of maxPieces) {
    stacked = addGearToInventory(stacked, piece).profile;
    stacked = equipGear(stacked, piece.uid, piece.slot).profile;
  }

  const mods = computeEquipmentModifiers(stacked);
  const caps = EQUIPMENT_BALANCE.softCaps;
  assert.ok(mods.damagePct <= caps.damagePct.hard + 1e-6);
  assert.ok(mods.fireRatePct <= caps.fireRatePct.hard + 1e-6);
  assert.ok(mods.critChanceBonus <= caps.critChance.hard + 1e-6);
  assert.ok(mods.cdrPct <= caps.cdrPct.hard + 1e-6);
  assert.ok(mods.mitigationPct <= caps.mitigationPct.hard + 1e-6);
  assert.ok(mods.moveSpeedPct <= caps.moveSpeedPct.hard + 1e-6);

  const world = makeEquipWorld('GEAR_COMBAT_7EV', 5);
  world.rpgProfile = stacked;
  applyEquipmentStartingLoadout(world.player, stacked);
  syncRpgBonusesToPlayer(world.player, stacked);
  const snap = computeBuildCombatSnapshot(world.player, stacked);
  assert.equal(world.player.maxHp, 6, 'Equipment must never inflate 6 HP base');
  assert.equal(world.player.activeWeapon, 'railgun', 'Non-starter base_weapon must equip chosen base weapon');
  assert.ok(snap.damageMult <= PLAYER_DAMAGE_SOFT_CAP.hardMax);
  assert.ok(getEffectiveClassSkillCooldown(world, world.player) < 12);

  // Boss 14% single-hit cap holds with full stacked equipment
  const boss = createEnemy(world.allocId(), 'boss', { x: 820, y: 520 }, 1, world.rng, { bossArchetype: 'iron_warden', bossName: 'CENTINELA' });
  boss.shield = 0;
  world.enemies = [boss];
  const bossHpBefore = boss.hp;
  world.damageEnemy(boss, 99999, 0, 0, true);
  assert.ok(bossHpBefore - boss.hp <= Math.ceil(boss.maxHp * (BOSS_BALANCE.singleHitMaxHpRatio + 0.005)), '14% single-hit boss ceiling must hold');

  // 2. Exercise all 7 combat events headlessly & test Aegis shield absorb + counter shockwave
  const target = createEnemy(world.allocId(), 'censor', { x: 700, y: 520 }, 1, world.rng);
  target.hp = 800;
  target.maxHp = 800;
  target.burnTimer = 3.0;
  world.enemies.push(target);

  onEquipmentRoomEnter(world); // armor_bastion_plate aegis_ward
  assert.equal(world.player.equipmentShieldCharges, 1, 'onRoomEnter Aegis armor must grant 1 shield charge');
  world.player.invulnTimer = 0;
  assert.equal(world.damagePlayer(1, 'test'), false, 'Aegis Ward shield absorbs hit and returns false');
  assert.equal(world.player.hp, 6, 'Aegis Ward must absorb 1 hit cleanly');
  assert.equal(world.player.equipmentShieldCharges, 0);
  world.player.invulnTimer = 0;

  // Test counter_shockwave & stealth_ambush & fire/hit/kill/roomClear
  const reactProfile = createEmptyRpgProfile();
  const helmVeil = makeInstance('h_veil', 'helm_cowl_veil');
  const ringVenom = makeInstance('r_ven', 'ring_viper_signet', ['af_ember']);
  const ringVolt = makeInstance('r_vlt', 'ring_volt_dynamo', ['af_ricochet']);
  const amuChrono = makeInstance('a_chr', 'amulet_chrono_pendulum');
  let evProf = addGearToInventory(reactProfile, helmVeil).profile;
  for (const x of [ringVenom, ringVolt, amuChrono]) evProf = addGearToInventory(evProf, x).profile;
  for (const x of [helmVeil, ringVenom, ringVolt, amuChrono]) evProf = equipGear(evProf, x.uid, x.slot).profile;

  world.rpgProfile = evProf;
  applyEquipmentStartingLoadout(world.player, evProf);
  syncRpgBonusesToPlayer(world.player, evProf);

  assert.equal(world.damagePlayer(1, 'test_counter'), true, 'Second hit without shield damages player and fires counter shockwave'); // starter_armor triggers onDamageTaken -> counter_shockwave
  assert.equal(world.player.hp, 5, 'Punitive player HP damage remains lethal without shield');

  onEquipmentPlayerDash(world, world.player, 1, 0); // onDash -> stealth_ambush + dash_cooldown_trim
  assert.ok((world.player.equipmentStealthTimer ?? 0) > 0, 'Dash with Capucha must grant Stealth Ambush window');

  world.player.classSkillCooldownTimer = 4.0;
  tickPlayerEquipmentTimers(world, world.player, DT);
  onEquipmentShotFired(world, world.player); // onFire -> ricochet_shard
  onEquipmentEnemyKilled(world, world.player, target); // onKill -> volt_chain
  tickPlayerEquipmentTimers(world, world.player, DT);
  onEquipmentRoomClear(world); // onRoomClear -> parry_tempo
  assert.ok(world.player.classSkillCooldownTimer < 4.0, 'onRoomClear Chrono Pendulum must trim [Q] cooldown');

  // 3. Anti-loop stress test (50 rapid hits + timer ticks)
  for (let i = 0; i < 50; i++) {
    world.damageEnemy(target, 12, 0, 0, i % 5 === 0);
    tickPlayerEquipmentTimers(world, world.player, DT);
  }
  assert.ok(world.chainArcs.length <= 36, 'Chain arcs must remain capped');
  assert.ok(world.statusZones.length <= 16, 'Status zones must remain capped');
  world.projectiles.forEachActive((p) => {
    if (p.isSplitChild) assert.ok((p.relicGen ?? 0) <= 1, 'Equipment spawned projectiles must carry relicGen <= 1');
  });
  assert.ok(Number.isFinite(world.player.hp) && Number.isFinite(target.hp));
});
