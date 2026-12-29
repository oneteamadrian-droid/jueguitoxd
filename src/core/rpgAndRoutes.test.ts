import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../engine/EventBus';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { computeAttributeCurve, computeLuckRarityShift, RPG_BALANCE } from '../data/balance';
import { NARRATIVE_EVENTS } from '../data/narrativeEvents';
import {
  resolveFactionRank,
  RPG_ATTRIBUTE_IDS,
  RPG_FACTION_IDS,
  WEAPON_FAMILY_IDS,
  xpRequiredForNextLevel,
} from '../data/rpgCore';
import {
  EXTENDED_ELITE_AFFIX_CATALOG,
  EXTENDED_ELITE_AFFIX_MAP,
  type ExtendedEliteAffixId,
} from '../data/rpgEncounters';
import {
  RELIC_SET_CATALOG,
  WEAPON_AFFIX_CATALOG,
  WEAPON_AFFIX_MAP,
  type RolledWeaponItem,
} from '../data/rpgItemization';
import { WEAPON_FAMILY_MAP } from '../data/rpgMasteries';
import { WEAPON_LIST } from '../data/weapons';
import { generateRoomLayout } from './RoomGenerator';
import type { GameEvents } from './types';
import { World } from './World';
import {
  computeBuildCombatSnapshot,
  evaluateEmergentSpecializations,
  grantWeaponMasteryXp,
  isAbilityModUnlocked,
} from './rpg/rpgBuilds';
import {
  adjustFactionReputation,
  allocateAttributePoint,
  computeRpgDerivedBonuses,
  createEmptyRpgProfile,
  grantRpgXp,
  setSelectedAbilityMod,
  syncRpgBonusesToPlayer,
} from './rpg/rpgCharacter';
import {
  applyBossVariantToBoss,
  applyExtendedAffixDamageMitigation,
  onEnemyKilledRpgAndAffix,
  onExtendedAffixHitPlayer,
  resolveBossVariant,
  rollExtendedEliteAffix,
  selectSpecialEncounterEvent,
  triggerBossVariantPhaseHazard,
  updateExtendedEliteAffixTick,
} from './rpg/rpgEncounterDirector';
import {
  areAffixesCompatible,
  computeItemizationCombatBonuses,
  evaluateActiveRelicSets,
  evolveWeaponItem,
  purifyWeaponCurse,
  rollWeaponItemInstance,
} from './rpg/rpgItemization';
import {
  loadRpgProfile,
  migrateProfileV1ToV2,
  resetRpgProfileCacheForTest,
  sanitizeRpgProfile,
  updateCachedRpgProfile,
} from './rpg/rpgPersistence';
import {
  castDoorVote,
  createDoorVoteState,
  DOOR_VOTE_DURATION_SEC,
  placeRouteDoorsForRoom,
  resolveDoorVote,
  tickDoorVote,
} from './world/runDoors';
import {
  generateActRouteGraph,
  getBiomeForkChoices,
  shouldOfferBiomeForkAfterBoss,
  validateActRouteGraph,
} from './world/runMap';
import {
  isSecretWallBreachSource,
  rollValidatedSecretWallForRoom,
  tryBreachSecretWall,
} from './world/secretRooms';
import { openNarrativeLandmarkModal } from './world/worldEvents';
import { executeActiveAbility } from '../systems/weapons/weaponMeleeAndAbility';

function makeFreshWorld(seed = 'RPG_TEST_01', room = 1): World {
  resetRpgProfileCacheForTest();
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, seed);
  world.resetRun(seed, false, room);
  return world;
}

