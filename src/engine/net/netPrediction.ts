import {
  clampEntityToArena,
  resolveCircleVsCircle,
  resolveCircleVsRect,
  type World,
} from '../../core/World';
import type { PlayerEntity, PlayerInputCommand } from '../../core/types';
import { getTiredDashMult, getTiredSpeedMult, isSeatedInDescent } from '../../systems/descentState';
import { getEffectiveDashCooldown } from '../../systems/RelicSystem';
import { getExpandedRelicStats, hasAnchorRule } from '../../systems/relicExpandedHooks';
import { stepMovementInertia } from '../../systems/movementFeel';

const DASH_DURATION = 0.14;
const MAX_PENDING_INPUTS = 128;
const HARD_SNAP_DIST = 96;
const MICRO_ERROR_EPSILON = 0.5;
const ERROR_DECAY_RATE = 18;

export interface PendingPredictedInput {
  seq: number;
  dt: number;
  moveX: number;
  moveY: number;
  aimAngle: number;
  hasExplicitAim: boolean;
  dashPressed: boolean;
}

export interface AuthoritativePlayerMotion {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  hp: number;
  dashTimer: number;
  dashCooldownTimer: number;
  dashDirX?: number;
  dashDirY?: number;
  freezeTimer: number;
  trackingActive: boolean;
  commitmentSlowTimer?: number;
  lastProcessedSeq?: number;
}

export interface ReconcileResult {
  errorPx: number;
  hardSnapped: boolean;
  replayedInputs: number;
}

/**
 * Simulates one deterministic fixed-timestep locomotion step for the local guest player.
 * Mirrors MovementSystem.ts kinematics and arena collisions without mutating enemies, damage, or drops.
 */
export function simulatePredictedStep(
  world: World,
  player: PlayerEntity,
  input: Pick<PendingPredictedInput, 'moveX' | 'moveY' | 'aimAngle' | 'hasExplicitAim' | 'dashPressed'>,
  dt: number,
): boolean {
  player.prevX = player.x;
  player.prevY = player.y;

  if (player.dashCooldownTimer > 0) {
    player.dashCooldownTimer = Math.max(0, player.dashCooldownTimer - dt);
  }
  if (player.freezeTimer > 0) {
    player.freezeTimer = Math.max(0, player.freezeTimer - dt);
  }

  if (player.hp <= 0) {
    player.vx *= 0.85;
    player.vy *= 0.85;
    return false;
  }

  if (input.hasExplicitAim && Number.isFinite(input.aimAngle)) {
    player.aimAngle = input.aimAngle;
  }

  // Against the wall: the host says when the legs are his again.
  if (isSeatedInDescent(world, player.slot)) {
    player.vx = 0;
    player.vy = 0;
    player.dashTimer = 0;
    return false;
  }

  let dashed = false;
  const dashDisabled = hasAnchorRule(player, 'no_dash_double_shot');
  if (!dashDisabled && player.dashTimer <= 0 && player.dashCooldownTimer <= 0 && input.dashPressed) {
    const hasMove = Math.abs(input.moveX) > 0.01 || Math.abs(input.moveY) > 0.01;
    player.dashDirX = hasMove ? input.moveX : Math.cos(player.aimAngle);
    player.dashDirY = hasMove ? input.moveY : Math.sin(player.aimAngle);
    player.dashTimer = DASH_DURATION;
    player.dashCooldownTimer = getEffectiveDashCooldown(player) * getTiredDashMult(world, player.slot);
    dashed = true;
  }

  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    const dashSpeedMult = player.buildSnapshot?.dashSpeedMult ?? 1;
    player.vx = player.dashDirX * player.stats.dashSpeed * dashSpeedMult;
    player.vy = player.dashDirY * player.stats.dashSpeed * dashSpeedMult;
  } else {
    const trackFactor = player.trackingActive ? 0.84 : 1.0;
    const chillFactor = player.freezeTimer > 0 ? 0.65 : 1.0;
    const commitFactor = (player.commitmentSlowTimer ?? 0) > 0 ? 0.8 : 1.0;
    const rpgMove = player.buildSnapshot?.moveSpeedPct ?? player.rpgBonuses?.moveSpeedPct ?? 0;
    const relicSpeedMult = 1 + getExpandedRelicStats(player).moveSpeedPct + rpgMove;
    const speed = player.stats.moveSpeed * relicSpeedMult * trackFactor * chillFactor * commitFactor * getTiredSpeedMult(world, player.slot);
    const targetVx = input.moveX * speed;
    const targetVy = input.moveY * speed;
    const step = stepMovementInertia(player.vx, player.vy, targetVx, targetVy, dt);
    player.vx = step.vx;
    player.vy = step.vy;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.walkDistance += Math.hypot(player.x - player.prevX, player.y - player.prevY);

  resolvePlayerRoomCollisions(world, player);
  if ((player.commitmentSlowTimer ?? 0) > 0) {
    player.commitmentSlowTimer = Math.max(0, (player.commitmentSlowTimer ?? 0) - dt);
  }
  return dashed;
}

