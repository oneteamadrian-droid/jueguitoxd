/**
 * Act 1 Squad Ally Runtime System (Ilsa — Escudera, Teo — Zapador):
 * - Max 1 active combat ally per run (simulated by solo/co-op host; guests mirror it from snapshots).
 * - Deterministic selection from run seed using a local SeededRng (never touches `world.rng` / `world.rngs`).
 * - Enemies can hurt it (`squadAllyWounds.ts`), but only the Stage 1-2 Breach decision can take it away for good.
 * - Ilsa: follows at 56px; every 6.5s in combat projects a 1.2s directional shield pulse (radius 72)
 *   destroying only non-heavy enemy projectiles (`!isHeavyTelegraphedEnemyProjectile`).
 * - Teo: follows at 64px; every 7.0s in combat lobs a timed satchel charge (0.7s fuse, radius 76,
 *   28 damage + 0.6s stun) at the nearest enemy.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { CampaignActId } from '../data/campaignActs';
import {
  ILSA_SHIELD_PULSE,
  isSquadAllyId,
  SQUAD_ALLY_IDS,
  SQUAD_ALLY_MAP,
  SQUAD_BREACH_DECISION,
  TEO_SATCHEL_CHARGE,
  type SquadAllyId,
} from '../data/squadAllies';
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { recordStoryFact } from '../core/narrative/storyFacts';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { EnemyEntity, Vec2 } from '../core/types';
import { clampEntityToArena, resolveCircleVsRect, type World } from '../core/World';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { SeededRng } from '../engine/SeededRng';
import { cutCorpsesInBlast } from './corpseRising';
import { isEchoWavering } from './echoWavering';
import { isPlayerChannelingMedkit, refillPlayerMedkits } from './medkitSystem';
import {
  createSquadAllyWound,
  sanitizeSquadAllyWound,
  type SquadAllyEntity,
  type SquadAllyRunState,
  type SquadBreachDecisionOutcome,
  type SquadSatchelCharge,
} from './squadAllyTypes';
import { refillSquadAllyForRoom } from './squadAllyWounds';
import { buildInitialOverwatchState, sanitizeOverwatchState } from './squadRosterSystem';
export { chooseActiveSquadAlly, getAct1SquadRoster, getOverwatchSquadAllyId, isAllyInAct1Squad, type Act1SquadRosterSnapshot, type SquadPointChoiceResult } from './squadRosterSystem';
import { isEnemyAutoTargetable, isEnemyPassiveDamageTarget } from './enemyTargetability';
import { isTruceHeld } from './truceState';
import { isHeavyTelegraphedEnemyProjectile } from './synergyDeployableNetwork';

export interface SquadBreachDecisionResult {
  readonly ok: boolean;
  readonly outcome: 'preserved' | 'sacrificed';
  readonly allyId: SquadAllyId | null;
}

/** Deterministic Act 1 ally selection that never consumes simulation RNG streams. */
export function selectAct1SquadAlly(
  seed: string,
  memory: Pick<NarrativeMemory, 'fallenAllies'>,
): SquadAllyId | null {
  const fallen = new Set(memory.fallenAllies);
  const available = SQUAD_ALLY_IDS.filter((id) => !fallen.has(id));
  if (available.length === 0) return null;
  if (available.length === 1) return available[0];
  const localRng = new SeededRng(`${seed.trim().toUpperCase()}:act1_squad_ally`);
  return available[localRng.int(0, available.length - 1)];
}

export function createSquadAllyEntity(id: SquadAllyId, x: number, y: number): SquadAllyEntity {
  const def = SQUAD_ALLY_MAP[id];
  return {
    id,
    faction: 'pacto',
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    radius: def.radius,
    facing: 0,
    bobPhase: 0,
    actionCooldown: 0.4,
    shieldPulseTimer: 0,
    shieldPulseAngle: 0,
  };
}

