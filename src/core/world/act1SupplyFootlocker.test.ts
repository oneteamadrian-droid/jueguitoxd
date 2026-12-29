import assert from 'node:assert/strict';
import test from 'node:test';
import { ACT1_FOOTLOCKER_TEXTS } from '../../data/act1Footlocker';
import { DEFAULT_CAMPAIGN_ACT_ID } from '../../data/campaignActs';
import { EventBus } from '../../engine/EventBus';
import { drawGashaponMachine } from '../../renderer/layers/sanctuaryStationsLayer';
import { enterStageNode } from '../expedition/stageRoomPersistence';
import { launchExpeditionFromCityHub } from '../hub/cityHubSimulation';
import { createEmptyRpgProfile } from '../rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from '../rpg/rpgPersistence';
import type { GameEvents } from '../types';
import { World } from '../World';
import { isAct1SupplyFootlocker } from './act1SupplyFootlocker';
import { buildHudSnapshot } from './worldHudSnapshot';

function findSanctuaryWorld(actId: string): World {
  const profile = createEmptyRpgProfile();
  if (profile.campaignState && !profile.campaignState.unlockedActIds.includes(actId)) {
    profile.campaignState.unlockedActIds.push(actId);
  }
  resetRpgProfileCacheForTest(profile);

  const tag = actId === DEFAULT_CAMPAIGN_ACT_ID ? 'A1' : 'A2';
  for (let i = 0; i < 80; i++) {
    const seed = `FL${tag}_${i}`;
    const candidate = new World(new EventBus<GameEvents>(3), seed);
    launchExpeditionFromCityHub(candidate, actId, seed);
    const graph = candidate.runtime.stageGraph!;
    const sancNode = Object.values(graph.nodes).find((n) => n.kind === 'sanctuary');
    if (!sancNode) continue;
    enterStageNode(candidate, sancNode.id, 'south', false);
    if (candidate.room.gashapon) {
      return candidate;
    }
  }
  throw new Error(`Could not find deterministic sanctuary with station for ${actId}`);
}

function captureCanvasTexts(world: World): string[] {
  const texts: string[] = [];
  const fakeCtx = {
    save() {},
    restore() {},
    translate() {},
    beginPath() {},
    arc() {},
    ellipse() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
    strokeText(text: string) { texts.push(text); },
    fillText(text: string) { texts.push(text); },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'center',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
  drawGashaponMachine(fakeCtx, world, 1.0);
  return texts;
}

test('Act 1 (act_1_bastion) sanctuary replaces Gashapon with diegetic supply footlocker and never emits gashaponSpun', () => {
  const world = findSanctuaryWorld(DEFAULT_CAMPAIGN_ACT_ID);
  assert.equal(isAct1SupplyFootlocker(world), true);

  // Station labels and HUD snapshot use canon-clean Spanish copy without "Gashapon"
  const labels = world.getSanctuaryStationLabels();
  assert.ok(labels.includes(ACT1_FOOTLOCKER_TEXTS.stationLabel));
  assert.equal(labels.some((l) => /gashapon/i.test(l)), false);

  const hud = buildHudSnapshot(world, 'playing', false, 1);
  assert.equal(hud.act1Footlocker, true);
  assert.equal(hud.sanctuaryStations.some((l) => /gashapon/i.test(l)), false);

  // Canvas2D station draw uses Act 1 footlocker tag, never "GASHAPON"
  const canvasTexts = captureCanvasTexts(world);
  assert.ok(canvasTexts.some((t) => t.includes(ACT1_FOOTLOCKER_TEXTS.canvasTag)));
  assert.equal(canvasTexts.some((t) => /gashapon/i.test(t)), false);

  // Insufficient gold keeps station intact and reports canon-clean notice
  const g = world.room.gashapon!;
  world.gold = 0;
  const usesBeforeFail = g.usesLeft;
  const failed = world.spinGashapon();
  assert.equal(failed.ok, false);
  assert.equal(failed.footlocker, true);
  assert.equal(g.usesLeft, usesBeforeFail);
  assert.doesNotMatch(failed.label, /gashapon|girar|máquina|suerte/i);

  // Opening across multiple requisitions grants relic drafts or weapons, never junk/explosions/gashaponSpun
  let gashaponEventCount = 0;
  world.bus.on('gashaponSpun', () => {
    gashaponEventCount += 1;
  });

  let sawRelicDraft = false;
  let sawWeaponRequisition = false;
  world.gold = 2000;
  const initialCost = g.cost;

  for (let attempt = 0; attempt < 25 && !(sawRelicDraft && sawWeaponRequisition); attempt++) {
    g.usesLeft = 5;
    g.exploded = false;
    const goldBefore = world.gold;
    const costBefore = g.cost;
    const res = world.spinGashapon();
    assert.equal(res.ok, true);
    assert.equal(res.footlocker, true);
    assert.equal(world.gold, goldBefore - costBefore);
    assert.ok(g.cost >= costBefore, 'Footlocker requisition cost must follow progressive curve');
    assert.equal(g.exploded, false, 'Act 1 supply footlocker must never explode');
    assert.notEqual(res.outcome, 'junk');
    assert.notEqual(res.outcome, 'explode');
    assert.doesNotMatch(res.label, /gashapon|premio gordo|basura|máquina|suerte/i);

    if (res.openedDraft) {
      sawRelicDraft = true;
      assert.equal(world.upgradeMode, 'relic_draft');
      assert.equal(world.upgradeChoices.length, 3, 'Relic draft must expose 3 choices via rollRelicDraft');
    } else {
      sawWeaponRequisition = true;
      assert.match(res.label, /Requisa de armamento/i);
    }
  }

  assert.ok(g.cost > initialCost, 'Progressive cost inflation stays active');
  assert.equal(gashaponEventCount, 0, 'Act 1 footlocker must not emit arcade gashaponSpun');
  assert.ok(sawRelicDraft, 'Act 1 footlocker must grant relic drafts via rollRelicDraft');
  assert.ok(sawWeaponRequisition, 'Act 1 footlocker must grant weapon requisitions via offerWeapon');
});

test('Acts 2+ keep existing Gashapon behavior, labels, canvas text, and gashaponSpun event', () => {
  const world = findSanctuaryWorld('act_2_crucible');
  assert.equal(isAct1SupplyFootlocker(world), false);

  const labels = world.getSanctuaryStationLabels();
  assert.ok(labels.includes('Gashapon'));

  const hud = buildHudSnapshot(world, 'playing', false, 1);
  assert.equal(hud.act1Footlocker, false);

  const canvasTexts = captureCanvasTexts(world);
  assert.ok(canvasTexts.some((t) => /GASHAPON/.test(t)));

  let emitted = 0;
  world.bus.on('gashaponSpun', () => {
    emitted += 1;
  });

  const g = world.room.gashapon!;
  world.gold = 500;
  const costBefore = g.cost;
  const res = world.spinGashapon();
  assert.equal(res.ok, true);
  assert.equal(res.footlocker, undefined);
  assert.equal(emitted, 1, 'Non-Act-1 Gashapon must keep emitting gashaponSpun');
  assert.ok(g.cost > costBefore);
});
