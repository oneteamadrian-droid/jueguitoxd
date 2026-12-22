import assert from 'node:assert/strict';
import test from 'node:test';
import { computeBossEnemyHpScale, computeRegularEnemyHpScale } from './difficultyCurve';
import {
  capCoreWeaponDamage,
  FORGE_CAPS,
  getCoreForgeIncrementalStep,
  getCoreForgeTierBonus,
} from './combat/combatCaps';
import { applyNetSnapshot, ClientMirrorState } from './net/snapshotApplier';
import { buildNetSnapshot } from './net/snapshotSerializer';
import { selectSpecialEncounterEvent } from './rpg/rpgEncounterDirector';
import {
  composeTacticalSquad,
  selectTacticalEncounterCategory,
  TACTICAL_ENCOUNTER_BLUEPRINTS,
} from './rpg/tacticalEncounterDirector';
import type { GameEvents, SquadSeat } from './types';
import { World } from './World';
import { BOSS_BALANCE, getBossHpStageMultiplier, getStageEnemyHpMultiplier } from '../data/balance';
import { getBossConfig } from '../data/bosses';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../entities/Enemy';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { ENCOUNTER_COMPOSITIONS } from '../systems/encounterDirector';
import {
  ACTIVE_AFFIX_CONSTANTS,
  assignActiveEliteAffix,
  checkFrontalShieldReflection,
  isOverchargeFrontalShieldActive,
  updateActiveEliteAffixTick,
} from '../systems/enemyAI/eliteActiveAffixes';
import { HEAVY_TELEGRAPH_FLOORS } from '../systems/enemyAI/stageEscalation';

function makeWorld(seed: string, startRoom = 1, squadSize = 1, netRole: 'solo' | 'host' | 'client' = 'solo'): World {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, seed);
  world.netRole = netRole;
  if (squadSize > 1) {
    const roster: SquadSeat[] = [];
    for (let i = 0; i < squadSize; i++) {
      roster.push({ slot: i, name: `J${i + 1}`, appearance: world.appearance });
    }
    world.squadRoster = roster;
  }
  world.resetRun(seed, false, startRoom);
  return world;
}

