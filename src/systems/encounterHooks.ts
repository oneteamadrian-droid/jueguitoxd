import { getCoopScaling } from '../core/config';
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { EnemyArchetype, EnemyEntity, RoomMutatorId } from '../core/types';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import { ENCOUNTER_CONSTANTS, ROOM_MUTATOR_MAP, rollEliteAffix } from '../data/encounters';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import { onEnemyKilledRpgAndAffix, updateExtendedEliteAffixTick } from '../core/rpg/rpgEncounterDirector';
import { ensureSafeSpawnClearance } from './encounterDirector';
import { assignActiveEliteAffix, rollActiveEliteAffix, rollStage3PairedClassicAffix } from './enemyAI/eliteActiveAffixes';
import { evaluateBossPhaseTransition } from './enemyAI/enemyBossAI';

export function resetEncounterRuntime(world: World, mutator: RoomMutatorId): void {
  world.bossBeams = [];
  world.encounter = {
    bossTaunt: '',
    bossTauntTimer: 0,
    bossPhaseFlashTimer: 0,
    mutatorBannerTimer: mutator !== 'none' ? ENCOUNTER_CONSTANTS.mutatorBannerDurationSec : 0,
    ambushWave: 1,
    ambushTotalWaves: mutator === 'ambush_waves' ? 2 : 1,
    ambushDelayTimer: 0,
    ambushRewardGranted: false,
    initialEnemyCount: 0,
    midRoomReinforcementsSpawned: false,
    heavyAttackGlobalCd: 0,
    currentWave: 1,
    totalWaves: 1,
    wavesSpawned: 1,
    waveLivingBaseline: 0,
    pendingWaveTelegraphs: [],
    pendingWaveIndex: 0,
  };
}

export function getRoomEnemySpeedMultiplier(world: World): number {
  return world.room.mutator === 'cursed_bounty' ? ENCOUNTER_CONSTANTS.cursedBountySpeedMult : 1.0;
}

export function getRoomEnemyCadenceMultiplier(world: World): number {
  return world.room.mutator === 'cursed_bounty' ? ENCOUNTER_CONSTANTS.cursedBountyCadenceMult : 1.0;
}

export function getRoomGoldDropMultiplier(world: World): number {
  if (world.room.mutator === 'none') return 1.0;
  if (world.room.mutator === 'cursed_bounty') return ENCOUNTER_CONSTANTS.cursedBountyGoldMult;
  return ENCOUNTER_CONSTANTS.mutatorPayoutBonusMult;
}

export function getRoomXpMultiplier(world: World): number {
  return world.room.mutator !== 'none' ? ENCOUNTER_CONSTANTS.mutatorPayoutBonusMult : 1.0;
}

export function onBlockedByBossTransition(world: World, enemy: EnemyEntity): void {
  if (enemy.shieldFlashTimer <= 0) {
    enemy.shieldFlashTimer = 0.14;
    world.spawnParticles(enemy.x, enemy.y, '#e2e8f0', 4, 150, [2, 3.6]);
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 14, 'INVULNERABLE', '#cbd5e1', 0.9);
  }
}

export function triggerBerserkerIfReady(world: World, enemy: EnemyEntity): void {
  if (enemy.eliteAffix !== 'berserker' || enemy.eliteTriggered || enemy.dying || enemy.hp <= 0) return;
  if (enemy.hp <= enemy.maxHp * 0.5) {
    enemy.eliteTriggered = true;
    enemy.baseSpeed = Math.round(enemy.baseSpeed * ENCOUNTER_CONSTANTS.berserkerSpeedMult);
    enemy.speed = Math.round(enemy.speed * ENCOUNTER_CONSTANTS.berserkerSpeedMult);
    enemy.attackCooldown *= 0.65;
    world.spawnShockwave(enemy.x, enemy.y, enemy.radius + 46, '#ef4444', 0.3);
    world.spawnParticles(enemy.x, enemy.y, '#ef4444', 16, 220, [2.2, 4.6]);
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, '▲ FURIA', '#ef4444', 1.12);
  }
}

