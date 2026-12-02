import { createEnemy } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import { createPlayer } from '../entities/Player';
import { initProjectile } from '../entities/Projectile';
import { SeededRng } from '../engine/SeededRng';
import type {
  EnemyEntity,
  GamePhase,
  HazardEntity,
  NetFxEvent,
  NetPrivateState,
  NetWorldSnapshot,
  PickupEntity,
  PlayerEntity,
  UpgradeOption,
} from './types';
import type { World } from './World';

/** Rounds to 1 decimal (keeps the JSON small: positions do not need more precision on screen). */
const r1 = (n: number): number => Math.round(n * 10) / 10;
/** Rounds to 2 decimals (timers). */
const r2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Host -> everyone. A compact picture of the dynamic world. Static room geometry travels separately
 * (once per room) as a `room` event, so a snapshot stays in the low KB even with 6 players on screen.
 */
export function buildNetSnapshot(
  world: World,
  ctx: { tick: number; phase: GamePhase; roomSerial: number; modalSecondsLeft: number; fx: NetFxEvent[] },
): NetWorldSnapshot {
  const room = world.room;
  const projectiles: NetWorldSnapshot['projectiles'] = [];
  world.projectiles.forEachActive((p) => {
    projectiles.push({
      id: p.id,
      owner: p.owner,
      kind: p.kind,
      x: r1(p.x),
      y: r1(p.y),
      vx: Math.round(p.vx),
      vy: Math.round(p.vy),
      radius: r1(p.radius),
      color: p.color,
    });
  });

  return {
    tick: ctx.tick,
    roomSerial: ctx.roomSerial,
    modalOwnerSlot: world.modalOwnerSlot,
    modalSecondsLeft: r1(ctx.modalSecondsLeft),
    phase: ctx.phase,
    seed: world.seed,
    roomNumber: room.roomNumber,
    floorNumber: room.floorNumber,
    isBonusRoom: room.isBonusRoom,
    entryDirection: room.entryDirection,
    exitUnlocked: room.exitGate.unlocked,
    score: world.score,
    gold: Math.round(world.shards),
    curses: world.curses,
    combo: r2(world.combo),
    bossIntroTimer: r2(world.bossIntroTimer),
    gashaponMessage: world.gashaponMessage,
    upgradeMode: world.upgradeMode,
    bossWeaponOffer: world.bossWeaponOffer,
    pendingWeaponOffer: world.pendingWeaponOffer,
    upgradeChoiceIds: [],
    defeatReason: world.defeatReason,
    players: world.players.map((p) => ({
      slot: p.slot,
      name: p.name,
      x: r1(p.x),
      y: r1(p.y),
      aimAngle: r2(p.aimAngle),
      hp: p.hp,
      maxHp: p.maxHp,
      mana: Math.round(p.mana),
      maxMana: p.maxMana,
      downed: p.hp <= 0,
      reviveProgress: r2(p.reviveProgress),
      invulnTimer: r2(p.invulnTimer),
      hitFlashTimer: r2(p.hitFlashTimer),
      dashTimer: r2(p.dashTimer),
      dashCooldownTimer: r2(p.dashCooldownTimer),
      meleeCooldownTimer: r2(p.meleeCooldownTimer),
      abilityCooldownTimer: r2(p.abilityCooldownTimer),
      hyperReflexTimer: r2(p.hyperReflexTimer),
      freezeTimer: r2(p.freezeTimer),
      poisonTimer: r2(p.poisonTimer),
      activeWeapon: p.activeWeapon,
      unlockedWeapons: p.unlockedWeapons,
      weaponLevels: p.weaponLevels,
      appearance: p.appearance,
      walkDistance: r1(p.walkDistance),
      trackingActive: p.trackingActive,
      trackingBeamEndX: r1(p.trackingBeamEndX),
      trackingBeamEndY: r1(p.trackingBeamEndY),
    })),
    enemies: world.enemies.map((e) => ({
      id: e.id,
      archetype: e.archetype,
      isElite: e.isElite,
      isBoss: e.isBoss,
      bossName: e.bossName,
      bossPhase: e.bossPhase,
      x: r1(e.x),
      y: r1(e.y),
      radius: r1(e.radius),
      hp: Math.round(e.hp),
      maxHp: Math.round(e.maxHp),
      shield: Math.round(e.shield),
      maxShield: Math.round(e.maxShield),
      angle: r2(e.angle),
      hitFlashTimer: r2(e.hitFlashTimer),
      freezeTimer: r2(e.freezeTimer),
      poisonTimer: r2(e.poisonTimer),
      feintFlash: r2(e.feintFlash),
      attackState: e.attackState,
      attackTimer: r2(e.attackTimer),
      telegraphAngle: r2(e.telegraphAngle),
      telegraphDuration: r2(e.telegraphDuration),
      blinkTargetX: Math.round(e.blinkTargetX),
      blinkTargetY: Math.round(e.blinkTargetY),
      dying: e.dying,
      deathTimer: r2(e.deathTimer),
      maxDeathTimer: r2(e.maxDeathTimer),
    })),
    projectiles,
    hazards: world.hazards
      .filter((h) => !h.detonated)
      .map((h) => ({
        id: h.id,
        kind: h.kind,
        x: Math.round(h.x),
        y: Math.round(h.y),
        radius: h.radius,
        hp: h.hp,
        maxHp: h.maxHp,
        hitFlashTimer: r2(h.hitFlashTimer),
      })),
    pickups: world.pickups.map((p) => ({
      id: p.id,
      kind: p.kind,
      x: r1(p.x),
      y: r1(p.y),
      radius: p.radius,
      value: p.value,
    })),
    statusZones: world.statusZones.map((z) => ({ ...z })),
    mortarTelegraphs: world.mortarTelegraphs.map((m) => ({ ...m })),
    pet: world.pet
      ? {
          kind: world.pet.kind,
          name: world.pet.name,
          abilityLabel: world.pet.abilityLabel,
          x: r1(world.pet.x),
          y: r1(world.pet.y),
          facing: r2(world.pet.facing),
          bobPhase: r2(world.pet.bobPhase),
        }
      : null,
    sanctuaryState: {
      altarUsed: room.bonusAltar?.used,
      gashaponUses: room.gashapon?.usesLeft,
      gashaponExploded: room.gashapon?.exploded,
      obeliskState: room.challengeObelisk?.state,
      obeliskWave: room.challengeObelisk?.currentWave,
      npcUses: room.npc?.usesLeft,
      weaponDropCollected: room.weaponDrop?.collected,
    },
    fxEvents: ctx.fx,
  };
}