export function sanitizeSquadAllyRunState(raw: unknown): SquadAllyRunState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Partial<SquadAllyRunState>;
  const assignedAllyId = isSquadAllyId(r.assignedAllyId) ? r.assignedAllyId : null;
  const decision: SquadBreachDecisionOutcome =
    r.decision === 'preserved' || r.decision === 'sacrificed' ? r.decision : 'pending';
  const wound = sanitizeSquadAllyWound(r.wound);
  const rawAlly = r.activeAlly;
  let activeAlly: SquadAllyEntity | null = null;
  if (rawAlly && typeof rawAlly === 'object' && isSquadAllyId(rawAlly.id) && decision !== 'sacrificed' && wound.state !== 'retired') {
    const def = SQUAD_ALLY_MAP[rawAlly.id];
    const x = typeof rawAlly.x === 'number' && Number.isFinite(rawAlly.x) ? rawAlly.x : 0;
    const y = typeof rawAlly.y === 'number' && Number.isFinite(rawAlly.y) ? rawAlly.y : 0;
    activeAlly = {
      id: rawAlly.id,
      faction: 'pacto',
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      vy: 0,
      radius: def.radius,
      facing: typeof rawAlly.facing === 'number' && Number.isFinite(rawAlly.facing) ? rawAlly.facing : 0,
      bobPhase: typeof rawAlly.bobPhase === 'number' && Number.isFinite(rawAlly.bobPhase) ? rawAlly.bobPhase : 0,
      actionCooldown:
        typeof rawAlly.actionCooldown === 'number' && Number.isFinite(rawAlly.actionCooldown)
          ? Math.max(0, rawAlly.actionCooldown)
          : 0.4,
      shieldPulseTimer: 0,
      shieldPulseAngle: 0,
    };
  }
  return {
    assignedAllyId,
    activeAlly,
    wound,
    ...sanitizeOverwatchState(r, assignedAllyId),
    pendingCharges: [],
    decision,
    decisionPromptPending: Boolean(r.decisionPromptPending) && decision === 'pending' && activeAlly !== null,
    sacrificeDamageBonusPct:
      decision === 'sacrificed' ? SQUAD_BREACH_DECISION.sacrificeDamageBonusPct : 0,
    preserveCooldownMult:
      decision === 'preserved' ? SQUAD_BREACH_DECISION.preserveCooldownMult : 1,
  };
}

/** Recruits 1 Act 1 squad ally at Stage 1 Room 1 entry (solo & co-op host only). */
export function recruitAct1SquadAlly(
  world: World,
  actId: CampaignActId,
  stageIndex: number,
  storage?: RunSaveStorageLike | null,
): SquadAllyRunState | null {
  if (world.netRole === 'client') return null;
  if (actId !== 'act_1_bastion' || stageIndex !== 1) return world.runtime.squadAlly;
  if (world.runtime.squadAlly) return world.runtime.squadAlly;

  const memory = getNarrativeMemory(storage);
  const chosenId = selectAct1SquadAlly(world.seed, memory);
  const lead = world.players[0] ?? world.player;
  const spawnX = (lead?.x ?? world.room.playerSpawn.x) + 46;
  const spawnY = (lead?.y ?? world.room.playerSpawn.y) + 12;

  const state: SquadAllyRunState = {
    assignedAllyId: chosenId,
    activeAlly: chosenId ? createSquadAllyEntity(chosenId, spawnX, spawnY) : null,
    wound: createSquadAllyWound(chosenId !== null && memory.bandagedAllies.includes(chosenId)),
    ...buildInitialOverwatchState(chosenId, memory),
    pendingCharges: [],
    decision: 'pending',
    decisionPromptPending: false,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 1,
  };
  world.runtime.squadAlly = state;
  if (state.activeAlly) clampEntityToArena(state.activeAlly, world.room);
  return state;
}

/** Places the active ally beside the lead player on room transitions and clears transient combat timers. */
export function repositionSquadAllyAtSpawn(world: World): void {
  const st = world.runtime.squadAlly;
  if (!st) return;
  st.pendingCharges = [];
  const ally = st.activeAlly;
  if (!ally) return;
  const lead = world.players[0] ?? world.player;
  const def = SQUAD_ALLY_MAP[ally.id];
  ally.x = lead.x + Math.round(def.followOffsetPx * 0.8);
  ally.y = lead.y + 12;
  clampEntityToArena(ally, world.room);
  ally.prevX = ally.x;
  ally.prevY = ally.y;
  ally.vx = 0;
  ally.vy = 0;
  ally.shieldPulseTimer = 0;
}

/** Entering a room, as opposed to resuming a save in the middle of one: only this gives aguante back. */
export function enterRoomWithSquadAlly(world: World): void {
  repositionSquadAllyAtSpawn(world);
  refillSquadAllyForRoom(world);
}

export function getActiveSquadAllyId(world: World): SquadAllyId | null {
  return world.runtime.squadAlly?.activeAlly?.id ?? null;
}

