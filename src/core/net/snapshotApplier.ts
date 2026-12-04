import { createEnemy } from '../../entities/Enemy';
import { createPickup } from '../../entities/Pickup';
import { createPlayer } from '../../entities/Player';
import { initProjectile } from '../../entities/Projectile';
import { SeededRng } from '../../engine/SeededRng';
import type {
  EnemyEntity,
  HazardEntity,
  NetPrivateState,
  NetWorldSnapshot,
  PickupEntity,
  PlayerEntity,
  UpgradeOption,
} from '../types';
import type { World } from '../World';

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
    if (world.room.secretWall && sanct.secretWallOpened !== undefined) {
      world.room.secretWall.opened = sanct.secretWallOpened;
    }
    if (world.room.narrativeLandmark && sanct.narrativeUsed !== undefined) {
      world.room.narrativeLandmark.used = sanct.narrativeUsed;
    }
  }
  if (snap.routeNodeId) world.route.currentNodeId = snap.routeNodeId;
  if (snap.visitedNodeIds) world.route.visitedNodeIds = [...snap.visitedNodeIds];
  if (snap.doorVote?.active) {
    world.doorVote = {
      active: true,
      timeLeftSec: snap.doorVote.timeLeftSec,
      votesBySlot: { ...snap.doorVote.votesBySlot },
      hostSlot: 0,
      options: (world.room.routeDoors ?? []).map((d) => d.id),
    };
  } else {
    world.doorVote = null;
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
    p.weaponCharge = sp.weaponCharge ?? 0;
    p.weaponCharging = (sp.weaponCharge ?? 0) > 0;
    p.beamHeat = sp.beamHeat ?? 0;
    if (sp.classId) p.classId = sp.classId;
    p.classSkillCooldownTimer = sp.classSkillCooldownTimer ?? 0;
    p.classShieldCharges = sp.classShieldCharges ?? 0;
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
    e.eliteAffix = se.eliteAffix;
    e.eliteTriggered = Boolean(se.eliteTriggered);
    e.isBoss = se.isBoss;
    e.bossArchetype = se.bossArchetype;
    e.bossName = se.bossName;
    e.bossPhase = se.bossPhase;
    e.phaseTransitionTimer = se.phaseTransitionTimer ?? 0;
    e.bossTelegraphKind = se.bossTelegraphKind;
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
  world.turrets = snap.turrets ? snap.turrets.map((t) => ({ ...t })) : [];
  world.bossBeams = snap.bossBeams ? snap.bossBeams.map((b) => ({ ...b })) : [];
  if (snap.roomMutator !== undefined) {
    world.room.mutator = snap.roomMutator;
  }
  if (snap.ambushWave === 1 || snap.ambushWave === 2) {
    world.encounter.ambushWave = snap.ambushWave;
    world.encounter.ambushTotalWaves = 2;
  }
  if (snap.bossTaunt) {
    world.encounter.bossTaunt = snap.bossTaunt;
    world.encounter.bossTauntTimer = Math.max(world.encounter.bossTauntTimer, 0.5);
  } else {
    world.encounter.bossTauntTimer = 0;
    world.encounter.bossTaunt = '';
  }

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
  if (priv.relics) me.relics = { ...priv.relics };
  if (priv.relicOrder) me.relicOrder = [...priv.relicOrder];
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
