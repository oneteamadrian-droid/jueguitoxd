import assert from 'node:assert/strict';
import test from 'node:test';
import type { BossPhase, EnemyArchetype, EnemyEntity } from '../../core/types';
import type { RisingCorpse } from '../../core/factionTypes';
import { ARENA_BOSS_CATALOG } from '../../data/arenaBosses';
import { BOSS_CATALOG } from '../../data/bosses';
import { MAREA_RANKS } from '../../data/mareaRanks';
import { isDangerHue, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { bossBodyIdOf } from '../../systems/bossBreaking';
import { bossLookKey } from '../figures/bosses/bossRig';
import { BOSS_FIGURES } from '../figures/bosses/bossRoster';
import { POSE_TIMING, type FigurePose } from '../figures/figurePose';
import { levantadoLookKey, wrapLevantadoFigure } from '../figures/levantadoOverlay';
import { MAREA_SOLDIER_FIGURES, mareaLookKey, type MareaSoldierLook } from '../figures/mareaSoldiers';
import { AEGIS_LANCER_BARE } from '../figures/noiseSoldiers';
import * as INFECTED_PROPS from '../figures/props/infectedProps';
import { RISEN_REYES_FIGURE } from '../figures/reyesFigure';
import { boundsOf, makeDraw, makeStubCanvas, recordPaint } from '../figures/testing/figureProbe';
import { drawNamedCorpsePulseOverlay, drawRisingCorpse, isNamedRisingCorpse } from '../layers/corpseRisingLayer';
import { beginActorFrame, clearActorAtlas, getActorAtlasStats } from './actorAtlas';
import { facingAngle } from './bakedBody';
import { drawEnemyBody, hasPaintedBossFigure, resolveEnemyFigure } from './enemyBodies';
import { drawFigure, FIGURE_CELL, PART_CELL, type Figure } from './figureBodies';

const ELITE_RADIUS = 1.28;
const SIX_POSES: readonly FigurePose[] = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'];

function makeEnemy(archetype: EnemyArchetype, patch?: Partial<EnemyEntity>): EnemyEntity {
  const e = createEnemy(1, archetype, { x: 400, y: 300 }, 1, new SeededRng(`TEST:${archetype}`), { noHpBloat: true });
  return Object.assign(e, patch);
}

test('all four living Marea ranks resolve to painted mareaSoldiers figures with distinct lookKeys', () => {
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const rank of MAREA_RANKS) {
    const e = makeEnemy('feinter', { faction: 'marea', mareaRank: rank });
    const fig = resolveEnemyFigure(e, 0);
    assert.ok(fig !== null, `${rank} must resolve to a painted figure`);
    assert.equal(fig.id, `marea_${rank}`, `${rank} must not route to hollow noiseSoldiers`);
    assert.ok(fig.lookKey.includes(rank), `lookKey ${fig.lookKey} must encode rank ${rank}`);
    ids.add(fig.id);
    keys.add(fig.lookKey);
  }
  assert.equal(ids.size, 4);
  assert.equal(keys.size, 4);

  // Distinct lookKeys for dynamic living Marea visual states
  const anudadoShielded = resolveEnemyFigure(makeEnemy('aegis_lancer', { faction: 'marea', mareaRank: 'anudado' }), 0);
  const anudadoBare = resolveEnemyFigure(makeEnemy('aegis_lancer', { faction: 'marea', mareaRank: 'anudado', shieldDropped: true }), 0);
  assert.ok(anudadoShielded && anudadoBare);
  assert.notEqual(anudadoShielded.lookKey, anudadoBare.lookKey);

  const mudoSteady = resolveEnemyFigure(makeEnemy('lancer', { faction: 'marea', mareaRank: 'mudo' }), 0);
  const mudoHush = resolveEnemyFigure(
    makeEnemy('lancer', { faction: 'marea', mareaRank: 'mudo', mareaMorale: { phase: 'steady', hesitationTimer: 0, mudoSilenceTimer: 0.25 } }),
    0,
  );
  assert.ok(mudoSteady && mudoHush);
  assert.notEqual(mudoSteady.lookKey, mudoHush.lookKey);

  // Living Marea soldiers held in the Act 1 truce scene also paint as living Sahri
  const truceSoldier = makeEnemy('feinter', {
    faction: 'marea',
    truceHold: { faceX: 300, faceY: 300, gesture: 'none', unarmed: false, fade: 1 },
  });
  const truceFig = resolveEnemyFigure(truceSoldier, 0);
  assert.ok(truceFig !== null && truceFig.id.startsWith('marea_'));
});

