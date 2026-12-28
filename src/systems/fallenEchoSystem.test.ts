import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameController, MpNotice } from '../core/GameController';
import { bindRadioCommEvents } from '../core/controller/controllerRadioComms';
import type { ControllerState } from '../core/controller/controllerState';
import { beginStageExpedition } from '../core/expedition/stageRoomPersistence';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { ECHO_NAME_RULES } from '../data/echoNames';
import { FALLEN_ECHO_NAMES } from '../data/squadAllies';
import { EventBus } from '../engine/EventBus';
import { captureRngStates } from '../engine/rngStreams';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { drawSingleEnemy } from '../renderer/layers/enemiesLayer';
import { recordStoryFact } from '../core/narrative/storyFacts';
import { ensureEchoNamesRunState } from './echoNamesSystem';
import { tryHoldEchoDeath, updateEchoNamesSystem } from './echoWavering';
import { resetScreenClarityForTest, setHudMode } from './screenClarity';
import {
  createDefaultFallenEchoRunState,
  FALLEN_ECHO_ARCHETYPES,
  FALLEN_ECHO_ILSA_PULSE,
  FALLEN_ECHO_TEO_SATCHEL,
  maybeSpawnFallenEcho,
  selectFallenEchoAlly,
  updateFallenEchoSystem,
} from './fallenEchoSystem';

/** Pins the seed's room pick to the first eligible room, snapshotting the save's current fallen allies. */
function primeFirstEligibleRoom(world: World): void {
  world.runtime.fallenEcho = {
    ...createDefaultFallenEchoRunState(world.seed, getNarrativeMemory().fallenAllies),
    targetEligibleRoom: 0,
  };
}

const memStore = (): RunSaveStorageLike => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
};

