/**
 * Reactive 3-Phase Centinela de Hierro Narrative Combat AI (`centinelaNarrativeAI.ts`).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { ARENA_CONFIG } from '../../../core/config';
import type { NarrativeMemory } from '../../../core/narrative/narrativeMemory';
import { hasStoryFact, recordStoryFact } from '../../../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../../../core/save/runSaveTypes';
import { getCachedWorldSaveV2, getNarrativeMemory, updateCachedWorldSaveV2, updateNarrativeMemory } from '../../../core/save/worldSaveStore';
import type { EnemyEntity, ObstacleRect, PlayerEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import {
  CENTINELA_FINAL_ROLL_CALL_LINE,
  CENTINELA_GARRISON_ROLL_CALL_IDS,
  CENTINELA_MISSING_CALL_SUFFIX,
  CENTINELA_NARRATIVE_RULES,
  CENTINELA_PHASE1_ATTACK_CUES,
  CENTINELA_PHASE1_ENTRY_LINE,
  CENTINELA_PHASE2_LINES,
  type CentinelaNarrativeState,
  type CentinelaPhase2Beat,
  type CentinelaPhase2BeatId,
  type CentinelaVoiceCue,
} from '../../../data/act1CentinelaData';
import { RIFT_PRESSURE_MAX } from '../../../data/crucibleMutators';
import { ECHO_NAMES } from '../../../data/echoNames';
import { FEEL } from '../../../data/feel';
import type { SquadAllyId } from '../../../data/squadAllies';
import { ensureCrucibleState } from '../../crucibleRuntime';
import { clampArenaPos, spawnBossAddCapped } from './bossPatternShared';
import { noteStoryVoice } from '../../story/storyLinePlayer';

export * from '../../../data/act1CentinelaData';

export interface CentinelaMemoryInput
  extends Partial<Pick<NarrativeMemory, 'facts' | 'knownNames' | 'restedNames' | 'fallenAllies' | 'savedAllies'>> {
  readonly act1GateSacrificedAllyId?: SquadAllyId | null;
  readonly activeAllyId?: SquadAllyId | null;
}

export function isCentinelaBoss(boss: EnemyEntity | null | undefined): boss is EnemyEntity {
  return Boolean(boss && boss.isBoss && boss.bossArchetype === 'iron_warden');
}

export function ensureCentinelaNarrativeState(world: World, boss: EnemyEntity): CentinelaNarrativeState {
  const existing = world.runtime.centinelaNarrative;
  if (existing && existing.bossId === boss.id) return existing;
  const fresh: CentinelaNarrativeState = {
    bossId: boss.id, entryLineSpoken: false, phase1CueIndex: 0, phase2Initialized: false,
    phase2Queue: [], phase2BeatCooldownSec: 0, punishWindowSec: 0, punishReason: null,
    crossfireDisabled: false, allyGuardBrokenOnce: false, arenaWalls: [], tickingCharges: [],
    phase3Initialized: false, rollCallQueue: [], rollCallIndex: 0, rollCallFinalCalled: false,
    tresReplyWindowSec: 0, tresReplied: false, emittedCues: [], lastCue: null, lastCueTimerSec: 0,
  };
  world.runtime.centinelaNarrative = fresh;
  return fresh;
}

function emitVoiceCue(world: World, st: CentinelaNarrativeState, cue: CentinelaVoiceCue): CentinelaVoiceCue {
  st.emittedCues.push(cue);
  st.lastCue = cue;
  st.lastCueTimerSec = cue.pauseSec ?? 2.4;
  if (cue.text.length > 0) {
    noteStoryVoice(world, cue.speaker, cue.text);
    world.encounter.bossTaunt = cue.text;
    world.encounter.bossTauntTimer = Math.max(2.0, st.lastCueTimerSec);
  }
  world.bus.emit('centinelaVoiceLine', cue);
  return cue;
}

function resolveMemory(memoryOverride?: CentinelaMemoryInput, storage?: RunSaveStorageLike | null) {
  const base = getNarrativeMemory(storage);
  if (!memoryOverride) return base;
  return {
    facts: memoryOverride.facts ?? base.facts,
    knownNames: memoryOverride.knownNames ?? base.knownNames,
    restedNames: memoryOverride.restedNames ?? base.restedNames,
    fallenAllies: memoryOverride.fallenAllies ?? base.fallenAllies,
    savedAllies: memoryOverride.savedAllies ?? base.savedAllies,
    act1GateSacrificedAllyId: memoryOverride.act1GateSacrificedAllyId ?? base.act1GateSacrificedAllyId,
    activeAllyId: memoryOverride.activeAllyId,
  };
}

function resolveSacrificedAlly(world: World, mem: CentinelaMemoryInput): SquadAllyId {
  if (mem.act1GateSacrificedAllyId === 'ilsa' || mem.act1GateSacrificedAllyId === 'teo') return mem.act1GateSacrificedAllyId;
  const sq = world.runtime.squadAlly;
  if (sq?.decision === 'sacrificed' && (sq.assignedAllyId === 'ilsa' || sq.assignedAllyId === 'teo')) return sq.assignedAllyId;
  const fallen = mem.fallenAllies ?? [];
  for (let i = fallen.length - 1; i >= 0; i--) {
    if (fallen[i] === 'ilsa' || fallen[i] === 'teo') return fallen[i] as SquadAllyId;
  }
  return 'ilsa';
}

function resolveLivingAlly(world: World, mem: CentinelaMemoryInput): SquadAllyId {
  if (mem.activeAllyId === 'ilsa' || mem.activeAllyId === 'teo') return mem.activeAllyId;
  const active = world.runtime.squadAlly?.activeAlly?.id;
  if (active === 'ilsa' || active === 'teo') return active;
  const assigned = world.runtime.squadAlly?.assignedAllyId;
  if (world.runtime.squadAlly?.decision !== 'sacrificed' && (assigned === 'ilsa' || assigned === 'teo')) return assigned;
  const fallen = new Set(mem.fallenAllies ?? []);
  for (const id of mem.savedAllies ?? []) {
    if ((id === 'ilsa' || id === 'teo') && !fallen.has(id)) return id;
  }
  return 'ilsa';
}

export function onCentinelaPhase1Start(world: World, boss: EnemyEntity): CentinelaVoiceCue | null {
  if (!isCentinelaBoss(boss) || boss.bossPhase !== 1) return null;
  const st = ensureCentinelaNarrativeState(world, boss);
  if (st.entryLineSpoken) return null;
  st.entryLineSpoken = true;
  return emitVoiceCue(world, st, { speaker: 'montes', breath: 'S', text: CENTINELA_PHASE1_ENTRY_LINE, phase: 1 });
}

export function onCentinelaPhase1Attack(world: World, boss: EnemyEntity): CentinelaVoiceCue | null {
  if (!isCentinelaBoss(boss) || boss.bossPhase !== 1) return null;
  const st = ensureCentinelaNarrativeState(world, boss);
  const text = CENTINELA_PHASE1_ATTACK_CUES[st.phase1CueIndex % CENTINELA_PHASE1_ATTACK_CUES.length];
  st.phase1CueIndex += 1;
  return emitVoiceCue(world, st, { speaker: 'montes', breath: 'S', text, phase: 1 });
}

export function isCentinelaCrossfireDisabled(world: World): boolean {
  return Boolean(world.runtime.centinelaNarrative?.crossfireDisabled);
}

export function isCentinelaPunishWindowOpen(world: World): boolean {
  return (world.runtime.centinelaNarrative?.punishWindowSec ?? 0) > 0;
}

export function buildCentinelaRollCallList(memory: Pick<NarrativeMemory, 'facts' | 'restedNames'>): string[] {
  const rested = new Set<string>(memory.restedNames);
  if (hasStoryFact(memory, 'act1.lia.rested')) rested.add('lia_estevez');
  return CENTINELA_GARRISON_ROLL_CALL_IDS.filter((id) => !rested.has(id)).map((id) => ECHO_NAMES[id].name);
}

export function cleanupCentinelaArenaWalls(world: World, st: CentinelaNarrativeState): void {
  for (const wall of st.arenaWalls) {
    const idx = world.room.obstacles.findIndex((o) => o.x === wall.x && o.y === wall.y && o.w === wall.w && o.h === wall.h);
    if (idx >= 0) world.room.obstacles.splice(idx, 1);
  }
  st.arenaWalls = [];
}

function openPunishWindow(
  world: World,
  boss: EnemyEntity,
  st: CentinelaNarrativeState,
  sec: number,
  reason: 'lia_silence' | 'ally_guard_break' | 'tres_two_tap',
  emitBreak: boolean,
): void {
  st.punishWindowSec = Math.max(st.punishWindowSec, sec);
  st.punishReason = reason;
  boss.shield = 0;
  boss.attackState = 'idle';
  boss.attackTimer = 0;
  boss.bossTelegraphKind = undefined;
  boss.attackCooldown = Math.max(boss.attackCooldown, sec);
  boss.fractureTimer = Math.max(boss.fractureTimer ?? 0, sec);
  boss.vx = 0;
  boss.vy = 0;
  if (emitBreak) world.bus.emit('shieldBroken', { enemyId: boss.id, x: boss.x, y: boss.y });
}

function executePhase2Beat(
  world: World,
  boss: EnemyEntity,
  player: PlayerEntity,
  st: CentinelaNarrativeState,
  beatId: CentinelaPhase2BeatId,
  mem: CentinelaMemoryInput,
): void {
  if (beatId === 'lia_finished') {
    emitVoiceCue(world, st, { speaker: 'lia', breath: 'S', text: CENTINELA_PHASE2_LINES.liaFinishedLia, phase: 2, factId: 'act1.lia.finished' });
    emitVoiceCue(world, st, { speaker: 'montes', breath: 'S', text: CENTINELA_PHASE2_LINES.liaFinishedMontes, phase: 2, factId: 'act1.lia.finished' });
    const ang = Math.atan2(player.y - boss.y, player.x - boss.x);
    boss.telegraphAngle = ang;
    boss.angle = ang;
    boss.attackState = 'active';
    boss.bossTelegraphKind = 'charge';
    boss.attackTimer = CENTINELA_NARRATIVE_RULES.lungeDurationSec;
    boss.vx = Math.cos(ang) * boss.baseSpeed * CENTINELA_NARRATIVE_RULES.lungeSpeedMult;
    boss.vy = Math.sin(ang) * boss.baseSpeed * CENTINELA_NARRATIVE_RULES.lungeSpeedMult;
    boss.squashX = FEEL.squash.enemyLunge.x;
    boss.squashY = FEEL.squash.enemyLunge.y;
    boss.reflexWindowTimer = 0.55;
    world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', x: boss.x, y: boss.y, variant: 'charge' });
  } else if (beatId === 'lia_rested') {
    emitVoiceCue(world, st, { speaker: 'montes', breath: 'S', text: '', phase: 2, pauseSec: CENTINELA_NARRATIVE_RULES.liaRestedPunishSec, factId: 'act1.lia.rested' });
    openPunishWindow(world, boss, st, CENTINELA_NARRATIVE_RULES.liaRestedPunishSec, 'lia_silence', false);
  } else if (beatId === 'gate_sacrificed_ilsa') {
    emitVoiceCue(world, st, { speaker: 'ilsa', breath: 'S', text: CENTINELA_PHASE2_LINES.sacrificedIlsa, phase: 2, factId: 'act1.gate.sacrificed' });
    const margin = ARENA_CONFIG.wallThickness + 88;
    const wallW = CENTINELA_NARRATIVE_RULES.ilsaWallWidthPx;
    const wallH = Math.max(140, Math.round((world.room.height - margin * 2) * 0.62));
    const rect: ObstacleRect = { x: Math.round(world.room.width * 0.5 - wallW * 0.5), y: Math.round((world.room.height - wallH) * 0.5), w: wallW, h: wallH };
    world.room.obstacles.push(rect);
    st.arenaWalls.push({ id: world.allocId(), ...rect, remainingSec: CENTINELA_NARRATIVE_RULES.ilsaWallDurationSec });
    world.spawnShockwave(rect.x + wallW * 0.5, rect.y + wallH * 0.5, 110, '#f59e0b', 0.35);
  } else if (beatId === 'gate_sacrificed_teo') {
    emitVoiceCue(world, st, { speaker: 'teo', breath: 'S', text: CENTINELA_PHASE2_LINES.sacrificedTeo, phase: 2, factId: 'act1.gate.sacrificed' });
    for (let i = 0; i < CENTINELA_NARRATIVE_RULES.teoChargeCount; i++) {
      const a = (i * Math.PI * 2) / CENTINELA_NARRATIVE_RULES.teoChargeCount + 0.4;
      const pt = clampArenaPos(world, player.x + Math.cos(a) * 115, player.y + Math.sin(a) * 115);
      st.tickingCharges.push({
        id: world.allocId(), x: pt.x, y: pt.y, radius: CENTINELA_NARRATIVE_RULES.teoChargeRadiusPx,
        remainingSec: CENTINELA_NARRATIVE_RULES.teoChargeDurationSec, maxSec: CENTINELA_NARRATIVE_RULES.teoChargeDurationSec,
        tickAccumSec: 0, tickCount: 0, explodes: false,
      });
    }
  } else if (beatId === 'gate_preserved' && !st.allyGuardBrokenOnce) {
    st.allyGuardBrokenOnce = true;
    const ally = resolveLivingAlly(world, mem);
    const line = ally === 'teo' ? CENTINELA_PHASE2_LINES.preservedTeo : CENTINELA_PHASE2_LINES.preservedIlsa;
    emitVoiceCue(world, st, { speaker: ally, breath: 'R', text: line, phase: 2, factId: 'act1.gate.preserved' });
    openPunishWindow(world, boss, st, CENTINELA_NARRATIVE_RULES.allyGuardBreakPunishSec, 'ally_guard_break', true);
  } else if (beatId === 'gate_batteries') {
    st.crossfireDisabled = true;
    emitVoiceCue(world, st, { speaker: 'montes', breath: 'S', text: CENTINELA_PHASE2_LINES.batteries, phase: 2, factId: 'act1.gate.batteries' });
  } else if (beatId === 'brun_lure') {
    emitVoiceCue(world, st, { speaker: 'brun', breath: 'S', text: CENTINELA_PHASE2_LINES.brunLure, phase: 2, factId: 'act1.brun.lure' });
    const spawnPt = clampArenaPos(world, boss.x + 110, boss.y - 60);
    spawnBossAddCapped(world, 'resonante_portavoz', spawnPt.x, spawnPt.y, 0.7);
  }
}

export function initCentinelaPhase2(
  world: World,
  boss: EnemyEntity,
  memoryOverride?: CentinelaMemoryInput,
  storage?: RunSaveStorageLike | null,
): CentinelaNarrativeState {
  const st = ensureCentinelaNarrativeState(world, boss);
  if (st.phase2Initialized) return st;
  st.phase2Initialized = true;
  const mem = resolveMemory(memoryOverride, storage);
  const queue: CentinelaPhase2Beat[] = [];
  if (hasStoryFact(mem, 'act1.gate.batteries')) {
    st.crossfireDisabled = true;
    queue.push({ id: 'gate_batteries', executed: false });
  }
  if (hasStoryFact(mem, 'act1.lia.finished')) queue.push({ id: 'lia_finished', executed: false });
  else if (hasStoryFact(mem, 'act1.lia.rested')) queue.push({ id: 'lia_rested', executed: false });
  if (hasStoryFact(mem, 'act1.gate.sacrificed')) {
    queue.push({ id: resolveSacrificedAlly(world, mem) === 'teo' ? 'gate_sacrificed_teo' : 'gate_sacrificed_ilsa', executed: false });
  } else if (hasStoryFact(mem, 'act1.gate.preserved')) {
    queue.push({ id: 'gate_preserved', executed: false });
  }
  if (hasStoryFact(mem, 'act1.brun.lure')) queue.push({ id: 'brun_lure', executed: false });
  st.phase2Queue = queue;
  st.phase2BeatCooldownSec = 0;
  return st;
}

export function stepCentinelaPhase2Beat(
  world: World,
  boss: EnemyEntity,
  player: PlayerEntity,
  memoryOverride?: CentinelaMemoryInput,
  storage?: RunSaveStorageLike | null,
): CentinelaPhase2BeatId | null {
  if (!isCentinelaBoss(boss)) return null;
  const st = initCentinelaPhase2(world, boss, memoryOverride, storage);
  const next = st.phase2Queue.find((b) => !b.executed);
  if (!next) return null;
  next.executed = true;
  executePhase2Beat(world, boss, player, st, next.id, resolveMemory(memoryOverride, storage));
  st.phase2BeatCooldownSec = CENTINELA_NARRATIVE_RULES.phase2BeatIntervalSec;
  return next.id;
}

export function initCentinelaPhase3(
  world: World,
  boss: EnemyEntity,
  memoryOverride?: CentinelaMemoryInput,
  storage?: RunSaveStorageLike | null,
): CentinelaNarrativeState {
  const st = ensureCentinelaNarrativeState(world, boss);
  if (st.phase3Initialized) return st;
  st.phase3Initialized = true;
  cleanupCentinelaArenaWalls(world, st);
  st.tickingCharges = [];
  st.rollCallQueue = buildCentinelaRollCallList(resolveMemory(memoryOverride, storage));
  st.rollCallIndex = 0;
  st.rollCallFinalCalled = false;
  st.tresReplyWindowSec = 0;
  st.tresReplied = false;
  return st;
}

export function advanceCentinelaRollCall(world: World, boss: EnemyEntity): CentinelaVoiceCue | null {
  if (!isCentinelaBoss(boss) || boss.bossPhase !== 3) return null;
  const st = initCentinelaPhase3(world, boss);
  if (st.rollCallIndex < st.rollCallQueue.length) {
    const name = st.rollCallQueue[st.rollCallIndex];
    st.rollCallIndex += 1;
    return emitVoiceCue(world, st, { speaker: 'montes', breath: 'S', text: `${name}. ...${CENTINELA_MISSING_CALL_SUFFIX}`, phase: 3 });
  }
  st.rollCallFinalCalled = true;
  if (!st.tresReplied) st.tresReplyWindowSec = CENTINELA_NARRATIVE_RULES.tresReplyWindowSec;
  return emitVoiceCue(world, st, { speaker: 'montes', breath: 'S', text: CENTINELA_FINAL_ROLL_CALL_LINE, phase: 3 });
}

/** Wired to `[T]` two-tap reply: answering «Tres.» lowers guard for 2.0s and increases Rift Pressure. */
export function onCentinelaTwoTapReply(world: World, boss?: EnemyEntity | null, storage?: RunSaveStorageLike | null): boolean {
  const target = boss ?? world.getLivingBoss();
  if (!isCentinelaBoss(target) || target.dying || target.bossPhase !== 3) return false;
  const st = world.runtime.centinelaNarrative;
  if (!st || st.bossId !== target.id || !st.rollCallFinalCalled || st.tresReplied || st.tresReplyWindowSec <= 0) return false;
  st.tresReplied = true;
  st.tresReplyWindowSec = 0;
  openPunishWindow(world, target, st, CENTINELA_NARRATIVE_RULES.tresTwoTapPunishSec, 'tres_two_tap', true);

  if (world.netRole !== 'client') {
    const crucible = ensureCrucibleState(world, storage);
    const nextPressure = Math.min(RIFT_PRESSURE_MAX, crucible.riftPressure + 1);
    crucible.riftPressure = nextPressure;
    const save = getCachedWorldSaveV2(storage);
    if (nextPressure > (save.riftPressure ?? 0)) updateCachedWorldSaveV2({ ...save, riftPressure: nextPressure }, storage);
    const mem = getNarrativeMemory(storage);
    if (nextPressure > mem.highestRiftPressureSeen) updateNarrativeMemory({ highestRiftPressureSeen: nextPressure }, storage);
    recordStoryFact(world, 'echo.answered', storage);
  }
  return true;
}