function resolvePlayerRoomCollisions(world: World, player: PlayerEntity): void {
  const room = world.room;
  for (let i = 0; i < room.wallBlocks.length; i++) {
    resolveCircleVsRect(player, room.wallBlocks[i]);
  }
  for (let i = 0; i < room.obstacles.length; i++) {
    resolveCircleVsRect(player, room.obstacles[i]);
  }
  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (!h.detonated) resolveCircleVsCircle(player, h);
  }
  if (room.bonusAltar) {
    resolveCircleVsCircle(player, { x: room.bonusAltar.x, y: room.bonusAltar.y, radius: 26 });
  }
  if (room.gashapon) {
    resolveCircleVsCircle(player, { x: room.gashapon.x, y: room.gashapon.y, radius: 26 });
  }
  if (room.challengeObelisk) {
    resolveCircleVsCircle(player, { x: room.challengeObelisk.x, y: room.challengeObelisk.y, radius: 26 });
  }
  if (room.npc) {
    resolveCircleVsCircle(player, { x: room.npc.x, y: room.npc.y, radius: 24 });
  }
  if (room.narrativeLandmark) {
    resolveCircleVsCircle(player, {
      x: room.narrativeLandmark.x,
      y: room.narrativeLandmark.y,
      radius: room.narrativeLandmark.radius,
    });
  }
  clampEntityToArena(player, room);
}

/**
 * Guest-side movement/dash predictor with a bounded unacknowledged input ring-buffer
 * and smooth authoritative reconciliation against host snapshots.
 */
export class ClientPredictor {
  private nextSeq = 0;
  private lastAckSeq = 0;
  private pending: PendingPredictedInput[] = [];
  private smoothOffsetX = 0;
  private smoothOffsetY = 0;
  private lastHp = -1;
  private lastErrorPx = 0;
  private localDashFxAt = -10;
  private localShotFxAt = -10;
  private localFireCooldown = 0;

  public reset(): void {
    this.pending.length = 0;
    this.smoothOffsetX = 0;
    this.smoothOffsetY = 0;
    this.lastHp = -1;
    this.lastErrorPx = 0;
    this.localDashFxAt = -10;
    this.localShotFxAt = -10;
    this.localFireCooldown = 0;
  }

  public getPendingCount(): number {
    return this.pending.length;
  }

  public getLastAckSeq(): number {
    return this.lastAckSeq;
  }

  public getLastErrorPx(): number {
    return this.lastErrorPx;
  }

  /**
   * Tags an outbound input command with the next sequence number, buffers it,
   * and immediately predicts local player movement at 60 Hz.
   */
  public recordAndPredict(
    world: World,
    player: PlayerEntity,
    cmd: PlayerInputCommand,
    dt: number,
  ): { seq: number; dashed: boolean } {
    const seq = ++this.nextSeq;
    cmd.seq = seq;
    cmd.dt = dt;

    let mx = Number.isFinite(cmd.moveX) ? Math.max(-1, Math.min(1, cmd.moveX)) : 0;
    let my = Number.isFinite(cmd.moveY) ? Math.max(-1, Math.min(1, cmd.moveY)) : 0;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    const entry: PendingPredictedInput = {
      seq,
      dt,
      moveX: mx,
      moveY: my,
      aimAngle: cmd.aimAngle,
      hasExplicitAim: cmd.hasExplicitAim,
      dashPressed: cmd.dashPressed,
    };
    this.pending.push(entry);
    if (this.pending.length > MAX_PENDING_INPUTS) {
      this.pending.splice(0, this.pending.length - MAX_PENDING_INPUTS);
    }

    // Remove temporary visual smoothing offset before advancing true physics state.
    player.x -= this.smoothOffsetX;
    player.y -= this.smoothOffsetY;

    const dashed = simulatePredictedStep(world, player, entry, dt);

    // Decay residual smoothing error and re-apply to visual coordinates.
    const decay = Math.exp(-ERROR_DECAY_RATE * dt);
    this.smoothOffsetX *= decay;
    this.smoothOffsetY *= decay;
    if (Math.abs(this.smoothOffsetX) < 0.05) this.smoothOffsetX = 0;
    if (Math.abs(this.smoothOffsetY) < 0.05) this.smoothOffsetY = 0;

    player.x += this.smoothOffsetX;
    player.y += this.smoothOffsetY;
    player.prevX += this.smoothOffsetX;
    player.prevY += this.smoothOffsetY;

    if (this.localFireCooldown > 0) {
      this.localFireCooldown = Math.max(0, this.localFireCooldown - dt);
    }

    return { seq, dashed };
  }