test('all 16 bosses resolve through BOSS_FIGURES, bossBodyIdOf, and e.wounds broken masks', () => {
  assert.equal(BOSS_CATALOG.length, 13);
  assert.equal(ARENA_BOSS_CATALOG.length, 3);

  const bossIds = new Set<string>();
  for (const cfg of BOSS_CATALOG) {
    assert.equal(hasPaintedBossFigure(cfg.id), true, `${cfg.id} must have a painted boss figure`);
    const phaseKeys = new Set<string>();
    for (const phase of [1, 2, 3] as readonly BossPhase[]) {
      const intact = makeEnemy('boss', { isBoss: true, bossArchetype: cfg.id, bossPhase: phase });
      assert.equal(bossBodyIdOf(intact), cfg.id);
      const fig = resolveEnemyFigure(intact, 0);
      assert.ok(fig !== null, `${cfg.id} phase ${phase} must resolve to a painted figure`);
      assert.equal(fig.id, BOSS_FIGURES[cfg.id].id);
      assert.equal(fig.lookKey, bossLookKey(cfg.id, { phase, broken: 0 }));
      bossIds.add(fig.id);
      phaseKeys.add(fig.lookKey);

      const wounded = makeEnemy('boss', {
        isBoss: true,
        bossArchetype: cfg.id,
        bossPhase: phase,
        wounds: { mask: 5, kneelSec: 0 },
      });
      const woundedFig = resolveEnemyFigure(wounded, 0);
      assert.ok(woundedFig !== null);
      assert.equal(woundedFig.lookKey, bossLookKey(cfg.id, { phase, broken: 5 }));
      assert.notEqual(woundedFig.lookKey, fig.lookKey);
    }
    assert.equal(phaseKeys.size, 3, `${cfg.id} must expose 3 distinct phase lookKeys`);
  }
  assert.equal(bossIds.size, 13, 'every campaign/side boss must map to its own unique figure id');

  for (const arenaBoss of ARENA_BOSS_CATALOG) {
    assert.equal(hasPaintedBossFigure(arenaBoss.id), true, `${arenaBoss.id} must have a painted boss figure`);
    const entity = makeEnemy('boss', {
      isBoss: true,
      bossArchetype: 'abyss_architect',
      bossName: arenaBoss.name,
      bossPhase: 2,
      wounds: { mask: 2, kneelSec: 1.5 },
    });
    assert.equal(bossBodyIdOf(entity), arenaBoss.id);
    const fig = resolveEnemyFigure(entity, 0);
    assert.ok(fig !== null, `arena boss ${arenaBoss.id} must resolve to a painted figure`);
    assert.equal(fig.id, BOSS_FIGURES[arenaBoss.id].id);
    assert.equal(fig.lookKey, bossLookKey(arenaBoss.id, { phase: 2, broken: 2 }));
  }

  assert.equal(bossBodyIdOf(makeEnemy('feinter', { isBoss: false })), null);
  assert.equal(hasPaintedBossFigure(undefined), false);
  assert.equal(resolveEnemyFigure(makeEnemy('boss', { isBoss: true, bossArchetype: undefined }), 0), null);
});

