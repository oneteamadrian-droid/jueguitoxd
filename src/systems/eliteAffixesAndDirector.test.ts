import assert from 'node:assert/strict';
import test from 'node:test';
import { getCodexSnapshot, resetCodexCacheForTest } from '../core/codex';
import { generateStageGraph } from '../core/expedition/stageGraphGenerator';
import { applyNetSnapshot, ClientMirrorState } from '../core/net/snapshotApplier';
import { buildNetSnapshot } from '../core/net/snapshotSerializer';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { GameEvents, SquadSeat } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { RULE_ELITE_AFFIX_CATALOG, RULE_ELITE_AFFIX_PARAMS } from '../data/eliteAffixes';
import { NEW_ENEMY_ARCHETYPES } from '../data/enemyArchetypesNew';
import { TELEGRAPH_FAIRNESS } from '../data/telegraphRules';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { updateCollisionSystem } from './CollisionSystem';
import {
  buildDirectedEncounterPlan,
  computeEncounterBudget,
  ENCOUNTER_COMPOSITIONS,
  ensureSafeSpawnClearance,
  scheduleFairT2ImpactDelay,
  spawnDirectedEncounter,
} from './encounterDirector';
import {
  assignRuleEliteAffix,
  onRuleEliteAffixKilled,
  onThermalSealDamagedByPlayer,
  tickDeathEchoPhantoms,
  updateRuleEliteAffixTick,
} from './enemyAI/ruleEliteAffixes';
import {
  checkNewArchetypeOrAffixShieldBlock,
  getEnemyVerbCadenceMultiplier,
} from './enemyAI/verbCounterplayHooks';
import { armUnifiedEnemyTelegraph } from './telegraphSystem';

const DT = 1 / 60;

function makeWorld(seed: string, roomNumber = 2, playerCount = 1, netRole: 'solo' | 'host' | 'client' = 'solo'): World {
  const bus = new EventBus<GameEvents>(6);
  const world = new World(bus, seed);
  world.netRole = netRole;
  if (playerCount > 1) {
    const roster: SquadSeat[] = [];
    for (let i = 0; i < playerCount; i++) {
      roster.push({ slot: i, name: `J${i + 1}`, appearance: world.appearance });
    }
    world.squadRoster = roster;
  }
  world.resetRun(seed, false, roomNumber);
  return world;
}