test('1,000 seeds of runMap.ts: 5-7 rooms, >=1 shop/forge, >=1 sanctuary/event, 0 orphans, 100% reach Boss, BFS doors', () => {
  const signatures = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const seed = `ACTSEED_${i}`;
    const stage = (i % 5) + 1;
    const graph = generateActRouteGraph(seed, stage);
    const check = validateActRouteGraph(graph);
    assert.equal(check.ok, true, `Seed ${seed} stage ${stage} failed DAG validation`);
    assert.equal(check.orphanCount, 0);
    assert.equal(check.allReachBoss, true);
    assert.ok(graph.nodes.length >= 5 && graph.nodes.length <= 7);
    assert.equal(graph.hasShopOrBlacksmith, true);
    assert.equal(graph.hasSanctuaryOrEvent, true);
    assert.equal(graph.hasHighRiskPath, true);
    signatures.add(graph.nodes.map((n) => `${n.depth}:${n.kind}:${n.rewardKind}:${n.riskSkulls}`).join('|'));
  }
  assert.ok(signatures.size > 200, `Expected high map diversity across 1,000 seeds, got ${signatures.size}`);

  // BFS physical door validation across non-square shapes
  for (let r = 1; r <= 12; r++) {
    const layout = generateRoomLayout(`DOOR_BFS_${r}`, r, 'south');
    const graph = generateActRouteGraph(`DOOR_BFS_${r}`, layout.floorNumber);
    const start = graph.nodeMap[graph.startNodeId];
    const nextNodes = start.nextNodeIds.map((id) => graph.nodeMap[id]);
    const doors = placeRouteDoorsForRoom(layout, nextNodes);
    assert.ok(doors.length >= 2 && doors.length <= 3, `Expected 2-3 doors, got ${doors.length}`);
    const dirs = new Set(doors.map((d) => d.direction));
    assert.equal(dirs.size, doors.length, 'Physical route doors should occupy distinct perimeter walls');
    assert.equal(dirs.has(layout.entryDirection), false, 'Route doors must never overwrite entry wall');
  }
});

test('Biome forks after Boss #2/#4 and deterministic co-op 8s door voting (majority, host tiebreak, unanimous)', () => {
  assert.equal(shouldOfferBiomeForkAfterBoss(1), false);
  assert.equal(shouldOfferBiomeForkAfterBoss(2), true);
  assert.equal(shouldOfferBiomeForkAfterBoss(3), false);
  assert.equal(shouldOfferBiomeForkAfterBoss(4), true);

  for (const bossCount of [2, 4]) {
    const [a, b] = getBiomeForkChoices('FORK_SEED', bossCount, 'tech');
    assert.notEqual(a.biomeId, b.biomeId);
    assert.notEqual(a.biomeId, 'tech');
    assert.notEqual(b.biomeId, 'tech');
    assert.notEqual(a.boss.id, b.boss.id);
    assert.ok(RPG_FACTION_IDS.includes(a.factionAffinity));
    assert.ok(RPG_FACTION_IDS.includes(b.factionAffinity));

    const bossLayout = generateRoomLayout('FORK_SEED', bossCount * 5, 'south');
    const portals = placeRouteDoorsForRoom(bossLayout, [], [a, b]);
    assert.equal(portals.length, 2);
    assert.equal(portals[0].biomeForkIndex, a.biomeIndex);
    assert.equal(portals[1].biomeForkIndex, b.biomeIndex);
  }

  // Co-op voting: majority wins
  const voteMaj = createDoorVoteState(['door-a', 'door-b', 'door-c'], 0);
  assert.equal(voteMaj.timeLeftSec, DOOR_VOTE_DURATION_SEC);
  assert.equal(castDoorVote(voteMaj, 0, 'door-a', [0, 1, 2]).resolvedDoorId, null);
  assert.equal(castDoorVote(voteMaj, 1, 'door-b', [0, 1, 2]).resolvedDoorId, null);
  assert.equal(castDoorVote(voteMaj, 2, 'door-b', [0, 1, 2]).resolvedDoorId, null);
  assert.equal(resolveDoorVote(voteMaj), 'door-b');

  // Co-op voting: tie broken by host (slot 0)
  const voteTie = createDoorVoteState(['door-a', 'door-b'], 0);
  castDoorVote(voteTie, 0, 'door-b', [0, 1]);
  castDoorVote(voteTie, 1, 'door-a', [0, 1]);
  assert.equal(tickDoorVote(voteTie, 8.1).resolvedDoorId, 'door-b');

  // Co-op voting: instant close when all living players agree
  const voteUnan = createDoorVoteState(['door-a', 'door-b'], 0);
  assert.equal(castDoorVote(voteUnan, 0, 'door-a', [0, 1]).resolvedDoorId, null);
  assert.equal(castDoorVote(voteUnan, 1, 'door-a', [0, 1]).resolvedDoorId, 'door-a');
  assert.equal(voteUnan.active, false);
});