export function getSquadSacrificeDamageBonusPct(world: World): number {
  const st = world.runtime.squadAlly;
  if (!st || st.decision !== 'sacrificed') return 0;
  return st.sacrificeDamageBonusPct;
}

/**
 * Marks the Stage 1-2 breach decision pending once when Act 1 stageIndex 2 exit is cleared.
 * Nobody can be asked to hold the door from the floor, nor after leaving: then the squad just goes through.
 */
export function markSquadBreachOnStageRoomCleared(world: World): boolean {
  const graph = world.runtime.stageGraph;
  const st = world.runtime.squadAlly;
  if (!graph || !st || !st.activeAlly || st.wound.state !== 'active') return false;
  if (st.decision !== 'pending' || st.decisionPromptPending) return false;
  if (graph.actId !== 'act_1_bastion' || graph.stageIndex !== 2) return false;
  const node = graph.nodes[graph.currentNodeId];
  if (!node?.isStageExit) return false;
  st.decisionPromptPending = true;
  return true;
}

export function shouldOpenSquadBreachDecision(world: World): boolean {
  const st = world.runtime.squadAlly;
  return Boolean(st?.activeAlly && st.wound.state === 'active' && st.decision === 'pending' && st.decisionPromptPending);
}

/** Resolves "La Puerta del Bastión" (Preserve vs Sacrifice) and records the outcome in NarrativeMemory. */
export function resolveSquadBreachDecision(
  world: World,
  outcome: 'preserved' | 'sacrificed',
  storage?: RunSaveStorageLike | null,
): SquadBreachDecisionResult {
  if (world.netRole === 'client') {
    return { ok: false, outcome, allyId: null };
  }
  const st = world.runtime.squadAlly;
  if (!st || st.decision !== 'pending' || !st.activeAlly || st.wound.state !== 'active') {
    if (st) st.decisionPromptPending = false;
    return { ok: false, outcome, allyId: st?.assignedAllyId ?? null };
  }
  const allyId = st.activeAlly.id;
  st.decision = outcome;
  st.decisionPromptPending = false;
  recordStoryFact(world, outcome === 'preserved' ? 'act1.gate.preserved' : 'act1.gate.sacrificed', storage);
  for (let i = 0; i < world.players.length; i++) {
    if (world.players[i].hp > 0) refillPlayerMedkits(world, world.players[i], 1, 'compuerta_gift');
  }

  if (outcome === 'preserved') {
    st.preserveCooldownMult = SQUAD_BREACH_DECISION.preserveCooldownMult;
    st.sacrificeDamageBonusPct = 0;
    const reducedCd = SQUAD_ALLY_MAP[allyId].abilityCooldownSec * st.preserveCooldownMult;
    if (st.activeAlly.actionCooldown > reducedCd) st.activeAlly.actionCooldown = reducedCd;
    const local = world.getLocalPlayer();
    emitCombatPresentationFx(world, { type: 'breach_preserved', x: local.x, y: local.y, kind: allyId });
    return { ok: true, outcome, allyId };
  }

  // Sacrificed: immediately remove ally, record fallenAllies, full heal + 25% additive weapon damage
  st.activeAlly = null;
  st.pendingCharges = [];
  st.preserveCooldownMult = 1;
  st.sacrificeDamageBonusPct = SQUAD_BREACH_DECISION.sacrificeDamageBonusPct;

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp > 0) {
      p.hp = p.maxHp;
      p.trailHp = p.maxHp;
    }
  }

  const mem = getNarrativeMemory(storage);
  if (!mem.fallenAllies.includes(allyId)) {
    const bandagedAllies = mem.bandagedAllies.filter((id) => id !== allyId);
    updateNarrativeMemory({ fallenAllies: [...mem.fallenAllies, allyId], bandagedAllies }, storage);
  }

  const local = world.getLocalPlayer();
  emitCombatPresentationFx(world, { type: 'breach_sacrificed', x: local.x, y: local.y });
  return { ok: true, outcome, allyId };
}

