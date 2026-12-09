import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../engine/EventBus';
import { createEnemy } from '../entities/Enemy';
import { CLASS_IDS, CLASS_MAP, type RpgClassId } from '../data/classes';
import {
  CLASS_SKILL_EXECUTORS,
  executeClassActiveSkill,
  updateClassSkillRuntime,
} from '../systems/skills/classActiveSkills';
import { CLASS_SKILL_EXECUTORS as REGISTRY_EXECUTORS } from '../systems/skills/classes/classSkillRegistry';
import {
  allocateSkillNode,
  applyClassStartingLoadout,
  computeClassSkillModifiers,
  selectRpgClass,
} from './rpg/rpgClasses';
import { createEmptyRpgProfile, grantRpgXp } from './rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import type { GameEvents, ProjectileEntity } from './types';
import { World } from './World';

const DT = 1 / 60;

function makeSkillWorld(
  seed: string,
  classId: RpgClassId,
  unlockNodes: readonly string[] = [],
): { world: World; abilityEvents: Array<{ x: number; y: number; converted: number }> } {
  resetRpgProfileCacheForTest();
  const bus = new EventBus<GameEvents>(8);
  const abilityEvents: Array<{ x: number; y: number; converted: number }> = [];
  bus.on('abilityUsed', (ev) => abilityEvents.push(ev));

  const world = new World(bus, seed);
  let profile = selectRpgClass(createEmptyRpgProfile(), classId);
  if (unlockNodes.length > 0) {
    profile = grantRpgXp(profile, 12000).profile;
    for (const nodeId of unlockNodes) {
      const res = allocateSkillNode(profile, nodeId);
      assert.equal(res.ok, true, `Failed to allocate ${nodeId}: ${res.reason}`);
      profile = res.profile;
    }
  }
  world.resetRun(seed, false, 1);
  world.rpgProfile = profile;
  applyClassStartingLoadout(world.player, profile);
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.enemies = [];
  world.player.x = 640;
  world.player.y = 520;
  world.player.prevX = 640;
  world.player.prevY = 520;
  world.player.aimAngle = 0;
  world.player.mana = world.player.maxMana;
  world.player.classSkillMods = computeClassSkillModifiers(profile);
  return { world, abilityEvents };
}

function activePlayerProjectiles(world: World): ProjectileEntity[] {
  const out: ProjectileEntity[] = [];
  world.projectiles.forEachActive((p) => {
    if (p.owner === 'player') out.push(p);
  });
  return out;
}

test('CLASS_SKILL_EXECUTORS exhaustively and immutably covers 100% of RpgClassId', () => {
  assert.strictEqual(CLASS_SKILL_EXECUTORS, REGISTRY_EXECUTORS);
  assert.equal(Object.isFrozen(CLASS_SKILL_EXECUTORS), true, 'Registry must be frozen');

  const keys = Object.keys(CLASS_SKILL_EXECUTORS).sort();
  const expected = [...CLASS_IDS].sort();
  assert.deepEqual(keys, expected, 'Registry keys must exactly match CLASS_IDS');

  for (const classId of CLASS_IDS) {
    assert.equal(
      typeof CLASS_SKILL_EXECUTORS[classId],
      'function',
      `Missing executor function for ${classId}`,
    );
  }
});

