import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { makeMachine } from '../core/coopRig/fakeBrowser.testkit';
import type { PadLike } from '../engine/GamepadAdapter';
import type { HudSnapshot } from '../core/types';
import { PartnerChip, SquadHud } from './CoopOverlays';
import { LocalCoopPanel } from './LocalCoopPanel';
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
