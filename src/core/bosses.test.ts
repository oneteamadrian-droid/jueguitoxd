import test from 'node:test';
import assert from 'node:assert/strict';
import { ENGINE_CONFIG } from './config';
import { generateBonusRoomLayout, generateRoomLayout } from './RoomGenerator';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from './netSnapshot';
import type { BossArchetypeId, GameEvents, RoomMutatorId } from './types';
import { World } from './World';
import { BIOME_PALETTES } from '../data/biomes';
import {
  BOSS_CATALOG,
  BOSS_MAP,
  getBossForBiomeId,
  getBossForBiomeIndex,
  PRIMARY_BIOME_BOSSES,
} from '../data/bosses';
import {
  ELITE_AFFIX_CATALOG,
  ENCOUNTER_CONSTANTS,
  ROOM_MUTATOR_MAP,
} from '../data/encounters';
import { createEnemy } from '../entities/Enemy';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import { updateProgressionSystem } from '../systems/ProgressionSystem';

const DT = 1 / 60;

function countActiveProjectiles(world: World): number {
  let n = 0;
  world.projectiles.forEachActive(() => {
    n += 1;
  });
  return n;
}

function createArenaWorld(seed: string, roomNumber = 15): { world: World; input: InputManager } {
  const bus = new EventBus<GameEvents>(4);
  const world = new World(bus, seed);
  world.resetRun(seed, false, roomNumber);
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.player.x = 640;
  world.player.y = 620;
  world.player.prevX = 640;
  world.player.prevY = 620;
  world.player.invulnTimer = 0;
  return { world, input: new InputManager() };
}

test('Boss catalog defines 5 primary biome bosses + 6 Phase 4.5 bosses (11 total) with [0.66, 0.33] thresholds and taunts', () => {
  assert.equal(PRIMARY_BIOME_BOSSES.length, 5);
  assert.equal(BOSS_CATALOG.length, 11);
  assert.equal(BIOME_PALETTES.length, 5);

  const expectedIds: BossArchetypeId[] = [
    'iron_warden',
    'sigil_oracle',
    'necrotic_hive',
    'voltaic_judge',
    'abyss_architect',
  ];
  const seenIds = new Set<string>();
  const seenBiomes = new Set<number>();

  for (let i = 0; i < PRIMARY_BIOME_BOSSES.length; i++) {
    const cfg = PRIMARY_BIOME_BOSSES[i];
    assert.equal(cfg.id, expectedIds[i]);
    assert.equal(cfg.biomeIndex, i);
    assert.equal(cfg.biomeId, BIOME_PALETTES[i].id);
    assert.equal(getBossForBiomeIndex(i).id, cfg.id);
    assert.equal(getBossForBiomeId(BIOME_PALETTES[i].id).id, cfg.id);
  }

  for (let i = 0; i < BOSS_CATALOG.length; i++) {
    const cfg = BOSS_CATALOG[i];
    assert.equal(seenIds.has(cfg.id), false, `Duplicate boss id: ${cfg.id}`);
    seenIds.add(cfg.id);
    assert.equal(BOSS_MAP[cfg.id], cfg);
    assert.equal(cfg.biomeId, BIOME_PALETTES[cfg.biomeIndex].id);
    seenBiomes.add(cfg.biomeIndex);

    assert.deepEqual([...cfg.phaseThresholds], [0.66, 0.33]);
    assert.ok(cfg.name.trim().length > 0);
    assert.ok(cfg.title.trim().length > 0);
    assert.ok(cfg.accentColor.startsWith('#'));
    assert.ok(cfg.sigilColor.startsWith('#'));
    assert.ok(cfg.baseHpMult > 0.5);
    assert.ok(cfg.baseSpeed > 80);
    assert.ok(cfg.phaseTaunts.intro.trim().length > 5);
    assert.ok(cfg.phaseTaunts.phase2.trim().length > 5);
    assert.ok(cfg.phaseTaunts.phase3.trim().length > 5);
    assert.ok(cfg.phasePatterns[1].length >= 2);
    assert.ok(cfg.phasePatterns[2].length >= 2);
    assert.ok(cfg.phasePatterns[3].length >= 2);
  }

  assert.equal(seenBiomes.size, 5);
  // Safe wrap-around fallback past stage 5 and for negative indices
  assert.equal(getBossForBiomeIndex(5).id, 'iron_warden');
  assert.equal(getBossForBiomeIndex(9).id, 'abyss_architect');
  assert.equal(getBossForBiomeIndex(-1).id, 'abyss_architect');
});