/** Host -> one squad member. Anything that only matters to that player (stats, upgrade offers). */
export function buildPrivateState(world: World, slot: number, modalSecondsLeft: number): NetPrivateState | null {
  const p = world.getPlayerBySlot(slot);
  if (!p) return null;
  const ownsModal = world.modalOwnerSlot === slot;
  return {
    stats: { ...p.stats },
    synergies: { ...p.synergies },
    appliedUpgrades: [...world.appliedUpgrades],
    rerollCost: world.getRerollCost(),
    modalOwnerSlot: world.modalOwnerSlot,
    upgradeMode: world.upgradeMode,
    upgradeChoices: ownsModal
      ? world.upgradeChoices.map((c) => {
          const { apply: _apply, ...plain } = c;
          void _apply;
          return plain;
        })
      : [],
    bossWeaponOffer: ownsModal ? world.bossWeaponOffer : null,
    pendingWeaponOffer: ownsModal ? world.pendingWeaponOffer : null,
    modalSecondsLeft,
  };
}

// ---------------------------------------------------------------------------------------------
// Client side: mirror + smoothing
// ---------------------------------------------------------------------------------------------

interface Tracked {
  ent: { x: number; y: number; prevX?: number; prevY?: number };
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  t: number;
  k: number;
}

/** Per-client bookkeeping used to interpolate entities between 20 Hz snapshots. */
export class ClientMirrorState {
  public tracked = new Map<string, Tracked>();
  public projectiles = new Map<number, ReturnType<World['spawnProjectile']>>();
  public lastSnapshotTime = 0;
  public lastRoomSerial = -1;
  public privateState: NetPrivateState | null = null;
}

