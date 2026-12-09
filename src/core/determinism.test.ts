import test from 'node:test';
import assert from 'node:assert/strict';
import type { EnemyArchetype, GameEvents, WeaponId } from './types';
import { World } from './World';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import { createEnemy } from '../entities/Enemy';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { jitterPitch, jitterVolume } from '../engine/audio/audioUtils';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import { updateMovementSystem } from '../systems/MovementSystem';
import { updatePetSystem } from '../systems/PetSystem';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { beginRelicTick, grantRelic, updateRelicSystem } from '../systems/RelicSystem';
import { updateWeaponSystem } from '../systems/WeaponSystem';
import { BOSS_CATALOG } from '../data/bosses';
import { BOSS_PATTERN_REGISTRY, executeBossPatternRelease, startBossPatternWindup, updateBossPatternActive } from '../systems/enemyAI/bossPatterns';
import { updateClassSkillRuntime } from '../systems/skills/classActiveSkills';

const DT = 1 / 60;

interface DeterminismSnapshot {
  rngState: number;
  score: number;
  shotsFired: number;
  shotsHit: number;
  reflexCrits: number;
  kills: number;
  roomElapsedTime: number;
  player: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    hp: number;
    mana: number;
    dashCooldownTimer: number;
    classSkillCooldownTimer: number;
    weaponCooldowns: Partial<Record<WeaponId, number>>;
    relicOrbAngle: number;
    relicProcCooldowns: Record<string, number>;
  };
  enemies: Array<{
    id: number;
    archetype: EnemyArchetype;
    x: number;
    y: number;
    vx: number;
    vy: number;
    hp: number;
    shield: number;
    dying: boolean;
    attackState: string;
    attackTimer: number;
    attackCooldown: number;
    feintTimestampMs: number;
  }>;
  projectiles: Array<{
    id: number;
    owner: 'player' | 'enemy';
    kind: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
  }>;
}

function runHeadlessCombat(
  seed: string,
  ticks: number,
  extraVisualUpdatesPerTick = 0,
): DeterminismSnapshot {
  resetRpgProfileCacheForTest();
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, seed);
  world.resetRun(seed, false, 3);
  world.player.classId = 'chrono_warden';
  world.player.mana = world.player.maxMana;
  grantRelic(world, world.player, 'kinetic_ricochet');
  grantRelic(world, world.player, 'orbital_aegis');
  grantRelic(world, world.player, 'brittle_frost');
  grantRelic(world, world.player, 'voltaic_coil');

  // Ensure varied AI archetypes (ranged, skirmisher, specialist) are present in the encounter
  const archetypes: EnemyArchetype[] = [
    'feinter',
    'zigzag',
    'blinker',
    'mortar',
    'sniper',
    'bulwark',
    'censor',
    'lancer',
    'swarmer',
  ];
  world.enemies = archetypes.map((arch, idx) =>
    createEnemy(
      world.allocId(),
      arch,
      {
        x: 240 + (idx % 3) * 320,
        y: 160 + Math.floor(idx / 3) * 180,
      },
      3,
      world.rng,
      { isElite: idx % 4 === 0, hasShield: idx % 2 === 0 },
    ),
  );

  let kills = 0;
  bus.on('enemyKilled', () => {
    kills += 1;
  });

  const input = new InputManager();
  for (let t = 0; t < ticks; t++) {
    const angle = t * 0.045;
    input.setVirtualMove(Math.cos(angle), Math.sin(angle * 1.25));
    input.setVirtualAim(Math.cos(angle * 1.7), Math.sin(angle * 1.7), t % 4 !== 0);
    input.setVirtualTrack(t % 90 < 20);
    if (t % 75 === 10) input.triggerVirtualDash();
    if (t % 110 === 25) input.triggerVirtualMelee();
    if (t % 140 === 5) input.triggerVirtualClassSkill();

    beginRelicTick(world);
    input.tickBuffers(DT);
    updateMovementSystem(world, input, DT);
    updateWeaponSystem(world, input, DT);
    updatePetSystem(world, DT);
    updateEnemyAISystem(world, input.pointer, DT, false);
    updateRelicSystem(world, DT);
    updateClassSkillRuntime(world, DT);
    updateCollisionSystem(world, DT);
    world.updateRevive(DT);
    updateProgressionSystem(world, DT);

    for (let v = 0; v < extraVisualUpdatesPerTick; v++) {
      world.updateVisualPools(DT);
      jitterVolume(0.5);
      jitterPitch();
    }
  }

  const projectiles: DeterminismSnapshot['projectiles'] = [];
  world.projectiles.forEachActive((p) => {
    projectiles.push({
      id: p.id,
      owner: p.owner,
      kind: p.kind,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      life: p.life,
    });
  });

  return {
    rngState: world.rng.getState(),
    score: world.score,
    shotsFired: world.shotsFired,
    shotsHit: world.shotsHit,
    reflexCrits: world.reflexCrits,
    kills,
    roomElapsedTime: world.roomElapsedTime,
    player: {
      x: world.player.x,
      y: world.player.y,
      vx: world.player.vx,
      vy: world.player.vy,
      hp: world.player.hp,
      mana: world.player.mana,
      dashCooldownTimer: world.player.dashCooldownTimer,
      classSkillCooldownTimer: world.player.classSkillCooldownTimer ?? 0,
      weaponCooldowns: { ...world.player.weaponCooldowns },
      relicOrbAngle: world.player.relicOrbAngle,
      relicProcCooldowns: { ...world.player.relicProcCooldowns },
    },
    enemies: world.enemies.map((e) => ({
      id: e.id,
      archetype: e.archetype,
      x: e.x,
      y: e.y,
      vx: e.vx,
      vy: e.vy,
      hp: e.hp,
      shield: e.shield,
      dying: e.dying,
      attackState: e.attackState,
      attackTimer: e.attackTimer,
      attackCooldown: e.attackCooldown,
      feintTimestampMs: e.feintTimestampMs,
    })),
    projectiles,
  };
}