test('All 6 Rule-Altering Elite Affixes have ZERO flat HP inflation and execute their signature rules cleanly', () => {
  const world = makeWorld('AFFIX_TEST', 2);
  world.enemies = [];
  world.room.obstacles = [];
  world.statusZones = [];
  world.runtime.deathEchoes = [];
  world.player.x = 640;
  world.player.y = 460;
  world.player.invulnTimer = 0;
  world.player.dashTimer = 0;

  // Zero flat "+X% HP" inflation across all 6 rule-altering elite affixes
  const baseUnit = createEnemy(world.allocId(), 'aegis_lancer', { x: 800, y: 460 }, 2, new SeededRng('HP0'), { noHpBloat: true });
  assert.equal(RULE_ELITE_AFFIX_CATALOG.length, 6);
  for (const def of RULE_ELITE_AFFIX_CATALOG) {
    assert.equal(def.hpMultiplier, 1);
    const elite = createEnemy(world.allocId(), 'aegis_lancer', { x: 800, y: 460 }, 2, new SeededRng('HP0'), {
      isElite: true,
      ruleAffixes: [def.id],
    });
    assert.equal(elite.maxHp, baseUnit.maxHp, `Rule affix ${def.id} must have ZERO flat HP padding`);
  }

  // 1. prismatic_link: pre-telegraphed T1 reflection preview + projectiles bounce once off walls
  const prism = createEnemy(world.allocId(), 'sniper', { x: 920, y: 460 }, 2, world.rng, { ruleAffixes: ['prismatic_link'] });
  assignRuleEliteAffix(prism, 'prismatic_link');
  world.enemies = [prism];
  updateRuleEliteAffixTick(world, prism, world.player, DT);
  assert.ok(prism.verbState?.reflectionPreview, 'Prismatic Link must compute pre-telegraphed T1 reflection preview');
  const prismShot = world.spawnProjectile({
    owner: 'enemy', kind: 'enemy', x: prism.x - 10, y: prism.y, vx: -400, vy: 0,
    radius: 5, damage: 1, maxLife: 2, pierceLeft: 0, color: '#38bdf8',
  });
  assert.equal(prismShot.bouncesLeft, 1, 'Prismatic Link enemy shots must bounce once off walls');

  // 2. gravity_anchor: every 5.0s gentle 220px pull for 1.2s culminating in T2 radial slash
  const grav = createEnemy(world.allocId(), 'feinter', { x: 790, y: 460 }, 2, world.rng, { ruleAffixes: ['gravity_anchor'] });
  assignRuleEliteAffix(grav, 'gravity_anchor');
  grav.verbState!.gravityPullCooldown = 0.01;
  world.enemies = [grav];
  const startPlayerX = world.player.x;
  for (let i = 0; i < 30; i++) updateRuleEliteAffixTick(world, grav, world.player, DT);
  assert.ok(world.player.x > startPlayerX + 15, 'Gravity Anchor must gently pull player within 220px');
  for (let i = 0; i < 55; i++) updateRuleEliteAffixTick(world, grav, world.player, DT);
  assert.ok(
    (grav.verbState?.gravitySlashTimer ?? 0) > 0 || grav.verbState?.lastT2Attack?.kind === 'radial',
    'Gravity Anchor pull must culminate in T2 radial slash',
  );

  // 3. rotating_aegis: 2 orbiting shield plates block standard shots; gaps, pierce, and melee bypass
  const rot = createEnemy(world.allocId(), 'feinter', { x: 800, y: 460 }, 2, world.rng, { ruleAffixes: ['rotating_aegis'] });
  assignRuleEliteAffix(rot, 'rotating_aegis');
  rot.verbState!.aegisOrbitAngle = Math.PI; // Plate facing left at pi & right at 0
  const beforeAng = rot.verbState!.aegisOrbitAngle!;
  updateRuleEliteAffixTick(world, rot, world.player, 0.5);
  assert.ok(Math.abs(rot.verbState!.aegisOrbitAngle! - ((beforeAng + RULE_ELITE_AFFIX_PARAMS.rotatingAegis.angularSpeedRadPerSec * 0.5) % (Math.PI * 2))) < 0.01);

  rot.verbState!.aegisOrbitAngle = Math.PI;
  const hitPlate = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: 780, y: 460, vx: 600, vy: 0,
    radius: 5, damage: 25, maxLife: 1, pierceLeft: 0, color: '#38bdf8',
  });
  hitPlate.prevX = 720; hitPlate.prevY = 460;
  assert.equal(checkNewArchetypeOrAffixShieldBlock(world, rot, hitPlate), true, 'Orbiting plate must block standard shot');

  hitPlate.pierceLeft = 1;
  assert.equal(checkNewArchetypeOrAffixShieldBlock(world, rot, hitPlate), false, 'Piercing shot must bypass rotating_aegis');

  const hitGap = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: 800, y: 440, vx: 0, vy: 600,
    radius: 5, damage: 25, maxLife: 1, pierceLeft: 0, color: '#38bdf8',
  });
  hitGap.prevX = 800; hitGap.prevY = 390; // Coming from top (angle = -pi/2), cleanly inside gap between pi and 0!
  assert.equal(checkNewArchetypeOrAffixShieldBlock(world, rot, hitGap), false, 'Timing gap must bypass rotating_aegis');

  const meleeWave = world.spawnProjectile({
    owner: 'player', kind: 'slash_wave', x: 780, y: 460, vx: 600, vy: 0,
    radius: 14, damage: 35, maxLife: 0.5, pierceLeft: 0, color: '#fde047',
  });
  meleeWave.prevX = 720; meleeWave.prevY = 460;
  assert.equal(checkNewArchetypeOrAffixShieldBlock(world, rot, meleeWave), false, 'Melee wave must bypass rotating_aegis');

  // 4. thermal_seal: drops fire trail while moving + close-range hit triggers T1 radial thermal vent
  const therm = createEnemy(world.allocId(), 'feinter', { x: 720, y: 460 }, 2, world.rng, { ruleAffixes: ['thermal_seal'] });
  assignRuleEliteAffix(therm, 'thermal_seal');
  therm.vx = 180;
  world.statusZones = [];
  for (let i = 0; i < 25; i++) updateRuleEliteAffixTick(world, therm, world.player, DT);
  assert.ok(world.statusZones.some((z) => z.kind === 'fire'), 'Thermal Seal must leave short fire trail while moving');
  const vented = onThermalSealDamagedByPlayer(world, therm, world.player);
  assert.equal(vented, true, 'Close-range hit must trigger T1 radial thermal vent');
  assert.ok((therm.verbState?.thermalVentWindup ?? 0) >= 0.4);

  // 5. death_echo: spawns translucent 0.9s phantom on death repeating last T2 attack (parryable!)
  const echoElite = createEnemy(world.allocId(), 'aegis_lancer', { x: 700, y: 460 }, 2, world.rng, { ruleAffixes: ['death_echo'] });
  assignRuleEliteAffix(echoElite, 'death_echo');
  echoElite.verbState!.lastT2Attack = { kind: 'radial', angle: 0, targetX: 640, targetY: 460, radius: 112 };
  world.runtime.deathEchoes = [];
  onRuleEliteAffixKilled(world, echoElite);
  assert.equal(world.runtime.deathEchoes.length, 1);
  assert.equal(world.runtime.deathEchoes[0].timer, RULE_ELITE_AFFIX_PARAMS.deathEcho.delaySec);

  // Parry the Death Echo during its final 0.25s window -> zero HP damage & +28 MP
  world.player.x = 700;
  world.player.y = 460;
  world.player.hp = 6;
  world.player.mana = 30;
  world.runtime.deathEchoes[0].timer = 0.15;
  world.player.parryWindowTimer = 0.16;
  tickDeathEchoPhantoms(world, DT);
  assert.equal(world.runtime.deathEchoes.length, 0, 'Parried Death Echo must dissipate');
  assert.equal(world.player.hp, 6, 'Parried Death Echo must deal 0 HP damage');
  assert.equal(world.player.mana, 58, 'Parrying Death Echo must grant Perfect Parry MP');

  // 6. coordinated_vanguard: 180px command aura grants +25% attack cadence (0.80x cooldown) to nearby allies
  const leader = createEnemy(world.allocId(), 'aegis_lancer', { x: 700, y: 460 }, 2, world.rng, { ruleAffixes: ['coordinated_vanguard'] });
  assignRuleEliteAffix(leader, 'coordinated_vanguard');
  const nearAlly = createEnemy(world.allocId(), 'feinter', { x: 840, y: 460 }, 2, world.rng, { noHpBloat: true }); // 140px <= 180px
  const farAlly = createEnemy(world.allocId(), 'feinter', { x: 960, y: 460 }, 2, world.rng, { noHpBloat: true }); // 260px > 180px
  world.enemies = [leader, nearAlly, farAlly];
  updateRuleEliteAffixTick(world, leader, world.player, DT);
  assert.equal(getEnemyVerbCadenceMultiplier(nearAlly), 0.8, 'Nearby ally within 180px must get +25% cadence (0.80x)');
  assert.equal(getEnemyVerbCadenceMultiplier(farAlly), 1.0, 'Ally outside 180px must not get command aura');
});

