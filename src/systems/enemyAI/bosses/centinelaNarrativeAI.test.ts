import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../../engine/EventBus';
import { createDefaultNarrativeMemory } from '../../../core/narrative/narrativeMemory';
import { hasStoryFact } from '../../../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../../../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../../../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents } from '../../../core/types';
import { World } from '../../../core/World';
import { getBossConfig } from '../../../data/bosses';
import { createEnemy } from '../../../entities/Enemy';
import { getActiveRiftPressure } from '../../riftPressureRuntime';
import { createSquadAllyEntity } from '../../squadAllySystem';
import { createSquadAllyWound } from '../../squadAllyTypes';
import {
  advanceCentinelaRollCall,
  buildCentinelaRollCallList,
  CENTINELA_FINAL_ROLL_CALL_LINE,
  CENTINELA_GARRISON_ROLL_CALL_IDS,
  CENTINELA_NARRATIVE_RULES,
  CENTINELA_PHASE1_ATTACK_CUES,
  CENTINELA_PHASE1_ENTRY_LINE,
  CENTINELA_PHASE2_LINES,
  ensureCentinelaNarrativeState,
  initCentinelaPhase2,
  initCentinelaPhase3,
  isCentinelaCrossfireDisabled,
  isCentinelaPunishWindowOpen,
  onCentinelaPhase1Attack,
  onCentinelaPhase1Start,
  onCentinelaTwoTapReply,
  stepCentinelaPhase2Beat,
  updateCentinelaNarrativeAI,
  type CentinelaMemoryInput,
} from './centinelaNarrativeAI';
import { fireCentinelaCrossfireTurrets, ironWardenPatterns } from './ironWardenPatterns';

function makeMemoryStorage(): RunSaveStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeCentinelaWorld(seed = 'CENTINELA-TEST'): { world: World; boss: EnemyEntity } {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 15);
  const cfg = getBossConfig('iron_warden');
  const boss = createEnemy(world.allocId(), 'boss', { x: 760, y: 380 }, 15, world.rngs.ai, {
    bossArchetype: 'iron_warden',
    bossName: cfg.name,
  });
  boss.shield = 80;
  boss.maxShield = 80;
  world.enemies = [boss];
  world.player.x = 460;
  world.player.y = 380;
  return { world, boss };
}

test('Phase 1: calm military entry line, attack cues [S], zero ALL-CAPS, and active crossfire by default', () => {
  const { world, boss } = makeCentinelaWorld('P1-ORDER');
  const lines: Array<{ speaker: string; breath: string; text: string }> = [];
  world.bus.on('centinelaVoiceLine', (ev) => lines.push({ speaker: ev.speaker, breath: ev.breath, text: ev.text }));

  const entry = onCentinelaPhase1Start(world, boss);
  assert.equal(entry?.text, CENTINELA_PHASE1_ENTRY_LINE);
  assert.equal(entry?.speaker, 'montes');
  assert.equal(entry?.breath, 'S');
  // Calling twice does not duplicate the entry line.
  assert.equal(onCentinelaPhase1Start(world, boss), null);

  const cues = [
    onCentinelaPhase1Attack(world, boss)?.text,
    onCentinelaPhase1Attack(world, boss)?.text,
    onCentinelaPhase1Attack(world, boss)?.text,
  ];
  assert.deepEqual(cues, [...CENTINELA_PHASE1_ATTACK_CUES]);
  for (const line of lines) {
    assert.equal(/\p{Lu}{4,}/u.test(line.text), false, `Montes must never shout in ALL-CAPS: ${line.text}`);
  }

  // Default crossfire turrets fire when act1.gate.batteries is not set.
  const cfg = getBossConfig('iron_warden');
  let enemyProjCount = 0;
  assert.equal(fireCentinelaCrossfireTurrets(world, boss, world.player, cfg), true);
  world.projectiles.forEachActive((p) => { if (p.owner === 'enemy') enemyProjCount += 1; });
  assert.equal(enemyProjCount, 2);
});