test('risen Levantados route through original uniform + levantadoOverlay with Levantado lookKeys', () => {
  for (const rank of MAREA_RANKS) {
    const living = makeEnemy('feinter', { faction: 'marea', mareaRank: rank });
    const risen = makeEnemy('feinter', { faction: 'levantado', risenFromCorpseId: 77, mareaRank: rank });
    const livingFig = resolveEnemyFigure(living, 0);
    const risenFig = resolveEnemyFigure(risen, 0);
    assert.ok(livingFig && risenFig);
    assert.equal(risenFig.id, `marea_${rank}_levantado_marea`);
    assert.ok(risenFig.lookKey.startsWith('levantado:marea:'));
    assert.notEqual(risenFig.lookKey, livingFig.lookKey);
  }

  // Ordinary risen corpse without mareaRank still preserves Marea uniform via archetype mapping
  const risenNoRank = makeEnemy('lancer', { faction: 'levantado', risenFromCorpseId: 42 });
  const risenNoRankFig = resolveEnemyFigure(risenNoRank, 0);
  assert.ok(risenNoRankFig !== null);
  assert.ok(risenNoRankFig.lookKey.startsWith('levantado:marea:'));

  // Risen Sergeant Reyes preserves Pact uniform + Levantado overlay
  const risenReyes = makeEnemy('feinter', { faction: 'levantado', risenFromCorpseId: 9, risenAs: 'reyes' });
  const reyesFig = resolveEnemyFigure(risenReyes, 0);
  assert.ok(reyesFig !== null);
  assert.equal(reyesFig.id, 'reyes_risen_levantado_pacto');
  assert.equal(reyesFig.lookKey, levantadoLookKey('pacto', 'reyes', 'none'));

  // Neck-pulse gesture encodes cleanly in lookKey
  const teruNeck = makeEnemy('feinter', {
    faction: 'levantado',
    risenFromCorpseId: 12,
    truceHold: { faceX: 420, faceY: 300, gesture: 'neck', unarmed: true, fade: 1 },
  });
  const teruFig = resolveEnemyFigure(teruNeck, 0);
  assert.ok(teruFig !== null && teruFig.lookKey.includes('neck_pulse'));
});

test('all new figures carry zero glow in fills, zero threat hues, and six distinct poses', () => {
  const cases: Array<{ label: string; paint: (pose: FigurePose) => { ops: string; fills: Set<string> }; glow: readonly string[] }> = [];

  for (const rank of MAREA_RANKS) {
    const figure = MAREA_SOLDIER_FIGURES[rank];
    const look: MareaSoldierLook = { rank };
    cases.push({
      label: `marea_${rank}`,
      glow: figure.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(figure, look, mareaLookKey(look), figure.radius, 0.35, pose, 0.55))),
    });
  }

  for (const phase of [1, 2, 3] as readonly BossPhase[]) {
    const look = { phase, broken: 0 };
    cases.push({
      label: `iron_warden_p${phase}`,
      glow: BOSS_FIGURES.iron_warden.glow,
      paint: (pose) => recordPaint((ctx) => drawFigure(ctx, makeDraw(BOSS_FIGURES.iron_warden, look, bossLookKey('iron_warden', look), BOSS_FIGURES.iron_warden.radius, 0.35, pose, 0.55))),
    });
  }

  const wrappedMarea = wrapLevantadoFigure(MAREA_SOLDIER_FIGURES.orillero, 'marea');
  cases.push({
    label: 'levantado_marea_orillero',
    glow: wrappedMarea.glow,
    paint: (pose) => recordPaint((ctx) => drawFigure(
      ctx,
      makeDraw(wrappedMarea, { base: { rank: 'orillero' }, originFaction: 'marea', gesture: 'neck_pulse' }, 'levantado:marea:orillero', wrappedMarea.radius, 0.35, pose, 0.55),
    )),
  });

  const wrappedReyes = wrapLevantadoFigure(RISEN_REYES_FIGURE, 'pacto');
  cases.push({
    label: 'levantado_pacto_reyes',
    glow: wrappedReyes.glow,
    paint: (pose) => recordPaint((ctx) => drawFigure(
      ctx,
      makeDraw(wrappedReyes, { base: null, originFaction: 'pacto', gesture: 'none' }, 'levantado:pacto:reyes', wrappedReyes.radius, 0.35, pose, 0.55),
    )),
  });

  for (const entry of cases) {
    assert.deepEqual(entry.glow, [], `${entry.label} must not declare glow fill colours`);
    const seen = new Map<string, FigurePose>();
    for (const pose of SIX_POSES) {
      const { ops, fills } = entry.paint(pose);
      assert.equal(seen.get(ops), undefined, `${entry.label}: pose ${pose} repeats ${seen.get(ops)}`);
      seen.set(ops, pose);
      if (pose === 'idle') {
        for (const color of fills) {
          if (!/^#[0-9a-f]{6}$/i.test(color)) continue;
          assert.ok(color !== PLAYER_THREAT_HEX && !isDangerHue(color), `${entry.label} fills with threat hue ${color}`);
        }
      }
    }
  }
});