function track(
  state: ClientMirrorState,
  seen: Set<string>,
  key: string,
  ent: Tracked['ent'],
  nx: number,
  ny: number,
  now: number,
  k: number,
  estimateVelocity: boolean,
): void {
  seen.add(key);
  const rec = state.tracked.get(key);
  if (!rec || rec.ent !== ent) {
    ent.x = nx;
    ent.y = ny;
    ent.prevX = nx;
    ent.prevY = ny;
    state.tracked.set(key, { ent, tx: nx, ty: ny, vx: 0, vy: 0, t: now, k });
    return;
  }
  const dtSnap = Math.min(0.25, Math.max(0.03, now - rec.t));
  if (estimateVelocity) {
    // Smoothed finite-difference velocity so motion keeps flowing between packets.
    rec.vx = rec.vx * 0.5 + ((nx - rec.tx) / dtSnap) * 0.5;
    rec.vy = rec.vy * 0.5 + ((ny - rec.ty) / dtSnap) * 0.5;
  }
  rec.tx = nx;
  rec.ty = ny;
  rec.t = now;
  rec.k = k;
}

/** Call once per client fixed tick (60 Hz): eases every mirrored entity toward its latest known position. */
export function stepClientInterpolation(state: ClientMirrorState, now: number): void {
  for (const rec of state.tracked.values()) {
    const age = Math.min(0.1, Math.max(0, now - rec.t));
    const px = rec.tx + rec.vx * age;
    const py = rec.ty + rec.vy * age;
    const e = rec.ent;
    e.prevX = e.x;
    e.prevY = e.y;
    const dx = px - e.x;
    const dy = py - e.y;
    // Teleports (room change, blink, revive) snap instead of sliding across the arena.
    if (dx * dx + dy * dy > 260 * 260) {
      e.x = px;
      e.y = py;
      e.prevX = px;
      e.prevY = py;
    } else {
      e.x += dx * rec.k;
      e.y += dy * rec.k;
    }
  }
}