test('Phase 2 branch 1 (act1.lia.finished): Lía + Montes cues trigger immediate lunge attack', () => {
  const { world, boss } = makeCentinelaWorld('P2-LIA-FIN');
  boss.bossPhase = 2;
  const attacks: string[] = [];
  world.bus.on('enemyAttack', (ev) => attacks.push(ev.variant ?? ''));

  const mem: CentinelaMemoryInput = { facts: ['act1.lia.finished'] };
  const beat = stepCentinelaPhase2Beat(world, boss, world.player, mem);
  assert.equal(beat, 'lia_finished');

  const st = ensureCentinelaNarrativeState(world, boss);
  assert.deepEqual(
    st.emittedCues.map((c) => [c.speaker, c.breath, c.text]),
    [
      ['lia', 'S', CENTINELA_PHASE2_LINES.liaFinishedLia],
      ['montes', 'S', CENTINELA_PHASE2_LINES.liaFinishedMontes],
    ],
  );
  assert.equal(boss.attackState, 'active');
  assert.equal(boss.bossTelegraphKind, 'charge');
  assert.ok(Math.hypot(boss.vx, boss.vy) >= boss.baseSpeed * 3.5, 'Immediate lunge velocity must be applied');
  assert.ok(attacks.includes('charge'));
});

test('Phase 2 branch 2 (act1.lia.rested): 3.0s empty silence stalls Centinela with guard open', () => {
  const { world, boss } = makeCentinelaWorld('P2-LIA-REST');
  boss.bossPhase = 2;
  const mem: CentinelaMemoryInput = { facts: ['act1.lia.rested'] };
  const beat = stepCentinelaPhase2Beat(world, boss, world.player, mem);
  assert.equal(beat, 'lia_rested');

  const st = ensureCentinelaNarrativeState(world, boss);
  assert.equal(st.emittedCues[0]?.text, '');
  assert.equal(st.emittedCues[0]?.pauseSec, CENTINELA_NARRATIVE_RULES.liaRestedPunishSec);
  assert.equal(st.punishWindowSec, 3.0);
  assert.equal(st.punishReason, 'lia_silence');
  assert.equal(boss.shield, 0, 'Guard must open during Lía silence');
  assert.equal(isCentinelaPunishWindowOpen(world), true);

  // Boss stays stalled for 2.5s and recovers after 3.0s.
  assert.equal(updateCentinelaNarrativeAI(world, boss, world.player, 2.5), true);
  assert.equal(isCentinelaPunishWindowOpen(world), true);
  updateCentinelaNarrativeAI(world, boss, world.player, 0.6);
  assert.equal(isCentinelaPunishWindowOpen(world), false);
});

test('Phase 2 branch 3 (act1.gate.sacrificed + Ilsa): Ilsa cue spawns arena dividing barrier wall', () => {
  const { world, boss } = makeCentinelaWorld('P2-ILSA-SAC');
  boss.bossPhase = 2;
  const obstaclesBefore = world.room.obstacles.length;
  const mem: CentinelaMemoryInput = { facts: ['act1.gate.sacrificed'], act1GateSacrificedAllyId: 'ilsa' };

  const beat = stepCentinelaPhase2Beat(world, boss, world.player, mem);
  assert.equal(beat, 'gate_sacrificed_ilsa');

  const st = ensureCentinelaNarrativeState(world, boss);
  assert.equal(st.emittedCues[0]?.speaker, 'ilsa');
  assert.equal(st.emittedCues[0]?.breath, 'S');
  assert.equal(st.emittedCues[0]?.text, CENTINELA_PHASE2_LINES.sacrificedIlsa);
  assert.equal(st.arenaWalls.length, 1);
  assert.equal(world.room.obstacles.length, obstaclesBefore + 1);

  // Entering Phase 3 cleans up the temporary barrier wall.
  initCentinelaPhase3(world, boss, mem);
  assert.equal(st.arenaWalls.length, 0);
  assert.equal(world.room.obstacles.length, obstaclesBefore);
});

test('Phase 2 branch 4 (act1.gate.sacrificed + Teo): Teo cue deploys rhythmic non-exploding ticking charges', () => {
  const { world, boss } = makeCentinelaWorld('P2-TEO-SAC');
  boss.bossPhase = 2;
  let explosions = 0;
  world.bus.on('explosion', () => { explosions += 1; });
  const hpBefore = world.player.hp;

  const mem: CentinelaMemoryInput = { facts: ['act1.gate.sacrificed'], act1GateSacrificedAllyId: 'teo' };
  const beat = stepCentinelaPhase2Beat(world, boss, world.player, mem);
  assert.equal(beat, 'gate_sacrificed_teo');

  const st = ensureCentinelaNarrativeState(world, boss);
  assert.equal(st.emittedCues[0]?.speaker, 'teo');
  assert.equal(st.emittedCues[0]?.breath, 'S');
  assert.equal(st.emittedCues[0]?.text, CENTINELA_PHASE2_LINES.sacrificedTeo);
  assert.equal(st.tickingCharges.length, CENTINELA_NARRATIVE_RULES.teoChargeCount);
  assert.ok(st.tickingCharges.every((c) => c.explodes === false));

  // Tick past charge duration: charges tick rhythmically and vanish with ZERO explosions and ZERO damage.
  let maxTicksObserved = 0;
  for (let i = 0; i < 45; i++) {
    updateCentinelaNarrativeAI(world, boss, world.player, 0.1);
    for (const c of st.tickingCharges) maxTicksObserved = Math.max(maxTicksObserved, c.tickCount);
  }
  assert.ok(maxTicksObserved >= 4, 'Ticking charges must pulse rhythmically');
  assert.equal(st.tickingCharges.length, 0, 'Charges expire cleanly');
  assert.equal(explosions, 0, 'Teo echo charges must NEVER explode');
  assert.equal(world.player.hp, hpBefore, 'Teo echo charges must deal ZERO damage');
});

