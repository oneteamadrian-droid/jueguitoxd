import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveCombatDamage } from '../core/combat/combatDamagePipeline';
import type { GameController, MpNotice } from '../core/GameController';
import {
  bindRadioCommEvents,
  radioOnDefeat,
  radioOnRunStart,
  radioOnSquadDecision,
} from '../core/controller/controllerRadioComms';
import type { ControllerState } from '../core/controller/controllerState';
import { beginStageExpedition, onStageRoomCleared } from '../core/expedition/stageRoomPersistence';
import { enterCityHubInWorld } from '../core/hub/cityHubSimulation';
import { createDefaultNarrativeMemory } from '../core/narrative/narrativeMemory';
import { beginWorldCampaignExpedition } from '../core/rpg/campaignAndContracts';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import { WORLD_SAVE_STORAGE_KEY } from '../core/save/worldSaveTypes';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { AESTHETIC_THEMES, BIOME_PALETTES } from '../core/config';
import {
  ILSA_SHIELD_PULSE,
  SQUAD_BREACH_DECISION,
  TEO_SATCHEL_CHARGE,
} from '../data/squadAllies';
import { captureRngStates } from '../engine/rngStreams';
import { EventBus } from '../engine/EventBus';
import { createEnemy } from '../entities/Enemy';
import { buildRoomYSortQueue } from '../renderer/depth/ySortedWorldLayer';
import {
  createSquadAllyEntity,
  getSquadSacrificeDamageBonusPct,
  recordSquadAllyActCleared,
  recruitAct1SquadAlly,
  resolveSquadBreachDecision,
  selectAct1SquadAlly,
  shouldOpenSquadBreachDecision,
  updateSquadAllySystem,
} from './squadAllySystem';
import { createSquadAllyWound } from './squadAllyTypes';

const memStore = (): RunSaveStorageLike => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
};

test('1) NarrativeMemory & RunSuspendSave: legacy saves default savedAllies/fallenAllies to [] and persist updates + ally state', () => {
  const store = memStore();
  const legacySave: Record<string, unknown> = {
    ...createDefaultWorldSaveV2(10),
    narrativeMemory: {
      seenCommsIds: ['kael_act1_entry'],
      lastDeathCause: null,
      lastDeathAct: 0,
      runsCompleted: 1,
      oathsTakenCount: 0,
      highestRiftPressureSeen: 1,
    },
  };
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify(legacySave));
  const loaded = loadWorldSaveV2(store);
  assert.deepEqual(loaded.narrativeMemory?.savedAllies, []);
  assert.deepEqual(loaded.narrativeMemory?.fallenAllies, []);

  updateNarrativeMemory({ savedAllies: ['ilsa'], fallenAllies: ['teo'] }, store);
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory?.savedAllies, ['ilsa']);
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory?.fallenAllies, ['teo']);

  // Corrupt ally lists are sanitized cleanly
  store.setItem(
    WORLD_SAVE_STORAGE_KEY,
    JSON.stringify({
      ...createDefaultWorldSaveV2(12),
      narrativeMemory: { savedAllies: ['ilsa', 'ilsa', '', 42], fallenAllies: 'bad' },
    }),
  );
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory?.savedAllies, ['ilsa']);
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory?.fallenAllies, []);

  // RunSuspendSave persists active ally, decision state, and buff backward-compatibly
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(20));
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'SAVE-ALLY-1');
  beginStageExpedition(world, 'act_1_bastion', 1);
  assert.ok(world.runtime.squadAlly?.activeAlly, 'Act 1 Stage 1 recruits an ally');
  const assignedId = world.runtime.squadAlly!.assignedAllyId!;
  const session = createRunSessionState();

  const savedWithAlly = captureRunSuspendSave(world, session, 'room_calm', 1000);
  assert.ok(savedWithAlly?.squadAlly?.activeAlly);

  // Backward-compatible legacy RunSuspendSave without squadAlly loads cleanly as null
  const legacySuspend = JSON.parse(JSON.stringify(savedWithAlly));
  delete legacySuspend.squadAlly;
  delete legacySuspend.world.runtime.squadAlly;
  const restoredLegacy = new World(new EventBus<GameEvents>(), 'OTHER');
  applyRunSuspendSave(restoredLegacy, legacySuspend, createRunSessionState());
  assert.equal(restoredLegacy.runtime.squadAlly, null);

  // Preserved/sacrificed buff survives RunSuspendSave round-trip
  resolveSquadBreachDecision(world, 'sacrificed', store);
  const savedSacrificed = captureRunSuspendSave(world, session, 'save_and_exit', 2000)!;
  const restoredSac = new World(new EventBus<GameEvents>(), 'OTHER2');
  applyRunSuspendSave(restoredSac, savedSacrificed, createRunSessionState());
  assert.equal(restoredSac.runtime.squadAlly?.assignedAllyId, assignedId);
  assert.equal(restoredSac.runtime.squadAlly?.decision, 'sacrificed');
  assert.equal(restoredSac.runtime.squadAlly?.activeAlly, null);
  assert.equal(getSquadSacrificeDamageBonusPct(restoredSac), SQUAD_BREACH_DECISION.sacrificeDamageBonusPct);
  resetWorldSaveV2CacheForTest(null);
});

