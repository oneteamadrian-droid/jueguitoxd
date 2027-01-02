import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { makeMachine } from '../core/coopRig/fakeBrowser.testkit';
import type { PadLike } from '../engine/GamepadAdapter';
import type { HudSnapshot } from '../core/types';
import { buildHudKey } from '../core/controller/controllerState';
import { getPlayerMedkitState } from '../systems/medkitSystem';
import { getHudMode, setHudMode } from '../systems/screenClarity';
import { PartnerChip, SquadHud } from './CoopOverlays';
import { GameHud } from './GameHud';
import { LocalCoopPanel } from './LocalCoopPanel';
import { computeMobileLayout } from './mobile/viewportLayout';
import { StatusModal } from './StatusModal';

const noop = (): undefined => undefined;
const pad = (): PadLike => ({ connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
const live = { pads: [] as Array<PadLike | null> };

function startMachine() {
  const machine = makeMachine('LOCALUI');
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => live.pads }, configurable: true, writable: true });
  return machine;
}

const pauseOf = (hud: HudSnapshot): string => renderToStaticMarkup(React.createElement(StatusModal, {
  hud, onResume: noop, onRestart: noop, onReturnToHub: noop, onReturnToTitle: noop, onOpenCodex: noop, onContinueSolo: noop, settings: null,
}));

test('the panel says who holds what, and without a pad it cannot start', () => {
  const { ctrl } = startMachine();
  const panel = (playing = false): string => renderToStaticMarkup(React.createElement(LocalCoopPanel, { controller: ctrl, playing, onClose: noop }));
  live.pads = [];
  assert.match(panel(), /Conecta un mando/);
  assert.match(panel(), /local-coop-start"[^>]*disabled/);
  live.pads = [pad()];
  assert.match(panel(), /Teclado y ratón.*Mando 1/);
  assert.doesNotMatch(panel(), /disabled=""/);
  live.pads = [pad(), pad()];
  assert.match(panel(), /local-coop-swap/);
  assert.match(panel(true), /Continuar en solitario/);
  ctrl.destroy();
});

test('the second player has a chip, and the pause says which pad is missing and offers to go on alone', () => {
  const { ctrl, step } = startMachine();
  live.pads = [pad(), pad()];
  assert.equal(ctrl.startLocalCoop({ p1: 0, p2: 1 }), true);
  ctrl.startNewRun('LOCALUI', false);
  step();
  const hud = ctrl.getSnapshot();
  const [, p2] = ctrl.world.players;
  const chip = renderToStaticMarkup(React.createElement(PartnerChip, { hud }));
  assert.ok(chip.includes(`${p2.hp}/${p2.maxHp}`), chip);
  assert.equal(renderToStaticMarkup(React.createElement(SquadHud, { hud })), '', 'the list of the online squad does not repeat it');

  live.pads = [pad(), null];
  step();
  const lost = pauseOf(ctrl.getSnapshot());
  assert.match(lost, /Mando J2 desconectado/);
  assert.match(lost, /Continuar en solitario/);
  assert.doesNotMatch(lost, />Seguir</);
  live.pads = [pad(), pad()];
  step();
  const back = pauseOf(ctrl.getSnapshot());
  assert.doesNotMatch(back, /desconectado/);
  assert.match(back, />Seguir</);

  ctrl.continueSolo();
  const alone = ctrl.getSnapshot();
  assert.equal(renderToStaticMarkup(React.createElement(PartnerChip, { hud: alone })), '');
  assert.doesNotMatch(pauseOf(alone), /Continuar en solitario/);
  ctrl.destroy();
});

test('the chip of the second player is there once in every HUD, says what they carry, and never when alone', () => {
  const { ctrl, step } = startMachine();
  live.pads = [pad(), pad()];
  assert.equal(ctrl.startLocalCoop({ p1: 0, p2: 1 }), true);
  ctrl.startNewRun('LOCALUI', false);
  step();
  const layout = (width: number, height: number, touch: boolean) => computeMobileLayout({ width, height, coarsePointer: touch, hasTouchPoints: touch, touchOverride: 'auto' });
  const paint = (hud: HudSnapshot, mobileLayout = layout(1280, 720, false)): string => renderToStaticMarkup(React.createElement(GameHud, {
    hud, mobileLayout, showTouchControls: false, promptActions: {},
  } as unknown as React.ComponentProps<typeof GameHud>));
  const chipsIn = (html: string): number => html.split('data-testid="partner-chip"').length - 1;
  const was = getHudMode();
  try {
    const two = ctrl.getSnapshot();
    const key = buildHudKey(two);
    getPlayerMedkitState(ctrl.world, ctrl.world.players[1]).charges = 1;
    const spent = ctrl.getSnapshot();
    assert.notEqual(buildHudKey(spent), key, 'a medkit less is told');
    assert.match(renderToStaticMarkup(React.createElement(PartnerChip, { hud: spent })), /Botiquines: 1/);
    for (const mode of ['clean', 'full'] as const) {
      setHudMode(mode);
      assert.equal(chipsIn(paint(two)), 1, mode);
      assert.equal(chipsIn(paint(two, layout(844, 390, true))), 1, `${mode}, phone`);
    }
    assert.doesNotMatch(renderToStaticMarkup(React.createElement(PartnerChip, { hud: two, docked: true })), /fixed/, 'under the map, not over it');

    live.pads = [pad(), null];
    step();
    assert.equal(ctrl.getSnapshot().padLost, 'J2');
    ctrl.continueSolo();
    const alone = ctrl.getSnapshot();
    assert.equal(alone.padLost ?? null, null, 'nothing of the notice is left');
    assert.ok(alone.squad.every((m) => m.ammo === undefined && m.medkits === undefined));
    for (const mode of ['clean', 'full'] as const) {
      setHudMode(mode);
      assert.equal(chipsIn(paint(alone)), 0, mode);
    }
  } finally {
    setHudMode(was);
    ctrl.destroy();
  }
});
