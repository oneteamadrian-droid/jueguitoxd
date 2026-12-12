import { MAX_PLAYERS } from '../config';
import type { PlayerEntity, RoomLayout, SquadSeat } from '../types';
import type { World } from '../World';
import { createPlayer } from '../../entities/Player';
import { computeBuildCombatSnapshot } from '../rpg/rpgBuilds';
import { syncRpgBonusesToPlayer } from '../rpg/rpgCharacter';
import { applyClassStartingLoadout } from '../rpg/rpgClasses';
import { hydrateRpgProfileFromLoadout } from '../rpg/squadLoadout';
import { applyEquipmentStartingLoadout } from '../../systems/rpg/equipmentCombatHooks';
import { clearTransientRoomState, initAmbientMotes } from './worldRoomLifecycle';
import { initWorldTacticalProps } from './tacticalRoomProps';

export function getSpawnOffset(index: number, count: number): { x: number; y: number } {
  if (count <= 1) return { x: 0, y: 0 };
  const ang = (index / count) * Math.PI * 2 - Math.PI * 0.5;
  return { x: Math.cos(ang) * 38, y: Math.sin(ang) * 38 };
}

/** (Re)creates every squad member from `squadRoster` and points `player` at the local one. */
export function initPlayers(world: World): void {
  const seats: SquadSeat[] =
    world.squadRoster.length > 0
      ? world.squadRoster.slice(0, MAX_PLAYERS)
      : [{ slot: 0, name: 'J1', appearance: world.appearance }];
  const spawn = world.room.playerSpawn;
  const list: PlayerEntity[] = seats.map((seat, i) => {
    const off = getSpawnOffset(i, seats.length);
    const p = createPlayer(
      { x: spawn.x + off.x, y: spawn.y + off.y },
      { slot: seat.slot, name: seat.name, appearance: seat.appearance },
    );
    const seatProfile = seat.loadout
      ? hydrateRpgProfileFromLoadout(seat.loadout, world.rpgProfile)
      : world.rpgProfile;
    applyClassStartingLoadout(p, seatProfile);
    applyEquipmentStartingLoadout(p, seatProfile);
    syncRpgBonusesToPlayer(p, seatProfile);
    p.buildSnapshot = computeBuildCombatSnapshot(p, seatProfile);
    return p;
  });
  world.players = list;
  world.player = list.find((p) => p.slot === world.localSlot) ?? list[0];
}

export function getLocalPlayer(world: World): PlayerEntity {
  return world.players.find((p) => p.slot === world.localSlot) ?? world.players[0] ?? world.player;
}

export function getPlayerBySlot(world: World, slot: number): PlayerEntity | null {
  return world.players.find((p) => p.slot === slot) ?? null;
}

/** Runs `fn` with `world.player` pointing at `p`, always restoring the previous acting player. */
export function withPlayer<T>(world: World, p: PlayerEntity, fn: () => T): T {
  const prev = world.player;
  world.player = p;
  try {
    return fn();
  } finally {
    world.player = prev;
  }
}

export function livingPlayers(world: World): PlayerEntity[] {
  return world.players.filter((p) => p.hp > 0);
}

export function allPlayersDown(world: World): boolean {
  for (let i = 0; i < world.players.length; i++) {
    if (world.players[i].hp > 0) return false;
  }
  return true;
}

export function nearestLivingPlayer(world: World, x: number, y: number): PlayerEntity | null {
  let best: PlayerEntity | null = null;
  let bestD = Infinity;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Living players whose body overlaps the given circle. */
export function playersInCircle(world: World, x: number, y: number, radius: number): PlayerEntity[] {
  const out: PlayerEntity[] = [];
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp > 0 && Math.hypot(p.x - x, p.y - y) <= radius) out.push(p);
  }
  return out;
}

/**
 * Teammates revive a downed ally by standing next to them. More helpers = faster revive.
 */
export function updateRevive(world: World, dt: number): void {
  if (world.players.length <= 1) return;
  const REVIVE_SECONDS = 2.6;
  const REVIVE_RANGE = 74;
  for (let i = 0; i < world.players.length; i++) {
    const d = world.players[i];
    if (d.hp > 0) continue;
    d.downed = true;
    let helpers = 0;
    for (let j = 0; j < world.players.length; j++) {
      const h = world.players[j];
      if (h.hp > 0 && Math.hypot(h.x - d.x, h.y - d.y) <= REVIVE_RANGE) helpers += 1;
    }
    if (helpers > 0) {
      d.reviveProgress = Math.min(1, d.reviveProgress + (dt / REVIVE_SECONDS) * (1 + 0.5 * (helpers - 1)));
    } else {
      d.reviveProgress = Math.max(0, d.reviveProgress - dt * 0.45);
    }
    if (d.reviveProgress >= 1) {
      world.revivePlayer(d, Math.max(1, Math.ceil(d.maxHp * 0.5)));
    }
  }
}

export function revivePlayer(world: World, p: PlayerEntity, hp: number): void {
  p.hp = Math.min(p.maxHp, Math.max(1, hp));
  p.trailHp = p.hp;
  p.downed = false;
  p.reviveProgress = 0;
  p.invulnTimer = 1.6;
  p.vx = 0;
  p.vy = 0;
  world.spawnParticles(p.x, p.y, '#34d399', 22, 230, [2.4, 4.8]);
  world.spawnShockwave(p.x, p.y, 70, '#34d399', 0.4);
  world.spawnFloatingText(p.x, p.y - 30, '¡REANIMADO!', '#34d399', 1.15);
  world.bus.emit('playerRevived', { slot: p.slot, x: p.x, y: p.y });
}

/**
 * Remote client: adopt the room the host just loaded. Entities (enemies, hazards, pickups, shots)
 * are NOT created here; they arrive in snapshots.
 */
export function applyRemoteRoom(world: World, layout: RoomLayout): void {
  clearTransientRoomState(world);
  world.room = layout;
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.spawnRoomTraps();
  initWorldTacticalProps(world);
  initAmbientMotes(world);
  world.roomClearAnnounced = layout.exitGate.unlocked;
}

/** Remote client: after resetRun(), throw away the locally generated entities (the host is the authority). */
export function enterClientMirror(world: World): void {
  world.netRole = 'client';
  world.enemies = [];
  world.hazards = [];
  world.pickups = [];
  world.projectiles.clear();
  world.statusZones = [];
  world.classSkillZones = [];
  world.mortarTelegraphs = [];
}