test('headless combat with varied AI, projectiles, relics, and [Q] skill is bit-for-bit deterministic and diverges on different seed', () => {
  const runA = runHeadlessCombat('DET-COMBAT-1', 420);
  const runB = runHeadlessCombat('DET-COMBAT-1', 420);
  const runDiff = runHeadlessCombat('DET-COMBAT-2', 420);

  assert.ok(runA.shotsFired > 10, 'expected shots to be fired during headless combat');
  assert.ok(runA.player.classSkillCooldownTimer > 0 || runA.kills > 0, 'expected active combat progression');
  assert.deepEqual(runA, runB, 'identical seed + inputs must produce bit-for-bit identical combat state and RNG');
  assert.notEqual(runA.rngState, runDiff.rngState, 'different seed must diverge RNG state');
  assert.notDeepEqual(runA.enemies, runDiff.enemies, 'different seed must diverge enemy combat state');
});

test('cosmetic visual updates and audio jitter never alter simulation SeededRng or combat state', () => {
  const baseRun = runHeadlessCombat('COSMETIC-ISO-1', 240, 0);
  const extraFxRun = runHeadlessCombat('COSMETIC-ISO-1', 240, 4);

  assert.deepEqual(baseRun, extraFxRun, 'extra visualUpdate ticks and audio jitter must never mutate simulation state');
});

test('BOSS_PATTERN_REGISTRY is frozen, covers all 11 bosses, and dispatches every phase pattern cleanly', () => {
  assert.equal(Object.isFrozen(BOSS_PATTERN_REGISTRY), true);
  assert.equal(Object.keys(BOSS_PATTERN_REGISTRY).length, BOSS_CATALOG.length);
  const world = new World(new EventBus<GameEvents>(4), 'BOSS-REG-LOOKUP');
  world.resetRun('BOSS-REG-LOOKUP', false, 15, false);
  for (const cfg of BOSS_CATALOG) {
    assert.ok(BOSS_PATTERN_REGISTRY[cfg.id], `Missing boss pattern module for ${cfg.id}`);
    const boss = createEnemy(world.allocId(), 'boss', { x: 640, y: 380 }, 15, world.rngs.ai, {
      bossArchetype: cfg.id,
      bossName: cfg.name,
    });
    for (const phase of [1, 2, 3] as const) {
      boss.bossPhase = phase;
      for (let i = 0; i < cfg.phasePatterns[phase].length; i++) {
        boss.bossPatternIndex = i;
        startBossPatternWindup(world, boss, world.player, cfg, 0.25);
        assert.ok(boss.bossTelegraphKind && boss.telegraphDuration > 0, `${cfg.id} P${phase}[${i}] windup`);
        executeBossPatternRelease(world, boss, world.player, cfg, 1);
        if (boss.attackState === 'active') updateBossPatternActive(world, boss, world.player, cfg, DT);
        assert.ok(Number.isFinite(boss.x) && Number.isFinite(boss.y) && Number.isFinite(boss.attackTimer));
      }
    }
  }
});
