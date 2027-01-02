import { getCurrentStageNode } from '../expedition/stageRoomPersistence';
import { applyNetHubSnapshot } from '../hub/cityHubState';
import { applyNetWorldRegionSnapshot } from '../worldRegion/worldRegionNetSync';
import { applyCoopBossNetPayload } from '../../engine/net/coopBossCodec';
import { applyNetTacticalProps } from '../world/tacticalRoomProps';
import { createEnemy } from '../../entities/Enemy';
import { createPickup } from '../../entities/Pickup';
import { createPlayer } from '../../entities/Player';
import { initProjectile } from '../../entities/Projectile';
import { AdaptiveInterpolator, type TrackedRemoteEntity } from '../../engine/net/netInterpolation';
import type { ClientPredictor } from '../../engine/net/netPrediction';
import { SeededRng } from '../../engine/SeededRng';
import {
  ENEMY_STATUS_BITS,
  type EnemyEntity,
  type HazardEntity,
  type NetPrivateState,
  type NetWorldSnapshot,
  type PickupEntity,
  type PlayerEntity,
  type UpgradeOption,
} from '../types';
import type { World } from '../World';
import { invalidatePlayerStatCache } from '../combat/playerStatCache';
import { ensureDecisionWorldState } from '../../systems/decisionNodeRuntime';
import { applyNetPlayerSynergy, ensurePlayerSynergyRuntime } from '../../systems/synergyEvaluator';
import { applyNetPlayerAmmo } from './ammoNetSync';
import { applyNetEncounterSnapshot } from './snapshotEncounterApplier';

/** Per-client bookkeeping used to interpolate remote entities and reconcile snapshots. */
export class ClientMirrorState {
  public readonly interpolator = new AdaptiveInterpolator();
  public readonly tracked: Map<string, TrackedRemoteEntity>;
  public projectiles = new Map<number, ReturnType<World['spawnProjectile']>>();
  public lastSnapshotTime = 0;
  public lastRoomSerial = -1;
  public privateState: NetPrivateState | null = null;

  constructor() {
    this.tracked = this.interpolator.tracked;
  }
}

/** Call once per client fixed tick (60 Hz): evaluates adaptive interpolation for remote entities. */
export function stepClientInterpolation(
  state: ClientMirrorState,
  now: number,
  netMetrics?: { rttMs: number; jitterMs: number },
): void {
  if (netMetrics) {
    state.interpolator.updateNetworkMetrics(netMetrics.rttMs, netMetrics.jitterMs);
  }
  state.interpolator.step(now);
}