export function updateEliteAffixTick(world: World, enemy: EnemyEntity, dt: number): void {
  if (enemy.dying) return;
  updateExtendedEliteAffixTick(world, enemy, dt);
  if (!enemy.eliteAffix) return;

  if (enemy.eliteAffix === 'berserker') {
    triggerBerserkerIfReady(world, enemy);
    return;
  }

  if (enemy.eliteAffix === 'bastion') {
    enemy.eliteRegenTimer += dt;
    if (enemy.maxShield > 0 && enemy.shield < enemy.maxShield && enemy.eliteRegenTimer >= ENCOUNTER_CONSTANTS.bastionRegenDelaySec) {
      const wasZero = enemy.shield <= 0;
      const regen = Math.max(8, enemy.maxShield * ENCOUNTER_CONSTANTS.bastionRegenRatePerSec) * dt;
      enemy.shield = Math.min(enemy.maxShield, enemy.shield + regen);
      if (wasZero || !enemy.eliteTriggered) {
        enemy.eliteTriggered = true;
        enemy.shieldFlashTimer = 0.2;
        world.spawnParticles(enemy.x, enemy.y, '#60a5fa', 10, 150, [2, 3.8]);
        world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 16, '◈ BASTIÓN', '#60a5fa', 0.96);
      }
    }
  }
}

export function onEnemyDamagedEncounter(world: World, enemy: EnemyEntity): void {
  enemy.eliteRegenTimer = 0;
  if (enemy.eliteAffix === 'bastion') {
    enemy.eliteTriggered = false;
  }
  if (enemy.eliteAffix === 'berserker') {
    triggerBerserkerIfReady(world, enemy);
  }
  if (enemy.isBoss && enemy.hp > 0) {
    evaluateBossPhaseTransition(world, enemy);
  }
}

export function onEnemyKilledEncounter(world: World, enemy: EnemyEntity): void {
  onEnemyKilledRpgAndAffix(world, enemy);
  if (!enemy.eliteAffix) return;

  if (enemy.eliteAffix === 'voltaic' && !enemy.eliteTriggered) {
    enemy.eliteTriggered = true;
    const count = ENCOUNTER_CONSTANTS.voltaicSparkCount;
    const base = world.rngs.props.range(0, Math.PI * 2);
    for (let k = 0; k < count; k++) {
      const a = base + (k * Math.PI * 2) / count;
      world.spawnProjectile({
        owner: 'enemy',
        kind: 'enemy',
        x: enemy.x + Math.cos(a) * (enemy.radius + 4),
        y: enemy.y + Math.sin(a) * (enemy.radius + 4),
        vx: Math.cos(a) * ENCOUNTER_CONSTANTS.voltaicSparkSpeed,
        vy: Math.sin(a) * ENCOUNTER_CONSTANTS.voltaicSparkSpeed,
        radius: 6,
        damage: 1,
        maxLife: 2.35,
        pierceLeft: 0,
        color: '#38bdf8',
      });
    }
    world.spawnShockwave(enemy.x, enemy.y, 92, '#38bdf8', 0.34);
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 14, '⚡ VOLTAICO', '#38bdf8', 1.05);
    return;
  }

  if (enemy.eliteAffix === 'splitter' && !enemy.eliteTriggered) {
    enemy.eliteTriggered = true;
    const offsets = [
      { dx: -26, dy: 0 },
      { dx: 26, dy: 0 },
    ];
    let spawned = 0;
    const diff = resolveWorldDifficultyContext(world);
    for (const off of offsets) {
      if (world.livingEnemyCount() >= ENCOUNTER_CONSTANTS.maxRoomEnemiesCap) break;
      const pt = findSafeArenaPosition(world.room, enemy.x + off.dx, enemy.y + off.dy, 14, { x: enemy.x, y: enemy.y });
      const mini = createEnemy(world.allocId(), 'swarmer', pt, diff.stageIndex, world.rngs.props, {
        playerCount: world.playerCount,
        actOrder: diff.actOrder,
        stageIndex: diff.stageIndex,
        roomStepFromEntry: diff.roomStepFromEntry,
      });
      mini.radius = 11;
      mini.baseRadius = 11;
      mini.maxHp = Math.max(14, Math.round(enemy.maxHp * 0.22));
      mini.hp = mini.maxHp;
      mini.shield = 0;
      mini.maxShield = 0;
      world.enemies.push(mini);
      spawned += 1;
    }
    if (spawned > 0) {
      world.spawnParticles(enemy.x, enemy.y, '#a3e635', 14, 190, [2, 4]);
      world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 14, '❖ DIVISIÓN', '#a3e635', 1.04);
    }
  }
}