test('3-phase boss state machine handles progressive transitions, transition invulnerability, and 100%->20% massive hits cleanly', () => {
  // Part A: Progressive damage 1 -> 2 -> 3 with invulnerability window and event emissions
  const { world, input } = createArenaWorld('PHASEPROG', 15);
  const events: Array<{ phase: number; taunt?: string }> = [];
  world.bus.on('bossPhaseChanged', ({ phase, taunt }) => events.push({ phase, taunt }));

  const boss = world.getLivingBoss();
  assert.ok(boss);
  boss.bossArchetype = 'voltaic_judge';
  boss.shield = 0;
  boss.maxShield = 120;
  assert.equal(boss.bossPhase, 1);

  // Drop boss below 66% HP via sequential hits (respecting the new ~14% boss single-hit cap) -> triggers Phase 2
  for (let hit = 0; hit < 10 && boss.bossPhase === 1; hit++) {
    boss.bossRecentDamage = 0;
    world.damageEnemy(boss, Math.ceil(boss.maxHp * 0.14), 0, 0, false);
  }
  assert.equal(boss.bossPhase, 2);
  assert.ok(boss.phaseTransitionTimer > 0.9, 'Entering Phase 2 must activate ~1.1s transition timer');
  assert.equal(events.length, 1);
  assert.equal(events[0].phase, 2);
  assert.ok(events[0].taunt && events[0].taunt.length > 4);

  // Verify transition blocks incoming damage
  const hpDuringTransition = boss.hp;
  const blocked = world.damageEnemy(boss, 99, 0, 0, false);
  assert.equal(blocked.finalDamage, 0, 'Boss must be invulnerable during phaseTransitionTimer');
  assert.equal(boss.hp, hpDuringTransition);

  // HUD snapshot reports transitioning phase + taunt cleanly
  const hudDuring = world.buildHudSnapshot('playing', false, 60);
  assert.equal(hudDuring.boss?.phase, 2);
  assert.equal(hudDuring.boss?.phaseTransitioning, true);
  assert.ok(hudDuring.boss?.taunt && hudDuring.boss.taunt.length > 4);

  // Advance 1.2s so transition completes
  for (let i = 0; i < 72; i++) {
    updateEnemyAISystem(world, input.pointer, DT, false);
  }
  assert.equal(boss.phaseTransitionTimer, 0);

  // Now drop boss below 33% HP via sequential hits -> triggers Phase 3 & Voltaic Judge purges shield
  boss.shield = 0;
  for (let hit = 0; hit < 10 && boss.bossPhase === 2; hit++) {
    boss.bossRecentDamage = 0;
    world.damageEnemy(boss, Math.ceil(boss.maxHp * 0.14), 0, 0, false);
  }
  assert.equal(boss.bossPhase, 3);
  assert.ok(boss.phaseTransitionTimer > 0.9);
  assert.equal(boss.shield, 0, 'Voltaic Judge must purge shield permanently in Phase 3');
  assert.equal(boss.maxShield, 0);
  assert.equal(events.length, 2);
  assert.equal(events[1].phase, 3);

  // Part B: 14% single-hit ceiling blocks 1-shotting AND crossing both 66%/33% thresholds chains cleanly 2 -> 3
  const massive = createArenaWorld('MASSIVEHIT', 15);
  const massiveEvents: number[] = [];
  massive.world.bus.on('bossPhaseChanged', ({ phase }) => massiveEvents.push(phase));

  const mBoss = massive.world.getLivingBoss();
  assert.ok(mBoss);
  mBoss.shield = 0;
  const hugeHit = Math.round(mBoss.maxHp * 0.8);
  const res = massive.world.damageEnemy(mBoss, hugeHit, 0, 0, false);
  assert.ok(
    res.finalDamage <= Math.ceil(mBoss.maxHp * 0.15),
    'Single massive hit must be capped to ~14% boss maxHp',
  );
  assert.equal(mBoss.bossPhase, 1, 'Single capped hit cannot skip Phase 1 immediately');

  // Force low HP (20%) to verify FSM safety-net still chains Phase 2 -> Phase 3 without ever sticking
  mBoss.hp = Math.round(mBoss.maxHp * 0.2);
  massive.world.damageEnemy(mBoss, 1, 0, 0, false);
  assert.equal(mBoss.bossPhase, 2, 'Crossing both thresholds enters Phase 2 cleanly first');
  assert.deepEqual(massiveEvents, [2]);

  // Simulate 2.6 seconds: Phase 2 transition finishes -> chains cleanly into Phase 3 -> resumes fighting
  for (let i = 0; i < 156; i++) {
    massive.world.roomElapsedTime += DT;
    updateEnemyAISystem(massive.world, massive.input.pointer, DT, false);
    updateCollisionSystem(massive.world, DT);
  }
  assert.equal(mBoss.bossPhase, 3, 'Boss must advance cleanly to Phase 3 without getting stuck');
  assert.equal(mBoss.phaseTransitionTimer, 0, 'Phase 3 transition must complete cleanly');
  assert.deepEqual(massiveEvents, [2, 3], 'Both Phase 2 and Phase 3 events must fire in order');
});

