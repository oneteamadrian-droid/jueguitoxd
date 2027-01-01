/**
 * Isaac-Style Secret Rooms (`src/core/world/secretRooms.ts`, Block 3):
 * - Guarantees >= 1 cracked secret wall per biome (never in Boss room, deterministic via SeededRng)
 * - Strictly rejects normal bullets/melee; opens ONLY via explosive damage
 *   (rocket, mortar, barrel, clockwork_bomb, acid_lobber, explosive_relic) or Pulso [C] / charged dash
 * - Awards guaranteed secret vault loot: Gold cache, Rare/Cursed weapon pedestal, Relic draft,
 *   vitality heart, RPG XP (+75), and `abyss_scavengers` reputation (+12).
 */
import { ECONOMY_BALANCE } from '../../data/balance';
import { RPG_XP_REWARDS } from '../../data/rpgCore';
import { rollWeightedWeaponDrop, WEAPON_META_MAP } from '../../data/weapons';
import { SeededRng } from '../../engine/SeededRng';
import { createPickup } from '../../entities/Pickup';
import { recordCodexSecretRoom } from '../codex';
import { rectsOverlap } from '../room/roomGeometry';
import type { ExitDirection, ObstacleRect, SecretWallEntity } from '../types';
import type { World } from '../World';
import { adjustFactionReputation, computeRpgDerivedBonuses } from '../rpg/rpgCharacter';
import { awardWorldRpgXp } from '../rpg/rpgEncounterDirector';
import { rollWeaponItemInstance } from '../rpg/rpgItemization';
import { updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { isWeaponPedestalReserved } from '../../systems/combatDoorRewards';
import { awardBlacksmithCombatDrops } from '../../systems/rpg/runeAndDoctrineHooks';
import { profileOf } from '../rpg/squadLoadout';

export type SecretBreachSource =
  | 'explosion'
  | 'rocket'
  | 'mortar'
  | 'barrel'
  | 'clockwork_bomb'
  | 'acid_lobber'
  | 'explosive_relic'
  | 'ability_pulse'
  | 'charged_dash'
  | 'bullet'
  | 'melee';

const ALLOWED_BREACH_SOURCES: ReadonlySet<SecretBreachSource> = new Set<SecretBreachSource>([
  'explosion',
  'rocket',
  'mortar',
  'barrel',
  'clockwork_bomb',
  'acid_lobber',
  'explosive_relic',
  'ability_pulse',
  'charged_dash',
]);

/** Returns true ONLY for explosive damage, Pulso [C], or charged dash — NEVER normal bullets. */
export function isSecretWallBreachSource(source: SecretBreachSource): boolean {
  return ALLOWED_BREACH_SOURCES.has(source);
}

/** Deterministically chooses which non-boss roomInStage (2..4) in a biome is guaranteed to have a secret wall. */
export function selectGuaranteedSecretRoomInStage(runSeed: string, stageNumber: number): number {
  const safeStage = Math.max(1, Math.floor(stageNumber));
  const rng = new SeededRng(`${runSeed}:guaranteed_secret_room:stage:${safeStage}`);
  return rng.int(2, 4);
}

/**
 * Places a subtle cracked secret-room wall along a free perimeter segment that does not overlap
 * entry/exit doors or room architectural cutouts (`wallBlocks`).
 * Guarantees >= 1 cracked wall per biome (never on Boss rooms).
 */
export function rollValidatedSecretWallForRoom(params: {
  runSeed: string;
  stageNumber: number;
  roomNumber: number;
  roomInStage: number;
  isBossRoom: boolean;
  isBonusRoom: boolean;
  entryDirection: ExitDirection;
  occupiedDirections: readonly ExitDirection[];
  width: number;
  height: number;
  wall: number;
  wallBlocks: readonly ObstacleRect[];
  extraChanceBonus?: number;
}): SecretWallEntity | null {
  if (params.isBossRoom || params.isBonusRoom) return null;
  const guaranteedRoom = selectGuaranteedSecretRoomInStage(params.runSeed, params.stageNumber);
  const isGuaranteed = params.roomInStage === guaranteedRoom;

  const rng = new SeededRng(`${params.runSeed}:secretwall:s${params.stageNumber}:r${params.roomNumber}`);
  const baseChance = Math.min(0.75, 0.34 + Math.max(0, params.extraChanceBonus ?? 0));
  if (!isGuaranteed && (params.roomNumber < 2 || !rng.chance(baseChance))) {
    return null;
  }

  const blocked = new Set<ExitDirection>([params.entryDirection, ...params.occupiedDirections]);
  const allSides: readonly ExitDirection[] = ['north', 'south', 'east', 'west'];
  const preferredSides = allSides.filter((s) => !blocked.has(s));
  const candidateSides = preferredSides.length > 0 ? preferredSides : allSides.filter((s) => s !== params.entryDirection);
  rng.shuffle(candidateSides);

  const span = 76;
  const offsets = [0.24, 0.72, 0.32, 0.64, 0.45];

  for (const side of candidateSides) {
    for (const frac of offsets) {
      let rect: SecretWallEntity;
      if (side === 'north') {
        const x = Math.round(Math.max(params.wall + 24, Math.min(params.width - params.wall - span - 24, params.width * frac - span * 0.5)));
        rect = { x, y: 0, w: span, h: params.wall, side, opened: false, rewardClaimed: false };
      } else if (side === 'south') {
        const x = Math.round(Math.max(params.wall + 24, Math.min(params.width - params.wall - span - 24, params.width * frac - span * 0.5)));
        rect = { x, y: params.height - params.wall, w: span, h: params.wall, side, opened: false, rewardClaimed: false };
      } else if (side === 'west') {
        const y = Math.round(Math.max(params.wall + 24, Math.min(params.height - params.wall - span - 24, params.height * frac - span * 0.5)));
        rect = { x: 0, y, w: params.wall, h: span, side, opened: false, rewardClaimed: false };
      } else {
        const y = Math.round(Math.max(params.wall + 24, Math.min(params.height - params.wall - span - 24, params.height * frac - span * 0.5)));
        rect = { x: params.width - params.wall, y, w: params.wall, h: span, side, opened: false, rewardClaimed: false };
      }

      // Never overlap a centered door on an occupied side or any room wall cutout
      const isCenteredOnOccupied = blocked.has(side) && Math.abs(frac - 0.5) < 0.16;
      if (isCenteredOnOccupied) continue;
      if (params.wallBlocks.some((wb) => rectsOverlap(rect, wb, 14))) continue;
      return rect;
    }
  }
  return null;
}

/** Legacy-compatible single-door secret wall placement helper (re-exported by runMap.ts). */
export function rollSecretWallForRoom(
  runSeed: string,
  roomNumber: number,
  entryDirection: ExitDirection,
  exitDirection: ExitDirection,
  width: number,
  height: number,
  wall: number,
  forceGuaranteed = false,
): SecretWallEntity | null {
  if (!forceGuaranteed && roomNumber < 2) return null;
  const rng = new SeededRng(`${runSeed}:secretwall:${roomNumber}`);
  if (!forceGuaranteed && !rng.chance(0.48)) return null;
  const freeSides: ExitDirection[] = (['north', 'south', 'east', 'west'] as const).filter(
    (d) => d !== entryDirection && d !== exitDirection,
  );
  if (freeSides.length === 0) return null;
  const side = rng.pick(freeSides);
  const span = 76;
  if (side === 'north' || side === 'south') {
    const x = Math.round(rng.range(width * 0.28, width * 0.72 - span));
    return { x, y: side === 'north' ? 0 : height - wall, w: span, h: wall, side, opened: false, rewardClaimed: false };
  }
  const y = Math.round(rng.range(height * 0.28, height * 0.72 - span));
  return { x: side === 'west' ? 0 : width - wall, y, w: wall, h: span, side, opened: false, rewardClaimed: false };
}

/**
 * Attempts to breach the room's cracked secret wall from a given world impact position.
 * Normal bullets/melee return false immediately. Valid explosions, Pulso [C], or charged dashes
 * shatter the masonry, spawn guaranteed vault loot (Gold + Rare/Cursed Weapon + Relic Draft),
 * and grant RPG XP + `abyss_scavengers` faction reputation!
 */
export function tryBreachSecretWall(
  world: World,
  x: number,
  y: number,
  reachRadius: number,
  source: SecretBreachSource,
): boolean {
  if (!isSecretWallBreachSource(source)) return false;
  const sw = world.room.secretWall;
  if (!sw || sw.opened) return false;

  const nearX = Math.max(sw.x, Math.min(x, sw.x + sw.w));
  const nearY = Math.max(sw.y, Math.min(y, sw.y + sw.h));
  const dist = Math.hypot(x - nearX, y - nearY);
  if (dist > reachRadius + 20) return false;

  sw.opened = true;
  sw.rewardClaimed = true;
  recordCodexSecretRoom();

  const cx = sw.x + sw.w * 0.5;
  const cy = sw.y + sw.h * 0.5;
  const inwardX = sw.side === 'west' ? sw.x + sw.w + 42 : sw.side === 'east' ? sw.x - 42 : cx;
  const inwardY = sw.side === 'north' ? sw.y + sw.h + 42 : sw.side === 'south' ? sw.y - 42 : cy;

  const rpgBonuses = computeRpgDerivedBonuses(profileOf(world, world.player));
  const baseGold =
    ECONOMY_BALANCE.secretRoomBaseGold + (world.room.floorNumber - 1) * ECONOMY_BALANCE.secretRoomGoldPerStage;
  const bonusGold = Math.round(baseGold * (1 + rpgBonuses.goldBonusPct));

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    world.pickups.push(
      createPickup(
        world.allocId(),
        'shard',
        inwardX,
        inwardY,
        Math.cos(a) * 80,
        Math.sin(a) * 80,
        Math.max(6, Math.round(bonusGold / 3)),
      ),
    );
  }
  world.pickups.push(createPickup(world.allocId(), 'vitality', inwardX, inwardY, 0, 48, 1));

  // Spawn guaranteed Rare/Epic/Cursed weapon pedestal inside the breached secret alcove (if slot free)
  const secretRng = new SeededRng(`${world.seed}:secret_loot:${world.room.floorNumber}:${world.room.roomNumber}`);
  const weaponId = rollWeightedWeaponDrop(
    secretRng,
    Math.min(5, world.room.floorNumber + 2),
    world.player.unlockedWeapons,
    'boss',
  );
  if ((!world.room.weaponDrop || world.room.weaponDrop.collected) && !isWeaponPedestalReserved(world)) {
    world.room.weaponDrop = {
      weaponId,
      x: Math.round(inwardX),
      y: Math.round(inwardY),
      radius: 26,
      collected: false,
      rolledItem: rollWeaponItemInstance(
        secretRng,
        weaponId,
        world.room.floorNumber + 1,
        profileOf(world, world.player).attributes.luck,
        rpgBonuses.lootRarityShift,
        'Cámara Secreta',
      ),
    };
  }

  // Queue guaranteed Relic Draft + grant RPG XP & Abyss Scavengers reputation
  world.pendingRelicDraft = true;
  awardWorldRpgXp(world, RPG_XP_REWARDS.secretRoom, 'Sala Secreta');
  const repRes = adjustFactionReputation(world.rpgProfile, 'abyss_scavengers', 12);
  world.rpgProfile = updateCachedRpgProfile(repRes.profile);
  awardBlacksmithCombatDrops(world, world.player, 'secret', inwardX, inwardY);

  world.bus.emit('explosion', { x: cx, y: cy, radius: 110, kind: 'explosive' });
  world.spawnShockwave(cx, cy, 138, '#c9973e', 0.44);
  world.spawnParticles(cx, cy, '#dad5c7', 26, 280, [2.4, 5.4]);
  world.spawnParticles(cx, cy, '#c9973e', 18, 220, [2.2, 4.6]);
  world.addFloorDecal(inwardX, inwardY, 'crack', '#c9973e', 32, 0.48);
  world.spawnFloatingText(
    inwardX,
    inwardY - 30,
    `¡SALA SECRETA! +${RPG_XP_REWARDS.secretRoom} XP · ${WEAPON_META_MAP[weaponId].shortLabel.toUpperCase()}`,
    '#fde047',
    'callout',
    1.22,
  );
  return true;
}
