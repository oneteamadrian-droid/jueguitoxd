import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GameController } from '../../core/GameController';
import type { HudSnapshot } from '../../core/types';
import { ACT1_FOOTLOCKER_TEXTS } from '../../data/act1Footlocker';
import { InteractionPrompts } from '../hud/InteractionPrompts';
import { HubOverlayHud } from './HubOverlayHud';

const noop = () => undefined;

function buildMockHubSnapshot(): HudSnapshot {
  return {
    phase: 'hub',
    isRemoteClient: false,
    multiplayerMode: 'solo',
    decisions: {
      departureBlessingAvailable: true,
      hubDialogueLine: null,
      worldBackbone: {
        securedShards: 120,
        codexCount: 30,
        unlockedMilestoneIds: [],
        masteredWeapons: [],
        conqueredRegions: ['crucible_region_1'],
        recoveryEcho: null,
        crucibleEndgame: null,
      },
    },
    rpg: {
      activeContracts: [],
    },
    hub: {
      evolutionTier: 2,
      unlockedNpcCount: 3,
      selectedActId: 'act_1_bastion',
      selectedActRoman: 'I',
      selectedActName: 'Bastión Quebrado',
      selectedActAccent: '#f59e0b',
      pendingCrossroadsActId: null,
      claimableContractsCount: 0,
      nearStation: null,
      dummy: {
        mode: 'standard',
        dps: 0,
        lastHit: 0,
        lastHitWasClamped: false,
        critRatePct: 0,
        activeRuneCount: 0,
        activeDoctrineNames: [],
        activeStatuses: [],
      },
      portal: {
        totalPlayers: 1,
        readySlots: [],
        countdownSec: 0,
      },
    },
  } as unknown as HudSnapshot;
}

const mockController = {
  getSuspendSavePreview: () => null,
  subscribeNotice: () => noop,
  input: { clearAll: noop },
  audio: { playPageTurn: noop },
} as unknown as GameController;

test('HubOverlayHud retires Crisol R1, Sagrario R2, and Mapa R1 while keeping core Hub stations and save banner', () => {
  const html = renderToStaticMarkup(
    React.createElement(HubOverlayHud, {
      hud: buildMockHubSnapshot(),
      controller: mockController,
      isTouchMode: false,
      dailyBest: 0,
      onOpenBlacksmith: noop,
      onOpenBuildDrawer: noop,
      onOpenCodex: noop,
      onReturnToTitle: noop,
    }),
  );

  // Retired parallel Hub region buttons must not be rendered
  assert.equal(html.includes('Crisol R1'), false);
  assert.equal(html.includes('Sagrario R2'), false);
  assert.equal(html.includes('Mapa R1'), false);
  assert.equal(html.includes('hub-enter-outskirts-button'), false);
  assert.equal(html.includes('hub-enter-voltaic-r2-button'), false);
  assert.equal(html.includes('hub-open-world-map-button'), false);

  // Core Hub top-strip controls and old-save victory banner remain intact
  assert.ok(html.includes('data-testid="hub-open-map-button"'));
  assert.ok(html.includes('data-testid="hub-open-contracts-button"'));
  assert.ok(html.includes('data-testid="hub-open-build-button"'));
  assert.ok(html.includes('ESTANDARTE DE VICTORIA'));
});

test('InteractionPrompts renders canon-clean footlocker copy in Act 1 and keeps Gashapon copy in other acts', () => {
  const actions = {
    onOpenAltar: noop,
    onSpinGashapon: noop,
    onStartChallenge: noop,
    onOpenNpc: noop,
    onInteractWeaponDrop: noop,
    onOpenNarrativeEvent: noop,
    onTransmuteCommons: noop,
  };
  const baseHud = {
    phase: 'playing',
    gold: 100,
    nearGashapon: true,
    gashaponCost: 45,
    gashaponUsesLeft: 3,
    nearBonusAltar: false,
    nearChallengeObelisk: false,
    canTransmuteCommons: false,
    nearNarrativeEvent: false,
    nearNpc: null,
    nearWeaponDrop: null,
    gashaponMessage: '',
    unlockedWeapons: [],
  };

  const act1Html = renderToStaticMarkup(
    React.createElement(InteractionPrompts, {
      hud: { ...baseHud, act1Footlocker: true } as unknown as HudSnapshot,
      actions,
      variant: 'boxed',
    }),
  );
  assert.ok(act1Html.includes('data-testid="open-supply-footlocker-button"'));
  assert.ok(act1Html.includes(ACT1_FOOTLOCKER_TEXTS.promptOpen(45)));
  assert.doesNotMatch(act1Html, /gashapon|probar suerte|máquina/i);

  const act1EmptyHtml = renderToStaticMarkup(
    React.createElement(InteractionPrompts, {
      hud: { ...baseHud, act1Footlocker: true, gashaponUsesLeft: 0 } as unknown as HudSnapshot,
      actions,
      variant: 'boxed',
    }),
  );
  assert.ok(act1EmptyHtml.includes(ACT1_FOOTLOCKER_TEXTS.promptEmpty));
  assert.doesNotMatch(act1EmptyHtml, /gashapon|máquina/i);

  const act2Html = renderToStaticMarkup(
    React.createElement(InteractionPrompts, {
      hud: { ...baseHud, act1Footlocker: false } as unknown as HudSnapshot,
      actions,
      variant: 'boxed',
    }),
  );
  assert.ok(act2Html.includes('data-testid="spin-gashapon-button"'));
  assert.ok(act2Html.includes('Probar suerte: 45 de oro'));
});
