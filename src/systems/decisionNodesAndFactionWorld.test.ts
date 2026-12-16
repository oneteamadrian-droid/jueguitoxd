import assert from 'node:assert/strict';
import test from 'node:test';
import { World } from '../core/World';
import type { GameEvents } from '../core/types';
import { EventBus } from '../engine/EventBus';
import { beginStageExpedition } from '../core/expedition/stageRoomPersistence';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { createRunSessionState } from '../core/world/runStateStore';
import { evaluateReactiveEventUnlock, REACTIVE_EVENT_MAP } from '../data/reactiveEvents';
import { grantRelic } from './RelicSystem';
import { resolveReactiveEventChoice } from './decisionNodeEffects';
import { activateSacrificePact, applyForgeFundirReliquia, applyForgeModuladorTactico, applyForgeTemplarIdentidad, castDecisionVote, createCoopDecisionVote, decayDecisionsOnStageOrSectorAdvance, openCampForgeForPlayer, selectRiskPact } from './decisionNodeRuntime';
import { buildFactionWorldVisualState, computeFactionWorldSummary, ensureFactionWorldState, getHubServiceCostMultiplier } from './factionWorldState';

const makeWorld = (seed: string, players = 1): World => { const w = new World(new EventBus<GameEvents>(), seed); w.resetRun(seed, false, 1); if (players > 1) w.players = [w.player, { ...w.player, slot: 1, name: 'P2' }]; return w; };

test('Decision nodes, Forge cap, Reactive Events, Factions (40/80/-25), Co-op Vote & RunSuspendSaveV1', () => {
  const w = makeWorld('DECISION-SEED-01', 1);
  beginStageExpedition(w, 'act_1_bastion', 1);
  const baseHp = w.player.maxHp;
  // 1) Pact stage decay & exact expiry
  activateSacrificePact(w, 'caliz_de_acero');
  activateSacrificePact(w, 'voto_del_duelista');
  assert.equal(w.player.maxHp, baseHp - 2);
  assert.equal(decayDecisionsOnStageOrSectorAdvance(w).expiredPacts[0], 'voto_del_duelista');
  assert.equal(w.runtime.decisions.activePacts[0]?.remainingStages, 1);
  assert.equal(decayDecisionsOnStageOrSectorAdvance(w).expiredPacts[0], 'caliz_de_acero');
  assert.equal(w.runtime.decisions.activePacts.length, 0);
  assert.equal(w.player.maxHp, baseHp);
  // 2) Camp Forge 3 operations + 2-use cap
  grantRelic(w, w.player, 'voltaic_coil');
  openCampForgeForPlayer(w, 0, 'visit_1');
  assert.equal(applyForgeTemplarIdentidad(w, 0, w.player.activeWeapon, 'overheat_vent').ok, true);
  assert.equal(applyForgeModuladorTactico(w, 0, 'ricochet_heavy').ok, true);
  assert.equal(applyForgeFundirReliquia(w, 0, 'voltaic_coil').ok, false);
  openCampForgeForPlayer(w, 0, 'visit_2');
  const melt = applyForgeFundirReliquia(w, 0, 'voltaic_coil');
  assert.equal(melt.ok && melt.draft.length === 3, true);
  // 3) Event attr/Fantasy unlock + Factions (40/80/-25) + deterministic co-op vote tie-break
  w.rpgProfile.attributes.intellect = 4;
  assert.equal(evaluateReactiveEventUnlock(REACTIVE_EVENT_MAP.obelisco_fracturado, w.rpgProfile.attributes, {}).unlocked, true);
  assert.equal(resolveReactiveEventChoice(w, 'obelisco_fracturado', 'unlock').ok, true);
  assert.equal(resolveReactiveEventChoice(w, 'obelisco_fracturado', 'base').ok, false);
  w.rpgProfile.factions = { iron_forge: 80, sigil_conclave: 40, abyss_scavengers: -25 };
  const fSum = computeFactionWorldSummary(w.rpgProfile, ensureFactionWorldState(w));
  assert.equal(getHubServiceCostMultiplier(w.rpgProfile, 'sigil_conclave'), 0.8);
  assert.equal(fSum.departureBlessingAvailable && fSum.rivalFactionIds[0] === 'abyss_scavengers', true);
  assert.equal(buildFactionWorldVisualState(w).dominantFactionId, 'iron_forge');
  const cw1 = makeWorld('TIE-SEED', 2); const cw2 = makeWorld('TIE-SEED', 2);
  const v1 = createCoopDecisionVote('n1', ['a', 'b']); const v2 = createCoopDecisionVote('n1', ['a', 'b']);
  castDecisionVote(cw1, v1, 0, 'a'); const r1 = castDecisionVote(cw1, v1, 1, 'b');
  castDecisionVote(cw2, v2, 0, 'a'); const r2 = castDecisionVote(cw2, v2, 1, 'b');
  assert.equal(r1.tieBrokenByRng && r1.winner === r2.winner, true);
  // 4) RunSuspendSaveV1 round-trip
  activateSacrificePact(w, 'carga_volatil'); selectRiskPact(w, 'suelo_inestable'); ensureFactionWorldState(w).sectorASupplyClaimed = true;
  const saved = captureRunSuspendSave(w, createRunSessionState(), 'save_and_exit', 1000)!;
  const r = makeWorld('OTHER', 1); applyRunSuspendSave(r, saved);
  assert.equal(r.runtime.decisions.activePacts[0]?.pactId === 'carga_volatil' && r.runtime.decisions.activeRiskPact?.pactId === 'suelo_inestable', true);
  assert.equal(r.runtime.decisions.forgeStateBySlot[0]?.usesRemaining === 1 && r.runtime.decisions.resolvedEventIds.includes('obelisco_fracturado') && r.runtime.factionWorld.sectorASupplyClaimed, true);
});
