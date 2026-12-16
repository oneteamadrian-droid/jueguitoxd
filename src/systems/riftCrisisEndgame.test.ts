import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../engine/EventBus';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { createDefaultWorldSaveV2, CRUCIBLE_REGION_1_ID } from '../core/save/worldSaveTypes';
import { getCachedWorldSaveV2, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import { getCodexSnapshot, resetCodexCacheForTest } from '../core/codex';
import { computeCrucibleStyleScore, deriveDailyCrucibleConfig, deriveSeedCrucibleConfig } from '../core/seeds/runSeedManager';
import { CRUCIBLE_ENEMY_HP_MULT, CRUCIBLE_MUTATOR_IDS, getCorruptedSectorCountForPressure, getCrucibleRelicForMutator } from '../data/crucibleMutators';
import { createEnemy } from '../entities/Enemy';
import { applyCoopBossNetPayload, buildCoopBossNetPayload, decodeCoopBossWire, encodeCoopBossWire } from '../engine/net/coopBossCodec';
import { configureCrucibleRun, isCrucibleRelicUnlockedInSave } from './crucibleRuntime';
import { applyRiftPressureOnExpeditionComplete, damageRiftCrystal, hydrateCorruptedSectorOnEntry, purifyCorruptedSector } from './corruptedSectors';
import { enterWorldRegion } from './worldRegionRuntime';
import { getCrucibleRegion1 } from '../core/worldRegion/ldtkLoader';

test('Rift Crisis: deterministic CRU-/DAILY- seeds, RNG streams, Style Score & zero HP bloat', () => {
  const c1 = deriveSeedCrucibleConfig('CRU-7K9P-2X', { selectedMutators: ['shattered_horizon', 'mirror_protocol'], riftPressure: 3 });
  assert.deepEqual(c1, deriveSeedCrucibleConfig('CRU-7K9P-2X', { selectedMutators: ['shattered_horizon', 'mirror_protocol'], riftPressure: 3 }));
  const d1 = deriveDailyCrucibleConfig('2026-12-15');
  assert.deepEqual(d1, deriveDailyCrucibleConfig('2026-12-15'));
  assert.deepEqual([d1.riftPressure, d1.activeMutators.length, d1.corruptedSectorPlan.length, CRUCIBLE_ENEMY_HP_MULT], [3, 2, 2, 1]);
  const wA = new World(new EventBus<GameEvents>(), 'CRU-7K9P-2X');
  const wB = new World(new EventBus<GameEvents>(), 'CRU-7K9P-2X');
  configureCrucibleRun(wA, { seedCode: 'CRU-7K9P-2X', selectedMutators: [], riftPressure: 0, ignoreUnlockCap: true });
  configureCrucibleRun(wB, { seedCode: 'CRU-7K9P-2X', selectedMutators: CRUCIBLE_MUTATOR_IDS, riftPressure: 5, ignoreUnlockCap: true });
  assert.equal(createEnemy(1, 'aegis_lancer', { x: 400, y: 400 }, 3, wA.rngs.ai, { noHpBloat: true }).maxHp, createEnemy(1, 'aegis_lancer', { x: 400, y: 400 }, 3, wB.rngs.ai, { noHpBloat: true }).maxHp);
  assert.equal(computeCrucibleStyleScore({ parries: 2, t3Interrupts: 1, envPitKills: 1, catalysts: 1, elapsedSec: 100 }), 1240);
});

test('Rift Crisis: Pressure deltas, sector table, Rift Crystal 180px interrupt+Fracture, Purify & Relic unlock', () => {
  resetCodexCacheForTest();
  resetWorldSaveV2CacheForTest({ ...createDefaultWorldSaveV2(), conqueredRegions: [CRUCIBLE_REGION_1_ID], riftPressure: 0 });
  for (const [p, expected] of [[0, 2], [1, 2], [2, 3], [3, 3], [4, 4], [5, 4]] as const) assert.equal(getCorruptedSectorCountForPressure(p), expected);
  const w = new World(new EventBus<GameEvents>(), 'CRU-4M8Q-9Z');
  configureCrucibleRun(w, { seedCode: 'CRU-4M8Q-9Z', selectedMutators: ['shattered_horizon', 'thermal_pressure', 'elite_vanguard'], riftPressure: 0 });
  assert.equal(applyRiftPressureOnExpeditionComplete(w).pressureAfter, 2);
  const targetSec = w.runtime.crucible!.corruptedSectors[0];
  const expectedRelic = getCrucibleRelicForMutator(targetSec.rotatingMutatorId);
  assert.equal(isCrucibleRelicUnlockedInSave(expectedRelic), false);
  enterWorldRegion(w, CRUCIBLE_REGION_1_ID, targetSec.sectorId);
  const hydrated = hydrateCorruptedSectorOnEntry(w, getCrucibleRegion1().sectorById[targetSec.sectorId])!;
  const caster = createEnemy(w.allocId(), 'rift_siphon', { x: hydrated.crystals[0].x + 120, y: hydrated.crystals[0].y }, 2, w.rngs.ai);
  caster.telegraphTier = 'T3'; (caster.verbState ??= {}).channelTimer = 1.5; w.enemies.push(caster);
  assert.equal(damageRiftCrystal(w, hydrated.crystals[0], 1, false).destroyedNow, false);
  const blast = damageRiftCrystal(w, hydrated.crystals[0], 1, false);
  assert.equal(blast.destroyedNow && blast.interruptedCount === 1 && (caster.fractureTimer ?? 0) > 0, true);
  assert.equal(damageRiftCrystal(w, hydrated.crystals[1], 1, true).destroyedNow, true);
  w.shards = 40;
  const pur = purifyCorruptedSector(w, targetSec.sectorId);
  assert.equal(pur.purifiedNow && pur.unlockedRelicId === expectedRelic && pur.pressureAfter === 1, true);
  assert.equal(isCrucibleRelicUnlockedInSave(expectedRelic, getCachedWorldSaveV2()) && getCodexSnapshot().relics.includes(expectedRelic) && getCachedWorldSaveV2().purifiedSectorsCount === 1, true);
});

test('Rift Crisis: RunSuspendSaveV1 and coopBossCodec round-trip seed, Mutators, Sectors, Pressure & Daily', () => {
  const host = new World(new EventBus<GameEvents>(), 'DAILY-2026-12-15');
  configureCrucibleRun(host, { seedCode: 'DAILY-2026-12-15', ignoreUnlockCap: true });
  enterWorldRegion(host, CRUCIBLE_REGION_1_ID, 'ruined_courtyard');
  const save = captureRunSuspendSave(host, createRunSessionState(), 'room_calm', 1000)!;
  const restored = new World(new EventBus<GameEvents>(), 'FALLBACK');
  applyRunSuspendSave(restored, save);
  assert.deepEqual([restored.runtime.crucible?.isDaily, restored.runtime.crucible?.riftPressure, restored.runtime.crucible?.activeMutators], [true, 3, host.runtime.crucible?.activeMutators]);
  const guest = new World(new EventBus<GameEvents>(), 'GUEST');
  applyCoopBossNetPayload(guest, decodeCoopBossWire(encodeCoopBossWire(buildCoopBossNetPayload(host))));
  assert.deepEqual([guest.runtime.crucible?.seedCode, guest.runtime.crucible?.corruptedSectors.length, guest.runtime.crucible?.activeMutators], ['DAILY-2026-12-15', 2, host.runtime.crucible?.activeMutators]);
});