test('Phase 2 branch 5 (act1.gate.preserved): living ally [R] breaks Centinela guard once (Ilsa & Teo)', () => {
  // Ilsa living
  const ilsaCase = makeCentinelaWorld('P2-PRES-ILSA');
  ilsaCase.boss.bossPhase = 2;
  ilsaCase.world.runtime.squadAlly = {
    assignedAllyId: 'ilsa',
    activeAlly: createSquadAllyEntity('ilsa', 420, 380),
    wound: createSquadAllyWound(),
    pendingCharges: [],
    decision: 'preserved',
    decisionPromptPending: false,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 0.85,
  };
  let shieldBreaks = 0;
  ilsaCase.world.bus.on('shieldBroken', () => { shieldBreaks += 1; });

  assert.equal(stepCentinelaPhase2Beat(ilsaCase.world, ilsaCase.boss, ilsaCase.world.player, { facts: ['act1.gate.preserved'] }), 'gate_preserved');
  const stIlsa = ensureCentinelaNarrativeState(ilsaCase.world, ilsaCase.boss);
  assert.equal(stIlsa.emittedCues[0]?.speaker, 'ilsa');
  assert.equal(stIlsa.emittedCues[0]?.breath, 'R');
  assert.equal(stIlsa.emittedCues[0]?.text, CENTINELA_PHASE2_LINES.preservedIlsa);
  assert.equal(ilsaCase.boss.shield, 0);
  assert.equal(shieldBreaks, 1);
  assert.equal(stIlsa.allyGuardBrokenOnce, true);

  // Teo living
  const teoCase = makeCentinelaWorld('P2-PRES-TEO');
  teoCase.boss.bossPhase = 2;
  assert.equal(
    stepCentinelaPhase2Beat(teoCase.world, teoCase.boss, teoCase.world.player, { facts: ['act1.gate.preserved'], activeAllyId: 'teo' }),
    'gate_preserved',
  );
  const stTeo = ensureCentinelaNarrativeState(teoCase.world, teoCase.boss);
  assert.equal(stTeo.emittedCues[0]?.speaker, 'teo');
  assert.equal(stTeo.emittedCues[0]?.breath, 'R');
  assert.equal(stTeo.emittedCues[0]?.text, CENTINELA_PHASE2_LINES.preservedTeo);
  assert.equal(teoCase.boss.shield, 0);
});

test('Phase 2 branch 6 (act1.gate.batteries): Montes cue disables arena crossfire turret fire', () => {
  const { world, boss } = makeCentinelaWorld('P2-BATTERIES');
  boss.bossPhase = 2;
  const cfg = getBossConfig('iron_warden');

  const beat = stepCentinelaPhase2Beat(world, boss, world.player, { facts: ['act1.gate.batteries'] });
  assert.equal(beat, 'gate_batteries');
  const st = ensureCentinelaNarrativeState(world, boss);
  assert.equal(st.emittedCues[0]?.speaker, 'montes');
  assert.equal(st.emittedCues[0]?.breath, 'S');
  assert.equal(st.emittedCues[0]?.text, CENTINELA_PHASE2_LINES.batteries);
  assert.equal(isCentinelaCrossfireDisabled(world), true);
  assert.equal(fireCentinelaCrossfireTurrets(world, boss, world.player, cfg), false);

  // Even firing warden_spin_ring spawns only the 10 ring orbs, zero extra crossfire orbs.
  ironWardenPatterns.release({ world, boss, player: world.player, cfg, attack: 'warden_spin_ring', chillMult: 1 });
  let enemyProjs = 0;
  world.projectiles.forEachActive((p) => { if (p.owner === 'enemy') enemyProjs += 1; });
  assert.equal(enemyProjs, 10, 'Crossfire turrets must not add extra projectiles when batteries are off');
});