test('2) squadAllySystem: deterministic Ilsa shield pulse (non-heavy only) & Teo satchel (28 dmg + 0.6s stun) without touching RNG streams', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'ALLY-COMBAT');
  world.enemies = [];
  world.room.isBonusRoom = false;

  // Recruiting must NOT consume simulation RNG streams
  const rngBeforeRoot = world.rng.getState();
  const rngBeforeStreams = captureRngStates(world.rngs);
  recruitAct1SquadAlly(world, 'act_1_bastion', 1);
  assert.equal(world.rng.getState(), rngBeforeRoot);
  assert.deepEqual(captureRngStates(world.rngs), rngBeforeStreams);

  // --- Ilsa: directional shield pulse destroys standard enemy projectiles, spares heavy telegraphed ---
  const ilsa = createSquadAllyEntity('ilsa', world.player.x + 56, world.player.y);
  ilsa.actionCooldown = 0;
  world.runtime.squadAlly = {
    assignedAllyId: 'ilsa',
    activeAlly: ilsa,
    wound: createSquadAllyWound(),
    pendingCharges: [],
    decision: 'pending',
    decisionPromptPending: false,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 1,
  };
  const dummyEnemy = createEnemy(world.allocId(), 'sniper', { x: ilsa.x + 140, y: ilsa.y }, 1, world.rngs.ai);
  world.enemies = [dummyEnemy];

  const lightProj = world.spawnProjectile({
    owner: 'enemy',
    kind: 'bolt',
    x: ilsa.x + 30,
    y: ilsa.y,
    vx: -120,
    vy: 0,
    radius: 5,
    damage: 1,
    damageAmount: 1,
    manaRefund: 0,
    maxLife: 2,
    pierceLeft: 0,
    color: '#f43f5e',
  });
  const heavyProj = world.spawnProjectile({
    owner: 'enemy',
    kind: 'bolt',
    x: ilsa.x + 25,
    y: ilsa.y + 8,
    vx: -120,
    vy: 0,
    radius: 8,
    damage: 2,
    damageAmount: 2,
    isHeavyTelegraph: true,
    manaRefund: 0,
    maxLife: 2,
    pierceLeft: 0,
    color: '#fbbf24',
  });

  updateSquadAllySystem(world, 0.05);
  assert.ok(ilsa.shieldPulseTimer > 0 && ilsa.shieldPulseTimer <= ILSA_SHIELD_PULSE.durationSec);
  assert.equal(ilsa.actionCooldown, ILSA_SHIELD_PULSE.cooldownSec);
  assert.equal(lightProj.active, false, 'standard enemy projectile cleared by Ilsa shield pulse');
  assert.equal(heavyProj.active, true, 'heavy telegraphed projectile must NOT be cleared by shield pulse');

  // Verify Y-sorted render queue includes the squad ally
  const { queue } = buildRoomYSortQueue(world, BIOME_PALETTES[0], AESTHETIC_THEMES.plano, 1, 0);
  assert.ok(queue.some((item) => item.stableId === 7002), 'squad ally is included in Y-sorted world queue');

  // --- Teo: timed satchel charge (0.7s fuse, radius 76, 28 dmg + 0.6s stun) ---
  const teo = createSquadAllyEntity('teo', world.player.x + 64, world.player.y);
  teo.actionCooldown = 0;
  world.runtime.squadAlly = {
    assignedAllyId: 'teo',
    activeAlly: teo,
    wound: createSquadAllyWound(),
    pendingCharges: [],
    decision: 'pending',
    decisionPromptPending: false,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 1,
  };
  const target = createEnemy(world.allocId(), 'bulwark', { x: teo.x + 120, y: teo.y }, 1, world.rngs.ai);
  target.hp = 120;
  target.maxHp = 120;
  target.shield = 0;
  world.enemies = [target];
  // Clear any player damage modifiers so base 28 damage is exact
  world.player.relics = {};
  world.player.relicOrder = [];
  world.player.buildSnapshot = undefined;
  world.player.rpgBonuses = undefined;

  updateSquadAllySystem(world, 0.05);
  assert.equal(world.runtime.squadAlly.pendingCharges.length, 1);
  assert.equal(teo.actionCooldown, TEO_SATCHEL_CHARGE.cooldownSec);
  assert.equal(target.hp, 120, 'charge does not detonate before 0.7s fuse expires');

  // Step 0.72s total to detonate fuse
  for (let i = 0; i < 15; i++) updateSquadAllySystem(world, 0.05);
  assert.equal(world.runtime.squadAlly.pendingCharges.length, 0);
  assert.equal(target.hp, 120 - TEO_SATCHEL_CHARGE.damage, 'Teo satchel deals 28 damage');
  assert.ok((target.stunTimer ?? 0) >= TEO_SATCHEL_CHARGE.stunSec, 'Teo satchel applies 0.6s stun');
  resetWorldSaveV2CacheForTest(null);
});