test('Isaac-style Secret Rooms: guaranteed >=1 per biome (never Boss), bullets blocked, explosions & Pulso [C] open with loot/XP/rep', () => {
  for (let s = 0; s < 50; s++) {
    const seed = `SEC_BIOME_${s}`;
    let foundInBiome = 0;
    for (let r = 1; r <= 5; r++) {
      const isBoss = r === 5;
      const sw = rollValidatedSecretWallForRoom({
        runSeed: seed,
        stageNumber: 1,
        roomNumber: r,
        roomInStage: r,
        isBossRoom: isBoss,
        isBonusRoom: false,
        entryDirection: 'south',
        occupiedDirections: ['north', 'east'],
        width: 1440,
        height: 920,
        wall: 48,
        wallBlocks: [],
      });
      if (isBoss) assert.equal(sw, null, 'Boss rooms must never spawn a secret wall');
      if (sw) foundInBiome += 1;
    }
    assert.ok(foundInBiome >= 1, `Biome for ${seed} must guarantee >= 1 secret wall`);
  }

  // Strict breach source gate
  assert.equal(isSecretWallBreachSource('bullet'), false);
  assert.equal(isSecretWallBreachSource('melee'), false);
  for (const src of ['explosion', 'rocket', 'mortar', 'barrel', 'clockwork_bomb', 'acid_lobber', 'ability_pulse', 'charged_dash'] as const) {
    assert.equal(isSecretWallBreachSource(src), true);
  }

  // End-to-end breach via Pulso [C] vs normal bullet rejection
  const world = makeFreshWorld('SECRET_E2E', 2);
  world.room.secretWall = { x: 400, y: 0, w: 76, h: 48, side: 'north', opened: false, rewardClaimed: false };
  const xpBefore = world.rpgProfile.totalXp;
  const repBefore = world.rpgProfile.factions.abyss_scavengers;

  assert.equal(tryBreachSecretWall(world, 438, 24, 90, 'bullet'), false, 'Normal bullets must never breach secret wall');
  assert.equal(world.room.secretWall.opened, false);

  world.player.x = 438;
  world.player.y = 92;
  world.player.abilityCooldownTimer = 0;
  assert.equal(executeActiveAbility(world), true);
  assert.equal(world.room.secretWall.opened, true, 'Pulso [C] must open nearby cracked secret wall');
  assert.equal(world.pendingRelicDraft, true, 'Secret room must queue relic draft');
  assert.ok(world.room.weaponDrop && !world.room.weaponDrop.collected, 'Secret room must spawn weapon pedestal');
  assert.ok(world.pickups.some((p) => p.kind === 'shard'), 'Secret room must drop gold cache');
  assert.ok(world.rpgProfile.totalXp > xpBefore, 'Secret room must grant RPG XP');
  assert.ok(world.rpgProfile.factions.abyss_scavengers > repBefore, 'Secret room must boost abyss_scavengers rep');
});