test('1) Fallen Echo spawns once per run at Stage 1-3+ or Act 2+ only when fallenAllies is non-empty, with noHpBloat, zero RNG drift, and glitch nameplate', () => {
  // Empty fallenAllies -> never spawns anywhere
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(10));
  const emptyWorld = new World(new EventBus<GameEvents>(), 'ECHO-EMPTY');
  beginStageExpedition(emptyWorld, 'act_1_bastion', 3);
  assert.equal(emptyWorld.enemies.some((e) => Boolean(e.fallenEchoAllyId)), false);
  beginStageExpedition(emptyWorld, 'act_2_crucible', 1);
  assert.equal(emptyWorld.enemies.some((e) => Boolean(e.fallenEchoAllyId)), false);

  // Stage 1-1 and 1-2 -> never spawns even when fallenAllies is non-empty
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(11));
  updateNarrativeMemory({ fallenAllies: ['ilsa'] });
  const earlyWorld = new World(new EventBus<GameEvents>(), 'ECHO-EARLY');
  beginStageExpedition(earlyWorld, 'act_1_bastion', 1);
  assert.equal(earlyWorld.enemies.some((e) => Boolean(e.fallenEchoAllyId)), false);
  beginStageExpedition(earlyWorld, 'act_1_bastion', 2);
  assert.equal(earlyWorld.enemies.some((e) => Boolean(e.fallenEchoAllyId)), false);

  // Co-op guest never spawns a Fallen Echo
  const guestWorld = new World(new EventBus<GameEvents>(), 'ECHO-GUEST');
  guestWorld.netRole = 'client';
  assert.equal(maybeSpawnFallenEcho(guestWorld), null);

  // Stage 1-3 -> spawns once, deterministic, noHpBloat: true, zero simulation RNG stream consumption
  const world = new World(new EventBus<GameEvents>(), 'ECHO-STAGE3');
  primeFirstEligibleRoom(world);
  beginStageExpedition(world, 'act_1_bastion', 3);
  const echoes = world.enemies.filter((e) => Boolean(e.fallenEchoAllyId));
  assert.equal(echoes.length, 1);
  const echo = echoes[0];
  assert.equal(echo.isElite, true);
  assert.equal(echo.fallenEchoAllyId, 'ilsa');
  assert.equal(echo.bossName, FALLEN_ECHO_NAMES.ilsa);

  // Verify noHpBloat: HP strictly matches non-elite baseline (never 1.7x elite sponge)
  const baseline = createEnemy(9999, FALLEN_ECHO_ARCHETYPES.ilsa, { x: 400, y: 300 }, 3, new SeededRng('BASE'), {
    isElite: false,
    actOrder: 1,
    stageIndex: 3,
    roomStepFromEntry: 0,
  });
  assert.equal(echo.maxHp, baseline.maxHp);

  // Never spawns a second time in the same run (Stage 1-4 or after RunSuspendSave round-trip)
  beginStageExpedition(world, 'act_1_bastion', 4);
  assert.equal(world.enemies.filter((e) => Boolean(e.fallenEchoAllyId)).length, 0);
  const saved = captureRunSuspendSave(world, createRunSessionState(), 'room_calm', 1000)!;
  const restored = new World(new EventBus<GameEvents>(), 'OTHER');
  applyRunSuspendSave(restored, saved, createRunSessionState());
  assert.equal(restored.runtime.fallenEcho?.spawnedThisRun, true);
  assert.equal(maybeSpawnFallenEcho(restored), null);

  // Direct call on Act 2 Stage 1 does NOT touch simulation RNG streams
  const act2World = new World(new EventBus<GameEvents>(), 'ECHO-ACT2');
  beginStageExpedition(act2World, 'act_2_crucible', 1);
  primeFirstEligibleRoom(act2World);
  act2World.enemies = [];
  const rootBefore = act2World.rng.getState();
  const streamsBefore = captureRngStates(act2World.rngs);
  const spawnedAct2 = maybeSpawnFallenEcho(act2World);
  assert.ok(spawnedAct2);
  assert.equal(act2World.rng.getState(), rootBefore);
  assert.deepEqual(captureRngStates(act2World.rngs), streamsBefore);

  // Dual fallenAllies selection is strictly deterministic by run seed
  const pickA = selectFallenEchoAlly('SEED-42', { fallenAllies: ['ilsa', 'teo'] });
  const pickB = selectFallenEchoAlly('SEED-42', { fallenAllies: ['ilsa', 'teo'] });
  assert.equal(pickA, pickB);

  // Visual nameplate draws `ECO DE ILSA` above affix badges
  echo.eliteAffix = 'berserker';
  const drawnTexts: Array<{ text: string; y: number }> = [];
  const mockCtx = {
    save: () => undefined,
    restore: () => undefined,
    translate: () => undefined,
    rotate: () => undefined,
    scale: () => undefined,
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    arc: () => undefined,
    ellipse: () => undefined,
    clearRect: () => undefined,
    drawImage: () => undefined,
    clip: () => undefined,
    arcTo: () => undefined,
    bezierCurveTo: () => undefined,
    quadraticCurveTo: () => undefined,
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    rect: () => undefined,
    fill: () => undefined,
    stroke: () => undefined,
    fillRect: () => undefined,
    strokeRect: () => undefined,
    setLineDash: () => undefined,
    measureText: (t: string) => ({ width: t.length * 6 }),
    fillText: (text: string, _x: number, y: number) => { drawnTexts.push({ text, y }); },
    strokeText: () => undefined,
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
  } as unknown as CanvasRenderingContext2D;
  setHudMode('full'); // The clean screen keeps the name and leaves the badges out.
  drawSingleEnemy(mockCtx, world, echo, 1, 2.5);
  resetScreenClarityForTest();
  const nameplate = drawnTexts.find((d) => d.text === 'ECO DE ILSA');
  const affixBadge = drawnTexts.find((d) => d.text !== 'ECO DE ILSA');
  assert.ok(nameplate, 'Nameplate ECO DE ILSA must be drawn');
  assert.ok(affixBadge, 'Affix badge must be drawn');
  assert.ok(nameplate!.y < affixBadge!.y, 'Fallen Echo nameplate must render above affix badges');
  resetWorldSaveV2CacheForTest(null);
});

