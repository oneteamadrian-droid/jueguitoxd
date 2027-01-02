/**
 * Radio comms selection and presentation queue. Pure and deterministic: it never touches the
 * simulation or its RNG streams.
 */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { matchesStoryFacts } from '../core/narrative/storyFacts';
import type { BossArchetypeId } from '../core/types';
import type { World } from '../core/World';
import { RADIO_COMMS, type RadioCommDef, type RadioSpeakerId, type RadioTrigger } from '../data/radioCommsCatalog';
import type { EchoNameId } from '../data/echoNames';
import type { FallenAllyId } from '../data/squadAllies';

export const RADIO_COMM_VISIBLE_MS = 4500;
export const RADIO_QUEUE_MAX = 2;
const BOSS_DEATH_PREFIX = 'boss:';

/** What the squad already heard. `playedThisRun` resets on launch; `lastCommId` survives between runs. */
export interface RadioRunLog {
  playedThisRun: string[];
  lastCommId: string | null;
}

export interface RadioContext {
  readonly trigger: RadioTrigger;
  /** 1..5, or 0 outside the campaign. */
  readonly act: number;
  readonly riftPressure: number;
  readonly memory: NarrativeMemory;
  readonly log: RadioRunLog;
  readonly ally?: FallenAllyId | null;
  /** Living boss, if any. */
  readonly boss?: BossArchetypeId | null;
  /** Speaker the player just answered with two mic knocks (`knock_reply`). */
  readonly replyTo?: RadioSpeakerId | null;
  /** Echo that was just recognized (`name_rested`). */
  readonly echoName?: EchoNameId | null;
  /** Voice the answered line borrowed (`knock_reply`): a borrowed voice only gets a borrowed reply. */
  readonly posesAs?: RadioSpeakerId | null;
}

function isEligible(c: RadioCommDef, ctx: RadioContext): boolean {
  if (c.trigger !== ctx.trigger && c.alsoTrigger !== ctx.trigger) return false;
  if (c.ally !== undefined && c.ally !== ctx.ally) return false;
  if (c.boss !== undefined && c.boss !== ctx.boss) return false;
  if (c.replyTo !== undefined && c.replyTo !== ctx.replyTo) return false;
  if (c.echoName !== undefined && c.echoName !== ctx.echoName) return false;
  if (c.trigger === 'knock_reply' && (c.posesAs ?? null) !== (ctx.posesAs ?? null)) return false;
  if (c.once && ctx.memory.seenCommsIds.includes(c.id)) return false;
  // Cooldown: one play per run, and never the same line twice in a row across runs.
  if (!c.repeats && (ctx.log.lastCommId === c.id || ctx.log.playedThisRun.includes(c.id))) return false;
  if (c.act !== undefined && c.act !== ctx.act) return false;
  if (c.maxAct !== undefined && ctx.act > c.maxAct) return false;
  if (c.minPressure !== undefined && ctx.riftPressure < c.minPressure) return false;
  if (c.maxPressure !== undefined && ctx.riftPressure > c.maxPressure) return false;
  if (c.requiresBossDeath && !ctx.memory.lastDeathCause?.startsWith(BOSS_DEATH_PREFIX)) return false;
  return matchesStoryFacts(ctx.memory, c.requiresFacts, c.forbidsFacts);
}

/** Highest priority wins; ties prefer a line this save has never heard, then catalog order. */
export function selectRadioComm(
  ctx: RadioContext,
  catalog: readonly RadioCommDef[] = RADIO_COMMS,
): RadioCommDef | null {
  let best: RadioCommDef | null = null;
  let bestUnseen = false;
  for (const c of catalog) {
    if (!isEligible(c, ctx)) continue;
    const unseen = !ctx.memory.seenCommsIds.includes(c.id);
    if (!best || c.priority > best.priority || (c.priority === best.priority && unseen && !bestUnseen)) {
      best = c;
      bestUnseen = unseen;
    }
  }
  return best;
}

/**
 * Damage carries no attacker, so the cause is inferred at the moment of defeat:
 * a living boss, else the nearest living enemy, else a hazard.
 */
export function resolveDeathCause(world: World): string {
  const boss = world.getLivingBoss();
  if (boss) return `${BOSS_DEATH_PREFIX}${boss.bossArchetype ?? boss.archetype}`;
  const me = world.getLocalPlayer();
  let cause = 'hazard';
  let nearest = Infinity;
  for (const e of world.enemies) {
    if (e.dying || e.hp <= 0) continue;
    const dist = Math.hypot(e.x - me.x, e.y - me.y);
    if (dist < nearest) {
      nearest = dist;
      cause = e.archetype;
    }
  }
  return cause;
}

export interface RadioQueue {
  readonly active: RadioCommDef | null;
  readonly pending: readonly RadioCommDef[];
}

export const EMPTY_RADIO_QUEUE: RadioQueue = { active: null, pending: [] };

/** Adds a transmission; when flooded the oldest waiting ones are dropped, never the one on air. */
export function enqueueRadioComm(q: RadioQueue, comm: RadioCommDef): RadioQueue {
  if (q.active?.id === comm.id || q.pending.some((c) => c.id === comm.id)) return q;
  return { active: q.active, pending: [...q.pending, comm].slice(-RADIO_QUEUE_MAX) };
}

/** Ends the current transmission and puts the next one (if any) on air. */
export function advanceRadioQueue(q: RadioQueue): RadioQueue {
  return { active: q.pending[0] ?? null, pending: q.pending.slice(1) };
}
