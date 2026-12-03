import { ARENA_CONFIG, BIOME_PALETTES, getCoopScaling } from '../config';
import type { EnemyArchetype } from '../types';
import type { World } from '../World';
import { createEnemy } from '../../entities/Enemy';
import { SeededRng } from '../../engine/SeededRng';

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
    const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
    const bossPos = world.room.enemySpawns[0] ?? { x: world.room.width * 0.5, y: 240 };
    world.enemies.push(
      createEnemy(world.allocId(), 'boss', bossPos, roomNumber, spawnRng, {
        bossName: palette.bossName,
        hasShield: true,
        playerCount: world.playerCount,
      }),
    );
    if (world.room.floorNumber >= 6) {
      const escort1 = world.room.enemySpawns[1] ?? { x: 340, y: 200 };
      const escort2 = world.room.enemySpawns[2] ?? { x: world.room.width - 340, y: 200 };
      world.enemies.push(createEnemy(world.allocId(), 'zigzag', escort1, roomNumber, spawnRng, { hasShield: true, playerCount: world.playerCount }));
      world.enemies.push(createEnemy(world.allocId(), 'sniper', escort2, roomNumber, spawnRng, { hasShield: true, playerCount: world.playerCount }));
    }
    return;
  }

  const coop = getCoopScaling(world.playerCount);
  const baseCount = Math.min(world.room.enemySpawns.length, 3 + Math.floor(roomNumber * 0.95));
  const desiredCount = Math.min(22, baseCount + coop.enemyCountBonus);
  const pool: EnemyArchetype[] =
    roomNumber === 1
      ? ['feinter', 'zigzag', 'swarmer', 'sniper']
      : roomNumber === 2
        ? ['feinter', 'zigzag', 'sniper', 'swarmer', 'blinker']
        : ['feinter', 'zigzag', 'sniper', 'blinker', 'mortar', 'bulwark', 'swarmer'];

  const shieldChance = roomNumber <= 1 ? 0 : Math.min(0.65, 0.18 + (roomNumber - 2) * 0.065);

  for (let i = 0; i < desiredCount; i++) {
    const isElite = world.room.isEliteRoom && i === 0;
    const archetype: EnemyArchetype = isElite
      ? spawnRng.pick(['feinter', 'zigzag', 'sniper', 'blinker', 'bulwark', 'mortar'])
      : i === 0
        ? 'feinter'
        : i === 1 && roomNumber === 1
          ? 'zigzag'
          : spawnRng.pick(pool);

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
        hasShield,
        playerCount: world.playerCount,
      }),
    );
  }
}
