/**
 * Wavering state of a named echo (Resonante with a name, or Fallen Echo). At 0 HP it does not die: for 4s it stands
 * still and harmless while the squad decides.
 * - Finish: any hit after the first 0.5s kills it with its normal death and loot.
 * - Recognize: holding Interact for 1.2s within 90px lets it rest for good.
 * - Timeout: it comes back with 25% HP and never wavers again.
 * It stays alive with 1 HP (`dying === false`), so the room cannot count as cleared meanwhile.
 * Solo/host authoritative; guests only read the replicated `EnemyEntity.echoName`.
 */
import type { EchoNameState } from '../core/narrative/echoNameTypes';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import type { EnemyEntity, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { ACT1_TEXTS, allyEchoNeedsFact } from '../data/act1Rooms';
import { ECHO_NAME_RULES, type EchoNameId } from '../data/echoNames';
import { isSquadAllyId } from '../data/squadAllies';
import { getPalette } from '../data/visualPalette';
import { hasStoryFact } from '../core/narrative/storyFacts';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import { isOrbOrRestHealingBlocked } from './decisionNodeEffects';
import { ensureEchoNamesRunState, recordRestedName, updateNamePlatePickup } from './echoNamesSystem';
import { releaseAttackToken } from './enemyAI/enemyAITactics';

/** Absorbs the rounding left after adding many frame steps to a timer. */
const TIMER_EPSILON = 1e-6;
const REVIVE_ATTACK_DELAY_SEC = 0.8;

/** Fallen Echoes carry their ally's name without needing any extra state. */
export function getEchoNameId(e: EnemyEntity): EchoNameId | null {
  return e.echoName?.nameId ?? e.fallenEchoAllyId ?? null;
}

export function isEchoWavering(e: EnemyEntity): boolean {
  return !e.dying && (e.echoName?.waverRemaining ?? 0) > 0;
}

/** First 0.5s of the wavering state: nothing can hurt it, so the blow that broke it never finishes it too. */
export function isEchoWaverShielded(e: EnemyEntity): boolean {
  if (!isEchoWavering(e)) return false;
  const elapsed = ECHO_NAME_RULES.waverSec - (e.echoName?.waverRemaining ?? 0);
  return elapsed < ECHO_NAME_RULES.waverGraceSec - TIMER_EPSILON;
}

export function isWaveringEchoInReach(world: World, at: Vec2): boolean {
  return world.enemies.some(
    (e) => isEchoWavering(e) && Math.hypot(e.x - at.x, e.y - at.y) <= ECHO_NAME_RULES.recognizeRangePx,
  );
}

/**
 * Records whether this player holds Interact, for the current tick only: whoever stops sending input (downed,
 * disconnected) never keeps a recognition going. Returns true while a wavering echo is in reach: Interact then
 * belongs to the recognition and must not trigger an attack.
 */
export function trackRecognizeInput(world: World, player: PlayerEntity, interactHeld: boolean): boolean {
  if (!isWaveringEchoInReach(world, player)) return false;
  if (interactHeld) ensureEchoNamesRunState(world).heldSlots.push(player.slot);
  return true;
}

export function clearAfflictions(e: EnemyEntity): void {
  e.poisonTimer = 0;
  e.poisonTickAccum = 0;
  e.burnTimer = 0;
  e.burnTickAccum = 0;
  e.bleedTimer = 0;
  e.bleedTickAccum = 0;
  e.freezeTimer = 0;
  e.stunTimer = 0;
  e.stingerStacks = 0;
  e.stingerTimer = 0;
}

function pinInPlace(e: EnemyEntity, st: EchoNameState): void {
  e.x = st.anchorX;
  e.y = st.anchorY;
  e.vx = 0;
  e.vy = 0;
}

/** Cancels every attack in progress, so nothing this enemy started can still hurt the squad. */
export function standDown(world: World, e: EnemyEntity): void {
  releaseAttackToken(world, e);
  e.attackState = 'idle';
  e.attackTimer = 0;
  e.telegraphTier = undefined;
  e.isHeavyTelegraph = false;
  e.shield = 0;
  const vs = e.verbState;
  if (vs) {
    vs.channelTimer = 0;
    vs.channelDuration = 0;
    vs.phasedTimer = 0;
    vs.killedByDetonation = false;
    if (vs.resonante) vs.resonante.channeling = false;
  }
  if (e.fallenEchoState) e.fallenEchoState.shieldTimer = 0;
  const fallen = world.runtime.fallenEcho;
  if (fallen) fallen.pendingCharges = fallen.pendingCharges.filter((c) => c.ownerEnemyId !== e.id);
}

/**
 * Called when an enemy is about to die. Returns true when it is a named echo that wavers instead (or that is still
 * inside its 0.5s grace). `standAt` moves it to safe ground when it fell where nobody could reach it.
 */
export function tryHoldEchoDeath(world: World, e: EnemyEntity, standAt?: Vec2): boolean {
  const nameId = getEchoNameId(e);
  if (e.dying || !nameId || world.netRole === 'client') return false;
  if (isEchoWaverShielded(e)) {
    e.hp = 1;
    if (e.verbState) e.verbState.killedByDetonation = false;
    return true;
  }
  if (e.echoName?.wavered) {
    e.echoName.waverRemaining = 0;
    return false;
  }
  const st: EchoNameState = {
    nameId,
    waverRemaining: ECHO_NAME_RULES.waverSec,
    recognizeSec: 0,
    wavered: true,
    anchorX: standAt?.x ?? e.x,
    anchorY: standAt?.y ?? e.y,
  };
  e.echoName = st;
  e.hp = 1;
  standDown(world, e);
  clearAfflictions(e);
  pinInPlace(e, st);
  emitCombatPresentationFx(world, { type: 'echo_waver', x: e.x, y: e.y, radius: e.radius });
  return true;
}

function reviveEcho(world: World, e: EnemyEntity, st: EchoNameState): void {
  st.waverRemaining = 0;
  st.recognizeSec = 0;
  e.hp = Math.max(1, Math.round(e.maxHp * ECHO_NAME_RULES.reviveHpFraction));
  e.attackCooldown = Math.max(e.attackCooldown, REVIVE_ATTACK_DELAY_SEC);
  // Resonantes measure damage as lost vitality: without this they would read the wavering as a huge hit.
  if (e.verbState?.resonante) e.verbState.resonante.vitality = e.hp + e.shield;
  emitCombatPresentationFx(world, { type: 'echo_revive', x: e.x, y: e.y, radius: e.radius });
}

/** The echo rests: it leaves without dying, so there is no loot, no slag and no `enemyKilled`. */
function restEcho(
  world: World,
  e: EnemyEntity,
  nameId: EchoNameId,
  witnesses: readonly PlayerEntity[],
  storage?: RunSaveStorageLike | null,
): void {
  world.enemies.splice(world.enemies.indexOf(e), 1);
  recordRestedName(world, nameId, storage);
  let healed = 0;
  // Oaths that forbid rest healing also hold here.
  if (!isOrbOrRestHealingBlocked(world)) {
    for (const p of witnesses) {
      const before = p.hp;
      p.hp = Math.min(p.maxHp, p.hp + Math.max(1, Math.round(p.maxHp * ECHO_NAME_RULES.recognizeHealFraction)));
      p.trailHp = Math.max(p.trailHp, p.hp);
      healed = Math.max(healed, p.hp - before);
    }
  }
  emitCombatPresentationFx(world, { type: 'echo_rested', x: e.x, y: e.y, radius: e.radius, value: healed, kind: nameId });
  world.bus.emit('echoNameRested', { nameId, x: e.x, y: e.y });
}

/**
 * Rule 7: an echo rests only with its name and a true memory, and it may refuse. Returns the line it answers
 * with when it refuses, or null when it lets go. Lía needs her plate; Ilsa needs her letter to have been read.
 */
export function resolveRestRefusal(nameId: EchoNameId, storage?: RunSaveStorageLike | null): string | null {
  const memory = getNarrativeMemory(storage);
  if (nameId === 'lia_estevez') return memory.knownNames.includes(nameId) ? null : ACT1_TEXTS.liaRefuses;
  if (isSquadAllyId(nameId)) {
    const fact = allyEchoNeedsFact(nameId);
    return fact && !hasStoryFact(memory, fact) ? ACT1_TEXTS.ilsaRefuses : null;
  }
  return null;
}

/** Host/solo tick: plate pickup, then the outcome of every wavering echo. */
export function updateEchoNamesSystem(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  if (world.netRole === 'client' || dt <= 0) return;
  updateNamePlatePickup(world, storage);
  const state = world.runtime.echoNames;
  const held = state?.heldSlots ?? [];
  if (state) state.heldSlots = [];
  for (let i = world.enemies.length - 1; i >= 0; i--) {
    const e = world.enemies[i];
    const st = e.echoName;
    if (!st || !isEchoWavering(e)) continue;
    pinInPlace(e, st);
    clearAfflictions(e);

    const witnesses = world.livingPlayers().filter(
      (p) => held.includes(p.slot) && Math.hypot(p.x - e.x, p.y - e.y) <= ECHO_NAME_RULES.recognizeRangePx,
    );
    // Several witnesses recognize together but never faster.
    st.recognizeSec = witnesses.length > 0 ? st.recognizeSec + dt : 0;
    if (st.recognizeSec >= ECHO_NAME_RULES.recognizeSec - TIMER_EPSILON) {
      const refusal = resolveRestRefusal(st.nameId, storage);
      if (!refusal) {
        restEcho(world, e, st.nameId, witnesses, storage);
        continue;
      }
      world.spawnFloatingText(e.x, e.y - e.radius - 28, refusal, getPalette(world.room.biomeId).ui, 'callout', 1.0);
      st.recognizeSec = 0;
      // A fallen ally that refuses gets back up, like a timeout; Lía just stays where she is.
      if (e.fallenEchoAllyId) {
        reviveEcho(world, e, st);
        continue;
      }
    }
    st.waverRemaining -= dt;
    if (st.waverRemaining <= TIMER_EPSILON) reviveEcho(world, e, st);
  }
}