export function applyNetSnapshot(world: World, snap: NetWorldSnapshot, state: ClientMirrorState, now: number): void {
  const seen = new Set<string>();

  world.score = snap.score;
  world.shards = snap.gold;
  world.curses = snap.curses;
  world.combo = snap.combo;
  world.bossIntroTimer = snap.bossIntroTimer;
  world.gashaponMessage = snap.gashaponMessage;
  world.defeatReason = snap.defeatReason;
  world.modalOwnerSlot = snap.modalOwnerSlot;
  if (world.getLocalPlayer().slot !== snap.modalOwnerSlot) {
    world.upgradeChoices = [];
  }
  world.upgradeMode = snap.upgradeMode;
  world.room.exitGate.unlocked = snap.exitUnlocked;

  const sanct = snap.sanctuaryState;
  if (sanct) {
    if (world.room.bonusAltar && sanct.altarUsed !== undefined) world.room.bonusAltar.used = sanct.altarUsed;
    if (world.room.gashapon) {
      if (sanct.gashaponUses !== undefined) world.room.gashapon.usesLeft = sanct.gashaponUses;
      if (sanct.gashaponExploded !== undefined) world.room.gashapon.exploded = sanct.gashaponExploded;
    }
    if (world.room.challengeObelisk) {
      if (sanct.obeliskState) world.room.challengeObelisk.state = sanct.obeliskState;
      if (sanct.obeliskWave !== undefined) world.room.challengeObelisk.currentWave = sanct.obeliskWave;
    }
    if (world.room.npc && sanct.npcUses !== undefined) world.room.npc.usesLeft = sanct.npcUses;
    if (world.room.weaponDrop && sanct.weaponDropCollected !== undefined) {
      world.room.weaponDrop.collected = sanct.weaponDropCollected;
    }
  }

  // --- players ---
  const local = world.getLocalPlayer();
  for (const sp of snap.players) {
    let p: PlayerEntity | null = world.getPlayerBySlot(sp.slot);
    if (!p) {
      p = createPlayer({ x: sp.x, y: sp.y }, { slot: sp.slot, name: sp.name, appearance: sp.appearance });
      world.players.push(p);
    }
    p.name = sp.name;
    p.aimAngle = sp.aimAngle;
    p.hp = sp.hp;
    p.maxHp = sp.maxHp;
    p.trailHp = Math.max(p.trailHp > sp.hp ? p.trailHp : sp.hp, sp.hp);
    p.mana = sp.mana;
    p.maxMana = sp.maxMana;
    p.downed = sp.downed;
    p.reviveProgress = sp.reviveProgress;
    p.invulnTimer = sp.invulnTimer;
    p.hitFlashTimer = sp.hitFlashTimer;
    p.dashTimer = sp.dashTimer;
    p.dashCooldownTimer = sp.dashCooldownTimer;
    p.meleeCooldownTimer = sp.meleeCooldownTimer;
    p.abilityCooldownTimer = sp.abilityCooldownTimer;
    p.hyperReflexTimer = sp.hyperReflexTimer;
    p.freezeTimer = sp.freezeTimer;
    p.poisonTimer = sp.poisonTimer;
    p.activeWeapon = sp.activeWeapon;
    p.unlockedWeapons = [...sp.unlockedWeapons];
    p.weaponLevels = { ...sp.weaponLevels };
    p.appearance = sp.appearance;
    p.walkDistance = sp.walkDistance;
    p.trackingActive = sp.trackingActive;
    p.trackingBeamEndX = sp.trackingBeamEndX;
    p.trackingBeamEndY = sp.trackingBeamEndY;
    track(state, seen, `p${sp.slot}`, p, sp.x, sp.y, now, p === local ? 0.5 : 0.35, true);
  }
  world.player = local;

  // --- enemies ---
  const existing = new Map<number, EnemyEntity>();
  for (const e of world.enemies) existing.set(e.id, e);
  const nextEnemies: EnemyEntity[] = [];
  const stubRng = new SeededRng(`mirror:${snap.seed}`);
  for (const se of snap.enemies) {
    let e = existing.get(se.id);
    if (!e) {
      e = createEnemy(se.id, se.archetype, { x: se.x, y: se.y }, Math.max(1, snap.roomNumber), stubRng, {
        isElite: se.isElite,
        hasShield: se.maxShield > 0,
      });
    }
    e.isElite = se.isElite;
    e.isBoss = se.isBoss;
    e.bossName = se.bossName;
    e.bossPhase = se.bossPhase;
    e.radius = se.radius;
    e.hp = se.hp;
    e.maxHp = se.maxHp;
    e.shield = se.shield;
    e.maxShield = se.maxShield;
    e.angle = se.angle;
    e.hitFlashTimer = se.hitFlashTimer;
    e.freezeTimer = se.freezeTimer;
    e.poisonTimer = se.poisonTimer;
    e.feintFlash = se.feintFlash;
    e.attackState = se.attackState;
    e.attackTimer = se.attackTimer;
    e.telegraphAngle = se.telegraphAngle;
    e.telegraphDuration = se.telegraphDuration;
    e.blinkTargetX = se.blinkTargetX;
    e.blinkTargetY = se.blinkTargetY;
    e.dying = se.dying;
    e.deathTimer = se.deathTimer;
    e.maxDeathTimer = se.maxDeathTimer;
    track(state, seen, `e${se.id}`, e, se.x, se.y, now, 0.4, !se.dying);
    nextEnemies.push(e);
  }
  world.enemies = nextEnemies;

  // --- projectiles ---
  const liveIds = new Set<number>();
  for (const sp of snap.projectiles) {
    liveIds.add(sp.id);
    let proj = state.projectiles.get(sp.id);
    if (!proj || !proj.active || proj.id !== sp.id) {
      proj = initProjectile(world.projectiles.acquire(), {
        id: sp.id,
        owner: sp.owner,
        kind: sp.kind,
        x: sp.x,
        y: sp.y,
        vx: sp.vx,
        vy: sp.vy,
        radius: sp.radius,
        damage: 0,
        maxLife: 5,
        pierceLeft: 0,
        color: sp.color,
      });
      state.projectiles.set(sp.id, proj);
    }
    proj.vx = sp.vx;
    proj.vy = sp.vy;
    proj.radius = sp.radius;
    proj.color = sp.color;
    proj.life = Math.max(proj.life, 0.5);
    // Projectiles are extrapolated with their own velocity, so the correction gain can be firm.
    seen.add(`j${sp.id}`);
    const rec = state.tracked.get(`j${sp.id}`);
    if (!rec || rec.ent !== proj) {
      state.tracked.set(`j${sp.id}`, { ent: proj, tx: sp.x, ty: sp.y, vx: sp.vx, vy: sp.vy, t: now, k: 0.55 });
    } else {
      rec.tx = sp.x;
      rec.ty = sp.y;
      rec.vx = sp.vx;
      rec.vy = sp.vy;
      rec.t = now;
    }
  }
  for (const [id, proj] of state.projectiles) {
    if (!liveIds.has(id)) {
      world.projectiles.release(proj);
      state.projectiles.delete(id);
    }
  }

  // --- hazards (static props: rebuilt each snapshot, flash timers come from the host) ---
  const oldHazards = new Map<number, HazardEntity>();
  for (const h of world.hazards) oldHazards.set(h.id, h);
  world.hazards = snap.hazards.map((sh) => {
    const h: HazardEntity = oldHazards.get(sh.id) ?? {
      id: sh.id,
      kind: sh.kind,
      x: sh.x,
      y: sh.y,
      radius: sh.radius,
      hp: sh.hp,
      maxHp: sh.maxHp,
      hitFlashTimer: 0,
      detonated: false,
    };
    h.hp = sh.hp;
    h.maxHp = sh.maxHp;
    h.hitFlashTimer = sh.hitFlashTimer;
    return h;
  });

  // --- pickups ---
  const oldPickups = new Map<number, PickupEntity>();
  for (const p of world.pickups) oldPickups.set(p.id, p);
  world.pickups = snap.pickups.map((sp) => {
    const p = oldPickups.get(sp.id) ?? createPickup(sp.id, sp.kind, sp.x, sp.y, 0, 0, sp.value);
    p.radius = sp.radius;
    p.value = sp.value;
    p.life = Math.max(p.life, 1);
    track(state, seen, `k${sp.id}`, p, sp.x, sp.y, now, 0.5, true);
    return p;
  });

  world.statusZones = snap.statusZones.map((z) => ({ ...z }));
  world.mortarTelegraphs = snap.mortarTelegraphs.map((m) => ({ ...m }));

  if (snap.pet) {
    if (!world.pet || world.pet.kind !== snap.pet.kind) {
      world.syncStagePet(Math.max(1, snap.floorNumber));
    }
    if (world.pet) {
      world.pet.name = snap.pet.name;
      world.pet.abilityLabel = snap.pet.abilityLabel;
      world.pet.facing = snap.pet.facing;
      world.pet.bobPhase = snap.pet.bobPhase;
      track(state, seen, 'pet', world.pet, snap.pet.x, snap.pet.y, now, 0.35, true);
    }
  } else {
    world.pet = null;
  }

  for (const key of [...state.tracked.keys()]) {
    if (!seen.has(key)) state.tracked.delete(key);
  }
  state.lastSnapshotTime = now;
}

