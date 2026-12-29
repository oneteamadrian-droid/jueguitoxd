/**
 * Live Staged «La Compuerta» System (Act 1 Bastión Quebrado, Stage 1-2 bulkhead):
 * - Opening two-beat radio order from Kael [R]: «Cierre la compuerta. Es una orden.» (2 s pause) «Es una orden mía.»
 * - Cerrar (`act1.gate.sacrificed`): companion visibly tosses medkit (`refillPlayerMedkits`) + ammo pack to Tres's
 *   feet BEFORE sealing the bulkhead; records `act1GateSacrificedAllyId` in `NarrativeMemory` and marks the
 *   surviving teammate for Amarra reaction.
 * - Aguantar (`act1.gate.preserved`): companion stays alive; 23 civilians lost behind the breach.
 * - Apagar las baterías (`act1.gate.batteries`): requires both Bastión switches cut; everyone survives, final
 *   stretch runs without turret cover, and Kael disobeys Pact radio for the first time.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { Vec2 } from '../core/types';
import { clampEntityToArena, type World } from '../core/World';
import { AMMO_TABLE, getWeaponCalibre } from '../data/ammoTable';
import type { SceneDef } from '../data/scenes';
import { SQUAD_ALLY_MAP, type SquadAllyId } from '../data/squadAllies';
import { ACT1_LAMP_AMBER_HEX, HEAL_HEX } from '../data/visualPalette';
import type { AmmoKind } from '../data/weaponImpactTable';
import { createPickup } from '../entities/Pickup';
import { chooseAct1BatteriesExit, isAct1BatteriesExitOpen } from './act1RoomsSystem';
import { addReserveAmmo } from './ammo';
import { refillPlayerMedkits } from './medkitSystem';
import { getActiveSquadAllyId, resolveSquadBreachDecision } from './squadAllySystem';

export type GateChoiceId = 'sacrificed' | 'preserved' | 'batteries';
export type GateStagePhase =
  | 'idle'
  | 'kael_order_beat1'
  | 'kael_order_pause'
  | 'kael_order_beat2'
  | 'awaiting_choice'
  | 'bulkhead_sealed'
  | 'resolved';

export interface GateTossedGift {
  readonly kind: 'medkit' | 'ammo';
  readonly allyId: SquadAllyId;
  readonly from: Vec2;
  readonly to: Vec2;
  readonly calibre?: AmmoKind;
  readonly amount: number;
  readonly tossedBeforeSeal: boolean;
}

export interface GateSceneState {
  phase: GateStagePhase;
  phaseElapsedSec: number;
  allyId: SquadAllyId;
  survivingTeammateId: SquadAllyId | null;
  amarraReactionAllyId: SquadAllyId | null;
  batteriesAvailable: boolean;
  bulkheadPos: Vec2;
  bulkheadSealed: boolean;
  tossedGifts: GateTossedGift[];
  choiceMade: GateChoiceId | null;
  civiliansSaved: number;
  civiliansLost: number;
  turretCoverDisabled: boolean;
  kaelDisobeyedPact: boolean;
}

export interface GateResolutionResult {
  readonly ok: boolean;
  readonly choice: GateChoiceId;
  readonly allyId: SquadAllyId | null;
  readonly reason?: 'no_active_ally' | 'batteries_locked' | 'client_readonly';
  readonly giftTossedBeforeSeal: boolean;
  readonly medkitsAdded: number;
  readonly ammoAdded: number;
  readonly ammoCalibre: AmmoKind | null;
  readonly sacrificedAllyId: SquadAllyId | null;
  readonly amarraReactionAllyId: SquadAllyId | null;
  readonly civiliansSaved: number;
  readonly civiliansLost: number;
  readonly turretCoverDisabled: boolean;
  readonly kaelDisobeyedPact: boolean;
  readonly noticeText: string;
}

export const GATE_SCENE_TIMING = { kaelBeat1Sec: 2.4, kaelPauseSec: 2.0, kaelBeat2Sec: 2.4 } as const;
export const GATE_SCENE_COUNTS = { evacueesTotal: 64, holdCiviliansLost: 23 } as const;

export const GATE_SCENE_TEXTS = {
  eyebrow: 'ACTO I · LA COMPUERTA',
  title: 'La Compuerta del Bastión',
  kaelSpeaker: 'Kael',
  kaelOrderBeat1: 'Cierre la compuerta. Es una orden.',
  kaelOrderBeat2: 'Es una orden mía.',
  kaelDisobeysLine: 'Baterías fuera de línea. No voy a pasar esto al canal del Pacto.',
  standoffContext: (allyName: string, role: string) =>
    `${allyName} (${role}) sostiene el umbral mientras los sesenta y cuatro cruzan hacia la galería.`,
  closeLabel: 'Cerrar la compuerta',
  closeDesc: (allyName: string) =>
    `${allyName} queda al otro lado. Te lanza su botiquín y su munición antes del cierre. Los sesenta y cuatro se salvan.`,
  holdLabel: 'Aguantar la puerta',
  holdDesc: (allyName: string) =>
    `${allyName} se queda a tu lado. Veintitrés civiles no alcanzan a cruzar la brecha.`,
  batteriesLabel: 'Apagar las baterías',
  batteriesDesc: (allyName: string) =>
    `${allyName} y los sesenta y cuatro cruzan con vida. El tramo final corre sin cobertura de baterías; Kael corta la radio del Pacto.`,
  noticeClosed: (allyName: string) => `▲ Compuerta cerrada · ${allyName} dejó su botiquín y su munición`,
  noticeHeld: (allyName: string) => `✦ ${allyName} aguanta el umbral a tu lado · 23 civiles perdidos`,
  noticeBatteries: (allyName: string) => `◇ Baterías apagadas · ${allyName} sigue contigo y Kael desobedece al Pacto`,
} as const;

const gateStateByWorld = new WeakMap<World, GateSceneState>();
const otherAct1Ally = (allyId: SquadAllyId): SquadAllyId => (allyId === 'ilsa' ? 'teo' : 'ilsa');

function resolveBulkheadPos(world: World): Vec2 {
  const gate = world.room.exitGate;
  return {
    x: Math.max(96, Math.min(world.room.width - 96, gate.x - 42)),
    y: Math.max(96, Math.min(world.room.height - 96, gate.y)),
  };
}

/** Builds the Scene Director framing cue for Kael's two-beat Compuerta order (exact 2 s pause). */
export function buildGateOrderSceneDef(world: World, allyId: SquadAllyId): SceneDef {
  const bulkhead = resolveBulkheadPos(world);
  const player = world.getLocalPlayer();
  const facingTres = Math.atan2(player.y - bulkhead.y, player.x - bulkhead.x);
  return {
    id: 'act1_compuerta_order',
    mode: 'framing',
    stageMode: 'framing',
    soloOnly: false,
    blocksGameplay: false,
    holdsRadio: true,
    camera: { targetX: (player.x + bulkhead.x) * 0.5, targetY: (player.y + bulkhead.y) * 0.5, zoom: 1.18, lerpSec: 0.7 },
    actors: [{ id: allyId, x: bulkhead.x, y: bulkhead.y, facing: facingTres, gesture: 'hold_bulkhead' }],
    lamps: 'dim',
    audioState: 'terror',
    steps: [
      { kind: 'line', id: 'scene_compuerta_order_1', speaker: 'kael', text: GATE_SCENE_TEXTS.kaelOrderBeat1, durationMs: 2400, lamps: 'dim', audioState: 'terror' },
      { kind: 'silence', durationMs: 2000, audioState: 'silence' },
      { kind: 'line', id: 'scene_compuerta_order_2', speaker: 'kael', text: GATE_SCENE_TEXTS.kaelOrderBeat2, durationMs: 2400, lamps: 'keep' },
    ],
  };
}