test('Phase 2 branch 7 (act1.brun.lure): Brun cue summons a Portavoz add', () => {
  const { world, boss } = makeCentinelaWorld('P2-BRUN-LURE');
  boss.bossPhase = 2;
  assert.equal(world.enemies.some((e) => e.archetype === 'resonante_portavoz'), false);

  const beat = stepCentinelaPhase2Beat(world, boss, world.player, { facts: ['act1.brun.lure'] });
  assert.equal(beat, 'brun_lure');
  const st = ensureCentinelaNarrativeState(world, boss);
  assert.equal(st.emittedCues[0]?.speaker, 'brun');
  assert.equal(st.emittedCues[0]?.breath, 'S');
  assert.equal(st.emittedCues[0]?.text, CENTINELA_PHASE2_LINES.brunLure);
  assert.equal(world.enemies.some((e) => e.archetype === 'resonante_portavoz'), true, 'Must summon Portavoz add');
});

test('Phase 3: Roll Call shortens as rested Names increase, and [T] reply to «Tres.» lowers guard 2.0s + raises Rift Pressure', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));

  // Full roll call with zero rested Names.
  const fullList = buildCentinelaRollCallList({ facts: [], restedNames: [] });
  assert.equal(fullList.length, CENTINELA_GARRISON_ROLL_CALL_IDS.length);
  assert.deepEqual(fullList.slice(0, 3), ['Rosa Urán', 'Tomás Beltrán', 'Lía Estévez']);

  // Resting Names (plus act1.lia.rested) visibly shortens Phase 3.
  const shorterList = buildCentinelaRollCallList({
    facts: ['act1.lia.rested'],
    restedNames: ['rosa_uran', 'nuria_paz', 'elias_moncada', 'sami_orta', 'vera_lund'],
  });
  assert.deepEqual(shorterList, ['Tomás Beltrán']);
  assert.ok(shorterList.length < fullList.length);

  // Run Phase 3 with the shortened roll call -> 1 missing Name then «Tres.»
  updateNarrativeMemory(
    {
      facts: ['act1.lia.rested'],
      restedNames: ['rosa_uran', 'nuria_paz', 'elias_moncada', 'sami_orta', 'vera_lund'],
    },
    store,
  );
  const { world, boss } = makeCentinelaWorld('P3-ROLLCALL');
  boss.bossPhase = 3;
  initCentinelaPhase3(world, boss, undefined, store);

  const call1 = advanceCentinelaRollCall(world, boss);
  assert.equal(call1?.text, 'Tomás Beltrán. ...Falta.');
  assert.equal(onCentinelaTwoTapReply(world, boss, store), false, 'Cannot reply before «Tres.» is called');

  const finalCall = advanceCentinelaRollCall(world, boss);
  assert.equal(finalCall?.text, CENTINELA_FINAL_ROLL_CALL_LINE);

  const pressureBefore = getActiveRiftPressure(world);
  let brokeGuard = false;
  world.bus.on('shieldBroken', () => { brokeGuard = true; });

  assert.equal(onCentinelaTwoTapReply(world, boss, store), true);
  const st = ensureCentinelaNarrativeState(world, boss);
  assert.equal(st.punishWindowSec, CENTINELA_NARRATIVE_RULES.tresTwoTapPunishSec);
  assert.equal(st.punishReason, 'tres_two_tap');
  assert.equal(boss.shield, 0);
  assert.equal(brokeGuard, true);
  assert.equal(getActiveRiftPressure(world), pressureBefore + 1, 'Answering «Tres.» must raise Rift Pressure');
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'echo.answered'), true);
  // Second reply is rejected cleanly.
  assert.equal(onCentinelaTwoTapReply(world, boss, store), false);

  // Runtime state stays cleanly JSON-serializable.
  assert.doesNotThrow(() => JSON.stringify(world.runtime));
  resetWorldSaveV2CacheForTest(null);
});

test('Phase 2 init supports combining multiple facts cleanly without breaking crossfire disable', () => {
  const { world, boss } = makeCentinelaWorld('P2-MULTI');
  boss.bossPhase = 2;
  const st = initCentinelaPhase2(world, boss, {
    facts: ['act1.gate.batteries', 'act1.lia.rested', 'act1.brun.lure'],
  });
  assert.equal(st.crossfireDisabled, true);
  assert.deepEqual(
    st.phase2Queue.map((b) => b.id),
    ['gate_batteries', 'lia_rested', 'brun_lure'],
  );
});