export function applyPrivateState(world: World, priv: NetPrivateState, state: ClientMirrorState): void {
  state.privateState = priv;
  const me = world.getLocalPlayer();
  me.stats = { ...priv.stats };
  me.synergies = { ...priv.synergies };
  world.appliedUpgrades = [...priv.appliedUpgrades];
  world.upgradeMode = priv.upgradeMode;
  world.modalOwnerSlot = priv.modalOwnerSlot;
  world.rerollCostOverride = priv.rerollCost;
  if (priv.modalOwnerSlot === me.slot) {
    world.upgradeChoices = priv.upgradeChoices.map((c): UpgradeOption => ({ ...c, apply: () => undefined }));
    world.bossWeaponOffer = priv.bossWeaponOffer;
    world.pendingWeaponOffer = priv.pendingWeaponOffer;
  } else {
    world.upgradeChoices = [];
  }
}

// ---------------------------------------------------------------------------------------------
// Effects: host -> clients as tiny events, replayed on the client's own bus so the existing
// audio / camera / hit-stop reactions fire exactly as they do in single player.
// ---------------------------------------------------------------------------------------------

const FX_CAPS: Record<string, number> = { shot: 8, hit: 10, kill: 8, melee: 4, explosion: 5, enemy_attack: 6 };

/** Keeps a snapshot's effect list bounded so a 6-player firefight cannot bloat the packet. */
export function capFxEvents(events: NetFxEvent[]): NetFxEvent[] {
  const counts: Record<string, number> = {};
  const out: NetFxEvent[] = [];
  for (const ev of events) {
    const cap = FX_CAPS[ev.type] ?? 4;
    counts[ev.type] = (counts[ev.type] ?? 0) + 1;
    if (counts[ev.type] <= cap) out.push(ev);
  }
  return out;
}