/** Stages the live Compuerta standoff at the bulkhead with the active companion in place (host/solo only). */
export function beginAct1GateStandoff(world: World, storage?: RunSaveStorageLike | null): GateSceneState | null {
  if (world.netRole === 'client') return null;
  const allyId = getActiveSquadAllyId(world);
  const st = world.runtime.squadAlly;
  if (!allyId || !st?.activeAlly || st.wound.state !== 'active' || st.decision !== 'pending') return null;

  const bulkheadPos = resolveBulkheadPos(world);
  const player = world.getLocalPlayer();
  const ally = st.activeAlly;
  ally.x = bulkheadPos.x;
  ally.y = bulkheadPos.y;
  ally.prevX = bulkheadPos.x;
  ally.prevY = bulkheadPos.y;
  ally.vx = 0;
  ally.vy = 0;
  ally.facing = Math.atan2(player.y - bulkheadPos.y, player.x - bulkheadPos.x);
  clampEntityToArena(ally, world.room);

  const other = otherAct1Ally(allyId);
  const survivingTeammateId = getNarrativeMemory(storage).fallenAllies.includes(other) ? null : other;
  const state: GateSceneState = {
    phase: 'kael_order_beat1', phaseElapsedSec: 0, allyId,
    survivingTeammateId, amarraReactionAllyId: null,
    batteriesAvailable: isAct1BatteriesExitOpen(world),
    bulkheadPos, bulkheadSealed: false, tossedGifts: [], choiceMade: null,
    civiliansSaved: 0, civiliansLost: 0, turretCoverDisabled: false, kaelDisobeyedPact: false,
  };
  gateStateByWorld.set(world, state);
  return state;
}