export function applyNetSnapshot(
  world: World,
  snap: NetWorldSnapshot,
  state: ClientMirrorState,
  now: number,
  predictor?: ClientPredictor,
): void {
  const seen = new Set<string>();
  const interp = state.interpolator;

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
  if (snap.exitUnlocked && world.runtime.stageGraph) {
    const curNode = world.runtime.stageGraph.nodes[world.runtime.stageGraph.currentNodeId];
    if (curNode) {
      curNode.cleared = true;
      if (curNode.isStageExit) world.runtime.stageGraph.stageExitUnlocked = true;
    }
  }

  const sanct = snap.sanctuaryState;
  if (sanct) {
    const stageNode = getCurrentStageNode(world);
    if (stageNode && sanct.doorRewardClaimed) stageNode.doorRewardClaimed = true;
    if (world.room.bonusAltar && sanct.altarUsed !== undefined) world.room.bonusAltar.used = sanct.altarUsed;
    if (world.room.gashapon) {
      if (sanct.gashaponUses !== undefined) world.room.gashapon.usesLeft = sanct.gashaponUses;
      if (sanct.gashaponExploded !== undefined) world.room.gashapon.exploded = sanct.gashaponExploded;
    }
    if (world.room.challengeObelisk) {
      if (sanct.obeliskState) world.room.challengeObelisk.state = sanct.obeliskState;
      if (sanct.obeliskWave !== undefined) world.room.challengeObelisk.currentWave = sanct.obeliskWave;
    }
    if (sanct.npc) world.room.npc = { ...sanct.npc };
    if (sanct.weaponDrop) world.room.weaponDrop = { ...sanct.weaponDrop };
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
  if (snap.hubState) applyNetHubSnapshot(world, snap.hubState);
  applyNetWorldRegionSnapshot(world, snap.worldRegion);
  applyCoopBossNetPayload(world, snap.coopBoss);
  if (snap.tacticalProps) applyNetTacticalProps(world, snap.tacticalProps);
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
  // Whoever left is not in the place any more.
  if (world.players.some((p) => p !== local && !snap.players.some((sp) => sp.slot === p.slot))) {
    world.players = world.players.filter((p) => p === local || snap.players.some((sp) => sp.slot === p.slot));
  }
  for (const sp of snap.players) {
    let p: PlayerEntity | null = world.getPlayerBySlot(sp.slot);
    if (!p) {
      p = createPlayer({ x: sp.x, y: sp.y }, { slot: sp.slot, name: sp.name, appearance: sp.appearance });
      world.players.push(p);
    }
    const isPredictedLocal = Boolean(predictor) && p === local;
    p.name = sp.name;
    if (!isPredictedLocal) {
      p.aimAngle = sp.aimAngle;
      p.dashTimer = sp.dashTimer;
      p.dashCooldownTimer = sp.dashCooldownTimer;
      p.freezeTimer = sp.freezeTimer;
      p.walkDistance = sp.walkDistance;
      p.trackingActive = sp.trackingActive;
    }
    p.hp = sp.hp;
    p.maxHp = sp.maxHp;
    p.trailHp = Math.max(p.trailHp > sp.hp ? p.trailHp : sp.hp, sp.hp);
    p.mana = sp.mana;
    p.maxMana = sp.maxMana;
    p.downed = sp.downed;
    p.reviveProgress = sp.reviveProgress;
    p.invulnTimer = sp.invulnTimer;
    p.hitFlashTimer = sp.hitFlashTimer;
    p.meleeCooldownTimer = sp.meleeCooldownTimer;
    p.abilityCooldownTimer = sp.abilityCooldownTimer;
    p.hyperReflexTimer = sp.hyperReflexTimer;
    p.poisonTimer = sp.poisonTimer;
    p.activeWeapon = sp.activeWeapon;
    p.unlockedWeapons = [...sp.unlockedWeapons];
    p.weaponLevels = { ...sp.weaponLevels };
    p.weaponKills = sp.weaponKills;
    p.weaponCooldowns = sp.weaponCooldowns ? { ...sp.weaponCooldowns } : {};
    p.appearance = sp.appearance;
    p.trackingBeamEndX = sp.trackingBeamEndX;
    p.trackingBeamEndY = sp.trackingBeamEndY;
    p.weaponCharge = sp.weaponCharge ?? 0;
    p.weaponCharging = (sp.weaponCharge ?? 0) > 0;
    p.beamHeat = sp.beamHeat ?? 0;
    if (sp.classId) p.classId = sp.classId;
    p.classSkillCooldownTimer = sp.classSkillCooldownTimer ?? 0;
    p.classShieldCharges = sp.classShieldCharges ?? 0;
    p.pressureLevel = sp.pressureLevel ?? 0;
    p.lockOnProgress = sp.lockOnProgress ?? 0;
    p.parryWindowTimer = sp.parryWindowTimer ?? 0;
    p.parryCooldown = sp.parryCooldown ?? 0;
    p.triggerHeat = sp.triggerHeat ?? 0;
    p.manaSpendPauseSec = sp.manaSpendPauseSec ?? 0;
    p.lowManaFlashTimer = sp.lowManaFlashTimer ?? 0;
    if (!isPredictedLocal) {
      p.commitmentSlowTimer = sp.commitmentSlowTimer ?? 0;
    }
    applyNetPlayerAmmo(world, p, sp.ammo, sp.reload);
    const synRt = ensurePlayerSynergyRuntime(world, sp.slot);
    if (sp.peakFantasyId && (sp.peakRemainingSec ?? 0) > 0) {
      synRt.activePeak = {
        fantasyId: sp.peakFantasyId,
        remainingSec: sp.peakRemainingSec ?? 0,
        durationSec: sp.peakDurationSec ?? 4.5,
        pulseAccum: 0,
      };
    } else if (p !== local) {
      synRt.activePeak = null;
    }

    if (isPredictedLocal && predictor) {
      predictor.reconcile(world, p, {
        x: sp.x,
        y: sp.y,
        vx: sp.vx,
        vy: sp.vy,
        hp: sp.hp,
        dashTimer: sp.dashTimer,
        dashCooldownTimer: sp.dashCooldownTimer,
        dashDirX: sp.dashDirX,
        dashDirY: sp.dashDirY,
        freezeTimer: sp.freezeTimer,
        trackingActive: sp.trackingActive,
        commitmentSlowTimer: sp.commitmentSlowTimer ?? 0,
        lastProcessedSeq: sp.lastProcessedSeq,
      });
    } else {
      interp.pushSample(seen, `p${sp.slot}`, p, sp.x, sp.y, now, { estimateVelocity: true });
    }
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
    e.isHeavyTelegraph = Boolean(se.isHeavyTelegraph);
    e.activeAffix = se.activeAffix;
    const sm = se.statusMask ?? 0;
    e.stunTimer = (sm & ENEMY_STATUS_BITS.STUN) !== 0 ? Math.max(e.stunTimer ?? 0, 0.25) : 0;
    e.fractureTimer = (sm & ENEMY_STATUS_BITS.FRACTURE) !== 0 ? Math.max(e.fractureTimer ?? 0, 0.25) : 0;
    e.burnTimer = (sm & ENEMY_STATUS_BITS.BURN) !== 0 ? Math.max(e.burnTimer ?? 0, 0.25) : 0;
    e.bleedTimer = (sm & ENEMY_STATUS_BITS.BLEED) !== 0 ? Math.max(e.bleedTimer ?? 0, 0.25) : 0;
    e.markTimer = (sm & ENEMY_STATUS_BITS.MARK) !== 0 ? Math.max(e.markTimer ?? 0, 0.25) : 0;
    e.stingerStacks = se.stingerStacks ?? 0;
    e.rpgAffix = se.rpgAffix;
    e.bossVariantId = se.bossVariantId;
    if (se.verbVisual) {
      const vv = se.verbVisual;
      e.telegraphTier = vv.telegraphTier;
      e.ruleAffixes = vv.ruleAffixes ? [...vv.ruleAffixes] : undefined;
      e.verbState = {
        ...(vv.shieldFacingAngle !== undefined ? { shieldFacingAngle: vv.shieldFacingAngle } : {}),
        ...(vv.shieldBrokenTimer !== undefined ? { shieldBrokenTimer: vv.shieldBrokenTimer } : {}),
        ...(vv.channelTimer !== undefined ? { channelTimer: vv.channelTimer } : {}),
        ...(vv.channelDuration !== undefined ? { channelDuration: vv.channelDuration } : {}),
        ...(vv.tetherTargetIds ? { tetherTargetIds: [...vv.tetherTargetIds] } : {}),
        ...(vv.phasedTimer !== undefined ? { phasedTimer: vv.phasedTimer } : {}),
        ...(vv.exposedTimer !== undefined ? { exposedTimer: vv.exposedTimer } : {}),
        ...(vv.primedBlastTimer !== undefined ? { primedBlastTimer: vv.primedBlastTimer } : {}),
        ...(vv.aegisOrbitAngle !== undefined ? { aegisOrbitAngle: vv.aegisOrbitAngle } : {}),
        ...(vv.gravityPullTimer !== undefined ? { gravityPullTimer: vv.gravityPullTimer } : {}),
        ...(vv.gravitySlashTimer !== undefined ? { gravitySlashTimer: vv.gravitySlashTimer } : {}),
        ...(vv.thermalVentWindup !== undefined ? { thermalVentWindup: vv.thermalVentWindup } : {}),
        ...(vv.reflectionPreview ? { reflectionPreview: { ...vv.reflectionPreview } } : {}),
      };
    } else {
      e.telegraphTier = undefined;
      e.ruleAffixes = undefined;
      e.verbState = undefined;
    }
    e.activeAffixState = se.activeAffixVisual
      ? {
          timer: 0,
          cooldown: 0,
          activeWindow: se.activeAffixVisual.activeWindow,
          windupTimer: se.activeAffixVisual.windupTimer ?? 0,
          facingAngle: se.activeAffixVisual.facingAngle,
          linkedIds: se.activeAffixVisual.linkedIds ? [...se.activeAffixVisual.linkedIds] : [],
          blinkTargetX: se.activeAffixVisual.blinkTargetX,
          blinkTargetY: se.activeAffixVisual.blinkTargetY,
        }
      : undefined;
    interp.pushSample(seen, `e${se.id}`, e, se.x, se.y, now, { estimateVelocity: !se.dying });
    nextEnemies.push(e);
  }
  world.enemies = nextEnemies;

  // --- projectiles ---
  const liveIds = new Set<number>();
  for (const sp of snap.projectiles) {
    liveIds.add(sp.id);
    let proj = state.projectiles.get(sp.id);
    if (!proj || !proj.active || proj.id !== sp.id) {
      const slot = world.projectiles.acquire();
      if (!slot) continue;
      proj = initProjectile(slot, {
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
    proj.isHeavyTelegraph = Boolean(sp.isHeavyTelegraph);
    proj.parryReflected = Boolean(sp.parryReflected);
    proj.overcharged = Boolean(sp.overcharged);
    proj.relicTint = sp.relicTint ?? null;
    proj.life = Math.max(proj.life, 0.5);
    interp.pushSample(seen, `j${sp.id}`, proj, sp.x, sp.y, now, { vx: sp.vx, vy: sp.vy });
  }
  for (const [id, proj] of state.projectiles) {
    if (!liveIds.has(id)) {
      world.projectiles.release(proj);
      state.projectiles.delete(id);
    }
  }

  // --- hazards ---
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
    interp.pushSample(seen, `k${sp.id}`, p, sp.x, sp.y, now, { estimateVelocity: true });
    return p;
  });

  world.statusZones = snap.statusZones.map((z) => ({ ...z }));
  world.classSkillZones = snap.classSkillZones
    ? snap.classSkillZones.map((z) => ({ ...z, flags: [...z.flags] }))
    : [];
  world.mortarTelegraphs = snap.mortarTelegraphs.map((m) => ({ ...m }));
  world.turrets = snap.turrets ? snap.turrets.map((t) => ({ ...t })) : [];
  world.bossBeams = snap.bossBeams ? snap.bossBeams.map((b) => ({ ...b })) : [];
  applyNetEncounterSnapshot(world, snap, interp, seen, now);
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
      interp.pushSample(seen, 'pet', world.pet, snap.pet.x, snap.pet.y, now, { estimateVelocity: true });
    }
  } else {
    world.pet = null;
  }

  interp.pruneUnseen(seen);
  state.lastSnapshotTime = now;
}