test('Persistent RPG engine: XP/levels (+2 pts), safe 5-attribute allocation w/ soft-cap, v1->v2 migration & corrupt fallback, 3 factions', () => {
  resetRpgProfileCacheForTest();
  let p = createEmptyRpgProfile();
  assert.equal(p.version, 4);
  assert.equal(p.level, 1);
  assert.equal(p.unspentPoints, 0);

  // Reject overspending when 0 points available
  assert.equal(allocateAttributePoint(p, 'strength').ok, false);

  // Multi-level up grants +2 pts/level and preserves history
  const xpNeeded = xpRequiredForNextLevel(1) + xpRequiredForNextLevel(2) + 15;
  const gain = grantRpgXp(p, xpNeeded);
  p = gain.profile;
  assert.equal(gain.levelsGained, 2);
  assert.equal(p.level, 3);
  assert.equal(p.unspentPoints, 4);
  assert.equal(p.levelHistory.length, 3);

  // Allocate across attributes safely
  for (const attr of ['strength', 'dexterity', 'intellect', 'vigor'] as const) {
    const res = allocateAttributePoint(p, attr);
    assert.equal(res.ok, true);
    p = res.profile;
  }
  assert.equal(p.unspentPoints, 0);
  assert.equal(allocateAttributePoint(p, 'luck').ok, false);

  // Diminishing-return soft-cap check: marginal gain from 0->5 exceeds 15->20
  const d1 = computeAttributeCurve(5, 0.035, 6, 0.42) - computeAttributeCurve(0, 0.035, 6, 0.42);
  const d2 = computeAttributeCurve(20, 0.035, 6, 0.42) - computeAttributeCurve(15, 0.035, 6, 0.42);
  assert.ok(d1 > d2 && d2 > 0, 'Attribute curves must exhibit smooth diminishing returns');

  // Measurable idempotent stat sync onto PlayerEntity
  const world = makeFreshWorld('RPG_SYNC', 1);
  const baseHp = world.player.maxHp;
  const baseMana = world.player.maxMana;
  const boosted = { ...p, attributes: { strength: 6, dexterity: 6, intellect: 6, vigor: 6, luck: 6 } };
  syncRpgBonusesToPlayer(world.player, boosted);
  const hpAfter1 = world.player.maxHp;
  const manaAfter1 = world.player.maxMana;
  assert.ok(hpAfter1 > baseHp && manaAfter1 > baseMana, 'Vigor/Intellect must increase effective maxHp/maxMana');
  syncRpgBonusesToPlayer(world.player, boosted);
  assert.equal(world.player.maxHp, hpAfter1, 'Repeated RPG stat sync must be strictly idempotent');
  assert.equal(world.player.maxMana, manaAfter1);

  // v1 -> v2 migration + corrupt storage fallback
  const migrated = migrateProfileV1ToV2({
    runs: 12, coopRuns: 3, bestStage: 4, bestRoom: 2, kills: 180, playSeconds: 940, daily: { '2026-10-01': 12345 },
  });
  assert.equal(migrated.version, 2);
  assert.equal(migrated.runs, 12);
  assert.equal(migrated.kills, 180);
  assert.equal(migrated.daily['2026-10-01'], 12345);

  const sanitizedCorrupt = sanitizeRpgProfile({ version: 2, level: NaN, xp: -50, attributes: { strength: 'bad' }, factions: { iron_forge: 9999 } });
  assert.equal(sanitizedCorrupt.level, 1);
  assert.equal(sanitizedCorrupt.xp, 0);
  assert.equal(sanitizedCorrupt.factions.iron_forge, 100);
  assert.equal(loadRpgProfile({ getItem: () => '{broken json', setItem: () => {} }).version, 4);

  // 3 Factions clamping [-100..+100] & ranks + tangible bonuses
  let fp = createEmptyRpgProfile();
  fp = adjustFactionReputation(fp, 'iron_forge', 250).profile;
  fp = adjustFactionReputation(fp, 'sigil_conclave', -250).profile;
  fp = adjustFactionReputation(fp, 'abyss_scavengers', 40).profile;
  assert.equal(fp.factions.iron_forge, 100);
  assert.equal(fp.factions.sigil_conclave, -100);
  assert.equal(resolveFactionRank(fp.factions.iron_forge), 'exalted');
  assert.equal(resolveFactionRank(fp.factions.sigil_conclave), 'hostile');
  assert.equal(resolveFactionRank(fp.factions.abyss_scavengers), 'allied');
  const fBonuses = computeRpgDerivedBonuses(fp);
  assert.ok(fBonuses.blacksmithDiscountPct >= 0.18, 'Exalted Iron Forge must grant 18% Blacksmith discount');
  assert.ok(fBonuses.rerollDiscountPct >= 0.12 && fBonuses.secretChanceBonus > 0, 'Allied Scavengers must grant reroll & secret bonuses');
});

