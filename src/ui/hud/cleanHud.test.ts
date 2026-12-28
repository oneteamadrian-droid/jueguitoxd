import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { HudSnapshot } from '../../core/types';
import { computeMobileLayout } from '../mobile/viewportLayout';
import { CleanHud, describeObjective, isHudInCombat } from './CleanHud';

const LAYOUT = computeMobileLayout({ width: 1280, height: 720, coarsePointer: false, hasTouchPoints: false, touchOverride: 'auto' });
const noop = () => undefined;
const ACTIONS = {
  onOpenAltar: noop, onSpinGashapon: noop, onStartChallenge: noop, onOpenNpc: noop,
  onInteractWeaponDrop: noop, onOpenNarrativeEvent: noop, onTransmuteCommons: noop,
};
const BASE = {
  phase: 'playing', gold: 40, enemiesRemaining: 3, roomCleared: false, isBonusRoom: false, boss: null, exitDirection: 'north',
  nearGashapon: false, nearBonusAltar: false, nearChallengeObelisk: false, canTransmuteCommons: false, nearNarrativeEvent: false,
  nearNpc: null, nearWeaponDrop: null, gashaponMessage: null, gashaponUsesLeft: 1, gashaponCost: 10, unlockedWeapons: [], decisions: null,
};
const hudOf = (over: object) => ({ ...BASE, ...over }) as unknown as HudSnapshot;
const render = (over: object) =>
  renderToStaticMarkup(createElement(CleanHud, { hud: hudOf(over), mobileLayout: LAYOUT, inputMode: 'keyboard' as never, actions: ACTIONS, onVoteDoor: noop }));
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

test('a plain fight shows no text at all', () => {
  assert.equal(textOf(render({})), '');
});

test('a boss is a thread of light without name or numbers', () => {
  const boss = { name: 'Centinela', archetype: 'warden', hp: 50, maxHp: 100, shield: 0, maxShield: 0, accentColor: '#fff', sigilColor: '#fff', phaseFlash: false, taunt: null };
  const html = render({ boss });
  assert.match(html, /data-testid="boss-bar"/);
  assert.equal(textOf(html), '');
});

test('only the closest matter is offered, and it can be clicked', () => {
  const html = render({ enemiesRemaining: 0, roomCleared: true, nearBonusAltar: true, nearNpc: 'healer', npcUsesLeft: 1 });
  assert.equal(html.match(/<button/g)?.length, 1);
  assert.match(html, /open-altar-button/);
});

test('the objective is said in one short line', () => {
  for (const over of [{}, { enemiesRemaining: 1 }, { roomCleared: true }, { isBonusRoom: true }, { enemiesRemaining: 0 }, { boss: { name: 'Centinela' } }]) {
    assert.ok(describeObjective(hudOf(over)).split(' ').length <= 12);
  }
  assert.equal(describeObjective(hudOf({ enemiesRemaining: 1 })), 'Queda uno.');
  assert.equal(isHudInCombat(hudOf({})), true);
  assert.equal(isHudInCombat(hudOf({ roomCleared: true })), false);
});