test('Condition 5: Co-op SnapshotDeltaEncoder/Decoder + serializer/applier retrocompatible round-trip', () => {
  const host = makeWorld('COOPSYNC1', 12, 2, 'host');
  const client = makeWorld('COOPSYNC1', 12, 2, 'client');
  client.applyRemoteRoom(JSON.parse(JSON.stringify(host.room)));

  // Populate per-player anti-static telemetry
  host.players[0].pressureLevel = 0.84;
  host.players[0].lockOnProgress = 0.67;
  host.players[1].pressureLevel = 0.12;
  host.players[1].lockOnProgress = 0;

  // Spawn all 3 new tactical archetypes with active affixes, visual states, and heavy telegraph
  const warden = createEnemy(host.allocId(), 'aegis_warden', { x: 420, y: 310 }, 12, host.rng, { isElite: true });
  assignActiveEliteAffix(warden, 'overcharge_aura');
  warden.activeAffixState!.windupTimer = 0.41;
  warden.activeAffixState!.activeWindow = 0;
  warden.activeAffixState!.facingAngle = 1.25;
  warden.isHeavyTelegraph = true;

  const weaver = createEnemy(host.allocId(), 'rift_weaver', { x: 640, y: 340 }, 12, host.rng, { isElite: true });
  assignActiveEliteAffix(weaver, 'tether');
  weaver.activeAffixState!.linkedIds = [warden.id];

  const harrier = createEnemy(host.allocId(), 'harrier', { x: 820, y: 360 }, 12, host.rng, { isElite: true });
  assignActiveEliteAffix(harrier, 'hunter');
  harrier.activeAffixState!.activeWindow = 0.52;
  harrier.activeAffixState!.blinkTargetX = 510;
  harrier.activeAffixState!.blinkTargetY = 440;

  host.enemies = [warden, weaver, harrier];

  // Heavy & normal projectiles, heavy mortar, and heavy beam
  host.projectiles.clear();
  const heavyProj = host.spawnProjectile({
    owner: 'enemy',
    kind: 'enemy',
    x: 500,
    y: 350,
    vx: 300,
    vy: 0,
    radius: 7,
    damage: 2,
    damageAmount: 2,
    isHeavyTelegraph: true,
    maxLife: 2,
    pierceLeft: 0,
    color: '#d92638',
  });
  const normalProj = host.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: 360,
    y: 360,
    vx: 620,
    vy: 0,
    radius: 5,
    damage: 24,
    maxLife: 2,
    pierceLeft: 0,
    color: '#38bdf8',
  });
  host.mortarTelegraphs = [
    { id: 901, x: 560, y: 400, radius: 70, timer: 0.9, maxTimer: 1.05, damage: 2, color: '#d92638', isHeavyTelegraph: true },
  ];
  host.bossBeams = [
    {
      id: 902,
      x1: 200,
      y1: 200,
      x2: 900,
      y2: 200,
      width: 24,
      timer: 0.85,
      maxTimer: 1.05,
      damage: 2,
      color: '#d92638',
      isHeavyTelegraph: true,
    },
  ];

  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const rawSnap = buildNetSnapshot(host, { tick: 42, phase: 'playing', roomSerial: 7, modalSecondsLeft: 0, fx: [] });
  const wire = encoder.encode(rawSnap);

  // Retrocompatibility check: normal projectile wire tuple stays 9 elements; heavy projectile appends optional 10th bit
  const wireHeavyProj = wire.pr.find((p) => p[0] === heavyProj.id);
  const wireNormalProj = wire.pr.find((p) => p[0] === normalProj.id);
  assert.ok(wireHeavyProj && wireHeavyProj[9] === 1);
  assert.ok(wireNormalProj && wireNormalProj.length === 9);

  const wireJson = JSON.parse(JSON.stringify(wire));
  const decoded = decoder.decode(wireJson);
  const mirror = new ClientMirrorState();
  applyNetSnapshot(client, decoded, mirror, 0.5);

  // Players anti-static sync
  assert.equal(client.players[0].pressureLevel, 0.84);
  assert.equal(client.players[0].lockOnProgress, 0.67);
  assert.equal(client.players[1].pressureLevel, 0.12);
  assert.equal(client.players[1].lockOnProgress, 0);

  // All 3 new archetypes + heavy telegraph + activeAffix visual state
  const cWarden = client.enemies.find((e) => e.id === warden.id);
  const cWeaver = client.enemies.find((e) => e.id === weaver.id);
  const cHarrier = client.enemies.find((e) => e.id === harrier.id);
  assert.equal(cWarden?.archetype, 'aegis_warden');
  assert.equal(cWarden?.isHeavyTelegraph, true);
  assert.equal(cWarden?.activeAffix, 'overcharge_aura');
  assert.equal(cWarden?.activeAffixState?.windupTimer, 0.41);
  assert.equal(cWarden?.activeAffixState?.facingAngle, 1.25);

  assert.equal(cWeaver?.archetype, 'rift_weaver');
  assert.equal(cWeaver?.activeAffix, 'tether');
  assert.deepEqual(cWeaver?.activeAffixState?.linkedIds, [warden.id]);

  assert.equal(cHarrier?.archetype, 'harrier');
  assert.equal(cHarrier?.activeAffix, 'hunter');
  assert.equal(cHarrier?.activeAffixState?.activeWindow, 0.52);
  assert.equal(cHarrier?.activeAffixState?.blinkTargetX, 510);
  assert.equal(cHarrier?.activeAffixState?.blinkTargetY, 440);

  // Heavy telegraph preserved on projectiles, mortars, and beams
  assert.equal(mirror.projectiles.get(heavyProj.id)?.isHeavyTelegraph, true);
  assert.equal(mirror.projectiles.get(normalProj.id)?.isHeavyTelegraph, false);
  assert.equal(client.mortarTelegraphs[0]?.isHeavyTelegraph, true);
  assert.equal(client.bossBeams[0]?.isHeavyTelegraph, true);

  // Retrocompatible legacy v2 payload without optional tactical fields decodes cleanly with safe defaults
  const legacyWire = JSON.parse(JSON.stringify(wire));
  delete legacyWire.pl[0].pr;
  delete legacyWire.pl[0].lo;
  delete legacyWire.en[0].hv;
  delete legacyWire.en[0].af;
  delete legacyWire.en[0].av;
  legacyWire.pr = legacyWire.pr.map((tuple: unknown[]) => tuple.slice(0, 9));
  const legacyDecoded = new SnapshotDeltaDecoder().decode(legacyWire);
  assert.equal(legacyDecoded.players[0].pressureLevel, undefined);
  assert.equal(legacyDecoded.enemies[0].isHeavyTelegraph, undefined);
  assert.equal(legacyDecoded.enemies[0].activeAffix, undefined);
  assert.equal(legacyDecoded.projectiles[0].isHeavyTelegraph, undefined);
});