test('Encounter Director: deterministic world.rngs, 6 opposing-verb packages, co-op budget without HP bloat, <350ms max-2 T2 scheduler, >=220px clearance', () => {
  // 1. All 6 opposing-verb compositions exist & deterministically build identical plans for same seed
  assert.equal(ENCOUNTER_COMPOSITIONS.length, 6);
  const wA = makeWorld('DIR_DET_1', 3, 1);
  const wB = makeWorld('DIR_DET_1', 3, 1);
  const planA = buildDirectedEncounterPlan(wA);
  const planB = buildDirectedEncounterPlan(wB);
  assert.deepEqual(planA, planB, 'Encounter Director must be 100% deterministic under world.rngs');

  // Verify each of the 6 compositions guarantees its opposing-verb pair/elite
  for (const comp of ENCOUNTER_COMPOSITIONS) {
    const w = makeWorld(`COMP_${comp.id}`, 3, 1);
    const plan = buildDirectedEncounterPlan(w, { compositionId: comp.id });
    for (const req of comp.coreArchetypes) {
      assert.ok(plan.members.some((m) => m.archetype === req), `${comp.id} must include ${req}`);
    }
    if (comp.forcedEliteAffix) {
      assert.ok(
        plan.members.some((m) => m.isElite && m.ruleAffix === comp.forcedEliteAffix),
        `${comp.id} must include forced elite affix ${comp.forcedEliteAffix}`,
      );
    }
  }

  // 2. Co-op scales composition pressure (budget & count), NOT individual HP bloat
  assert.ok(computeEncounterBudget(2, 1, 4) > computeEncounterBudget(2, 1, 1));
  const soloW = makeWorld('COOP_BUDGET', 2, 1);
  const coopW = makeWorld('COOP_BUDGET', 2, 4);
  const soloLancer = soloW.enemies.find((e) => e.archetype === 'aegis_lancer') ?? soloW.enemies[0];
  const coopSame = coopW.enemies.find((e) => e.archetype === soloLancer.archetype);
  assert.ok(coopW.enemies.length > soloW.enemies.length, 'Co-op must increase squad composition pressure');
  if (coopSame) {
    assert.equal(coopSame.maxHp, soloLancer.maxHp, 'Co-op Encounter Director must NOT bloat enemy HP');
  }

  // 3. Anti-Checkmate Fairness Scheduler: max 2 overlapping T2 impacts within < 350ms
  const fairW = makeWorld('FAIR_T2', 3, 1);
  fairW.enemies = [];
  fairW.mortarTelegraphs = [];
  fairW.bossBeams = [];
  fairW.runtime.deathEchoes = [];
  const e1 = createEnemy(fairW.allocId(), 'aegis_lancer', { x: 400, y: 300 }, 3, fairW.rng, { noHpBloat: true });
  const e2 = createEnemy(fairW.allocId(), 'aegis_lancer', { x: 600, y: 300 }, 3, fairW.rng, { noHpBloat: true });
  const e3 = createEnemy(fairW.allocId(), 'aegis_lancer', { x: 800, y: 300 }, 3, fairW.rng, { noHpBloat: true });
  fairW.enemies = [e1, e2, e3];

  const d1 = armUnifiedEnemyTelegraph(fairW, e1, 'T2', 0.72);
  const d2 = armUnifiedEnemyTelegraph(fairW, e2, 'T2', 0.72);
  const d3 = scheduleFairT2ImpactDelay(fairW, 0.72, e3.id);
  assert.equal(d1, 0.72);
  assert.equal(d2, 0.72);
  assert.ok(d3 >= d1 + TELEGRAPH_FAIRNESS.t2OverlapWindowSec, `3rd overlapping T2 must be delayed >= 350ms (got d1=${d1}, d3=${d3})`);

  // 4. Strict >= 220px spawn clearance from ALL active players
  const clearW = makeWorld('CLEAR_220', 3, 2);
  clearW.players[0].x = 420;
  clearW.players[0].y = 420;
  clearW.players[1].x = 980;
  clearW.players[1].y = 460;
  clearW.enemies = [];
  spawnDirectedEncounter(clearW, 3);
  for (const e of clearW.enemies) {
    for (const p of clearW.players) {
      const dist = Math.hypot(e.x - p.x, e.y - p.y);
      assert.ok(dist >= TELEGRAPH_FAIRNESS.minSpawnClearancePx - 1, `Spawn too close to player: ${dist.toFixed(1)}px (< 220px)`);
    }
  }
  const pushed = ensureSafeSpawnClearance(clearW.room, { x: 425, y: 425 }, clearW.players);
  assert.ok(Math.hypot(pushed.x - 420, pushed.y - 420) >= 220);
});

