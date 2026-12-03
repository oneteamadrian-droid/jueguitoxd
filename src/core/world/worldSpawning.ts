import { ARENA_CONFIG, getCoopScaling } from '../config';
import type { EnemyArchetype } from '../types';
import type { World } from '../World';
import { getStageExtraEnemyCount } from '../../data/balance';
import { BOSS_TAUNT_DURATION_SEC, getBossForBiomeIndex } from '../../data/bosses';
import { ROOM_MUTATOR_MAP, rollEliteAffix } from '../../data/encounters';
import { createEnemy } from '../../entities/Enemy';
import { SeededRng } from '../../engine/SeededRng';
import { resetEncounterRuntime } from '../../systems/encounterHooks';

export function spawnRoomHazards(world: World): void {
  world.hazards = world.room.hazardSpawns.map((h) => ({
    id: world.allocId(),
    kind: h.kind,
    x: h.x,
    y: h.y,
    radius: h.kind === 'crate' ? 20 : 19,
    hp: h.kind === 'crate' ? 22 : 18,
    maxHp: h.kind === 'crate' ? 22 : 18,
    hitFlashTimer: 0,
    detonated: false,
  }));
}

export function spawnRoomTraps(world: World): void {
  world.biomeTraps = world.room.biomeTrapSpawns.map((t, idx) => ({
    id: world.allocId(),
    kind: t.kind,
    x: t.x,
    y: t.y,
    radius: t.radius,
    cycleTimer: (idx * 1.4) % 3.6,
    active: t.kind === 'ice_patch' || t.kind === 'acid_pool',
  }));
}

export function spawnRoomEnemies(world: World, roomNumber: number, ambientTitleMode: boolean): void {
  world.enemies = [];
  world.activeAttackTokens = 0;
  world.roomElapsedTime = 0;
  world.roomClearAnnounced = false;
  resetEncounterRuntime(world, ambientTitleMode ? 'none' : world.room.mutator);

  const spawnRng = new SeededRng(`${world.seed}:spawns:${roomNumber}`);

  if (ambientTitleMode) {
    const count = Math.min(4, world.room.enemySpawns.length);
    for (let i = 0; i < count; i++) {
      const arch: EnemyArchetype = i % 2 === 0 ? 'feinter' : 'zigzag';
      world.enemies.push(createEnemy(world.allocId(), arch, world.room.enemySpawns[i], 1, spawnRng));
    }
    return;
  }

  if (world.room.isBossRoom) {
    const bossCfg = getBossForBiomeIndex(world.room.biomeIndex);
    const bossPos = world.room.enemySpawns[0] ?? { x: world.room.width * 0.5, y: 240 };
    world.enemies.push(
      createEnemy(world.allocId(), 'boss', bossPos, roomNumber, spawnRng, {
        bossArchetype: bossCfg.id,
        bossName: bossCfg.name,
        hasShield: true,
        playerCount: world.playerCount,
      }),
    );
    world.encounter.bossTaunt = bossCfg.phaseTaunts.intro;
    world.encounter.bossTauntTimer = BOSS_TAUNT_DURATION_SEC;

    if (world.room.floorNumber >= 6) {
      const escort1 = world.room.enemySpawns[1] ?? { x: 340, y: 200 };
      const escort2 = world.room.enemySpawns[2] ?? { x: world.room.width - 340, y: 200 };
      world.enemies.push(createEnemy(world.allocId(), 'zigzag', escort1, roomNumber, spawnRng, { hasShield: true, playerCount: world.playerCount }));
      world.enemies.push(createEnemy(world.allocId(), 'sniper', escort2, roomNumber, spawnRng, { hasShield: true, playerCount: world.playerCount }));
    }
    return;
  }

  const coop = getCoopScaling(world.playerCount);
  const mutator = world.room.mutator;
  const stageBonus = getStageExtraEnemyCount(world.room.floorNumber);
  const baseCount = Math.min(world.room.enemySpawns.length, 5 + Math.floor((roomNumber - 1) * 0.85) + stageBonus);
  let desiredCount = Math.min(22, baseCount + coop.enemyCountBonus);
  if (mutator === 'ambush_waves') {
    desiredCount = Math.max(3, Math.round(desiredCount * 0.65));
  } else if (mutator === 'elite_hunt') {
    desiredCount = Math.max(4, desiredCount);
  }

  const pool: EnemyArchetype[] =
    roomNumber === 1
      ? ['feinter', 'zigzag', 'swarmer', 'sniper']
      : roomNumber === 2
        ? ['feinter', 'zigzag', 'sniper', 'swarmer', 'blinker', 'lancer']
        : ['feinter', 'zigzag', 'sniper', 'blinker', 'mortar', 'bulwark', 'swarmer', 'lancer', 'censor'];

  const shieldChance = roomNumber <= 1 ? 0 : Math.min(0.68, 0.2 + (roomNumber - 2) * 0.065);
  const eliteSlots = mutator === 'elite_hunt' ? 2 : world.room.isEliteRoom ? 1 : 0;

  for (let i = 0; i < desiredCount; i++) {
    const isElite = i < eliteSlots;
    const archetype: EnemyArchetype = isElite
      ? spawnRng.pick(['feinter', 'zigzag', 'sniper', 'blinker', 'bulwark', 'mortar', 'lancer', 'censor'])
      : i === 0
        ? 'feinter'
        : i === 1 && roomNumber === 1
          ? 'zigzag'
          : spawnRng.pick(pool);

    const eliteAffix = isElite ? rollEliteAffix(spawnRng, roomNumber) : undefined;
    const hasShield = isElite ? spawnRng.chance(0.75) : shieldChance > 0 && spawnRng.chance(shieldChance);
    const spawnPts = world.room.enemySpawns;
    const basePos = spawnPts[i % spawnPts.length];
    const edge = ARENA_CONFIG.wallThickness + 36;
    const pos =
      i < spawnPts.length
        ? basePos
        : {
            x: Math.max(edge, Math.min(world.room.width - edge, basePos.x + spawnRng.range(-52, 52))),
            y: Math.max(edge, Math.min(world.room.height - edge, basePos.y + spawnRng.range(-52, 52))),
          };
    world.enemies.push(
      createEnemy(world.allocId(), archetype, pos, roomNumber, spawnRng, {
        isElite,
        eliteAffix,
        hasShield,
        playerCount: world.playerCount,
      }),
    );
  }

  if (mutator !== 'none') {
    const meta = ROOM_MUTATOR_MAP[mutator];
    world.spawnFloatingText(
      world.room.width * 0.5,
      world.room.height * 0.5 - 70,
      `${meta.icon} ${meta.name.toUpperCase()}`,
      meta.accentColor,
      1.18,
    );
  }
}