test('Condition 1: Act × Stage HP curve (elite=1.70x, Act×Stage boss curve, zero raw room-ID bloat) & core forge (+18%/+9%/+4%, cap 2.10x)', () => {
  // Regular & elite HP follow Act × Stage × room-step curve and classic elite multiplier is exact 1.70x
  const rng = new SeededRng('FORM01');
  const r6Normal = createEnemy(1, 'feinter', { x: 400, y: 400 }, 6, rng, {
    isElite: false,
    actOrder: 1,
    stageIndex: 2,
    roomStepFromEntry: 0,
  });
  const r6Elite = createEnemy(2, 'feinter', { x: 400, y: 400 }, 6, rng, {
    isElite: true,
    actOrder: 1,
    stageIndex: 2,
    roomStepFromEntry: 0,
  });
  const expectedNormalHp = Math.round(ENEMY_CONFIGS.feinter.baseHp * computeRegularEnemyHpScale(1, 2, 0));
  const expectedEliteHp = Math.round(ENEMY_CONFIGS.feinter.baseHp * computeRegularEnemyHpScale(1, 2, 0) * 1.7);
  assert.equal(r6Normal.maxHp, expectedNormalHp);
  assert.equal(r6Elite.maxHp, expectedEliteHp);

  // Boss balance constants remain intact, and boss HP scales by base boss HP × Act × Stage boss factor (1.00..1.40)
  assert.equal(BOSS_BALANCE.stage1HpMult, 2.6);
  assert.equal(BOSS_BALANCE.stageHpStepPerStage, 0.25);
  assert.equal(BOSS_BALANCE.maxStageHpMult, 4.6);
  assert.equal(BOSS_BALANCE.bossExtraStageFactor, 0.1);
  assert.equal(getBossHpStageMultiplier(1), 2.6);
  assert.equal(getBossHpStageMultiplier(2), 2.85);
  assert.equal(getBossHpStageMultiplier(5), 3.6);
  assert.equal(getBossHpStageMultiplier(9), 4.6);
  assert.equal(getBossHpStageMultiplier(15), 4.6);

  const stage3Boss = createEnemy(3, 'boss', { x: 640, y: 240 }, 15, rng, {
    bossArchetype: 'iron_warden',
    actOrder: 1,
    stageIndex: 3,
  });
  const expectedBossStageScale = BOSS_BALANCE.stage1HpMult * computeBossEnemyHpScale(1, 3);
  const expectedBossHp = Math.round(ENEMY_CONFIGS.boss.baseHp * getBossConfig('iron_warden').baseHpMult * expectedBossStageScale);
  assert.equal(stage3Boss.maxHp, expectedBossHp);

  // Core weapon forge schedule: +18% (Lv 1-3), +9% (Lv 4-5), +4% (Lv 6+), hard cap 2.10x
  assert.equal(FORGE_CAPS.coreHardMult, 2.1);
  assert.equal(getCoreForgeTierBonus(0), 0.18);
  assert.equal(getCoreForgeTierBonus(2), 0.18);
  assert.equal(getCoreForgeTierBonus(3), 0.09);
  assert.equal(getCoreForgeTierBonus(4), 0.09);
  assert.equal(getCoreForgeTierBonus(5), 0.04);
  assert.equal(getCoreForgeTierBonus(10), 0.04);
  assert.equal(getCoreForgeIncrementalStep(0, 1.32), 1.18);
  assert.equal(getCoreForgeIncrementalStep(3, 1.32), 1.09);
  assert.equal(getCoreForgeIncrementalStep(6, 1.32), 1.04);
  assert.equal(capCoreWeaponDamage(999, 24), Math.round(24 * 2.1));
});