test('2) Eco de Ilsa shield pulse (6.5s CD, 1.0s, r=72) destroys player projectiles while advancing; Eco de Teo satchel (6.5s CD, 0.85s, r=76) deals 1 HP', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(20));
  const world = new World(new EventBus<GameEvents>(), 'ECHO-COMBAT');
  world.enemies = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.player.x = 400;
  world.player.y = 320;
  world.player.invulnTimer = 0;

  // --- Eco de Ilsa ---
  const ilsa = createEnemy(world.allocId(), FALLEN_ECHO_ARCHETYPES.ilsa, { x: 600, y: 320 }, 3, new SeededRng('ILSA'), {
    isElite: true,
    noHpBloat: true,
    bossName: FALLEN_ECHO_NAMES.ilsa,
  });
  ilsa.fallenEchoAllyId = 'ilsa';
  ilsa.fallenEchoState = { cooldown: 0, shieldTimer: 0, shieldAngle: 0 };
  world.enemies = [ilsa];

  const incomingPlayerProj = world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: ilsa.x - 45,
    y: ilsa.y,
    vx: 300,
    vy: 0,
    radius: 5,
    damage: 20,
    manaRefund: 0,
    maxLife: 2,
    pierceLeft: 0,
    color: '#38bdf8',
  });
  const behindPlayerProj = world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: ilsa.x + 45,
    y: ilsa.y,
    vx: -300,
    vy: 0,
    radius: 5,
    damage: 20,
    manaRefund: 0,
    maxLife: 2,
    pierceLeft: 0,
    color: '#38bdf8',
  });
  const farPlayerProj = world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: ilsa.x - 160,
    y: ilsa.y,
    vx: 300,
    vy: 0,
    radius: 5,
    damage: 20,
    manaRefund: 0,
    maxLife: 2,
    pierceLeft: 0,
    color: '#38bdf8',
  });
  const enemyProj = world.spawnProjectile({
    owner: 'enemy',
    kind: 'bolt',
    x: ilsa.x - 30,
    y: ilsa.y,
    vx: -200,
    vy: 0,
    radius: 5,
    damage: 1,
    manaRefund: 0,
    maxLife: 2,
    pierceLeft: 0,
    color: '#f43f5e',
  });

  const startX = ilsa.x;
  updateFallenEchoSystem(world, 0.1);
  assert.equal(incomingPlayerProj.active, false, 'Eco de Ilsa shield pulse must destroy in-range player projectiles');
  assert.equal(farPlayerProj.active, true, 'Out-of-range player projectiles must remain intact');
  assert.equal(behindPlayerProj.active, true, 'Shots from behind pass: the shield only covers its front');
  assert.equal(enemyProj.active, true, 'Enemy projectiles must not be destroyed by Eco de Ilsa');
  assert.ok(ilsa.x < startX, 'Eco de Ilsa must advance toward the player while shield pulse is active');
  assert.equal(ilsa.fallenEchoState.cooldown, FALLEN_ECHO_ILSA_PULSE.cooldownSec);
  assert.ok(Math.abs(ilsa.fallenEchoState.shieldTimer - (FALLEN_ECHO_ILSA_PULSE.durationSec - 0.1)) < 1e-6);

  // Pulse finishes after remaining 0.9s
  updateFallenEchoSystem(world, 0.95);
  assert.equal(ilsa.fallenEchoState.shieldTimer, 0);

  // --- Eco de Teo ---
  world.projectiles.clear();
  const teo = createEnemy(world.allocId(), FALLEN_ECHO_ARCHETYPES.teo, { x: 640, y: 320 }, 3, new SeededRng('TEO'), {
    isElite: true,
    noHpBloat: true,
    bossName: FALLEN_ECHO_NAMES.teo,
  });
  teo.fallenEchoAllyId = 'teo';
  teo.fallenEchoState = { cooldown: 0, shieldTimer: 0, shieldAngle: 0 };
  world.enemies = [teo];
  world.player.hp = world.player.maxHp;
  world.player.invulnTimer = 0;
  world.player.equipmentShieldCharges = 0;
  world.player.classShieldCharges = 0;
  const hpBefore = world.player.hp;

  updateFallenEchoSystem(world, 0.05);
  assert.equal(world.runtime.fallenEcho?.pendingCharges.length, 1);
  assert.equal(teo.fallenEchoState.cooldown, FALLEN_ECHO_TEO_SATCHEL.cooldownSec);
  const charge = world.runtime.fallenEcho!.pendingCharges[0];
  assert.equal(charge.radius, FALLEN_ECHO_TEO_SATCHEL.radius);
  assert.equal(charge.fuseTotal, FALLEN_ECHO_TEO_SATCHEL.flightSec + FALLEN_ECHO_TEO_SATCHEL.fuseSec);
  const noise = createEnemy(world.allocId(), 'swarmer', { x: charge.targetX + 20, y: charge.targetY }, 3, new SeededRng('NOISE'));
  noise.maxHp = 200;
  noise.hp = 200;
  world.enemies.push(noise);

  // Still flying or burning before 0.4s + 0.85s -> no damage yet
  updateFallenEchoSystem(world, 1.1);
  assert.equal(world.player.hp, hpBefore);
  assert.equal(world.runtime.fallenEcho?.pendingCharges.length, 1);

  // Detonates once the fuse burns out on the ground -> 1 HP to the player, 28 to the Noise beside them
  updateFallenEchoSystem(world, 0.2);
  assert.equal(world.runtime.fallenEcho?.pendingCharges.length, 0);
  assert.equal(world.player.hp, hpBefore - 1);
  assert.ok(noise.hp < 200, 'The charge also hurts the Noise inside its radius');
  world.enemies = [teo];

  // Outside radius 76 -> 0 HP damage on detonation
  teo.fallenEchoState.cooldown = 0;
  world.player.invulnTimer = 0;
  const hpMid = world.player.hp;
  updateFallenEchoSystem(world, 0.05);
  world.player.x += 220;
  updateFallenEchoSystem(world, 1.3);
  assert.equal(world.player.hp, hpMid);
  resetWorldSaveV2CacheForTest(null);
});