test('3) Breach decision, radio queue & NarrativeMemory: Preserve (-30% CD, savedAllies on Act 1 clear), Sacrifice (+25% dmg, full heal, fallenAllies blocks respawn), Defeat records nothing', () => {
  const store = memStore();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'BREACH-SEED-1');
  const notices: MpNotice[] = [];
  const ctrl = { world, bus, audio: { playRadioComm: () => undefined } } as unknown as GameController;
  const state = {
    noticeListeners: new Set([(n: MpNotice) => { notices.push(n); }]),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, squadJoinSent: false, pendingReturn: null },
  } as unknown as ControllerState;
  const drainRadio = (): string[] => notices.splice(0).map((n) => (n.kind === 'radio' ? n.comm.id : n.kind));

  bindRadioCommEvents(ctrl, state);
  beginWorldCampaignExpedition(world, 'act_1_bastion', 'balanced_vanguard');
  beginStageExpedition(world, 'act_1_bastion', 1);
  const firstAllyId = world.runtime.squadAlly!.assignedAllyId!;
  assert.ok(firstAllyId === 'ilsa' || firstAllyId === 'teo');

  // squad_join is NOT emitted at run start (never evicts act_entry/rift_pressure); it emits on first room clear
  world.runtime.crucible = null;
  resetWorldSaveV2CacheForTest({ ...createDefaultWorldSaveV2(1), riftPressure: 1 });
  radioOnRunStart(ctrl, state);
  assert.deepEqual(drainRadio(), ['kael_act1_entry', 'kael_pressure_1']);
  bus.emit('roomCleared', { roomNumber: 1, floorNumber: 1, isBossRoom: false });
  assert.deepEqual(drainRadio(), [`${firstAllyId}_squad_join`]);
  bus.emit('roomCleared', { roomNumber: 2, floorNumber: 1, isBossRoom: false });
  assert.deepEqual(drainRadio(), [], 'squad_join fires only once per run');

  // Stage 1-2 exit clear triggers breach decision once
  const stage2 = beginStageExpedition(world, 'act_1_bastion', 2);
  // Entering Stage 1-2 also brings Brun's call for help (order 6); it is not part of the breach.
  assert.deepEqual(drainRadio().filter((id) => !id.endsWith('brun_call')), []);
  stage2.currentNodeId = stage2.exitNodeId;
  onStageRoomCleared(world);
  assert.equal(shouldOpenSquadBreachDecision(world), true);

  // Branch A: Preserve keeps ally, reduces cooldown by 30%, emits preserve radio, saves on Act 1 clear
  const preserveRes = resolveSquadBreachDecision(world, 'preserved', store);
  assert.equal(preserveRes.ok, true);
  assert.equal(world.runtime.squadAlly?.activeAlly?.id, firstAllyId);
  assert.equal(world.runtime.squadAlly?.preserveCooldownMult, 0.7);
  radioOnSquadDecision(ctrl, state, 'preserved', firstAllyId);
  assert.deepEqual(drainRadio(), [`${firstAllyId}_squad_preserve`]);

  // Player defeat records NOTHING in savedAllies / fallenAllies
  radioOnDefeat(ctrl, state);
  assert.deepEqual(drainRadio(), ['radio_flush']);
  assert.deepEqual(getNarrativeMemory().savedAllies, []);
  assert.deepEqual(getNarrativeMemory().fallenAllies, []);

  // Clearing Act 1 with preserved ally records savedAllies
  recordSquadAllyActCleared(world, 1, store);
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory?.savedAllies, [firstAllyId]);
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory?.fallenAllies, []);

  // Branch B: Sacrifice removes ally, heals player to full, adds +25% additive damage under soft cap,
  // records fallenAllies, emits ally sacrifice + Mara aftermath, and blocks that ally in next run
  const world2 = new World(new EventBus<GameEvents>(), 'BREACH-SEED-1');
  beginWorldCampaignExpedition(world2, 'act_1_bastion', 'balanced_vanguard');
  beginStageExpedition(world2, 'act_1_bastion', 1);
  const sacAllyId = world2.runtime.squadAlly!.assignedAllyId!;
  world2.player.hp = 1;
  world2.player.maxHp = 8;
  world2.player.relics = {};
  world2.player.relicOrder = [];
  world2.player.buildSnapshot = undefined;
  world2.player.rpgBonuses = undefined;

  const probeEnemy = createEnemy(world2.allocId(), 'sniper', { x: 400, y: 400 }, 1, world2.rngs.ai);
  const baseDamage = resolveCombatDamage({
    world: world2,
    player: world2.player,
    enemy: probeEnemy,
    rawDamage: 100,
    allowReflexCrit: false,
    recordReflexStats: false,
  }).finalDamage;

  const sacRes = resolveSquadBreachDecision(world2, 'sacrificed', store);
  assert.equal(sacRes.ok, true);
  assert.equal(world2.runtime.squadAlly?.activeAlly, null);
  assert.equal(world2.player.hp, 8, 'Sacrifice grants full heal');
  assert.equal(getSquadSacrificeDamageBonusPct(world2), 0.25);

  const buffedDamage = resolveCombatDamage({
    world: world2,
    player: world2.player,
    enemy: probeEnemy,
    rawDamage: 100,
    allowReflexCrit: false,
    recordReflexStats: false,
  }).finalDamage;
  assert.equal(buffedDamage, Math.round(baseDamage * 1.25), 'Sacrifice adds +25% additive weapon damage');

  // Radio emits ally sacrifice line followed by Mara aftermath
  state.radio.playedThisRun = [];
  radioOnSquadDecision(ctrl, state, 'sacrificed', sacAllyId);
  assert.deepEqual(drainRadio(), [`${sacAllyId}_squad_sacrifice`, 'mara_squad_sacrifice_after']);

  // Leaving Act 1 (returning to City-Hub) clears the Act 1 sacrifice buff
  enterCityHubInWorld(world2, world2.seed);
  assert.equal(getSquadSacrificeDamageBonusPct(world2), 0);

  // fallenAllies persists and blocks the fallen ally from spawning in the next run
  const memAfterSac = loadWorldSaveV2(store).narrativeMemory ?? createDefaultNarrativeMemory();
  assert.deepEqual(memAfterSac.fallenAllies, [sacAllyId]);
  const nextAlly = selectAct1SquadAlly('BREACH-SEED-1', memAfterSac);
  assert.ok(nextAlly !== null && nextAlly !== sacAllyId, 'next run picks the surviving ally');

  // If both allies are fallen, no ally spawns
  assert.equal(selectAct1SquadAlly('BREACH-SEED-1', { fallenAllies: ['ilsa', 'teo'] }), null);
  resetWorldSaveV2CacheForTest(null);
});
