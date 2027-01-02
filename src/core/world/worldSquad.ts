import { MAX_PLAYERS } from '../config';
import { getCachedWorldSaveV2 } from '../save/worldSaveStore';
import type { PlayerEntity, RoomLayout, SquadSeat, Vec2, WeaponId } from '../types';
import type { World } from '../World';
import { loadPlayerName, UNNAMED_SEAT } from '../outfits';
import { createPlayer } from '../../entities/Player';
import { computeBuildCombatSnapshot } from '../rpg/rpgBuilds';
import { syncRpgBonusesToPlayer } from '../rpg/rpgCharacter';
import { applyClassStartingLoadout } from '../rpg/rpgClasses';
import { profileOf } from '../rpg/squadLoadout';
import { applyEquipmentStartingLoadout } from '../../systems/rpg/equipmentCombatHooks';
import { clearTransientRoomState, initAmbientMotes } from './worldRoomLifecycle';
import { initWorldTacticalProps } from './tacticalRoomProps';
import { updateCoopSynergyAndRescue } from '../../systems/coopSynergyAndRescue';
import { isLocalCoop } from '../../systems/localCoop';
import { resetPlayerCombatCommitment } from '../../systems/weapons/combatCommitmentAndParry';

export function getSpawnOffset(index: number, count: number): { x: number; y: number } {
  if (count <= 1) return { x: 0, y: 0 };
  const ang = (index / count) * Math.PI * 2 - Math.PI * 0.5;
  return { x: Math.cos(ang) * 38, y: Math.sin(ang) * 38 };
}

function readLifetimeKills(): Partial<Record<WeaponId, number>> {
  const { weaponMasteryProgress } = getCachedWorldSaveV2();
  return Object.fromEntries(Object.entries(weaponMasteryProgress).map(([id, seen]) => [id, seen.kills]));
}

/** The body of one seat, armed with the build of whoever sits there. */
export function createSeatPlayer(world: World, seat: SquadSeat, at: Vec2): PlayerEntity {
  const p = createPlayer(at, { slot: seat.slot, name: seat.name, appearance: seat.appearance });
  const seatProfile = profileOf(world, seat);
  if (seat.slot === world.localSlot) p.weaponKills = readLifetimeKills();
  applyClassStartingLoadout(p, seatProfile);
  applyEquipmentStartingLoadout(p, seatProfile);
  syncRpgBonusesToPlayer(p, seatProfile);
  p.buildSnapshot = computeBuildCombatSnapshot(p, seatProfile);
  return p;
}

/** (Re)creates every squad member from `squadRoster` and points `player` at the local one. */
export function initPlayers(world: World): void {
  const seats: SquadSeat[] =
    world.squadRoster.length > 0
      ? world.squadRoster.slice(0, MAX_PLAYERS)
      : [{ slot: 0, name: loadPlayerName() || UNNAMED_SEAT, appearance: world.appearance }];
  const spawn = world.room.playerSpawn;
  const list: PlayerEntity[] = seats.map((seat, i) => {
    const off = getSpawnOffset(i, seats.length);
    // On one machine player 1 may change clothes between outings. Online the seat keeps what the lobby agreed.
    const own = seat.slot === world.localSlot && isLocalCoop(world) ? { ...seat, appearance: world.appearance } : seat;
    return createSeatPlayer(world, own, { x: spawn.x + off.x, y: spawn.y + off.y });
  });
  const isAway = (p: PlayerEntity): boolean => world.awayPlayers.some((gone) => gone.slot === p.slot);
  world.awayPlayers = list.filter(isAway);
  world.players = list.filter((p) => !world.awayPlayers.includes(p));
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
    // What was done may have rebuilt the squad (a new outing, Amarra): the old bodies are gone.
    world.player = world.players.includes(prev) || world.players.length === 0 ? prev : getLocalPlayer(world);
  }
}

/** Their body leaves the place as it is: nothing hurts it, no door and no vote waits for it. */
export function stepAway(world: World, slot: number): PlayerEntity | null {
  const at = world.players.findIndex((p) => p.slot === slot);
  if (at < 0 || slot === world.localSlot) return null;
  const [gone] = world.players.splice(at, 1);
  world.awayPlayers.push(gone);
  return gone;
}

const BACK_INVULN_SEC = 1.5;

/** Back as they left, beside somebody who is standing: the squad may have gone on. */
export function comeBack(world: World, slot: number): PlayerEntity | null {
  const at = world.awayPlayers.findIndex((p) => p.slot === slot);
  if (at < 0) return null;
  const [p] = world.awayPlayers.splice(at, 1);
  const beside = livingPlayers(world)[0] ?? getLocalPlayer(world);
  const off = getSpawnOffset(1, 2);
  Object.assign(p, { x: beside.x + off.x, y: beside.y + off.y, prevX: beside.x + off.x, prevY: beside.y + off.y, vx: 0, vy: 0 });
  p.invulnTimer = Math.max(p.invulnTimer, BACK_INVULN_SEC);
  world.players.push(p);
  world.players.sort((a, b) => a.slot - b.slot);
  return p;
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
  updateCoopSynergyAndRescue(world, dt);
}

export function revivePlayer(world: World, p: PlayerEntity, hp: number): void {
  p.hp = Math.min(p.maxHp, Math.max(1, hp));
  p.trailHp = p.hp;
  p.downed = false;
  p.reviveProgress = 0;
  p.invulnTimer = 1.6;
  p.vx = 0;
  p.vy = 0;
  resetPlayerCombatCommitment(p, world);
  world.spawnParticles(p.x, p.y, '#34d399', 22, 230, [2.4, 4.8]);
  world.spawnShockwave(p.x, p.y, 70, '#34d399', 0.4);
  world.spawnFloatingText(p.x, p.y - 30, '¡REANIMADO!', '#34d399', 'callout', 1.15);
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