export function spawnAmbushSecondWave(world: World): void {
  const roomNumber = world.room.roomNumber;
  const waveRng = new SeededRng(`${world.seed}:ambush_wave2:${roomNumber}`);
  const coop = getCoopScaling(world.playerCount);
  const count = Math.min(
    ENCOUNTER_CONSTANTS.maxRoomEnemiesCap - world.livingEnemyCount(),
    Math.max(3, Math.round((3 + Math.floor(roomNumber * 0.85)) * 0.72) + coop.enemyCountBonus),
  );
  const pool: EnemyArchetype[] =
    roomNumber <= 2
      ? ['feinter', 'zigzag', 'swarmer', 'sniper', 'lancer']
      : world.room.floorNumber >= 3
        ? ['feinter', 'zigzag', 'sniper', 'blinker', 'mortar', 'bulwark', 'swarmer', 'censor', 'lancer', 'aegis_warden', 'rift_weaver', 'harrier']
        : ['feinter', 'zigzag', 'sniper', 'blinker', 'mortar', 'bulwark', 'swarmer', 'censor', 'lancer', 'aegis_warden', 'rift_weaver'];
  const spawns = world.room.enemySpawns;

  for (let i = 0; i < count; i++) {
    const base = spawns[(i + 2) % spawns.length] ?? { x: world.room.width * 0.5, y: world.room.height * 0.5 };
    const rawPos = findSafeArenaPosition(
      world.room,
      base.x + waveRng.range(-42, 42),
      base.y + waveRng.range(-42, 42),
      22,
      base,
    );
    const pos = ensureSafeSpawnClearance(world.room, rawPos, world.livingPlayers());
    const isElite = i === 0;
    const arch = waveRng.pick(pool);
    const baseClassic = isElite ? rollEliteAffix(waveRng, roomNumber) : undefined;
    const activeAffix = isElite ? rollActiveEliteAffix(waveRng, arch, baseClassic) : undefined;
    const affix =
      isElite && activeAffix
        ? rollStage3PairedClassicAffix(waveRng, world.room.floorNumber, activeAffix, baseClassic)
        : baseClassic;
    const diff = resolveWorldDifficultyContext(world);
    const spawned = createEnemy(world.allocId(), arch, pos, diff.stageIndex, waveRng, {
      isElite,
      eliteAffix: affix,
      hasShield: isElite || waveRng.chance(0.25),
      playerCount: world.playerCount,
      actOrder: diff.actOrder,
      stageIndex: diff.stageIndex,
      roomStepFromEntry: diff.roomStepFromEntry,
    });
    if (activeAffix) assignActiveEliteAffix(spawned, activeAffix);
    world.enemies.push(spawned);
    world.spawnShockwave(pos.x, pos.y, 54, '#f59e0b', 0.28);
  }
  const meta = ROOM_MUTATOR_MAP.ambush_waves;
  world.spawnFloatingText(
    world.room.width * 0.5,
    world.room.height * 0.5 - 56,
    `${meta.icon} EMBOSCADA · OLEADA 2/2`,
    meta.accentColor,
    1.22,
  );
}

export function spawnEliteHuntClearReward(world: World): void {
  const cx = world.room.width * 0.5;
  const cy = world.room.height * 0.5;
  world.pickups.push(createPickup(world.allocId(), 'vitality', cx, cy - 18, 0, -45, 1));
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    world.pickups.push(
      createPickup(
        world.allocId(),
        'shard',
        cx,
        cy,
        Math.cos(a) * 95,
        Math.sin(a) * 95,
        7 + world.room.floorNumber * 3,
      ),
    );
  }
  world.spawnShockwave(cx, cy, 120, '#f43f5e', 0.4);
  world.spawnFloatingText(cx, cy - 48, '★ CAZA COMPLETADA · CURACIÓN + ORO', '#fbbf24', 1.15);
}