test('3) Finishing a Fallen Echo keeps the ally in fallenAllies and fires only its own verbatim spawn/kill comms', () => {
  const store = memStore();

  for (const [allyId, expectedSpawn, expectedKill] of [
    [
      'ilsa',
      '...la puerta sigue cerrada... lee mi carta... por favor...',
      '...gracias... por fin hace silencio...',
    ],
    [
      'teo',
      '...entra un zapador en una taberna... esta vez sí me sé el final...',
      '...¿ya volvemos a casa?...',
    ],
  ] as const) {
    resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(30));
    updateNarrativeMemory({ fallenAllies: [allyId] });
    updateNarrativeMemory({ fallenAllies: [allyId] }, store);

    const bus = new EventBus<GameEvents>();
    const world = new World(bus, `ECHO-KILL-${allyId.toUpperCase()}`);
    const notices: MpNotice[] = [];
    const ctrl = { world, bus, audio: { playRadioComm: () => undefined } } as unknown as GameController;
    const state = {
      noticeListeners: new Set([(n: MpNotice) => { notices.push(n); }]),
      radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, pendingReturn: null },
    } as unknown as ControllerState;
    bindRadioCommEvents(ctrl, state);

    primeFirstEligibleRoom(world);
    beginStageExpedition(world, 'act_1_bastion', 3);
    const echo = world.enemies.find((e) => e.fallenEchoAllyId === allyId);
    assert.ok(echo, `Fallen Echo for ${allyId} must spawn at Stage 1-3`);

    // Spawn radio comm fired verbatim with speaker 'echo'
    const spawnNotice = notices.find((n) => n.kind === 'radio' && n.comm.trigger === 'fallen_echo_spawn');
    assert.ok(spawnNotice && spawnNotice.kind === 'radio');
    assert.equal(spawnNotice.comm.speaker, 'echo');
    assert.equal(spawnNotice.comm.text, expectedSpawn);

    // The first lethal hit only makes it waver; finishing it after the grace period is the actual death
    world.damageEnemy(echo, echo.hp + 9999, 1, 0, false);
    assert.equal(echo.dying, false);
    updateEchoNamesSystem(world, ECHO_NAME_RULES.waverGraceSec);

    // Finishing it is an ordinary death: it preserves fallenAllies and fires the echo's own kill line
    world.damageEnemy(echo, echo.hp + 9999, 1, 0, false);
    assert.equal(echo.dying, true);

    // Ally remains permanently in NarrativeMemory.fallenAllies
    assert.deepEqual(getNarrativeMemory().fallenAllies, [allyId]);
    assert.deepEqual(getNarrativeMemory(store).fallenAllies, [allyId]);

    // Kill radio comm fired verbatim with speaker 'echo'
    const killNotice = notices.find((n) => n.kind === 'radio' && n.comm.trigger === 'fallen_echo_kill');
    assert.ok(killNotice && killNotice.kind === 'radio');
    assert.equal(killNotice.comm.speaker, 'echo');
    assert.equal(killNotice.comm.text, expectedKill);
    assert.equal(notices.some((n) => n.kind === 'radio' && n.comm.trigger === 'name_finished'), false);
  }
  resetWorldSaveV2CacheForTest(null);
});