  /**
   * Reconciles the local player against an authoritative host snapshot and replays
   * only the inputs strictly newer than `lastProcessedSeq`.
   */
  public reconcile(
    world: World,
    player: PlayerEntity,
    auth: AuthoritativePlayerMotion,
    forceHardSnap = false,
  ): ReconcileResult {
    const visualX = player.x;
    const visualY = player.y;

    const ackSeq = typeof auth.lastProcessedSeq === 'number' ? auth.lastProcessedSeq : this.lastAckSeq;
    if (ackSeq > this.lastAckSeq) {
      this.lastAckSeq = ackSeq;
    }

    // Discard confirmed inputs.
    if (this.pending.length > 0 && this.lastAckSeq > 0) {
      let keepFrom = 0;
      while (keepFrom < this.pending.length && this.pending[keepFrom].seq <= this.lastAckSeq) {
        keepFrom += 1;
      }
      if (keepFrom > 0) {
        this.pending.splice(0, keepFrom);
      }
    }

    const tookDamageOrRevived = this.lastHp >= 0 && (auth.hp < this.lastHp || (this.lastHp <= 0 && auth.hp > 0));
    this.lastHp = auth.hp;

    // Seed authoritative host kinematics.
    player.x = auth.x;
    player.y = auth.y;
    if (auth.vx !== undefined) player.vx = auth.vx;
    if (auth.vy !== undefined) player.vy = auth.vy;
    player.dashTimer = auth.dashTimer;
    player.dashCooldownTimer = auth.dashCooldownTimer;
    if (auth.dashDirX !== undefined) player.dashDirX = auth.dashDirX;
    if (auth.dashDirY !== undefined) player.dashDirY = auth.dashDirY;
    player.freezeTimer = auth.freezeTimer;
    player.trackingActive = auth.trackingActive;
    player.commitmentSlowTimer = auth.commitmentSlowTimer ?? 0;

    // Replay unacknowledged local inputs in strict sequence order.
    for (let i = 0; i < this.pending.length; i++) {
      const inp = this.pending[i];
      simulatePredictedStep(world, player, inp, inp.dt);
    }

    const errX = visualX - player.x;
    const errY = visualY - player.y;
    const errorPx = Math.hypot(errX, errY);
    this.lastErrorPx = errorPx;

    const hardSnap = forceHardSnap || tookDamageOrRevived || errorPx > HARD_SNAP_DIST;
    if (hardSnap || errorPx <= MICRO_ERROR_EPSILON) {
      this.smoothOffsetX = 0;
      this.smoothOffsetY = 0;
      if (hardSnap) {
        player.prevX = player.x;
        player.prevY = player.y;
      }
    } else {
      // Absorb micro-deviation into a smoothly decaying visual offset so motion never jitters.
      this.smoothOffsetX = errX;
      this.smoothOffsetY = errY;
      player.x = visualX;
      player.y = visualY;
    }

    return {
      errorPx,
      hardSnapped: hardSnap,
      replayedInputs: this.pending.length,
    };
  }

  /** Marks local immediate dash feedback so host echo doesn't double-play within 250ms. */
  public markLocalDashFx(clientClock: number): void {
    this.localDashFxAt = clientClock;
  }

  public shouldSkipHostDashFx(clientClock: number): boolean {
    return clientClock - this.localDashFxAt <= 0.25;
  }

  /** Checks whether immediate local shot feedback can trigger and stamps dedup window. */
  public tryTriggerLocalShotFx(clientClock: number, cooldownSec: number): boolean {
    if (this.localFireCooldown > 0) return false;
    this.localFireCooldown = Math.max(0.08, cooldownSec);
    this.localShotFxAt = clientClock;
    return true;
  }

  public shouldSkipHostShotFx(clientClock: number): boolean {
    return clientClock - this.localShotFxAt <= 0.25;
  }
}