test('Condition 2: Anti-cheap-death rules (overcharge 0.44s windup & 1-HP single reflect/frame, hunter 0.48s + 0.24s contact grace, max 1x 2-HP/0.30s)', () => {
  const world = makeWorld('FAIR01', 12);

  // 1. overcharge_aura: 0.44s windup before reflecting + always 1 HP + no same-frame multi-reflect burst
  assert.equal(ACTIVE_AFFIX_CONSTANTS.overchargeWindupSec, 0.44);
  const over = createEnemy(world.allocId(), 'bulwark', { x: 640, y: 400 }, 12, world.rng, { isElite: true });
  assignActiveEliteAffix(over, 'overcharge_aura');
  assert.equal(isOverchargeFrontalShieldActive(over), false, 'Must not reflect during initial 0.44s windup');
  updateActiveEliteAffixTick(world, over, world.player, 0.3);
  assert.equal(isOverchargeFrontalShieldActive(over), false, 'Still winding up at 0.30s (< 0.44s)');
  updateActiveEliteAffixTick(world, over, world.player, 0.18);
  assert.equal(isOverchargeFrontalShieldActive(over), true, 'Shield activates cleanly after 0.44s windup');

  over.activeAffixState!.facingAngle = Math.PI;
  world.projectiles.clear();
  world.roomElapsedTime = 2.0;
  // Simulate 5 shotgun pellets hitting frontal cone in the exact same frame
  for (let i = 0; i < 5; i++) {
    const pellet = world.spawnProjectile({
      owner: 'player', kind: 'pellet', x: 615, y: 400 + i - 2, vx: 700, vy: 0,
      radius: 4, damage: 20, maxLife: 1, pierceLeft: 0, color: '#fbbf24',
    });
    pellet.prevX = 580;
    pellet.prevY = 400;
    assert.equal(checkFrontalShieldReflection(world, over, pellet), true);
  }
  const reflectedEnemyShots: { damage: number; damageAmount: number }[] = [];
  world.projectiles.forEachActive((p) => {
    if (p.owner === 'enemy') reflectedEnemyShots.push({ damage: p.damage, damageAmount: p.damageAmount });
  });
  assert.equal(reflectedEnemyShots.length, 1, 'Same-frame pellets must emit at most 1 reflected projectile');
  assert.equal(reflectedEnemyShots[0].damage, 1);
  assert.equal(reflectedEnemyShots[0].damageAmount, 1);

  // 2. hunter: 0.48s destination telegraph + 0.24s contact-damage grace on arrival
  assert.equal(ACTIVE_AFFIX_CONSTANTS.hunterWindupSec, 0.48);
  assert.equal(ACTIVE_AFFIX_CONSTANTS.hunterContactGraceSec, 0.24);
  const hunter = createEnemy(world.allocId(), 'lancer', { x: 200, y: 400 }, 12, world.rng, { isElite: true });
  assignActiveEliteAffix(hunter, 'hunter');
  hunter.activeAffixState!.cooldown = 0;
  world.player.x = 760;
  world.player.y = 400;
  world.player.aimAngle = Math.PI;
  world.player.sustainedFireSec = 1.3;
  world.player.invulnTimer = 0;
  world.enemies = [hunter];
  updateActiveEliteAffixTick(world, hunter, world.player, 1 / 60);
  assert.equal(hunter.activeAffixState!.activeWindow, 0.48);
  updateActiveEliteAffixTick(world, hunter, world.player, 0.5);
  assert.equal(hunter.contactDamageGraceTimer, 0.24);

  // Place player directly overlapping hunter during 0.24s arrival grace: must take ZERO contact damage
  world.player.x = hunter.x;
  world.player.y = hunter.y;
  const hpBeforeGrace = world.player.hp;
  updateCollisionSystem(world, 1 / 60);
  assert.equal(world.player.hp, hpBeforeGrace, 'Hunter must deal no contact damage during 0.24s arrival grace');

  // 3. Max 1 hit of 2 HP resolving per 0.30s window on the same player (even if invulnTimer is zeroed)
  assert.equal(HEAVY_TELEGRAPH_FLOORS.playerHeavyHitWindowSec, 0.3);
  world.player.hp = 6;
  world.player.invulnTimer = 0;
  world.roomElapsedTime = 5.0;
  assert.equal(world.damagePlayer(2, 'Sniper Pesado'), true);
  assert.equal(world.player.hp, 4);

  // Force invulnTimer = 0 inside the 0.30s guard window: second 2-HP hit must be blocked
  world.player.invulnTimer = 0;
  world.roomElapsedTime = 5.18;
  assert.equal(world.damagePlayer(2, 'Mortero Pesado'), false);
  assert.equal(world.player.hp, 4, 'Second 2-HP hit within 0.30s must not resolve on same player');

  // After 0.30s elapses, a new 2-HP hit resolves normally
  world.roomElapsedTime = 5.35;
  assert.equal(world.damagePlayer(2, 'Carga Pesada'), true);
  assert.equal(world.player.hp, 2);
});