test('All 8 narrative events: attribute-check gating blocks at 0, unlocks at threshold, applies faction & stat effects without NaN', () => {
  assert.equal(NARRATIVE_EVENTS.length, 8);
  for (const ev of NARRATIVE_EVENTS) {
    const checkChoice = ev.choices.find((c) => Boolean(c.attributeCheck));
    assert.ok(checkChoice && checkChoice.attributeCheck, `Event ${ev.id} must have >=1 attribute-check option`);

    // 1. Fresh level-1 character (0 attributes) -> blocked cleanly
    const wBlocked = makeFreshWorld(`EV_BLK_${ev.id}`, 2);
    wBlocked.enemies = [];
    wBlocked.gold = 200;
    wBlocked.room.narrativeLandmark = { eventId: ev.id, x: 500, y: 400, radius: 28, used: false };
    assert.equal(openNarrativeLandmarkModal(wBlocked), true);
    const blockedOpt = wBlocked.upgradeChoices.find((u) => u.id === checkChoice.id);
    assert.ok(blockedOpt && blockedOpt.disabledReason && blockedOpt.attributeCheck?.passed === false);
    assert.equal(wBlocked.applyUpgradeById(checkChoice.id), false, `Insufficient attr must block ${checkChoice.id}`);

    // 2. Character with required attribute -> unlocks & executes with faction deltas & zero NaN
    const wPass = makeFreshWorld(`EV_OK_${ev.id}`, 2);
    wPass.enemies = [];
    wPass.gold = 200;
    let prof = createEmptyRpgProfile();
    prof.unspentPoints = 20;
    for (let k = 0; k < checkChoice.attributeCheck.min; k++) {
      prof = allocateAttributePoint(prof, checkChoice.attributeCheck.attr).profile;
    }
    wPass.rpgProfile = updateCachedRpgProfile(prof);
    syncRpgBonusesToPlayer(wPass.player, wPass.rpgProfile);
    wPass.room.narrativeLandmark = { eventId: ev.id, x: 500, y: 400, radius: 28, used: false };
    assert.equal(openNarrativeLandmarkModal(wPass), true);
    assert.equal(wPass.applyUpgradeById(checkChoice.id), true, `Sufficient attr must execute ${checkChoice.id}`);
    assert.equal(Number.isFinite(wPass.player.hp) && Number.isFinite(wPass.player.maxMana) && Number.isFinite(wPass.gold), true);
    if (checkChoice.effect.factionDeltas) {
      const anyChanged = Object.keys(checkChoice.effect.factionDeltas).some(
        (fId) => wPass.rpgProfile.factions[fId as keyof typeof wPass.rpgProfile.factions] !== 0,
      );
      assert.equal(anyChanged, true, `Event ${ev.id} choice ${checkChoice.id} must alter faction reputation`);
    }
  }
});

test('Block 7 — Weapon masteries (32 weapons/6 families), emergent specializations, and functional Pulso [C] variants', () => {
  assert.equal(WEAPON_LIST.length, 32);
  for (const w of WEAPON_LIST) {
    assert.ok(WEAPON_FAMILY_IDS.includes(WEAPON_FAMILY_MAP[w.id]), `Weapon ${w.id} missing valid family`);
  }

  let prof = createEmptyRpgProfile();
  prof.unspentPoints = 10;
  for (let i = 0; i < 4; i++) prof = allocateAttributePoint(prof, 'dexterity').profile;
  for (let i = 0; i < 4; i++) prof = allocateAttributePoint(prof, 'intellect').profile;

  const mastRes = grantWeaponMasteryXp(prof, 'flick', 1000, 30);
  prof = mastRes.profile;
  assert.equal(mastRes.family, 'ballistic');
  assert.ok(mastRes.newRank >= 3, 'Mastery XP should unlock Rank >= 3');

  const world = makeFreshWorld('BUILD_TEST', 2);
  world.rpgProfile = updateCachedRpgProfile(prof);
  world.player.relics = { brittle_frost: 2, voltaic_coil: 1 };
  const specs = evaluateEmergentSpecializations(world.player, prof);
  assert.ok(specs.length > 0, 'Combined intellect + frost/chain relics should activate emergent specialization');
  const snap = computeBuildCombatSnapshot(world.player, prof);
  assert.ok(snap.extraPierce >= 1 && snap.damageMult > 1.0 && snap.damageMult <= 2.15);

  // Functional Pulso [C] modifier: pulse_frost_shatter freezes enemy & spawns 6 frost bolts
  assert.equal(isAbilityModUnlocked(prof, 'pulse_frost_shatter'), true);
  world.rpgProfile = setSelectedAbilityMod(prof, 'pulse_frost_shatter');
  const target = world.enemies[0];
  target.x = world.player.x + 80;
  target.y = world.player.y;
  target.freezeTimer = 0;
  world.player.abilityCooldownTimer = 0;
  assert.equal(executeActiveAbility(world), true);
  assert.ok(target.freezeTimer >= 2.5, 'pulse_frost_shatter must freeze enemies in radius');

  // Functional Pulso [C] modifier: pulse_crit_overclock resets dash CD & extends hyperReflex
  world.rpgProfile = setSelectedAbilityMod(prof, 'pulse_crit_overclock');
  world.player.abilityCooldownTimer = 0;
  world.player.dashCooldownTimer = 2.0;
  assert.equal(executeActiveAbility(world), true);
  assert.equal(world.player.dashCooldownTimer, 0, 'pulse_crit_overclock must immediately reset dash cooldown');
  assert.ok(world.player.hyperReflexTimer >= 3.2);
});

