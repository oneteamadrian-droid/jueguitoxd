import assert from 'node:assert/strict';
import test from 'node:test';
import type { RunSaveStorageLike } from '../../../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../../../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents } from '../../../core/types';
import { World } from '../../../core/World';
import { getBossConfig } from '../../../data/bosses';
import { EventBus } from '../../../engine/EventBus';
import { createEnemy } from '../../../entities/Enemy';
import { glassSovereignPatterns } from './glassSovereignPatterns';
import {
  ensureSovereignNarrativeState,
  isSovereignShatterWindowOpen,
  onSovereignPhase1Start,
  onSovereignPhaseChange,
  recordSovereignPlayerDodge,
  resolveSovereignPhase1Line,
  SOVEREIGN_PHASE1_OPPOSITE_LINES,
  SOVEREIGN_PHASE2_LINES,
  SOVEREIGN_PHASE3_LINES,
  trackSovereignRecognizeAttempt,
  tryRecognizeSovereign,
  updateSovereignNarrativeAI,
} from './sovereignNarrativeAI';

function makeMemoryStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeSovereignWorld(seed = 'SOVEREIGN-TEST'): { world: World; boss: EnemyEntity } {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 20);
  const cfg = getBossConfig('glass_sovereign');
  const boss = createEnemy(world.allocId(), 'boss', { x: 760, y: 380 }, 20, world.rngs.ai, {
    bossArchetype: 'glass_sovereign',
    bossName: cfg.name,
  });
  boss.hp = 600;
  boss.maxHp = 600;
  boss.shield = 120;
  boss.maxShield = 120;
  world.enemies = [boss];
  world.player.x = 520;
  world.player.y = 380;
  world.player.activeWeapon = 'flick';
  return { world, boss };
}

test('Soberano Phase 1 speaks the OPPOSITE of your Act 1 Compuerta decision, and Phases 2-3 use calm [C] lines with zero ALL-CAPS', () => {
  const store = makeMemoryStorage();

  // Pure resolver check
  assert.equal(resolveSovereignPhase1Line({ facts: ['act1.gate.preserved'] }), SOVEREIGN_PHASE1_OPPOSITE_LINES.wouldHaveClosed);
  assert.equal(resolveSovereignPhase1Line({ facts: ['act1.gate.batteries'] }), SOVEREIGN_PHASE1_OPPOSITE_LINES.wouldHaveClosed);
  assert.equal(resolveSovereignPhase1Line({ facts: ['act1.gate.sacrificed'] }), SOVEREIGN_PHASE1_OPPOSITE_LINES.wouldHaveHeld);

  // Preserved in Act 1 -> Sovereign says «Yo habría cerrado antes.»
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(41));
  updateNarrativeMemory({ facts: ['act1.gate.preserved'], copiedHabit: 'flank_left' }, store);
  const { world: wPres, boss: bPres } = makeSovereignWorld('SOV-PRES');
  const cues: string[] = [];
  wPres.bus.on('sovereignVoiceLine', (ev) => cues.push(ev.text));

  const p1Pres = onSovereignPhase1Start(wPres, bPres, store);
  assert.equal(p1Pres?.breath, 'C');
  assert.equal(p1Pres?.text, 'Yo habría cerrado antes.');
  assert.equal(onSovereignPhase1Start(wPres, bPres, store), null, 'Phase 1 line speaks once');

  // Phase 2 -> «Los salvé a todos. Mira.» + mirrorsShowFullSquad
  bPres.bossPhase = 2;
  const p2 = onSovereignPhaseChange(wPres, bPres, 2);
  assert.equal(p2?.breath, 'C');
  assert.equal(p2?.text, SOVEREIGN_PHASE2_LINES[0]);
  assert.equal(wPres.runtime.sovereignNarrative?.mirrorsShowFullSquad, true);

  // Phase 3 -> «Nunca me tembló la mano.»
  bPres.bossPhase = 3;
  const p3 = onSovereignPhaseChange(wPres, bPres, 3);
  assert.equal(p3?.breath, 'C');
  assert.equal(p3?.text, SOVEREIGN_PHASE3_LINES[0]);

  // Sacrificed in Act 1 -> Sovereign says «Yo habría aguantado.»
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(42));
  updateNarrativeMemory({ facts: ['act1.gate.sacrificed'] }, store);
  const { world: wSac, boss: bSac } = makeSovereignWorld('SOV-SAC');
  const p1Sac = onSovereignPhase1Start(wSac, bSac, store);
  assert.equal(p1Sac?.breath, 'C');
  assert.equal(p1Sac?.text, 'Yo habría aguantado.');
  cues.push(p1Sac!.text);

  for (const text of cues) {
    assert.equal(/\p{Lu}{4,}/u.test(text), false, `Soberano must never shout in ALL-CAPS: ${text}`);
  }
  resetWorldSaveV2CacheForTest(null);
});