/** Advances Kael's two-beat standoff timing deterministically (host/solo only). */
export function stepAct1GateStandoff(world: World, dtSec: number): GateSceneState | null {
  if (world.netRole === 'client') return gateStateByWorld.get(world) ?? null;
  const state = gateStateByWorld.get(world);
  if (!state || !Number.isFinite(dtSec) || dtSec <= 0) return state ?? null;
  if (state.phase === 'awaiting_choice' || state.phase === 'bulkhead_sealed' || state.phase === 'resolved') return state;
  state.phaseElapsedSec += dtSec;
  if (state.phase === 'kael_order_beat1' && state.phaseElapsedSec >= GATE_SCENE_TIMING.kaelBeat1Sec) {
    state.phase = 'kael_order_pause';
    state.phaseElapsedSec -= GATE_SCENE_TIMING.kaelBeat1Sec;
  }
  if (state.phase === 'kael_order_pause' && state.phaseElapsedSec >= GATE_SCENE_TIMING.kaelPauseSec) {
    state.phase = 'kael_order_beat2';
    state.phaseElapsedSec -= GATE_SCENE_TIMING.kaelPauseSec;
  }
  if (state.phase === 'kael_order_beat2' && state.phaseElapsedSec >= GATE_SCENE_TIMING.kaelBeat2Sec) {
    state.phase = 'awaiting_choice';
    state.phaseElapsedSec = 0;
  }
  return state;
}

export function getGateSceneState(world: World): GateSceneState | null { return gateStateByWorld.get(world) ?? null; }
export function isAct1GateStandoffActive(world: World): boolean {
  const s = gateStateByWorld.get(world);
  return Boolean(s && s.choiceMade === null && s.phase !== 'idle');
}
/** Guest mirror: stores read-only Compuerta standoff state replicated from the host without writing facts. */
export function applyReplicatedGateStandoff(world: World, state: GateSceneState | null): void {
  if (!state) gateStateByWorld.delete(world);
  else gateStateByWorld.set(world, state);
}
export function resetGateSceneForTest(world: World): void { gateStateByWorld.delete(world); }

function tossCompanionGiftsBeforeSeal(
  world: World,
  state: GateSceneState,
  allyId: SquadAllyId,
  from: Vec2,
): { medkitsAdded: number; ammoAdded: number; calibre: AmmoKind } {
  const lead = world.getLocalPlayer();
  const calibre: AmmoKind = getWeaponCalibre(lead.activeWeapon) ?? 'light';
  const spec = AMMO_TABLE[calibre];
  const packAmount = spec.crateDrop;
  let medkitsAdded = 0;
  let ammoAdded = 0;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    medkitsAdded += refillPlayerMedkits(world, p, 1, 'compuerta_gift');
    ammoAdded += addReserveAmmo(world, p, calibre, packAmount);
  }
  const medkitDrop: Vec2 = { x: lead.x - 14, y: lead.y + 8 };
  const ammoDrop: Vec2 = { x: lead.x + 14, y: lead.y + 8 };
  world.pickups.push(createPickup(world.allocId(), spec.pickupKind, ammoDrop.x, ammoDrop.y, 0, 0, packAmount));
  world.spawnParticles(medkitDrop.x, medkitDrop.y, HEAL_HEX, 8, 95, [2, 3.5]);
  world.spawnParticles(ammoDrop.x, ammoDrop.y, ACT1_LAMP_AMBER_HEX, 8, 95, [2, 3.5]);

  const tossedBeforeSeal = !state.bulkheadSealed && world.runtime.squadAlly?.activeAlly !== null;
  state.tossedGifts.push(
    { kind: 'medkit', allyId, from, to: medkitDrop, amount: 1, tossedBeforeSeal },
    { kind: 'ammo', allyId, from, to: ammoDrop, calibre, amount: packAmount, tossedBeforeSeal },
  );
  return { medkitsAdded, ammoAdded, calibre };
}