test('Block 8 — Deterministic itemization, affix incompatibility, 6 Relic Sets (2pc/3pc), curse purification, evolution & Luck cap', () => {
  // Determinism & affix incompatibility
  const itemA = rollWeaponItemInstance(new SeededRng('ITEM_DET'), 'flick', 4, 8, 0.1, 'Cofre');
  const itemB = rollWeaponItemInstance(new SeededRng('ITEM_DET'), 'flick', 4, 8, 0.1, 'Cofre');
  assert.deepEqual(itemA, itemB, 'SeededRng weapon rolling must be 100% deterministic');

  assert.equal(areAffixesCompatible(['pyro_infused'], WEAPON_AFFIX_MAP.cryo_tempered), false, 'Conflicting elemental affixes must be rejected');
  assert.equal(areAffixesCompatible(['brutal'], WEAPON_AFFIX_MAP.keen), false, 'Duplicate prefix slot must be rejected');
  assert.ok(WEAPON_AFFIX_CATALOG.length >= 14);

  // 6 Relic Sets 2pc & 3pc without requiring full set
  assert.equal(RELIC_SET_CATALOG.length, 6);
  const twoPc = evaluateActiveRelicSets({ volatile_corpse: 1, overcharged_parry: 1 });
  assert.equal(twoPc.length, 1);
  assert.deepEqual(twoPc[0].unlockedThresholds, [2]);
  const threePc = evaluateActiveRelicSets({ volatile_corpse: 1, overcharged_parry: 1, napalm_trail: 1 });
  assert.deepEqual(threePc[0].unlockedThresholds, [2, 3]);
  assert.ok(threePc[0].specialRules.includes('pulse_fire_ring'));

  // Cursed item downside & Healer purification + Weapon Evolution
  const world = makeFreshWorld('ITEM_CURSE_EVO', 3);
  const cursedItem: RolledWeaponItem = { weaponId: 'flick', tier: 'cursed', affixes: ['cursed_glassfury'], originLabel: 'Santuario' };
  world.player.weaponItems = { flick: cursedItem };
  assert.ok(computeItemizationCombatBonuses(world.player).extraDamageTaken > 0);
  assert.equal(purifyWeaponCurse(world.player, 'flick'), true);
  assert.equal(computeItemizationCombatBonuses(world.player).extraDamageTaken, 0, 'Purifying cursed weapon must clear downside');

  world.player.weaponLevels.flick = 3;
  const evolved = evolveWeaponItem(world.player, 'flick', world.rpgProfile);
  assert.ok(evolved && evolved.evolvedTitle, 'Eligible forged weapon must evolve cleanly');

  // Luck diminishing-return hard cap (never guarantees 100% legendary)
  const highShift = computeLuckRarityShift(60);
  assert.ok(highShift <= RPG_BALANCE.luckMaxRarityShift + 1e-6);
  let nonLegendaries = 0;
  for (let i = 0; i < 40; i++) {
    const rolled = rollWeaponItemInstance(new SeededRng(`LUCK_CAP_${i}`), 'shotgun', 3, 60, highShift, 'Test');
    if (rolled.tier !== 'legendary') nonLegendaries += 1;
  }
  assert.ok(nonLegendaries > 0, 'High Luck must never guarantee 100% legendary drops');
});