export function applyNetFx(world: World, ev: NetFxEvent): void {
  const x = ev.x ?? 0;
  const y = ev.y ?? 0;
  switch (ev.type) {
    case 'shot': {
      const angle = ev.angle ?? 0;
      const color = world.getPlayerBySlot(ev.slot ?? -1)?.appearance.visorColor ?? '#38bdf8';
      world.spawnMuzzleFlash(x + Math.cos(angle) * 20, y + Math.sin(angle) * 20, angle, color);
      world.bus.emit('shotFired', { x, y, angle, weapon: ev.weapon ?? 'flick' });
      break;
    }
    case 'melee':
      world.spawnSlashEffect(x, y, ev.angle ?? 0, 58, 2.1);
      world.bus.emit('meleeSwung', { x, y, angle: ev.angle ?? 0, hits: ev.hits ?? 0, deflected: ev.deflected ?? 0 });
      break;
    case 'ability':
      world.spawnShockwave(x, y, 190, '#a78bfa', 0.42);
      world.bus.emit('abilityUsed', { x, y, converted: ev.value ?? 0 });
      break;
    case 'reaction':
      world.spawnShockwave(x, y, 120, '#f97316', 0.34);
      world.bus.emit('elementalReaction', { x, y, kind: ev.kind === 'acid_burst' ? 'acid_burst' : 'thermal_shock' });
      break;
    case 'explosion': {
      const radius = ev.radius ?? 90;
      world.spawnShockwave(x, y, radius, '#f97316', 0.32);
      world.spawnParticles(x, y, '#fb923c', 14, 240, [2.4, 5]);
      world.addFloorDecal(x, y, 'scorch', '#09090b', radius * 0.4, 0.42);
      world.bus.emit('explosion', { x, y, radius, kind: (ev.kind as 'rocket') ?? 'rocket' });
      break;
    }
    case 'hit':
      world.spawnParticles(x, y, ev.isReflexCrit ? '#fde047' : '#e2e8f0', ev.isReflexCrit ? 9 : 4, 170);
      if ((ev.amount ?? 0) > 0) {
        world.spawnFloatingText(x, y - 18, String(Math.round(ev.amount ?? 0)), ev.isReflexCrit ? '#fde047' : '#f8fafc', ev.isReflexCrit ? 1.2 : 0.9);
      }
      world.bus.emit('enemyHit', {
        enemyId: -1,
        damage: ev.amount ?? 0,
        x,
        y,
        isReflexCrit: Boolean(ev.isReflexCrit),
      });
      break;
    case 'kill':
      world.spawnParticles(x, y, ev.isBoss ? '#fde047' : '#f43f5e', ev.isBoss ? 40 : ev.isElite ? 22 : 12, 260, [2.2, 5]);
      world.spawnShockwave(x, y, ev.isBoss ? 160 : 60, '#f8fafc', 0.3);
      world.bus.emit('enemyKilled', {
        enemyId: -1,
        archetype: ev.archetype ?? 'feinter',
        x,
        y,
        scoreAwarded: 0,
        isBoss: Boolean(ev.isBoss),
        isElite: Boolean(ev.isElite),
      });
      break;
    case 'dash':
      world.spawnDashGhost(x, y, ev.angle ?? 0, world.getPlayerBySlot(ev.slot ?? -1)?.appearance.visorColor ?? '#38bdf8');
      world.bus.emit('playerDashed', { x, y, dirX: ev.dirX ?? 0, dirY: ev.dirY ?? 0 });
      break;
    case 'hurt':
      world.spawnParticles(x, y, '#f43f5e', 14, 250);
      world.bus.emit('playerDamaged', { amount: ev.amount ?? 1, remainingHp: ev.value ?? 0, slot: ev.slot });
      break;
    case 'pickup':
      world.spawnParticles(x, y, ev.kind === 'mana' ? '#38bdf8' : ev.kind === 'vitality' ? '#10b981' : '#f59e0b', 7, 140);
      world.bus.emit('pickupCollected', {
        kind: (ev.kind as 'shard' | 'vitality' | 'mana') ?? 'shard',
        value: ev.value ?? 1,
        x,
        y,
      });
      break;
    case 'clear':
      world.bus.emit('roomCleared', {
        roomNumber: world.room.roomNumber,
        floorNumber: world.room.floorNumber,
        isBossRoom: Boolean(ev.isBossRoom),
      });
      break;
    case 'boss_phase':
      world.spawnShockwave(x, y, 220, '#f43f5e', 0.5);
      world.bus.emit('bossPhaseChanged', { x, y, phase: ev.phase ?? 2 });
      break;
    case 'enemy_attack':
      world.bus.emit('enemyAttack', {
        enemyId: -1,
        archetype: ev.archetype ?? 'feinter',
        x,
        y,
        variant: ev.variant,
      });
      break;
    case 'shield_break':
      world.spawnParticles(x, y, '#7dd3fc', 12, 220);
      world.bus.emit('shieldBroken', { enemyId: -1, x, y });
      break;
    default:
      break;
  }
}