test('Deterministic [Q] execution for all 5 classes: cooldown, MP consumption, zones/buffs, events, and guards', () => {
  const runSnapshot = (classId: RpgClassId) => {
    const { world, abilityEvents } = makeSkillWorld(`REG_DET_${classId}`, classId);
    const enemy = createEnemy(world.allocId(), 'feinter', { x: 740, y: 520 }, 1, world.rng);
    enemy.hp = 260;
    enemy.maxHp = 260;
    world.enemies = [enemy];

    const startMana = world.player.mana;
    const ok = executeClassActiveSkill(world, 740, 520);
    assert.equal(ok, true, `${classId} [Q] should succeed`);
    assert.equal(
      executeClassActiveSkill(world, 740, 520),
      false,
      `${classId} [Q] must reject while on cooldown`,
    );

    const manaSpent = startMana - world.player.mana;
    assert.equal(
      manaSpent,
      CLASS_MAP[classId].activeSkill.manaCost,
      `${classId} must spend base MP cost`,
    );
    assert.ok((world.player.classSkillCooldownTimer ?? 0) > 0, `${classId} must start cooldown`);
    assert.equal(abilityEvents.length, 1, `${classId} must emit abilityUsed once`);

    const zonesAfterCast = world.classSkillZones.map((z) => ({
      kind: z.kind,
      x: Math.round(z.x),
      y: Math.round(z.y),
      radius: z.radius,
      damage: z.damage,
    }));
    const playerStateAfterCast = {
      x: Math.round(world.player.x),
      y: Math.round(world.player.y),
      cd: world.player.classSkillCooldownTimer ?? 0,
      aegis: world.player.aegisReflectTimer ?? 0,
      shields: world.player.classShieldCharges ?? 0,
      predator: world.player.predatorBuffTimer ?? 0,
    };

    for (let i = 0; i < 40; i++) {
      updateClassSkillRuntime(world, DT);
    }

    return {
      manaSpent,
      abilityEvents,
      zonesAfterCast,
      playerStateAfterCast,
      enemyHp: enemy.hp,
      enemyStatuses: {
        stun: +(enemy.stunTimer ?? 0).toFixed(2),
        fracture: +(enemy.fractureTimer ?? 0).toFixed(2),
        bleed: +(enemy.bleedTimer ?? 0).toFixed(2),
        mark: +(enemy.markTimer ?? 0).toFixed(2),
        poison: +enemy.poisonTimer.toFixed(2),
        freeze: +enemy.freezeTimer.toFixed(2),
      },
    };
  };

  for (const classId of CLASS_IDS) {
    const first = runSnapshot(classId);
    const second = runSnapshot(classId);
    assert.deepEqual(first, second, `${classId} [Q] execution must be strictly deterministic`);
  }

  // Class-specific base mechanical invariants
  const van = runSnapshot('iron_vanguard');
  assert.ok(van.playerStateAfterCast.aegis > 0 && van.playerStateAfterCast.shields === 1);
  assert.equal(van.abilityEvents[0].converted, 1);

  const aco = runSnapshot('sigil_acolyte');
  assert.equal(aco.zonesAfterCast.length, 1);
  assert.equal(aco.zonesAfterCast[0].kind, 'convergence_seal');

  const stk = runSnapshot('abyss_stalker');
  assert.ok(stk.playerStateAfterCast.x > 640, 'Abyss Stalker [Q] must blink forward');
  assert.ok(stk.playerStateAfterCast.predator > 0);
  assert.equal(stk.zonesAfterCast[0]?.kind, 'blade_echo');

  const alc = runSnapshot('plague_alchemist');
  assert.equal(alc.zonesAfterCast.length, 1);
  assert.equal(alc.zonesAfterCast[0].kind, 'alchemist_cloud');
  assert.ok(alc.enemyStatuses.poison > 0);

  const chr = runSnapshot('chrono_warden');
  assert.equal(chr.zonesAfterCast.length, 1);
  assert.equal(chr.zonesAfterCast[0].kind, 'stasis_dome');
  assert.ok(chr.enemyStatuses.freeze > 0 && chr.enemyStatuses.mark > 0);

  // Guard checks: insufficient mana & dead player
  const { world: lowMp } = makeSkillWorld('GUARD_MP', 'sigil_acolyte');
  lowMp.player.mana = 0;
  assert.equal(executeClassActiveSkill(lowMp, 740, 520), false);

  const { world: dead } = makeSkillWorld('GUARD_DEAD', 'iron_vanguard');
  dead.player.hp = 0;
  assert.equal(executeClassActiveSkill(dead, 740, 520), false);
});