function buildResult(partial: Partial<GateResolutionResult> & Pick<GateResolutionResult, 'ok' | 'choice' | 'allyId'>): GateResolutionResult {
  return {
    giftTossedBeforeSeal: false, medkitsAdded: 0, ammoAdded: 0, ammoCalibre: null,
    sacrificedAllyId: null, amarraReactionAllyId: null, civiliansSaved: 0, civiliansLost: 0,
    turretCoverDisabled: false, kaelDisobeyedPact: false, noticeText: '',
    ...partial,
  };
}

/**
 * Resolves the live Act 1 Compuerta choice (`sacrificed` | `preserved` | `batteries`).
 * Tosses companion medkit + ammo pack BEFORE sealing on `sacrificed`, persists `act1GateSacrificedAllyId`,
 * and enforces both Bastión switches on `batteries`.
 */
export function resolveAct1GateChoice(
  world: World,
  choice: GateChoiceId,
  storage?: RunSaveStorageLike | null,
): GateResolutionResult {
  if (world.netRole === 'client') {
    return buildResult({ ok: false, choice, allyId: null, reason: 'client_readonly' });
  }
  const st = world.runtime.squadAlly;
  const allyId = getActiveSquadAllyId(world);
  if (!st || !allyId || !st.activeAlly || st.wound.state !== 'active' || st.decision !== 'pending') {
    if (st) st.decisionPromptPending = false;
    return buildResult({ ok: false, choice, allyId: st?.assignedAllyId ?? null, reason: 'no_active_ally' });
  }
  if (choice === 'batteries' && !isAct1BatteriesExitOpen(world)) {
    return buildResult({ ok: false, choice, allyId, reason: 'batteries_locked' });
  }

  const state = gateStateByWorld.get(world) ?? beginAct1GateStandoff(world, storage)!;
  const allyName = SQUAD_ALLY_MAP[allyId].name;
  const allyOrigin: Vec2 = { x: st.activeAlly.x, y: st.activeAlly.y };

  if (choice === 'sacrificed') {
    const gift = tossCompanionGiftsBeforeSeal(world, state, allyId, allyOrigin);
    const giftBeforeSeal = state.tossedGifts.every((g) => g.tossedBeforeSeal);
    updateNarrativeMemory({ act1GateSacrificedAllyId: allyId }, storage);
    state.bulkheadSealed = true;
    state.phase = 'bulkhead_sealed';
    state.choiceMade = 'sacrificed';
    state.civiliansSaved = GATE_SCENE_COUNTS.evacueesTotal;
    state.civiliansLost = 0;
    state.amarraReactionAllyId = state.survivingTeammateId;
    resolveSquadBreachDecision(world, 'sacrificed', storage);
    return buildResult({
      ok: true,
      choice,
      allyId,
      giftTossedBeforeSeal: giftBeforeSeal,
      medkitsAdded: gift.medkitsAdded,
      ammoAdded: gift.ammoAdded,
      ammoCalibre: gift.calibre,
      sacrificedAllyId: allyId,
      amarraReactionAllyId: state.amarraReactionAllyId,
      civiliansSaved: state.civiliansSaved,
      noticeText: GATE_SCENE_TEXTS.noticeClosed(allyName),
    });
  }

  resolveSquadBreachDecision(world, 'preserved', storage);
  updateNarrativeMemory({ act1GateSacrificedAllyId: null }, storage);
  state.bulkheadSealed = false;
  state.phase = 'resolved';
  state.choiceMade = choice;

  if (choice === 'batteries') {
    chooseAct1BatteriesExit(world, storage);
    state.civiliansSaved = GATE_SCENE_COUNTS.evacueesTotal;
    state.civiliansLost = 0;
    state.turretCoverDisabled = true;
    state.kaelDisobeyedPact = true;
    return buildResult({
      ok: true,
      choice,
      allyId,
      civiliansSaved: state.civiliansSaved,
      turretCoverDisabled: true,
      kaelDisobeyedPact: true,
      noticeText: GATE_SCENE_TEXTS.noticeBatteries(allyName),
    });
  }

  state.civiliansLost = GATE_SCENE_COUNTS.holdCiviliansLost;
  state.civiliansSaved = GATE_SCENE_COUNTS.evacueesTotal - GATE_SCENE_COUNTS.holdCiviliansLost;
  return buildResult({
    ok: true,
    choice,
    allyId,
    civiliansSaved: state.civiliansSaved,
    civiliansLost: state.civiliansLost,
    noticeText: GATE_SCENE_TEXTS.noticeHeld(allyName),
  });
}
