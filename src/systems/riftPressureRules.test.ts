import assert from 'node:assert/strict';
import test from 'node:test';
import { enterCityHubInWorld } from '../core/hub/cityHubSimulation';
import { applyNetSnapshot, ClientMirrorState } from '../core/net/snapshotApplier';
import { buildNetSnapshot } from '../core/net/snapshotSerializer';
import { beginWorldCampaignExpedition } from '../core/rpg/campaignAndContracts';
import { createDefaultWorldSaveV2, CRUCIBLE_REGION_1_ID } from '../core/save/worldSaveTypes';
import { resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { EnemyArchetype, EnemyEntity, GameEvents, RuleEliteAffixId, SquadSeat } from '../core/types';
import { World } from '../core/World';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { CAMPAIGN_ACTS } from '../data/campaignActs';
import { RULE_ELITE_AFFIX_CATALOG, RULE_ELITE_AFFIX_PARAMS } from '../data/eliteAffixes';
import { computeBlacksmithSlag, describeRiftPressure } from '../data/riftPressureRules';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { createEnemy } from '../entities/Enemy';
import { maybeSpawnRiftHeraldInZone } from './corruptedSectors';
import { configureCrucibleRun } from './crucibleRuntime';
import { buildHudDecisionSnapshot } from './decisionHudSnapshot';
import { spawnDirectedEncounter } from './encounterDirector';
import { spawnAmbushSecondWave } from './encounterHooks';
import { assignRuleEliteAffix, onThermalSealDamagedByPlayer, tickDeathEchoPhantoms, updateRuleEliteAffixTick } from './enemyAI/ruleEliteAffixes';
import { getDynamicAttackTokenCap, trySpawnMidRoomReinforcements } from './enemyAI/stageEscalation';
import { checkNewArchetypeOrAffixShieldBlock, getEnemyVerbCadenceMultiplier } from './enemyAI/verbCounterplayHooks';
import { getActiveRiftPressure, stackExtraEliteAffixes } from './riftPressureRuntime';
import { awardBlacksmithCombatDrops } from './rpg/runeAndDoctrineHooks';
import { collectEnemyEncounterVisualState, scheduleFairT2ImpactDelay } from './telegraphSystem';
import { scheduleNextCombatWave, updateDynamicWaveDirector } from './waveDirector';
import { enterWorldRegion } from './worldRegionRuntime';
import { getCrucibleRegion1 } from '../core/worldRegion/ldtkLoader';

const DT = 1 / 60;
const [ACT_1, ACT_2, , ACT_4] = CAMPAIGN_ACTS.map((a) => a.id);

/** Fresh run whose pressure comes from the persistent save, exactly like a real expedition. */
function makeWorld(pressure: number, opts: { seed?: string; room?: number; players?: number; netRole?: 'solo' | 'host' | 'client' } = {}): World {
  resetWorldSaveV2CacheForTest({ ...createDefaultWorldSaveV2(), conqueredRegions: [CRUCIBLE_REGION_1_ID], riftPressure: pressure });
  const world = new World(new EventBus<GameEvents>(6), opts.seed ?? 'RIFT_RULES');
  world.netRole = opts.netRole ?? 'solo';
  if ((opts.players ?? 1) > 1) {
    world.squadRoster = Array.from({ length: opts.players! }, (_, i): SquadSeat => ({ slot: i, name: `J${i + 1}`, appearance: world.appearance }));
  }
  world.resetRun(world.seed, false, opts.room ?? 2);
  return world;
}

/** Empty arena with the hero parked away from (640, 460). */
function clearArena(world: World): void {
  world.enemies = [];
  world.room.obstacles = [];
  world.statusZones = [];
  world.runtime.deathEchoes = [];
  for (const p of world.players) {
    p.x = 1100; p.y = 700; p.hp = 6; p.maxHp = Math.max(p.maxHp, 6);
    p.invulnTimer = 0; p.dashTimer = 0; p.parryWindowTimer = 0;
  }
}

function addEnemy(world: World, x: number, y: number, opts: { archetype?: EnemyArchetype; affixes?: RuleEliteAffixId[]; elite?: boolean } = {}): EnemyEntity {
  const e = createEnemy(world.allocId(), opts.archetype ?? 'feinter', { x, y }, 2, world.rng, { noHpBloat: true, isElite: opts.elite });
  for (const id of opts.affixes ?? []) assignRuleEliteAffix(e, id);
  e.vx = 0; e.vy = 0;
  world.enemies.push(e);
  return e;
}

const kill = (world: World, e: EnemyEntity) => finalizeEnemyDeath(world, e, 999, 1, 0);
const detonations = (world: World) => world.runtime.deathEchoes.filter((d) => d.kind === 'rift_detonation');
function runEchoes(world: World, sec: number): void {
  for (let i = 0; i < Math.ceil(sec / DT); i++) tickDeathEchoPhantoms(world, DT);
}

/** Runs an elite whose SECOND affix is `second` through its real hook. */
function duo(second: RuleEliteAffixId): { world: World; elite: EnemyEntity } {
  const world = makeWorld(0);
  clearArena(world);
  const first: RuleEliteAffixId = second === 'prismatic_link' ? 'rotating_aegis' : 'prismatic_link';
  return { world, elite: addEnemy(world, 640, 460, { affixes: [first, second] }) };
}

test('Every rule affix fully works in second position', () => {
  {
    const { world, elite } = duo('prismatic_link');
    updateRuleEliteAffixTick(world, elite, world.player, DT);
    assert.ok(elite.verbState?.reflectionPreview);
    const shot = world.spawnProjectile({ owner: 'enemy', kind: 'enemy', x: elite.x, y: elite.y, vx: 200, vy: 0, radius: 5, damage: 1, maxLife: 2, pierceLeft: 0, color: '#fff' });
    assert.equal(shot.bouncesLeft, 1);
  }
  {
    const { world, elite } = duo('rotating_aegis');
    updateRuleEliteAffixTick(world, elite, world.player, DT);
    elite.verbState!.aegisOrbitAngle = 0;
    const shot = world.spawnProjectile({ owner: 'player', kind: 'bolt', x: elite.x + 30, y: elite.y, vx: -300, vy: 0, radius: 5, damage: 5, maxLife: 2, pierceLeft: 0, color: '#fff' });
    shot.prevX = elite.x + 60; shot.prevY = elite.y;
    assert.equal(checkNewArchetypeOrAffixShieldBlock(world, elite, shot), true);
  }
  {
    const { world, elite } = duo('gravity_anchor');
    world.player.x = elite.x + 90; world.player.y = elite.y;
    const hp = world.player.hp;
    let pulled = false;
    for (let i = 0; i < 6 / DT; i++) {
      updateRuleEliteAffixTick(world, elite, world.player, DT);
      pulled ||= world.player.x < elite.x + 89;
    }
    assert.ok(pulled && world.player.hp < hp, 'pull and T2 slash must both land');
  }
  {
    const { world, elite } = duo('thermal_seal');
    world.player.x = elite.x + 60; world.player.y = elite.y;
    elite.vx = 120;
    for (let i = 0; i < 30; i++) updateRuleEliteAffixTick(world, elite, world.player, DT);
    assert.ok(world.statusZones.some((z) => z.kind === 'fire'), 'fire trail');
    const hp = world.player.hp;
    assert.equal(onThermalSealDamagedByPlayer(world, elite, world.player), true);
    for (let i = 0; i < 30; i++) updateRuleEliteAffixTick(world, elite, world.player, DT);
    assert.equal(world.player.hp, hp - 1, 'thermal vent');
  }
  {
    const { world, elite } = duo('death_echo');
    world.player.x = elite.x + 40; world.player.y = elite.y;
    const hp = world.player.hp;
    kill(world, elite);
    assert.equal(world.runtime.deathEchoes.length, 1);
    runEchoes(world, RULE_ELITE_AFFIX_PARAMS.deathEcho.delaySec + 0.05);
    assert.equal(world.player.hp, hp - 2);
  }
  {
    const { world, elite } = duo('coordinated_vanguard');
    const ally = addEnemy(world, elite.x + 100, elite.y);
    updateRuleEliteAffixTick(world, elite, world.player, DT);
    assert.ok(getEnemyVerbCadenceMultiplier(ally) < 1);
  }
});

test('Stacked affixes decay shared timers once per tick and draw one non-overlapping badge each', () => {
  const world = makeWorld(0);
  clearArena(world);
  const e = addEnemy(world, 640, 460, { affixes: ['thermal_seal', 'gravity_anchor', 'rotating_aegis'] });
  e.verbState!.thermalVentCd = 1;
  updateRuleEliteAffixTick(world, e, world.player, 0.1);
  assert.ok(Math.abs(e.verbState!.thermalVentCd! - 0.9) < 1e-9);
  const badges = collectEnemyEncounterVisualState(world).eliteAffixes.filter((a) => a.enemyId === e.id);
  assert.deepEqual(badges.map((b) => [b.affixId, b.stackIndex]), [['thermal_seal', 0], ['gravity_anchor', 1], ['rotating_aegis', 2]]);
});

test('Extra affixes come from act and P2, stay unique and never exceed 3', () => {
  const count = (pressure: number, actId: typeof ACT_1 | null): number => {
    const world = makeWorld(pressure);
    clearArena(world);
    world.runtime.stageGraph = null;
    if (actId) beginWorldCampaignExpedition(world, actId, 'balanced_vanguard');
    const e = addEnemy(world, 640, 460, { affixes: ['thermal_seal'] });
    const hp = e.maxHp;
    stackExtraEliteAffixes(world, e);
    assert.equal(new Set(e.ruleAffixes).size, e.ruleAffixes!.length);
    assert.equal(e.maxHp, hp);
    return e.ruleAffixes!.length;
  };
  assert.deepEqual([count(0, null), count(1, null), count(2, null)], [1, 1, 2]);
  assert.deepEqual([count(0, ACT_1), count(0, ACT_2), count(2, ACT_2), count(0, ACT_4), count(5, ACT_4)], [1, 2, 3, 3, 3]);

  const world = makeWorld(0);
  const e = addEnemy(world, 640, 460);
  for (const a of RULE_ELITE_AFFIX_CATALOG) assignRuleEliteAffix(e, a.id);
  assert.equal(e.ruleAffixes!.length, 3);
});

test('P2 reaches directed, wave and ambush elites; regular enemies never get affixes', () => {
  for (const [pressure, expected] of [[0, 1], [2, 2]] as const) {
    const world = makeWorld(pressure);
    world.runtime.stageGraph = null;
    world.enemies = [];
    spawnDirectedEncounter(world, 2, { compositionId: 'jaula_angular', extraElites: 1 });
    const elites = world.enemies.filter((e) => e.isElite);
    assert.ok(elites.length > 0 && elites.every((e) => e.ruleAffixes?.length === expected));
    assert.ok(world.enemies.every((e) => e.isElite || !e.ruleAffixes));
    world.enemies = [];
    spawnAmbushSecondWave(world);
    assert.equal(world.enemies.find((e) => e.isElite)?.ruleAffixes?.length ?? 0, expected - 1);
  }
});

test('Rift Herald keeps 2 affixes, 3 at P5, all in its own list', () => {
  for (const [pressure, expected] of [[2, 2], [4, 2], [5, 3]] as const) {
    const world = makeWorld(pressure, { seed: 'CRU-4M8Q-9Z' });
    configureCrucibleRun(world, { seedCode: 'CRU-4M8Q-9Z', selectedMutators: [], riftPressure: pressure });
    const entry = world.runtime.crucible!.corruptedSectors[0];
    enterWorldRegion(world, CRUCIBLE_REGION_1_ID, entry.sectorId);
    const sector = getCrucibleRegion1().sectorById[entry.sectorId];
    const zone = sector.encounterZones.find((z) => z.zoneId === entry.heraldZoneId)!;
    const herald = maybeSpawnRiftHeraldInZone(world, sector, zone)!;
    assert.equal(new Set(herald.ruleAffixes).size, expected);
  }
});

test('Material points add +3 slag each (max 4), then P4 multiplies by 1.25', () => {
  assert.deepEqual([0, 1, 4, 9].map((p) => computeBlacksmithSlag(10, p, 0)), [10, 13, 22, 22]);
  assert.deepEqual([computeBlacksmithSlag(10, 2, 3), computeBlacksmithSlag(10, 2, 4)], [16, 20]);

  const slagFrom = (source: 'elite' | 'boss' | 'secret', pressure: number, inCampaign: boolean): number => {
    const world = makeWorld(pressure);
    world.runtime.stageGraph = null;
    world.room.floorNumber = 1;
    if (inCampaign) beginWorldCampaignExpedition(world, ACT_1, 'elite_hunt');
    world.rpgProfile = structuredClone(world.rpgProfile);
    world.rpgProfile.campaignDecisions = {};
    world.rpgProfile.campaignState!.activeEndgameModifiers = [];
    world.rpgProfile.campaignState!.selectedRouteStyle = 'elite_hunt';
    const before = world.rpgProfile.craftMaterials?.slag_shard ?? 0;
    awardBlacksmithCombatDrops(world, world.player, source, 0, 0);
    return (world.rpgProfile.craftMaterials?.slag_shard ?? 0) - before;
  };
  // elite_hunt route = 1 material point
  assert.deepEqual((['elite', 'boss', 'secret'] as const).map((s) => slagFrom(s, 0, true)), [10, 19, 15]);
  assert.deepEqual((['elite', 'boss', 'secret'] as const).map((s) => slagFrom(s, 4, true)), [13, 24, 19]);
  assert.equal(slagFrom('elite', 0, false), 7, 'no campaign act, no material points');
});

test('P1 adds exactly one attack token, in the first room of a run and in a region, never in the hub', () => {
  const base = getDynamicAttackTokenCap(makeWorld(0, { room: 1 }));
  const p1 = makeWorld(1, { room: 1 });
  assert.equal(getDynamicAttackTokenCap(p1), base + 1);
  assert.equal(getDynamicAttackTokenCap(makeWorld(4, { room: 1 })), base + 1);

  enterWorldRegion(p1, CRUCIBLE_REGION_1_ID);
  assert.equal(getActiveRiftPressure(p1), 1);
  assert.equal(getActiveRiftPressure(makeWorld(0, { seed: 'DAILY-2026-12-15' })), 3, 'daily pressure is fixed');

  const hub = makeWorld(5);
  enterCityHubInWorld(hub);
  assert.equal(getActiveRiftPressure(hub), 0);
  clearArena(hub);
  kill(hub, addEnemy(hub, 640, 460, { elite: true }));
  assert.equal(detonations(hub).length, 0);
});

test('P3: elites always and ~25% of regular enemies detonate; below P3 nobody does', () => {
  const low = makeWorld(2);
  clearArena(low);
  kill(low, addEnemy(low, 640, 460, { elite: true }));
  assert.equal(detonations(low).length, 0);

  const roll = () => {
    const world = makeWorld(3);
    clearArena(world);
    const hits: boolean[] = [];
    for (let i = 0; i < 400; i++) {
      const before = detonations(world).length;
      kill(world, addEnemy(world, 640, 460));
      hits.push(detonations(world).length > before);
      world.enemies = [];
    }
    return hits;
  };
  const a = roll();
  assert.deepEqual(a, roll(), 'same seed, same corpses');
  const ratio = a.filter(Boolean).length / a.length;
  assert.ok(ratio > 0.18 && ratio < 0.32, `ratio ${ratio}`);

  const world = makeWorld(3);
  clearArena(world);
  kill(world, addEnemy(world, 640, 460, { elite: true }));
  const [d] = detonations(world);
  assert.deepEqual([d.timer, d.maxTimer, d.attackRadius], [0.85, 0.85, 96]);
  assert.ok(collectEnemyEncounterVisualState(world).telegraphs.some((t) => t.id === -d.id && t.radius === 96));
});

test('P3 blast: 1 HP to players, 25% max HP to enemies, bosses immune, parryable, radius 96', () => {
  const world = makeWorld(3);
  clearArena(world);
  const elite = addEnemy(world, 640, 460, { elite: true });
  const near = addEnemy(world, 700, 460);
  near.shield = 50; near.maxShield = 50;
  const far = addEnemy(world, 640 + 96 + 60, 460);
  const boss = createEnemy(world.allocId(), 'boss', { x: 650, y: 460 }, 2, world.rng, {});
  world.enemies.push(boss);
  const bossHp = boss.hp;
  world.player.x = 640; world.player.y = 460 + 95;
  kill(world, elite);
  runEchoes(world, 0.8);
  assert.equal(world.player.hp, 6, 'telegraph gives 0.85s');
  runEchoes(world, 0.1);
  assert.equal(world.player.hp, 5);
  assert.equal(near.hp, near.maxHp - Math.round(near.maxHp * 0.25));
  assert.equal(far.hp, far.maxHp);
  assert.equal(boss.hp, bossHp);

  clearArena(world);
  world.player.x = 640; world.player.y = 480;
  kill(world, addEnemy(world, 640, 460, { elite: true }));
  runEchoes(world, 0.7);
  world.player.parryWindowTimer = 0.3;
  runEchoes(world, 0.2);
  assert.equal(world.player.hp, 6, 'parried');
  assert.equal(detonations(world).length, 0);

  clearArena(world);
  const out = world.player;
  out.x = 640; out.y = 460 + 98;
  kill(world, addEnemy(world, 640, 460, { elite: true }));
  runEchoes(world, 0.9);
  assert.equal(out.hp, 6, 'outside the 96px radius');
});

test('P3 detonation kills never chain, even through a primed volatile husk', () => {
  const world = makeWorld(3);
  clearArena(world);
  const victims = Array.from({ length: 8 }, (_, i) => addEnemy(world, 600 + i * 10, 470, { elite: true }));
  const husk = addEnemy(world, 640, 440, { archetype: 'volatile_husk', elite: true });
  for (const v of [...victims, husk]) v.hp = 1;
  kill(world, addEnemy(world, 640, 460, { elite: true }));
  runEchoes(world, 0.9);
  assert.ok(victims.every((v) => v.dying));
  assert.equal(husk.dying, false, 'husk primes its own blast');
  assert.ok((husk.verbState?.primedBlastTimer ?? 0) > 0);
  assert.equal(detonations(world).length, 0);
  kill(world, husk);
  assert.equal(detonations(world).length, 0);
  // The suppression window closes: a later player kill detonates again.
  kill(world, addEnemy(world, 640, 460, { elite: true }));
  assert.equal(detonations(world).length, 1);
});

test('P3 detonations do not delay real T2 attacks', () => {
  const world = makeWorld(3);
  clearArena(world);
  const clean = scheduleFairT2ImpactDelay(world, 0.8);
  for (let i = 0; i < 4; i++) kill(world, addEnemy(world, 300 + i * 40, 460, { elite: true }));
  assert.equal(detonations(world).length, 4);
  assert.equal(scheduleFairT2ImpactDelay(world, 0.8), clean);
});

test('P4: reinforcement threshold +0.10 (clamped) in campaign rooms and region flankers', () => {
  const p0 = makeWorld(0).encounter.reinforcementThresholdPct!;
  assert.equal(makeWorld(3).encounter.reinforcementThresholdPct, p0);
  assert.equal(makeWorld(4).encounter.reinforcementThresholdPct, +(p0 + 0.1).toFixed(3));

  const flankers = (pressure: number): boolean => {
    const world = makeWorld(pressure);
    clearArena(world);
    world.room.floorNumber = 3;
    world.room.isBossRoom = false; world.room.isBonusRoom = false; world.room.mutator = 'none';
    world.encounter.midRoomReinforcementsSpawned = false;
    world.encounter.initialEnemyCount = 10;
    for (let i = 0; i < 5; i++) addEnemy(world, 300 + i * 60, 300);
    return trySpawnMidRoomReinforcements(world);
  };
  assert.deepEqual([flankers(3), flankers(4)], [false, true]);
});

test('Enemy archetypes, positions and max HP are identical between P0 and P4, waves included', () => {
  const roster = (pressure: number, seed: string, room: number) => {
    const world = makeWorld(pressure, { seed, room });
    const pack = world.enemies.map((e) => [e.archetype, e.x, e.y, e.maxHp, e.maxShield]);
    world.enemies = [];
    if (scheduleNextCombatWave(world)) for (let i = 0; i < 60; i++) updateDynamicWaveDirector(world, DT);
    const wave = world.enemies.map((e) => [e.archetype, e.x, e.y, e.maxHp, e.maxShield]);
    return { pack, wave };
  };
  let waves = 0;
  for (const seed of ['HP_A', 'HP_B', 'HP_C']) {
    for (const room of [1, 2, 4, 5, 9, 14]) {
      const p0 = roster(0, seed, room);
      waves += p0.wave.length > 0 ? 1 : 0;
      assert.deepEqual(roster(4, seed, room), p0, `${seed} room ${room}`);
    }
  }
  assert.ok(waves >= 6, 'reinforcement waves must be compared too');
});

test('Co-op guest mirrors stacked affixes, wind-ups, detonations and the host pressure', () => {
  const host = makeWorld(3, { players: 2, netRole: 'host' });
  clearArena(host);
  const elite = addEnemy(host, 640, 460, { affixes: ['rotating_aegis', 'gravity_anchor', 'thermal_seal'] });
  elite.verbState!.gravitySlashTimer = 0.5;
  elite.verbState!.thermalVentWindup = 0.3;
  kill(host, addEnemy(host, 800, 460, { elite: true }));

  const guest = makeWorld(5, { players: 2, netRole: 'client' });
  assert.equal(getActiveRiftPressure(guest), 0, "the guest's own save is ignored");
  guest.applyRemoteRoom(structuredClone(host.room));
  const wire = new SnapshotDeltaEncoder().encode(buildNetSnapshot(host, { tick: 3, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] }));
  applyNetSnapshot(guest, new SnapshotDeltaDecoder().decode(JSON.parse(JSON.stringify(wire))), new ClientMirrorState(), 0.1);

  assert.equal(getActiveRiftPressure(guest), 3);
  assert.equal(buildHudDecisionSnapshot(guest).worldBackbone?.crucibleEndgame?.riftPressure, 3);
  assert.deepEqual(guest.enemies.find((e) => e.id === elite.id)?.ruleAffixes, elite.ruleAffixes);
  const hostView = collectEnemyEncounterVisualState(host);
  const guestView = collectEnemyEncounterVisualState(guest);
  assert.deepEqual(guestView.eliteAffixes, hostView.eliteAffixes);
  const key = (v: typeof hostView) => v.telegraphs.map((t) => [t.id, t.tier, t.shape, t.x, t.y, t.radius, t.remainingSec]);
  assert.deepEqual(key(guestView), key(hostView));
  assert.equal(key(guestView).length, 3, 'slash, vent and detonation');
});

test('HUD names the tier and lists cumulative rules', () => {
  assert.deepEqual(describeRiftPressure(0), { level: 0, name: null, rules: [] });
  assert.equal(describeRiftPressure(3).name, 'Detonante');
  assert.deepEqual([1, 2, 3, 4, 5].map((p) => describeRiftPressure(p).rules.length), [1, 2, 3, 4, 5]);
});