test('Condition 3: tacticalEncounterDirector and rpgEncounterDirector never overlap or leave dead selectors in worldSpawning', () => {
  // Normal room 1: tactical blueprint sets encounterSynergyName directly (special RPG event never fires on Room 1)
  const w1 = makeWorld('DIRSEP01', 1);
  const validEncounterLabels = new Set([
    ...TACTICAL_ENCOUNTER_BLUEPRINTS.map((b) => b.label),
    ...ENCOUNTER_COMPOSITIONS.map((c) => c.name),
  ]);
  assert.ok(w1.encounter.encounterType && validEncounterLabels.has(w1.encounter.encounterType));
  assert.equal(w1.room.encounterSynergyName, w1.encounter.encounterType);

  // High-risk room where special RPG event fires: selectSpecialEncounterEvent only returns isSpecial events
  const rng = new SeededRng('SPEC_EVT');
  let specialHit = null;
  for (let i = 0; i < 20 && !specialHit; i++) {
    specialHit = selectSpecialEncounterEvent(rng, 8, 3, true);
  }
  assert.ok(specialHit !== null && specialHit.isSpecial === true);

  // Passing specialEvent.coreSquad into composeTacticalSquad honors unlocked core archetypes without bypassing limits
  const bp = selectTacticalEncounterCategory(new SeededRng('BP02'), 3);
  const squad = composeTacticalSquad(new SeededRng('SQ02'), 3, 12, 'tech', 7, bp, specialHit.coreSquad);
  assert.equal(squad.length, 7);
  assert.ok(squad.includes(specialHit.coreSquad[0] as Exclude<typeof specialHit.coreSquad[number], 'boss'>));
});