test('Talent & active_mod flags remain active after per-class extraction across all 5 classes', () => {
  // 1. Iron Vanguard: Molten Ring + Siege Turret + Siege Salvo
  const { world: van } = makeSkillWorld('FLAG_VAN', 'iron_vanguard', [
    'vbr_armor_fracture',
    'vbr_molten_slam',
    'vs_ordnance_prep',
    'vs_turret_overdrive',
    'vs_siege_beacon',
    'vs_salvo_keystone',
  ]);
  const vanEnemy = createEnemy(van.allocId(), 'censor', { x: 720, y: 520 }, 1, van.rng);
  vanEnemy.shield = 40;
  van.enemies = [vanEnemy];
  assert.equal(executeClassActiveSkill(van, 720, 520), true);
  assert.equal(vanEnemy.shield, 0, 'q_vanguard_molten_ring must strip enemy shield');
  assert.ok((vanEnemy.burnTimer ?? 0) >= 4.0, 'q_vanguard_molten_ring must apply burn');
  assert.equal(van.statusZones.filter((z) => z.kind === 'fire').length, 1, 'q_vanguard_molten_ring must spawn fire zone');
  assert.equal(van.turrets.length, 1, 'q_vanguard_siege_turret must deploy turret');
  assert.ok(
    activePlayerProjectiles(van).some((p) => p.kind === 'rocket'),
    'keystone_siege_salvo must fire rocket from deployed turret',
  );

  // 2. Sigil Acolyte: Twin Pyre + Mana Overflow
  const { world: aco } = makeSkillWorld('FLAG_ACO', 'sigil_acolyte', [
    'ap_ember_spread',
    'ap_twin_pyre',
    'av_mana_overflow',
  ]);
  assert.equal(executeClassActiveSkill(aco, 760, 520), true);
  assert.equal(aco.classSkillZones.length, 2, 'q_acolyte_double_pyre must spawn 2 sigil zones');
  assert.equal(aco.classSkillZones[0].kind, 'convergence_seal');
  assert.equal(aco.classSkillZones[1].kind, 'pyre_seal');
  assert.equal(
    aco.classSkillZones[0].radius,
    Math.round(135 * 1.22),
    'acolyte_mana_overflow must scale sigil radius by 1.22x above 65% MP',
  );

  // 3. Abyss Stalker: Reset Blade + Pierce Lance
  const { world: stk } = makeSkillWorld('FLAG_STK', 'abyss_stalker', [
    'ss_phantom_step',
    'ss_reset_blade',
    'se_marked_pierce',
    'se_sniper_blink',
  ]);
  const stkEnemy = createEnemy(stk.allocId(), 'feinter', { x: 740, y: 520 }, 1, stk.rng);
  stkEnemy.hp = 400;
  stkEnemy.maxHp = 400;
  stkEnemy.markTimer = 3.0;
  stk.enemies = [stkEnemy];
  stk.player.dashCooldownTimer = 1.5;
  assert.equal(executeClassActiveSkill(stk, 740, 520), true);
  assert.equal(stk.player.dashCooldownTimer, 0, 'q_stalker_reset_blade must reset dash cooldown');
  assert.ok(
    (stk.player.classSkillCooldownTimer ?? 99) < 4.0,
    'q_stalker_reset_blade must reduce [Q] cooldown to 55%',
  );
  assert.ok(
    activePlayerProjectiles(stk).some((p) => p.kind === 'bolt' && p.pierceLeft === 5),
    'q_stalker_pierce_lance must fire piercing bolt projectile',
  );

  // 4. Plague Alchemist: Triple Flask + Cleanse + Panacea
  const { world: alc } = makeSkillWorld('FLAG_ALC', 'plague_alchemist', [
    'alb_virulent_spread',
    'alb_plague_cauldron',
    'ala_triage_mist',
    'ala_purifying_tonic',
    'ala_panacea_flask',
  ]);
  alc.player.freezeTimer = 2.0;
  alc.player.poisonTimer = 2.0;
  alc.player.classShieldCharges = 0;
  assert.equal(executeClassActiveSkill(alc, 650, 520), true);
  assert.equal(
    alc.classSkillZones.filter((z) => z.kind === 'alchemist_cloud').length,
    3,
    'q_alchemist_triple_flask must spawn 3 alchemist clouds',
  );
  assert.equal(alc.player.freezeTimer, 0, 'alchemist_cleanse_pulse must cleanse freeze');
  assert.equal(alc.player.poisonTimer, 0, 'alchemist_cleanse_pulse must cleanse poison');
  assert.ok((alc.player.classShieldCharges ?? 0) >= 1, 'q_alchemist_panacea must grant shield charge');

  // 5. Chrono Warden: Orbital Blades + Bullet Convert + Chakram Fan + Rift Pulses
  const { world: chr, abilityEvents: chrEvents } = makeSkillWorld('FLAG_CHR', 'chrono_warden', [
    'co_ricochet_geometry',
    'co_orbital_blades',
    'co_rift_boomerang',
    'cs_time_dilation',
    'cs_bullet_freeze',
    'cr_rift_anchors',
    'cr_twin_rift',
  ]);
  const chrEnemy = createEnemy(chr.allocId(), 'censor', { x: 760, y: 520 }, 1, chr.rng);
  chrEnemy.hp = 500;
  chrEnemy.maxHp = 500;
  chr.enemies = [chrEnemy];
  chr.spawnProjectile({
    owner: 'enemy',
    kind: 'enemy',
    x: 750,
    y: 520,
    vx: -100,
    vy: 0,
    radius: 6,
    damage: 1,
    maxLife: 2,
    pierceLeft: 0,
    color: '#ef4444',
  });
  assert.equal(executeClassActiveSkill(chr, 760, 520), true);
  assert.equal(chr.player.classOrbitalTimer, 5.0, 'chrono_orbital_blades must activate 5s orbitals');
  assert.equal(chrEvents[0]?.converted, 1, 'q_chrono_bullet_convert must convert enemy projectiles');
  const chrProj = activePlayerProjectiles(chr);
  assert.equal(
    chrProj.filter((p) => p.kind === 'chakram').length,
    4,
    'q_chrono_chakram_fan must fire 4 chakrams',
  );
  assert.equal(
    chrProj.filter((p) => p.kind === 'stinger').length,
    4,
    'q_chrono_bullet_convert (1) + q_chrono_rift_pulses (3) must emit 4 stingers',
  );
});