test('Block 9 — 7 extended elite affixes, incompatibilities, biome synergies, and 4 boss variants w/ phase hazards', () => {
  assert.equal(EXTENDED_ELITE_AFFIX_CATALOG.length, 7);
  const rng = new SeededRng('ELITE_COMP');
  for (let i = 0; i < 40; i++) {
    const first = rollExtendedEliteAffix(rng, 'tech', []);
    const second = rollExtendedEliteAffix(rng, 'tech', [first]);
    assert.notEqual(first, second);
    assert.equal(EXTENDED_ELITE_AFFIX_MAP[first].incompatibleWith.includes(second), false);
    assert.equal(EXTENDED_ELITE_AFFIX_MAP[second].incompatibleWith.includes(first), false);
  }

  // Armored crit-bypass, vampiric heal, regenerative cap, explosive death telegraph
  const world = makeFreshWorld('ENEMY_EVO', 6);
  const e = createEnemy(9001, 'bulwark', { x: 500, y: 400 }, 6, new SeededRng('E1'), { isElite: true });
  e.shield = 0;
  e.rpgAffix = 'armored';
  assert.ok(applyExtendedAffixDamageMitigation(e, 100, false) < 100, 'Armored reduces non-crit damage');
  assert.equal(applyExtendedAffixDamageMitigation(e, 100, true), 100, 'Crits must bypass Armored mitigation');

  e.rpgAffix = 'vampiric';
  e.hp = Math.round(e.maxHp * 0.5);
  const hpBeforeVamp = e.hp;
  onExtendedAffixHitPlayer(world, e);
  assert.ok(e.hp > hpBeforeVamp, 'Vampiric elite heals on hitting player');

  e.rpgAffix = 'regenerative';
  e.eliteRegenTimer = 4.0;
  const hpBeforeRegen = e.hp;
  updateExtendedEliteAffixTick(world, e, 1.0);
  assert.ok(e.hp > hpBeforeRegen, 'Regenerative elite heals slowly out of combat');

  e.rpgAffix = 'explosive';
  const mortarsBefore = world.mortarTelegraphs.length;
  onEnemyKilledRpgAndAffix(world, e);
  assert.ok(world.mortarTelegraphs.length > mortarsBefore, 'Explosive elite spawns telegraphed death blast');

  // Special synergies & Boss Variants
  const syn = selectSpecialEncounterEvent(new SeededRng('SYN_GUARD'), 6, 3, true);
  assert.ok(syn !== null);
  const corrupted = resolveBossVariant(3, 2, 3, false);
  const ascended = resolveBossVariant(4, 0, 3, true);
  assert.equal(corrupted.id, 'corrupted');
  assert.equal(ascended.id, 'ascended');

  const boss = createEnemy(9002, 'boss', { x: 700, y: 300 }, 10, new SeededRng('B1'), {
    bossArchetype: 'iron_warden', bossName: 'CENTINELA',
  });
  const baseBossHp = boss.maxHp;
  applyBossVariantToBoss(boss, corrupted);
  assert.ok(boss.maxHp > baseBossHp && boss.bossName?.includes(corrupted.titleSuffix));
  const zCount = world.statusZones.length;
  triggerBossVariantPhaseHazard(world, boss);
  assert.ok(world.statusZones.length > zCount, 'Corrupted boss variant spawns telegraphed fire ring zones');
  boss.bossVariantId = ascended.id;
  const mCount = world.mortarTelegraphs.length;
  triggerBossVariantPhaseHazard(world, boss);
  assert.ok(world.mortarTelegraphs.length > mCount, 'Ascended boss variant spawns telegraphed phase mortars');
  assert.equal(RPG_ATTRIBUTE_IDS.length, 5);
});
