import assert from 'node:assert/strict';
import test from 'node:test';
import { findSimUiBoundaryViolations } from '../../scripts/simUiBoundaryGuard.mjs';
import type { EnemyArchetype, EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import { LEGACY_ATTACK_TELEGRAPH_MAP } from '../data/telegraphRules';
import { PLAYER_THREAT_HEX } from '../data/visualPalette';
import { EventBus } from '../engine/EventBus';
import { createEnemy } from '../entities/Enemy';
import { createHeroGaugeState, HERO_GAUGE, stepHeroGauge } from '../renderer/layers/heroGaugeLayer';
import { drawFloatingTexts } from '../renderer/layers/floatingTextLayer';
import {
  areDamageNumbersVisible,
  claimScreenText,
  getHudMode,
  getScreenTextOwner,
  HUD_MODE_STORAGE_KEY,
  resetScreenClarityForTest,
  setDamageNumbersPreference,
  setHudMode,
} from './screenClarity';
import { collectEnemyEncounterVisualState } from './telegraphSystem';

function quietWorld(): World {
  const world = new World(new EventBus<GameEvents>(4), 'CLEAR');
  world.enemies = [];
  world.mortarTelegraphs = [];
  world.bossBeams = [];
  world.encounter.pendingWaveTelegraphs = [];
  world.floatingTexts.clear();
  return world;
}

function windUp(world: World, archetype: EnemyArchetype, heavy = false): EnemyEntity {
  const e = createEnemy(world.allocId(), archetype, { x: 500, y: 400 }, 3, world.rngs.ai, { noHpBloat: true });
  Object.assign(e, { attackState: 'windup', attackTimer: 0.3, telegraphDuration: 0.6, telegraphAngle: 0, blinkTargetX: 700, blinkTargetY: 420, isHeavyTelegraph: heavy, damageAmount: heavy ? 2 : 1 });
  world.enemies = [e];
  return e;
}

function drawnTexts(world: World): string[] {
  const out: string[] = [];
  const ctx = new Proxy({}, {
    get: (_t, key) => {
      if (key === 'fillText') return (text: string) => { out.push(text); };
      if (key === 'measureText') return () => ({ width: 40 });
      if (key === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return () => {};
    },
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  drawFloatingTexts(ctx, world, { dpr: 1, viewportWidth: 1280, viewportHeight: 720 });
  return out;
}

test('every wind-up has one mark at most, and it is the area that hurts', () => {
  const world = quietWorld();
  for (const archetype of Object.keys(LEGACY_ATTACK_TELEGRAPH_MAP) as EnemyArchetype[]) {
    for (const heavy of [false, true]) {
      const e = windUp(world, archetype, heavy);
      const marks = collectEnemyEncounterVisualState(world).telegraphs.filter((t) => t.enemyId === e.id);
      assert.ok(marks.length <= 1, `${archetype} heavy=${heavy} has ${marks.length} marks`);
      const { tell } = LEGACY_ATTACK_TELEGRAPH_MAP[archetype];
      if (tell === 'spawned' && marks[0]?.tier !== 'T3') assert.equal(marks.length, 0, `${archetype}: its shell carries the mark`);
      if (tell === 'floor') assert.equal(marks.length, 1, `${archetype} must be marked`);
    }
  }
});

test('a boss that lands elsewhere is marked there, not on itself', () => {
  const world = quietWorld();
  const boss = windUp(world, 'boss');
  boss.bossTelegraphKind = 'seismic';
  const [mark] = collectEnemyEncounterVisualState(world).telegraphs;
  assert.deepEqual([mark.shape, mark.x, mark.y], ['circle', 700, 420]);
  boss.bossTelegraphKind = 'charge';
  const [lane] = collectEnemyEncounterVisualState(world).telegraphs;
  assert.deepEqual([lane.shape, lane.targetX], ['line', 940]);
});

test('an arrival is flagged as harmless', () => {
  const world = quietWorld();
  world.encounter.pendingWaveTelegraphs = [{ id: 1, x: 300, y: 300, timer: 0.5, maxTimer: 0.9, isElite: false } as never];
  const [arrival] = collectEnemyEncounterVisualState(world).telegraphs;
  assert.equal(arrival.arrival, true);
  assert.notEqual(arrival.color, PLAYER_THREAT_HEX);
});

test('the clean HUD is the default; in a fight it shows one line, and none while someone holds it', () => {
  resetScreenClarityForTest();
  assert.equal(getHudMode(), 'clean');
  assert.equal(areDamageNumbersVisible(), false);
  const world = quietWorld();
  windUp(world, 'sniper');
  world.spawnFloatingText(100, 100, '34', '#ffffff', 'damage', 1, 34);
  world.spawnFloatingText(100, 100, '+12 AU', '#ffffff', 'reward');
  world.spawnFloatingText(100, 100, 'SINERGIA', '#ffffff', 'callout');
  world.spawnFloatingText(100, 100, 'FURIA', '#ffffff', 'warning');
  assert.deepEqual(drawnTexts(world), []);

  world.spawnFloatingText(100, 100, 'Repita.', '#ffffff', 'voice');
  world.spawnFloatingText(100, 100, 'Repita, por favor.', '#ffffff', 'voice');
  assert.equal(drawnTexts(world).length, 1);

  claimScreenText('radio', true);
  assert.deepEqual(drawnTexts(world), []);
  claimScreenText('radio', false);

  setDamageNumbersPreference(true);
  assert.ok(drawnTexts(world).includes('34'));
  setHudMode('full');
  assert.ok(drawnTexts(world).includes('FURIA'));
  resetScreenClarityForTest();
});

test('one owner of the line at a time: voices win over prompts and cues', () => {
  resetScreenClarityForTest();
  claimScreenText('cue', true);
  claimScreenText('prompt', true);
  assert.equal(getScreenTextOwner(), 'prompt');
  claimScreenText('radio', true);
  assert.equal(getScreenTextOwner(), 'radio');
  claimScreenText('radio', false);
  assert.equal(getScreenTextOwner(), 'prompt');
  resetScreenClarityForTest();
  assert.equal(getScreenTextOwner(), null);
});

test('the HUD choice survives a reload', () => {
  const stored = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => { stored.set(k, v); } },
  });
  try {
    setHudMode('full');
    assert.equal(stored.get(HUD_MODE_STORAGE_KEY), 'full');
    resetScreenClarityForTest();
    assert.equal(getHudMode(), 'full');
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    resetScreenClarityForTest();
  }
});

test('the hero gauge wakes when something is spent or lost, not when mana refills', () => {
  const { player } = quietWorld();
  Object.assign(player, { hp: 5, maxHp: 5, mana: 50, maxMana: 100, parryCooldown: 0, abilityCooldownTimer: 0, lowManaFlashTimer: 0 });
  const g = createHeroGaugeState();
  stepHeroGauge(g, player, 0.016);
  player.mana = 60;
  stepHeroGauge(g, player, 0.016);
  assert.deepEqual([g.manaSec, g.healthSec], [0, 0]);
  player.mana = 40;
  player.hp = 4;
  stepHeroGauge(g, player, 0.016);
  assert.deepEqual([g.manaSec, g.healthSec], [HERO_GAUGE.manaHoldSec, HERO_GAUGE.healthHoldSec]);
  stepHeroGauge(g, player, 5);
  assert.deepEqual([g.manaSec, g.healthSec], [0, 0]);
  player.hp = HERO_GAUGE.criticalHp;
  stepHeroGauge(g, player, 0.016);
  stepHeroGauge(g, player, 5);
  assert.equal(g.healthSec, HERO_GAUGE.healthHoldSec, 'critical health never fades');
  player.parryCooldown = 0.4;
  stepHeroGauge(g, player, 0.016);
  player.parryCooldown = 0;
  stepHeroGauge(g, player, 0.016);
  assert.equal(g.parryReadySec, HERO_GAUGE.readyHoldSec);
});

test('sim-UI boundary guard catches client HUD/UI imports in src/systems/ without false positives', () => {
  // Forbidden patterns inside simulation modules under src/systems/
  assert.ok(
    findSimUiBoundaryViolations(
      'src/systems/duelRoom.ts',
      "import { getScreenTextOwner } from './screenClarity';\n",
    ).length > 0,
  );
  assert.ok(
    findSimUiBoundaryViolations(
      'src/systems/enemyAI/example.ts',
      "import { getHudMode } from '../screenClarity';\n",
    ).length > 0,
  );
  assert.ok(
    findSimUiBoundaryViolations(
      'src/systems/mareaMorale.ts',
      "import { useScreenClarity } from '../ui/hud/useScreenClarity';\n",
    ).length > 0,
  );

  // Allowed: screenClarity.ts itself, *.test.ts files, non-systems layers, and comments
  assert.deepEqual(
    findSimUiBoundaryViolations(
      'src/systems/screenClarity.ts',
      'export function getScreenTextOwner() { return null; }\n',
    ),
    [],
  );
  assert.deepEqual(
    findSimUiBoundaryViolations(
      'src/systems/mareaMorale.test.ts',
      "import { claimScreenText, getScreenTextOwner } from './screenClarity';\n",
    ),
    [],
  );
  assert.deepEqual(
    findSimUiBoundaryViolations(
      'src/renderer/layers/floatingTextLayer.ts',
      "import { getScreenTextOwner } from '../../systems/screenClarity';\n",
    ),
    [],
  );
  assert.deepEqual(
    findSimUiBoundaryViolations(
      'src/systems/mareaMorale.ts',
      '// Simulation never calls getScreenTextOwner or reads screenClarity.\nexport const ok = true;\n',
    ),
    [],
  );
});