test('Repeated routine strikes arm routineBlockActive and get blocked/countered; switching weapon or attack angle shatters guard', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(43));
  updateNarrativeMemory({ copiedHabit: 'flank_left' }, store);

  const { world, boss } = makeSovereignWorld('SOV-ROUTINE');
  const blockedEvents: Array<{ weaponId: string; direction: string }> = [];
  const brokenEvents: Array<{ reason: string; shatterSec: number }> = [];
  world.bus.on('sovereignRoutineBlocked', (ev) => blockedEvents.push({ weaponId: ev.weaponId, direction: ev.direction }));
  world.bus.on('sovereignRoutineBroken', (ev) => brokenEvents.push({ reason: ev.reason, shatterSec: ev.shatterSec }));

  // Player repeatedly strikes from west ('left') with 'flick'
  const hit1 = world.damageEnemy(boss, 20, 10, 0, false);
  assert.ok(hit1.finalDamage > 0);
  const hit2 = world.damageEnemy(boss, 20, 10, 0, false);
  assert.ok(hit2.finalDamage > 0);
  assert.equal(world.runtime.sovereignNarrative?.routineBlockActive, true, 'Repeated routine arms mirror guard');

  // 3rd identical strike is BLOCKED & COUNTERED (0 damage + mirror counter orb fired)
  const hpBeforeBlock = boss.hp;
  const shieldBeforeBlock = boss.shield;
  const hit3 = world.damageEnemy(boss, 25, 10, 0, false);
  assert.equal(hit3.finalDamage, 0);
  assert.equal(boss.hp, hpBeforeBlock);
  assert.equal(boss.shield, shieldBeforeBlock);
  assert.equal(blockedEvents.length, 1);

  // Breaking routine via weapon switch shatters guard and lands full damage!
  world.player.activeWeapon = 'shotgun';
  const breakHit = world.damageEnemy(boss, 30, 10, 0, false);
  assert.ok(breakHit.finalDamage > 0);
  assert.equal(boss.shield, 0, 'Breaking routine shatters Soberano shield');
  assert.equal(world.runtime.sovereignNarrative?.routineBlockActive, false);
  assert.equal(isSovereignShatterWindowOpen(world), true);
  assert.equal(brokenEvents.length, 1);
  assert.equal(brokenEvents[0].reason, 'weapon_switch');

  // During shatter window, updateSovereignNarrativeAI stalls the boss
  assert.equal(updateSovereignNarrativeAI(world, boss, world.player, 0.25, store), true);

  // Advance past shatter & cooldown, re-arm via repeated angle, then break via opposite angle
  for (let i = 0; i < 30; i++) updateSovereignNarrativeAI(world, boss, world.player, 0.2, store);
  assert.equal(isSovereignShatterWindowOpen(world), false);

  world.damageEnemy(boss, 15, 10, 0, false);
  world.damageEnemy(boss, 15, 10, 0, false);
  assert.equal(world.runtime.sovereignNarrative?.routineBlockActive, true);

  // Move to east side of boss ('right') with same weapon -> angle_break shatters guard!
  world.player.x = boss.x + 220;
  world.player.y = boss.y;
  const angleBreak = world.damageEnemy(boss, 25, -10, 0, false);
  assert.ok(angleBreak.finalDamage > 0);
  assert.equal(brokenEvents.at(-1)?.reason, 'angle_break');

  resetWorldSaveV2CacheForTest(null);
});