test('4) The echo never returns in the run of the sacrifice, and Ilsa refuses to rest until her letter was read', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(40));
  const world = new World(new EventBus<GameEvents>(), 'ECHO-SAME-RUN');
  beginStageExpedition(world, 'act_1_bastion', 1);
  world.runtime.fallenEcho!.targetEligibleRoom = 0;
  // Sacrificed at the Stage 1-2 gate of this very run
  updateNarrativeMemory({ fallenAllies: ['ilsa'] });
  beginStageExpedition(world, 'act_1_bastion', 3);
  assert.equal(world.enemies.some((e) => Boolean(e.fallenEchoAllyId)), false);

  // Next run: she comes back, wavers, and refuses without the letter
  const next = new World(new EventBus<GameEvents>(), 'ECHO-NEXT-RUN');
  next.enemies = [];
  next.room.obstacles = [];
  next.room.wallBlocks = [];
  const ilsa = createEnemy(next.allocId(), FALLEN_ECHO_ARCHETYPES.ilsa, { x: next.player.x + 40, y: next.player.y }, 3, new SeededRng('I'), {
    isElite: true,
    noHpBloat: true,
  });
  ilsa.fallenEchoAllyId = 'ilsa';
  next.enemies = [ilsa];
  const hold = (sec: number) => {
    for (let t = 0; t < sec; t += 0.1) {
      ensureEchoNamesRunState(next).heldSlots.push(next.player.slot);
      updateEchoNamesSystem(next, 0.1);
    }
  };
  assert.equal(tryHoldEchoDeath(next, ilsa), true);
  hold(1.3);
  assert.ok(next.enemies.includes(ilsa), 'Without the letter she refuses and stays');
  assert.equal(ilsa.echoName?.waverRemaining, 0, 'A refusing fallen ally gets back up');
  assert.equal(getNarrativeMemory().restedNames.includes('ilsa'), false);

  // With the letter read she lets go
  recordStoryFact(next, 'act1.ilsa.letter.read');
  ilsa.echoName!.wavered = false;
  assert.equal(tryHoldEchoDeath(next, ilsa), true);
  hold(1.3);
  assert.equal(next.enemies.includes(ilsa), false);
  assert.equal(getNarrativeMemory().restedNames.includes('ilsa'), true);
  resetWorldSaveV2CacheForTest(null);
});