/** Records a preserved Act 1 ally into `NarrativeMemory.savedAllies` when Act 1 is cleared. */
export function recordSquadAllyActCleared(
  world: World,
  actOrder: number,
  storage?: RunSaveStorageLike | null,
): SquadAllyId | null {
  if (world.netRole === 'client' || actOrder !== 1) return null;
  const st = world.runtime.squadAlly;
  if (!st || st.decision !== 'preserved' || !st.assignedAllyId) return null;
  const allyId = st.assignedAllyId;
  const mem = getNarrativeMemory(storage);
  if (!mem.savedAllies.includes(allyId)) {
    updateNarrativeMemory({ savedAllies: [...mem.savedAllies, allyId] }, storage);
  }
  return allyId;
}

function findNearestLivingEnemy(world: World, x: number, y: number): EnemyEntity | null {
  let nearest: EnemyEntity | null = null;
  let nearestDist = Infinity;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.hp <= 0 || !isEnemyAutoTargetable(e) || isEchoWavering(e) || isTruceHeld(e)) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = e;
    }
  }
  return nearest;
}

function hasActiveEnemyProjectile(world: World): boolean {
  let found = false;
  world.projectiles.forEachActive((p) => {
    if (p.owner === 'enemy' && p.active) found = true;
  });
  return found;
}

function sweepIlsaShieldPulse(world: World, ally: SquadAllyEntity): number {
  let cleared = 0;
  const r = ILSA_SHIELD_PULSE.radius;
  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'enemy' || !proj.active) return;
    if (isHeavyTelegraphedEnemyProjectile(proj)) return;
    if (Math.hypot(proj.x - ally.x, proj.y - ally.y) > r + proj.radius) return;
    const px = proj.x;
    const py = proj.y;
    world.projectiles.release(proj);
    emitCombatPresentationFx(world, { type: 'ally_shield_block', x: px, y: py });
    cleared += 1;
  });
  return cleared;
}

function detonateTeoSatchelCharge(world: World, charge: SquadSatchelCharge): void {
  emitCombatPresentationFx(world, { type: 'ally_blast', x: charge.targetX, y: charge.targetY, radius: charge.radius });
  cutCorpsesInBlast(world, charge.targetX, charge.targetY, charge.radius);
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.hp <= 0 || !isEnemyPassiveDamageTarget(e) || isEchoWavering(e) || isTruceHeld(e)) continue;
    const dx = e.x - charge.targetX;
    const dy = e.y - charge.targetY;
    const dist = Math.hypot(dx, dy);
    if (dist > charge.radius + e.radius) continue;
    e.stunTimer = Math.max(e.stunTimer ?? 0, charge.stunSec);
    const nx = dist > 0.1 ? dx / dist : 0;
    const ny = dist > 0.1 ? dy / dist : -1;
    world.damageEnemy(e, charge.damage, nx * 160, ny * 160, false);
    if (!e.dying) e.stunTimer = Math.max(e.stunTimer ?? 0, charge.stunSec);
  }
}

/** A satchel already in the air goes off even if the room was just cleared or its owner is on the floor. */
function tickSatchelCharges(world: World, charges: SquadSatchelCharge[], dt: number): void {
  for (let i = charges.length - 1; i >= 0; i--) {
    const ch = charges[i];
    ch.fuseRemaining -= dt;
    if (ch.fuseRemaining <= 0) {
      charges.splice(i, 1);
      detonateTeoSatchelCharge(world, ch);
    }
  }
}

/** Walks to its place beside somebody: soft start, soft stop and never through a wall. */
export function followAnchor(
  world: World,
  body: Pick<SquadAllyEntity, 'x' | 'y' | 'vx' | 'vy' | 'radius' | 'facing'>,
  anchor: Vec2,
  dt: number,
): void {
  const dx = anchor.x - body.x;
  const dy = anchor.y - body.y;
  const dist = Math.hypot(dx, dy);

  if (dist > 10) {
    const speed = Math.min(340, dist * 5.6);
    body.vx += ((dx / dist) * speed - body.vx) * Math.min(1, dt * 8.5);
    body.vy += ((dy / dist) * speed - body.vy) * Math.min(1, dt * 8.5);
    body.facing = Math.atan2(dy, dx);
  } else {
    body.vx *= 0.85;
    body.vy *= 0.85;
  }

  body.x += body.vx * dt;
  body.y += body.vy * dt;
  for (let i = 0; i < world.room.wallBlocks.length; i++) {
    resolveCircleVsRect(body, world.room.wallBlocks[i]);
  }
  for (let i = 0; i < world.room.obstacles.length; i++) {
    resolveCircleVsRect(body, world.room.obstacles[i]);
  }
  clampEntityToArena(body, world.room);
}