test('all new painted figures fit strictly inside their atlas cells with clipped === 0', () => {
  const verifyBounds = <K>(figure: Figure<K>, look: K, lookKey: string, radius: number): void => {
    const bodyCell = figure.cell ?? FIGURE_CELL;
    for (const pose of Object.keys(POSE_TIMING) as FigurePose[]) {
      const { frames, loopSec } = POSE_TIMING[pose];
      for (let f = 0; f < frames; f++) {
        const clock = (f * (loopSec || 1)) / frames;
        for (const facing of [0, Math.PI, -Math.PI / 2]) {
          const box = boundsOf((ctx) => drawFigure(ctx, makeDraw({ ...figure, parts: undefined }, look, lookKey, radius, facing, pose, clock)));
          if (box.left === Infinity) continue;
          assert.ok(
            box.left > 1 - bodyCell.originX && box.right < bodyCell.width - bodyCell.originX - 1,
            `${figure.id} ${pose} ${f} X=[${box.left.toFixed(1)}, ${box.right.toFixed(1)}] exceeds cell`,
          );
          assert.ok(
            box.top > 1 - bodyCell.originY && box.bottom < bodyCell.height - bodyCell.originY - 1,
            `${figure.id} ${pose} ${f} Y=[${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}] exceeds cell`,
          );
        }
        if (pose === 'fall') continue;
        for (const part of figure.parts ?? []) {
          const partCell = part.cell ?? PART_CELL;
          for (let i = 0; i < part.facings; i++) {
            const alone: Figure<K> = { ...figure, body: () => undefined, parts: [{ ...part, behind: () => true }] };
            const box = boundsOf((ctx) => drawFigure(ctx, makeDraw(alone, look, lookKey, radius, facingAngle(i, part.facings), pose, clock)));
            if (box.left === Infinity) continue;
            assert.ok(
              box.left > 1 - partCell.originX && box.right < partCell.width - partCell.originX - 1,
              `${figure.id}/${part.id} ${pose} ${f} facing ${i} X=[${box.left.toFixed(1)}, ${box.right.toFixed(1)}] exceeds cell`,
            );
            assert.ok(
              box.top > 1 - partCell.originY && box.bottom < partCell.height - partCell.originY - 1,
              `${figure.id}/${part.id} ${pose} ${f} facing ${i} Y=[${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}] exceeds cell`,
            );
          }
        }
      }
    }
  };

  for (const rank of MAREA_RANKS) {
    const fig = MAREA_SOLDIER_FIGURES[rank];
    const look: MareaSoldierLook = { rank };
    verifyBounds(fig, look, mareaLookKey(look), fig.radius);
    verifyBounds(fig, look, mareaLookKey(look), fig.radius * ELITE_RADIUS);
    const lev = wrapLevantadoFigure(fig, 'marea');
    verifyBounds(lev, { base: look, originFaction: 'marea', gesture: 'neck_pulse' }, levantadoLookKey('marea', mareaLookKey(look), 'neck_pulse'), fig.radius * ELITE_RADIUS);
  }
  const levReyes = wrapLevantadoFigure(RISEN_REYES_FIGURE, 'pacto');
  verifyBounds(levReyes, { base: null, originFaction: 'pacto', gesture: 'neck_pulse' }, levantadoLookKey('pacto', 'reyes', 'neck_pulse'), levReyes.radius);
  for (const phase of [2, 3, 4] as const) {
    const soldier = wrapLevantadoFigure(AEGIS_LANCER_BARE, 'pacto', phase);
    const joined = AEGIS_LANCER_BARE.radius * (phase === 4 ? 1.27 : 1.09);
    verifyBounds(soldier, { base: null, originFaction: 'pacto', gesture: 'none', phase }, levantadoLookKey('pacto', 'aegis', 'none', phase), joined * ELITE_RADIUS);
  }
  for (const figure of Object.values(INFECTED_PROPS)) {
    for (const variant of [0, 1, 2]) verifyBounds(figure, { covered: variant === 1, variant }, `${variant}`, figure.radius);
  }
  for (const phase of [1, 2, 3] as readonly BossPhase[]) {
    const look = { phase, broken: 0 };
    verifyBounds(BOSS_FIGURES.iron_warden, look, bossLookKey('iron_warden', look), BOSS_FIGURES.iron_warden.radius);
  }

  // Also run through the real actorAtlas bake pipeline to assert getActorAtlasStats().clipped === 0
  const prevDoc = (globalThis as { document?: unknown }).document;
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => makeStubCanvas([135, 138, 142]) },
  });

  try {
    clearActorAtlas();
    const drawCtx = makeStubCanvas([135, 138, 142]).getContext('2d')!;
    const kneelingBoss = makeEnemy('boss', {
      isBoss: true,
      bossArchetype: 'iron_warden',
      bossPhase: 2,
      wounds: { mask: 1, kneelSec: 2.0 },
    });
    const entities: EnemyEntity[] = [
      ...MAREA_RANKS.map((rank) => makeEnemy('feinter', { faction: 'marea', mareaRank: rank })),
      makeEnemy('boss', { isBoss: true, bossArchetype: 'iron_warden', bossPhase: 2 }),
      kneelingBoss,
      makeEnemy('feinter', { faction: 'levantado', risenFromCorpseId: 5, mareaRank: 'anudado' }),
      makeEnemy('feinter', { faction: 'levantado', risenFromCorpseId: 6, risenAs: 'reyes' }),
    ];
    for (const e of entities) {
      const fig = resolveEnemyFigure(e, 0);
      assert.ok(fig !== null);
      beginActorFrame(2);
      fig.draw(drawCtx, {
        actor: e,
        state: { pose: 'idle', clock: 0.2 },
        facing: 0.3,
        radius: e.radius,
        x: e.x,
        y: e.y,
        scaleX: 1,
        scaleY: 1,
        flash: 0,
      });
    }
    beginActorFrame(2);
    drawEnemyBody(drawCtx, kneelingBoss, '#ffffff', 40, 0, { x: kneelingBoss.x, y: kneelingBoss.y, scaleX: 1, scaleY: 1, clock: 0.2 }, false);
    const stats = getActorAtlasStats();
    assert.ok(stats.bakes > 0, 'atlas baked sheets for Marea, bosses, and Levantados');
    assert.equal(stats.clipped, 0, 'getActorAtlasStats().clipped must remain 0');
  } finally {
    clearActorAtlas();
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
  }
});