test('Breaking a mirrored dodge habit with an opposite dash shatters guard, and glass patterns mirror habit direction', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(44));
  const { world, boss } = makeSovereignWorld('SOV-DASH');
  const cfg = getBossConfig('glass_sovereign');
  const st = ensureSovereignNarrativeState(world, boss, store);

  // Boss is east of player -> dodging north (-y) is 'left'; repeating arms guard
  recordSovereignPlayerDodge(world, boss, world.player, 0, -1, true, store);
  recordSovereignPlayerDodge(world, boss, world.player, 0, -1, true, store);
  assert.equal(st.routineBlockActive, true);
  assert.equal(st.mirroredDirection, 'left');

  // Pattern release mirrors player weapon & habit without throwing
  glassSovereignPatterns.release({
    world,
    boss,
    player: world.player,
    cfg,
    attack: 'glass_prism_lance',
    chillMult: 1,
  });
  assert.equal(st.mirroredWeaponId, world.player.activeWeapon);

  // Opposite dash (south = 'right') shatters guard
  const dashRes = recordSovereignPlayerDodge(world, boss, world.player, 0, 1, true, store);
  assert.equal(dashRes.shattered, true);
  assert.equal(st.routineBlockActive, false);
  assert.equal(boss.shield, 0);

  resetWorldSaveV2CacheForTest(null);
});

test('Soberano ALWAYS rejects recognition with blank plate + First Echo [C], and defeat emits Mara [R] «¿Quién ha vuelto?»', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(45));
  const { world, boss } = makeSovereignWorld('SOV-BLANK-DEFEAT');
  const blankEvents: string[] = [];
  const defeatEvents: Array<{ maraLine: string; emptyRoomTableAndTwoChairs: boolean }> = [];
  world.bus.on('sovereignBlankPlate', (ev) => blankEvents.push(ev.echoLine));
  world.bus.on('sovereignDefeated', (ev) => defeatEvents.push({ maraLine: ev.maraLine, emptyRoomTableAndTwoChairs: ev.emptyRoomTableAndTwoChairs }));

  // Direct recognition attempt
  const rec = tryRecognizeSovereign(world, boss);
  assert.equal(rec.ok, false);
  assert.equal(rec.reason, 'nobody_inside');
  assert.equal(rec.blankPlate, true);
  assert.equal(rec.lines[1].breath, 'C');
  assert.equal(rec.lines[1].text, 'Ese no soy yo. Tampoco tú.');
  assert.equal(blankEvents.length, 1);
  assert.equal(boss.dying, false, 'Soberano cannot be rested by recognition');

  // WeaponSystem interact hook triggers blank plate when in range after cooldown
  const st = ensureSovereignNarrativeState(world, boss, store);
  st.recognizeAttemptCooldownSec = 0;
  world.player.x = boss.x - 80;
  world.player.y = boss.y;
  assert.equal(trackSovereignRecognizeAttempt(world, world.player, true), true);
  assert.equal(blankEvents.length, 2);

  // Lethal blow defeats Soberano directly (no mercy threshold) -> empty room mirrors + Mara [R] «¿Quién ha vuelto?»
  boss.shield = 0;
  boss.hp = 10;
  st.routineBlockActive = false;
  world.player.activeWeapon = 'shotgun';
  const kill = world.damageEnemy(boss, 50, 10, 0, false);
  assert.equal(kill.killed, true);
  assert.equal(st.defeated, true);
  assert.equal(st.mirrorsShowEmptyRoom, true);
  assert.equal(defeatEvents.length, 1);
  assert.equal(defeatEvents[0].maraLine, '¿Quién ha vuelto?');
  assert.equal(defeatEvents[0].emptyRoomTableAndTwoChairs, true);

  resetWorldSaveV2CacheForTest(null);
});