export function applyPrivateState(world: World, priv: NetPrivateState, state: ClientMirrorState): void {
  state.privateState = priv;
  const me = world.getLocalPlayer();
  if (priv.decisions) ensureDecisionWorldState(world).guestView = priv.decisions;
  if (priv.medkit) (world.runtime.medkitBySlot ??= {})[me.slot] = priv.medkit;
  me.stats = { ...priv.stats };
  me.synergies = { ...priv.synergies };
  if (priv.relics) {
    me.relics = { ...priv.relics };
    invalidatePlayerStatCache(me, 'all');
  }
  if (priv.relicOrder) me.relicOrder = [...priv.relicOrder];
  if (priv.synergy) applyNetPlayerSynergy(world, me.slot, priv.synergy);
  world.appliedUpgrades = [...priv.appliedUpgrades];
  world.upgradeMode = priv.upgradeMode;
  world.modalOwnerSlot = priv.modalOwnerSlot;
  world.rerollCostOverride = priv.rerollCost;
  if (priv.modalOwnerSlot === me.slot) {
    world.upgradeChoices = priv.upgradeChoices.map((c): UpgradeOption => ({ ...c }));
    world.bossWeaponOffer = priv.bossWeaponOffer;
    world.pendingWeaponOffer = priv.pendingWeaponOffer;
  } else {
    world.upgradeChoices = [];
  }
}