/** Ticks the active Act 1 squad ally movement, Ilsa shield pulse, and Teo satchel charges. */
export function updateSquadAllySystem(world: World, dt: number): void {
  const st = world.runtime.squadAlly;
  const player = world.player;
  if (!st || !st.activeAlly || !player || player.hp <= 0) return;

  const ally = st.activeAlly;
  const def = SQUAD_ALLY_MAP[ally.id];
  ally.prevX = ally.x;
  ally.prevY = ally.y;
  tickSatchelCharges(world, st.pendingCharges, dt);
  if (st.wound.state !== 'active') return;
  ally.bobPhase += dt * 6.8;
  if (ally.actionCooldown > 0) ally.actionCooldown = Math.max(0, ally.actionCooldown - dt);

  const nearest = findNearestLivingEnemy(world, ally.x, ally.y);
  const coveringMedkit = isPlayerChannelingMedkit(world, player.slot);
  ally.coverStanceActive = coveringMedkit;
  if (coveringMedkit) {
    // Shift into a protective cover stance right between Tres and the nearest threat
    const coverAngle = nearest
      ? Math.atan2(nearest.y - player.y, nearest.x - player.x)
      : player.aimAngle;
    followAnchor(world, ally, {
      x: player.x + Math.cos(coverAngle) * 38,
      y: player.y + Math.sin(coverAngle) * 38,
    }, dt);
    ally.facing = coverAngle;
  } else {
    // Follow beside the lead player opposite the companion pet orbit
    const orbitAngle = player.aimAngle - Math.PI * 0.72;
    followAnchor(world, ally, {
      x: player.x + Math.cos(orbitAngle) * def.followOffsetPx,
      y: player.y + Math.sin(orbitAngle) * def.followOffsetPx,
    }, dt);
  }

  const inCombat = !world.room.isBonusRoom && (nearest !== null || hasActiveEnemyProjectile(world));
  const cdMult = st.decision === 'preserved' ? st.preserveCooldownMult : 1;

  if (ally.id === 'ilsa') {
    if (coveringMedkit && (inCombat || ally.shieldPulseTimer <= 0)) {
      ally.shieldPulseTimer = Math.max(ally.shieldPulseTimer, 0.35);
      ally.shieldPulseAngle = nearest
        ? Math.atan2(nearest.y - ally.y, nearest.x - ally.x)
        : player.aimAngle;
      ally.facing = ally.shieldPulseAngle;
    } else if (inCombat && ally.actionCooldown <= 0) {
      ally.actionCooldown = ILSA_SHIELD_PULSE.cooldownSec * cdMult;
      ally.shieldPulseTimer = ILSA_SHIELD_PULSE.durationSec;
      ally.shieldPulseAngle = nearest
        ? Math.atan2(nearest.y - ally.y, nearest.x - ally.x)
        : player.aimAngle;
      ally.facing = ally.shieldPulseAngle;
      emitCombatPresentationFx(world, { type: 'ally_shield', x: ally.x, y: ally.y, radius: ILSA_SHIELD_PULSE.radius });
    }
    if (ally.shieldPulseTimer > 0) {
      ally.shieldPulseTimer = Math.max(0, ally.shieldPulseTimer - dt);
      sweepIlsaShieldPulse(world, ally);
    }
  } else if (ally.id === 'teo') {
    if (coveringMedkit && ally.actionCooldown > 0) {
      ally.actionCooldown = Math.max(0, ally.actionCooldown - dt);
    }
    if (inCombat && nearest && ally.actionCooldown <= 0) {
      ally.actionCooldown = TEO_SATCHEL_CHARGE.cooldownSec * cdMult;
      ally.facing = Math.atan2(nearest.y - ally.y, nearest.x - ally.x);
      st.pendingCharges.push({
        startX: ally.x,
        startY: ally.y,
        targetX: nearest.x,
        targetY: nearest.y,
        fuseRemaining: TEO_SATCHEL_CHARGE.fuseSec,
        fuseTotal: TEO_SATCHEL_CHARGE.fuseSec,
        radius: TEO_SATCHEL_CHARGE.radius,
        damage: TEO_SATCHEL_CHARGE.damage,
        stunSec: TEO_SATCHEL_CHARGE.stunSec,
      });
      emitCombatPresentationFx(world, { type: 'ally_charge', x: ally.x, y: ally.y });
    }
  }
}