export function updateCentinelaNarrativeAI(
  world: World,
  boss: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  storage?: RunSaveStorageLike | null,
): boolean {
  if (!isCentinelaBoss(boss) || dt <= 0) return false;
  const st = ensureCentinelaNarrativeState(world, boss);
  if (st.lastCueTimerSec > 0) st.lastCueTimerSec = Math.max(0, st.lastCueTimerSec - dt);
  if (st.tresReplyWindowSec > 0) st.tresReplyWindowSec = Math.max(0, st.tresReplyWindowSec - dt);

  for (let i = st.arenaWalls.length - 1; i >= 0; i--) {
    const w = st.arenaWalls[i];
    w.remainingSec -= dt;
    if (w.remainingSec <= 0) {
      const idx = world.room.obstacles.findIndex((o) => o.x === w.x && o.y === w.y && o.w === w.w && o.h === w.h);
      if (idx >= 0) world.room.obstacles.splice(idx, 1);
      st.arenaWalls.splice(i, 1);
    }
  }
  for (let i = st.tickingCharges.length - 1; i >= 0; i--) {
    const c = st.tickingCharges[i];
    c.remainingSec -= dt;
    c.tickAccumSec += dt;
    if (c.tickAccumSec >= CENTINELA_NARRATIVE_RULES.teoChargeTickIntervalSec) {
      c.tickAccumSec -= CENTINELA_NARRATIVE_RULES.teoChargeTickIntervalSec;
      c.tickCount += 1;
      world.spawnParticles(c.x, c.y, '#f59e0b', 2, 48, [1.6, 2.8]);
    }
    if (c.remainingSec <= 0) st.tickingCharges.splice(i, 1);
  }
  if (st.punishWindowSec > 0) {
    st.punishWindowSec = Math.max(0, st.punishWindowSec - dt);
    boss.vx *= 0.8;
    boss.vy *= 0.8;
    if (st.punishWindowSec <= 0) st.punishReason = null;
    return true;
  }
  if (boss.bossPhase === 2) {
    initCentinelaPhase2(world, boss, undefined, storage);
    if (st.phase2BeatCooldownSec > 0) st.phase2BeatCooldownSec = Math.max(0, st.phase2BeatCooldownSec - dt);
    if (st.phase2BeatCooldownSec <= 0 && boss.attackState === 'idle') stepCentinelaPhase2Beat(world, boss, player, undefined, storage);
  } else if (boss.bossPhase === 3) {
    initCentinelaPhase3(world, boss, undefined, storage);
  }
  return false;
}