test('All 5 boss archetypes simulate cleanly across Phases 1, 2, and 3 without NaN or entity/projectile overflow', () => {
  const archetypes: BossArchetypeId[] = [
    'iron_warden',
    'sigil_oracle',
    'necrotic_hive',
    'voltaic_judge',
    'abyss_architect',
  ];

  for (const arch of archetypes) {
    const { world, input } = createArenaWorld(`SIM_${arch.toUpperCase()}`, 15);
    const attacksPerPhase = [0, 0, 0, 0];
    world.bus.on('enemyAttack', ({ archetype }) => {
      const b = world.getLivingBoss();
      if (archetype === 'boss' && b) attacksPerPhase[b.bossPhase] += 1;
    });

    const boss = world.getLivingBoss();
    assert.ok(boss, `Missing boss for ${arch}`);
    boss.bossArchetype = arch;
    boss.bossName = BOSS_MAP[arch].name;
    boss.shield = 0;
    world.roomElapsedTime = 1.5;

    // Simulate 5s in Phase 1, then drop to Phase 2 for 5s, then Phase 3 for 5s
    const checkpoints = [1.0, 0.55, 0.2];
    for (const ratio of checkpoints) {
      boss.hp = Math.max(10, Math.round(boss.maxHp * ratio));
      for (let tick = 0; tick < 300; tick++) {
        // Keep player alive & moving smoothly in an orbit
        world.player.hp = world.player.maxHp;
        world.player.x = 640 + Math.cos(tick * 0.04) * 240;
        world.player.y = 420 + Math.sin(tick * 0.05) * 180;
        world.roomElapsedTime += DT;
        updateEnemyAISystem(world, input.pointer, DT, false);
        updateCollisionSystem(world, DT);
        world.updateVisualPools(DT);

        assert.ok(Number.isFinite(boss.x) && Number.isFinite(boss.y) && Number.isFinite(boss.hp), `${arch} NaN state`);
        assert.ok(countActiveProjectiles(world) <= ENGINE_CONFIG.projectilePoolCapacity);
        assert.ok(world.enemies.length <= ENCOUNTER_CONSTANTS.maxRoomEnemiesCap + 2, `${arch} enemy cap overflow`);
        assert.ok(world.bossBeams.length <= 12, `${arch} bossBeams cap overflow`);
      }
    }

    assert.equal(boss.bossPhase, 3, `${arch} must reach Phase 3`);
    for (const phase of [1, 2, 3]) {
      assert.ok(attacksPerPhase[phase] >= 1, `${arch} must attack in Phase ${phase} (got ${attacksPerPhase[phase]})`);
    }

    // Co-op snapshot round-trip preserves optional boss archetype & phase safely
    const snap = buildNetSnapshot(world, { tick: 10, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
    const mirrorWorld = new World(new EventBus<GameEvents>(4), `SIM_${arch.toUpperCase()}`);
    mirrorWorld.resetRun(`SIM_${arch.toUpperCase()}`, false, 15);
    applyNetSnapshot(mirrorWorld, JSON.parse(JSON.stringify(snap)), new ClientMirrorState(), 0);
    const mirroredBoss = mirrorWorld.getLivingBoss();
    assert.equal(mirroredBoss?.bossArchetype, arch);
    assert.equal(mirroredBoss?.bossPhase, 3);
  }
});

test('All 4 Elite Affixes (voltaic, berserker, splitter, bastion) trigger their signature mechanics', () => {
  assert.equal(ELITE_AFFIX_CATALOG.length, 4);

  // 1. Voltaic: fires 6 slow radial sparks on death
  {
    const { world } = createArenaWorld('AFFIX_VOLT', 2);
    world.enemies = [];
    const e = createEnemy(world.allocId(), 'feinter', { x: 640, y: 400 }, 3, new SeededRng('v1'), {
      isElite: true,
      eliteAffix: 'voltaic',
    });
    e.shield = 0;
    world.enemies.push(e);
    world.damageEnemy(e, e.maxHp + 50, 0, 0, false);

    let enemySparks = 0;
    world.projectiles.forEachActive((p) => {
      if (p.owner === 'enemy') {
        enemySparks += 1;
        const spd = Math.hypot(p.vx, p.vy);
        assert.ok(spd > 120 && spd < 240, `Voltaic spark should be slow & readable, got ${spd}`);
      }
    });
    assert.equal(enemySparks, 6, 'Voltaic elite must release 6 radial sparks on death');
  }

  // 2. Berserker: below 50% HP enters rage (+35% speed, eliteTriggered = true)
  {
    const { world } = createArenaWorld('AFFIX_BERS', 2);
    world.enemies = [];
    const e = createEnemy(world.allocId(), 'bulwark', { x: 640, y: 400 }, 3, new SeededRng('b1'), {
      isElite: true,
      eliteAffix: 'berserker',
    });
    e.shield = 0;
    const baseSpeedBefore = e.baseSpeed;
    world.enemies.push(e);
    world.damageEnemy(e, Math.ceil(e.maxHp * 0.55), 0, 0, false);
    assert.equal(e.eliteTriggered, true, 'Berserker must trigger rage at <= 50% HP');
    assert.ok(e.baseSpeed >= Math.round(baseSpeedBefore * 1.33), 'Berserker rage must boost speed by ~35%');
  }

  // 3. Splitter: releases 2 reduced-HP swarmers on death (respecting cap)
  {
    const { world } = createArenaWorld('AFFIX_SPLIT', 2);
    world.enemies = [];
    const e = createEnemy(world.allocId(), 'mortar', { x: 640, y: 400 }, 3, new SeededRng('s1'), {
      isElite: true,
      eliteAffix: 'splitter',
    });
    e.shield = 0;
    world.enemies.push(e);
    world.damageEnemy(e, e.maxHp + 50, 0, 0, false);

    const children = world.enemies.filter((x) => !x.dying && x.archetype === 'swarmer');
    assert.equal(children.length, 2, 'Splitter elite must spawn 2 reduced swarmers on death');
    for (const child of children) {
      assert.ok(child.maxHp < e.maxHp * 0.5, 'Splitter children must have reduced HP');
    }
  }

  // 4. Bastion: spawns with reinforced shield and regenerates after 4s without damage
  {
    const { world, input } = createArenaWorld('AFFIX_BAST', 2);
    world.enemies = [];
    const e = createEnemy(world.allocId(), 'sniper', { x: 640, y: 400 }, 3, new SeededRng('ba1'), {
      isElite: true,
      eliteAffix: 'bastion',
    });
    assert.ok(e.maxShield >= Math.round(e.maxHp * 0.65), 'Bastion must spawn with extra shield');
    e.shield = 0;
    world.enemies.push(e);

    // After 2s no regen yet
    for (let i = 0; i < 120; i++) updateEnemyAISystem(world, input.pointer, DT, false);
    assert.equal(e.shield, 0, 'Bastion must wait 4s without damage before regenerating');

    // After another 2.5s (4.5s total) shield regenerates
    for (let i = 0; i < 150; i++) updateEnemyAISystem(world, input.pointer, DT, false);
    assert.ok(e.shield > 0, 'Bastion shield must regenerate after 4s without taking damage');
  }
});

test('Room mutators never appear in Room 1/Boss/Bonus, and ambush_waves, cursed_bounty, volatile_arena, elite_hunt work cleanly', () => {
  // 1. Room 1, Boss rooms, and Bonus Sanctuaries must always have mutator === 'none'
  for (let i = 0; i < 20; i++) {
    const seed = `MUTCHECK${i}`;
    assert.equal(generateRoomLayout(seed, 1, 'south').mutator, 'none', 'Room 1 must never have a mutator');
    assert.equal(generateRoomLayout(seed, 15, 'south').mutator, 'none', 'Boss room 15 must never have a mutator');
    assert.equal(generateBonusRoomLayout(seed, 4, 2, 'south').mutator, 'none', 'Bonus Sanctuary must never have a mutator');
  }

  // Deterministic scan finds all 4 combat mutators across rooms >= 2
  const foundSeedRoom = new Map<RoomMutatorId, { seed: string; room: number }>();
  for (let r = 2; r <= 40 && foundSeedRoom.size < 5; r++) {
    for (let s = 0; s < 12 && foundSeedRoom.size < 5; s++) {
      const seed = `MUTSCAN${s}`;
      const layout = generateRoomLayout(seed, r, 'south');
      if (layout.isBossRoom) continue;
      if (!foundSeedRoom.has(layout.mutator)) {
        foundSeedRoom.set(layout.mutator, { seed, room: r });
      }
    }
  }
  for (const id of ['none', 'ambush_waves', 'cursed_bounty', 'volatile_arena', 'elite_hunt'] as const) {
    assert.ok(foundSeedRoom.has(id), `Expected to find deterministic room with mutator ${id}`);
    assert.ok(ROOM_MUTATOR_MAP[id]);
  }

  // 2. ambush_waves: spawns Wave 2 after clearing Wave 1, then unlocks exit + guarantees extra Relic Draft
  {
    const match = foundSeedRoom.get('ambush_waves')!;
    const bus = new EventBus<GameEvents>(4);
    const world = new World(bus, match.seed);
    world.resetRun(match.seed, false, match.room);
    assert.equal(world.room.mutator, 'ambush_waves');
    assert.equal(world.encounter.ambushWave, 1);
    assert.equal(world.encounter.ambushTotalWaves, 2);

    // Clear Wave 1 -> exit stays locked until Wave 2 spawns
    world.enemies = [];
    for (let i = 0; i < 55; i++) {
      updateProgressionSystem(world, DT);
    }
    assert.equal(world.encounter.ambushWave, 2, 'Ambush must advance to Wave 2');
    assert.ok(world.livingEnemyCount() >= 3, 'Ambush Wave 2 must spawn enemies');
    assert.equal(world.room.exitGate.unlocked, false, 'Exit must stay locked during Wave 2');

    // Clear Wave 2 -> exit unlocks & guaranteed extra Relic Draft queued!
    world.enemies = [];
    updateProgressionSystem(world, DT);
    assert.equal(world.room.exitGate.unlocked, true, 'Clearing Wave 2 must unlock exit gate');
    assert.equal(world.pendingRelicDraft, true, 'Clearing ambush_waves must grant extra Relic Draft');
  }

  // 3. cursed_bounty: drops +80% gold vs standard room
  {
    const baseWorld = new World(new EventBus<GameEvents>(4), 'GOLDTEST');
    baseWorld.resetRun('GOLDTEST', false, 2);
    baseWorld.room.mutator = 'none';
    const eStd = createEnemy(baseWorld.allocId(), 'feinter', { x: 500, y: 400 }, 2, new SeededRng('g1'));
    eStd.shield = 0;
    baseWorld.enemies = [eStd];
    baseWorld.pickups = [];
    baseWorld.damageEnemy(eStd, eStd.maxHp + 10, 0, 0, false);
    const stdGold = baseWorld.pickups.filter((p) => p.kind === 'shard').reduce((a, p) => a + p.value, 0);

    const cursedWorld = new World(new EventBus<GameEvents>(4), 'GOLDTEST');
    cursedWorld.resetRun('GOLDTEST', false, 2);
    cursedWorld.room.mutator = 'cursed_bounty';
    const eCursed = createEnemy(cursedWorld.allocId(), 'feinter', { x: 500, y: 400 }, 2, new SeededRng('g1'));
    eCursed.shield = 0;
    cursedWorld.enemies = [eCursed];
    cursedWorld.pickups = [];
    cursedWorld.damageEnemy(eCursed, eCursed.maxHp + 10, 0, 0, false);
    const cursedGold = cursedWorld.pickups.filter((p) => p.kind === 'shard').reduce((a, p) => a + p.value, 0);

    assert.ok(cursedGold >= Math.round(stdGold * 1.7), `cursed_bounty must award +80% gold (${cursedGold} vs ${stdGold})`);
  }

  // 4. elite_hunt: spawns >= 2 elites with affixes and drops vitality + bonus gold on room clear
  {
    const match = foundSeedRoom.get('elite_hunt')!;
    const world = new World(new EventBus<GameEvents>(4), match.seed);
    world.resetRun(match.seed, false, match.room);
    assert.equal(world.room.mutator, 'elite_hunt');
    const affixedElites = world.enemies.filter((e) => e.isElite && Boolean(e.eliteAffix));
    assert.ok(affixedElites.length >= 2, `elite_hunt must guarantee 2 affixed elites, got ${affixedElites.length}`);

    world.pickups = [];
    world.enemies = [];
    for (let w = 0; w < 4 && !world.room.exitGate.unlocked; w++) {
      updateProgressionSystem(world, 0.95);
      world.enemies = [];
    }
    updateProgressionSystem(world, DT);
    assert.equal(world.room.exitGate.unlocked, true);
    assert.ok(world.pickups.some((p) => p.kind === 'vitality'), 'elite_hunt clear must drop vitality pickup');
    assert.ok(world.pickups.filter((p) => p.kind === 'shard').length >= 3, 'elite_hunt clear must drop bonus gold');
  }

  // 5. volatile_arena: spawns extra explosive barrels
  {
    const match = foundSeedRoom.get('volatile_arena')!;
    const layout = generateRoomLayout(match.seed, match.room, 'south');
    const explosiveCount = layout.hazardSpawns.filter((h) => h.kind === 'explosive').length;
    assert.ok(explosiveCount >= 3, `volatile_arena should include extra explosive barrels, got ${explosiveCount}`);
  }
});