/** Hooks the host's bus so every gameplay event also becomes a compact FX record for the squad. */
export function bindHostFxCollector(world: World, sink: NetFxEvent[], isRecording: () => boolean): () => void {
  const push = (ev: NetFxEvent): void => {
    if (!isRecording()) return;
    if (sink.length < 120) sink.push(ev);
  };
  const bus = world.bus;
  const offs = [
    bus.on('shotFired', ({ x, y, angle, weapon }) => push({ type: 'shot', x: r1(x), y: r1(y), angle: r2(angle), weapon, slot: world.player.slot })),
    bus.on('meleeSwung', ({ x, y, angle, hits, deflected }) => push({ type: 'melee', x: r1(x), y: r1(y), angle: r2(angle), hits, deflected })),
    bus.on('abilityUsed', ({ x, y, converted }) => push({ type: 'ability', x: r1(x), y: r1(y), value: converted })),
    bus.on('elementalReaction', ({ x, y, kind }) => push({ type: 'reaction', x: r1(x), y: r1(y), kind })),
    bus.on('explosion', ({ x, y, radius, kind }) => push({ type: 'explosion', x: r1(x), y: r1(y), radius, kind })),
    bus.on('enemyHit', ({ x, y, damage, isReflexCrit }) => push({ type: 'hit', x: r1(x), y: r1(y), amount: damage, isReflexCrit })),
    bus.on('enemyKilled', ({ x, y, archetype, isBoss, isElite }) => push({ type: 'kill', x: r1(x), y: r1(y), archetype, isBoss, isElite })),
    bus.on('playerDashed', ({ x, y, dirX, dirY }) =>
      push({ type: 'dash', x: r1(x), y: r1(y), dirX: r2(dirX), dirY: r2(dirY), angle: r2(Math.atan2(dirY, dirX)), slot: world.player.slot }),
    ),
    bus.on('playerDamaged', ({ amount, remainingHp, slot }) => {
      const p = world.getPlayerBySlot(slot ?? world.player.slot);
      push({ type: 'hurt', x: r1(p?.x ?? 0), y: r1(p?.y ?? 0), amount, value: remainingHp, slot });
    }),
    bus.on('pickupCollected', ({ x, y, kind, value }) => push({ type: 'pickup', x: r1(x), y: r1(y), kind, value })),
    bus.on('roomCleared', ({ isBossRoom }) => push({ type: 'clear', isBossRoom })),
    bus.on('bossPhaseChanged', ({ x, y, phase }) => push({ type: 'boss_phase', x: r1(x), y: r1(y), phase })),
    bus.on('enemyAttack', ({ x, y, archetype, variant }) => push({ type: 'enemy_attack', x: r1(x), y: r1(y), archetype, variant })),
    bus.on('shieldBroken', ({ x, y }) => push({ type: 'shield_break', x: r1(x), y: r1(y) })),
  ];
  return () => {
    for (const off of offs) off();
  };
}