test('Co-op snapshot/delta round-trip syncs telegraphs, channel, shield facing/broken, tethers, affixes, rings, echoes & RunSuspendSaveV1 persists Codex', () => {
  // 1. Co-op wire round-trip
  const host = makeWorld('VERB_COOP', 3, 2, 'host');
  const client = makeWorld('VERB_COOP', 3, 2, 'client');
  client.applyRemoteRoom(JSON.parse(JSON.stringify(host.room)));

  const lancer = createEnemy(host.allocId(), 'aegis_lancer', { x: 520, y: 360 }, 3, host.rng, { ruleAffixes: ['rotating_aegis'] });
  assignRuleEliteAffix(lancer, 'rotating_aegis');
  lancer.telegraphTier = 'T2';
  lancer.isHeavyTelegraph = true;
  lancer.verbState!.shieldFacingAngle = 1.15;
  lancer.verbState!.shieldBrokenTimer = 2.4;
  lancer.verbState!.aegisOrbitAngle = 2.1;

  const siphon = createEnemy(host.allocId(), 'rift_siphon', { x: 820, y: 380 }, 3, host.rng, { ruleAffixes: ['prismatic_link'] });
  assignRuleEliteAffix(siphon, 'prismatic_link');
  siphon.telegraphTier = 'T3';
  siphon.verbState!.channelTimer = 0.95;
  siphon.verbState!.channelDuration = 1.4;
  siphon.verbState!.tetherTargetIds = [lancer.id];
  siphon.verbState!.reflectionPreview = { x1: 820, y1: 380, bx: 1392, by: 380, x2: 1052, y2: 380 };

  host.enemies = [lancer, siphon];
  host.runtime.nullRings = [{ id: 701, enemyId: 1, x: 640, y: 440, radius: 112.5, maxRadius: 250, speed: 235, thickness: 22, hitSlots: [] }];
  host.runtime.deathEchoes = [{
    id: 702, sourceArchetype: 'phase_stalker', x: 700, y: 450, radius: 18, angle: 0.75,
    targetX: 700, targetY: 450, attackKind: 'radial', attackRadius: 112, timer: 0.62, maxTimer: 0.9,
  }];

  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const rawSnap = buildNetSnapshot(host, { tick: 19, phase: 'playing', roomSerial: 4, modalSecondsLeft: 0, fx: [] });
  const wire = encoder.encode(rawSnap);
  const decoded = decoder.decode(JSON.parse(JSON.stringify(wire)));
  const mirror = new ClientMirrorState();
  applyNetSnapshot(client, decoded, mirror, 0.25);

  const cLancer = client.enemies.find((e) => e.id === lancer.id);
  const cSiphon = client.enemies.find((e) => e.id === siphon.id);
  assert.equal(cLancer?.telegraphTier, 'T2');
  assert.deepEqual(cLancer?.ruleAffixes, ['rotating_aegis']);
  assert.equal(cLancer?.verbState?.shieldFacingAngle, 1.15);
  assert.equal(cLancer?.verbState?.shieldBrokenTimer, 2.4);
  assert.equal(cLancer?.verbState?.aegisOrbitAngle, 2.1);

  assert.equal(cSiphon?.telegraphTier, 'T3');
  assert.deepEqual(cSiphon?.ruleAffixes, ['prismatic_link']);
  assert.equal(cSiphon?.verbState?.channelTimer, 0.95);
  assert.equal(cSiphon?.verbState?.channelDuration, 1.4);
  assert.deepEqual(cSiphon?.verbState?.tetherTargetIds, [lancer.id]);
  assert.deepEqual(cSiphon?.verbState?.reflectionPreview, { x1: 820, y1: 380, bx: 1392, by: 380, x2: 1052, y2: 380 });

  assert.equal(client.runtime.nullRings.length, 1);
  assert.equal(client.runtime.nullRings[0].radius, 112.5);
  assert.equal(client.runtime.deathEchoes.length, 1);
  assert.equal(client.runtime.deathEchoes[0].timer, 0.62);

  // 2. RunSuspendSaveV1 Codex persistence for all 6 archetypes & 6 affixes
  resetCodexCacheForTest();
  const solo = makeWorld('CODEX_SAVE', 2, 1, 'solo');
  solo.runtime.stageGraph = generateStageGraph('CODEX_SAVE', 'act_1_iron_foundry', 1);
  for (const comp of ENCOUNTER_COMPOSITIONS) {
    spawnDirectedEncounter(solo, 2, { compositionId: comp.id });
  }
  for (const af of RULE_ELITE_AFFIX_CATALOG) {
    const dummy = createEnemy(solo.allocId(), 'aegis_lancer', { x: 600, y: 300 }, 2, solo.rng, { ruleAffixes: [af.id] });
    assignRuleEliteAffix(dummy, af.id);
  }

  const beforeCodex = getCodexSnapshot();
  for (const arch of NEW_ENEMY_ARCHETYPES) {
    assert.ok(beforeCodex.enemies.includes(arch.id), `Codex must auto-unlock ${arch.id}`);
  }
  for (const af of RULE_ELITE_AFFIX_CATALOG) {
    assert.ok(beforeCodex.affixes.includes(af.id), `Codex must auto-unlock affix ${af.id}`);
  }

  const session = createRunSessionState();
  const saved = captureRunSuspendSave(solo, session, 'save_and_exit', 1700000000000);
  assert.ok(saved, 'Solo expedition must produce valid RunSuspendSaveV1');

  // Wipe Codex cache & restore from JSON-cloned RunSuspendSaveV1
  resetCodexCacheForTest();
  assert.equal(getCodexSnapshot().affixes.length, 0);
  const restoredWorld = makeWorld('EMPTY_W', 1, 1, 'solo');
  applyRunSuspendSave(restoredWorld, JSON.parse(JSON.stringify(saved)), createRunSessionState());
  const afterCodex = getCodexSnapshot();
  for (const arch of NEW_ENEMY_ARCHETYPES) {
    assert.ok(afterCodex.enemies.includes(arch.id), `RunSuspendSaveV1 must restore enemy Codex entry ${arch.id}`);
  }
  for (const af of RULE_ELITE_AFFIX_CATALOG) {
    assert.ok(afterCodex.affixes.includes(af.id), `RunSuspendSaveV1 must restore affix Codex entry ${af.id}`);
  }

  // Ensure updateCollisionSystem runs cleanly on restored world without NaN
  updateCollisionSystem(restoredWorld, DT);
  assert.ok(Number.isFinite(restoredWorld.player.x));
});