test('corpseRisingLayer renders hand-to-neck pulse gesture on ALL rising corpses and double-beat ring on Reyes/Names', () => {
  const ordinary: RisingCorpse = {
    id: 101,
    archetype: 'feinter',
    x: 200,
    y: 180,
    angle: 0.2,
    radius: 19,
    isElite: false,
    elapsed: 2.0,
    maxHp: 120,
    baseSpeed: 200,
  };
  const reyesCorpse: RisingCorpse = { ...ordinary, id: 102, risenAs: 'reyes' };
  const namedCorpse = { ...ordinary, id: 103, nameId: 'lia_estevez' };

  assert.equal(isNamedRisingCorpse(ordinary), false);
  assert.equal(isNamedRisingCorpse(reyesCorpse), true);
  assert.equal(isNamedRisingCorpse(namedCorpse), true);
  assert.equal(isNamedRisingCorpse(ordinary, { isRecognizedName: true }), true);

  const ordDraw = recordPaint((ctx) => drawRisingCorpse(ctx, ordinary));
  const reyesDraw = recordPaint((ctx) => drawRisingCorpse(ctx, reyesCorpse));
  const namedDraw = recordPaint((ctx) => drawRisingCorpse(ctx, namedCorpse));
  const overlayDraw = recordPaint((ctx) => drawNamedCorpsePulseOverlay(ctx, 200, 180, 14, 2.0, 0.2, true));

  // Hand-to-neck curved arm draws on ALL rising corpses (quadraticCurveTo > 0)
  assert.ok(ordDraw.curves >= 1, 'ordinary rising corpse renders hand-to-neck pulse gesture');
  assert.ok(reyesDraw.curves >= 1, 'Reyes rising corpse renders hand-to-neck pulse gesture');
  assert.ok(overlayDraw.curves >= 1, 'fallen Reyes overlay renders hand-to-neck pulse gesture');

  // Named corpses / Reyes draw the extra understated concentric double-beat ring (2 additional ellipses)
  assert.equal(reyesDraw.ellipses, ordDraw.ellipses + 2, 'Reyes adds understated double-beat concentric rings');
  assert.equal(namedDraw.ellipses, ordDraw.ellipses + 2, 'recognized Name adds understated double-beat concentric rings');
  assert.equal(overlayDraw.ellipses, 2, 'Reyes pulse overlay draws both concentric double-beat rings');
});
