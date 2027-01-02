import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GameController } from '../../core/GameController';
import type { HudSnapshot } from '../../core/types';
import { ACT1_FOOTLOCKER_TEXTS } from '../../data/act1Footlocker';
import { RELIC_CATALOG } from '../../data/relics';
import { TAG_SYNERGIES } from '../../data/relicSynergies';
import { RUNE_CATALOG } from '../../data/runes';
import { SKILL_NODES } from '../../data/skills';
import { WEAPON_LIST } from '../../data/weapons';
import { InteractionPrompts } from '../hud/InteractionPrompts';
import { HubCampDrawer } from './HubCampDrawer';
import { HubOverlayHud } from './HubOverlayHud';

const noop = () => undefined;

const DESIGN_JARGON = /(?<!\p{L})(?:builds?|procs?|endgame|hub|tokens?)(?!\p{L})/iu;
const GENDERED_ADDRESS = /bienvenid[oa]s?|(?<!\p{L})(?:sol[oa] tú|tú sol[oa]|ven(?:\.\.\.)? sol[oa])(?!\p{L})/iu;
const VOSOTROS = /(?<!\p{L})(?!dieciséis|veintiséis)(?:vosotr[oa]s|vuestr[oa]s?|sois|\p{L}+[áé]is|\p{L}{3,}aos)(?!\p{L})/iu;
const ARCADE_EMOJIS = /[🧭📜⛨🏆♛]/u;

function stripHtmlTags(markup: string): string {
  return markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildMockHubSnapshot(overrides?: Partial<NonNullable<HudSnapshot['hub']>>): HudSnapshot {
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
      width: 1320,
      height: 800,
      evolutionTier: 2,
      unlockedNpcCount: 3,
      selectedActId: 'act_1_bastion',
      selectedActRoman: 'I',
      selectedActName: 'Bastión Quebrado',
      selectedActAccent: '#e09f3e',
      selectedRouteStyle: 'balanced_vanguard',
      pendingCrossroadsActId: null,
      activeContractsCount: 0,
      claimableContractsCount: 0,
      nearStation: null,
      trophies: [],
      hasReyesNotebook: true,
      bed7Active: true,
      brunState: 'desk',
      activeRouteId: 'la_linea',
      activeRouteLabel: 'La Línea',
      expeditionsLogged: 2,
      dummy: {
        mode: 'normal',
        dps: 0,
        lastHit: 0,
        lastHitWasCrit: false,
        lastHitWasClamped: false,
        peakHit: 0,
        critRatePct: 0,
        shield: 0,
        maxShield: 0,
        activeRuneCount: 0,
        activeDoctrineNames: [],
        activeStatuses: [],
        recentProcs: [],
      },
      portal: {
        totalPlayers: 1,
        readySlots: [],
        countdownSec: 0,
      },
      ...overrides,
    },
  } as unknown as HudSnapshot;
}

const mockController = {
  getSuspendSavePreview: () => null,
  subscribeNotice: () => noop,
  getReyesNotebookOpeningPage: () => 0,
  getReyesNotebookPageCount: () => 1,
  input: { clearAll: noop, clearTaps: noop },
  audio: { playPageTurn: noop },
} as unknown as GameController;

test('HubOverlayHud replaces the crowded Y2K arcade top bar with a quiet Amarra header and single Campamento toggle', () => {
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

  // Quiet diegetic corner header + single restrained Campamento toggle
  assert.ok(html.includes('data-testid="city-hub-hud"'));
  assert.ok(html.includes('data-testid="hub-camp-drawer-toggle"'));
  assert.ok(html.includes('Amarra'));
  assert.ok(html.includes('Jornada 3'));
  assert.ok(html.includes('La Línea'));
  assert.ok(html.includes('Acto I: Bastión Quebrado'));
  assert.ok(html.includes('Campamento'));

  // Crowded arcade top bar and retired parallel Hub buttons must NOT be rendered on the open screen
  assert.equal(html.includes('data-testid="hub-open-map-button"'), false);
  assert.equal(html.includes('data-testid="hub-open-contracts-button"'), false);
  assert.equal(html.includes('data-testid="hub-open-build-button"'), false);
  assert.equal(html.includes('data-testid="hub-departure-blessing-button"'), false);
  assert.equal(html.includes('Crisol R1'), false);
  assert.equal(html.includes('Sagrario R2'), false);
  assert.equal(html.includes('Mapa R1'), false);
  assert.equal(html.includes('hub-enter-outskirts-button'), false);
  assert.equal(html.includes('hub-enter-voltaic-r2-button'), false);
  assert.equal(html.includes('hub-open-world-map-button'), false);

  const visibleText = stripHtmlTags(html);
  assert.doesNotMatch(visibleText, ARCADE_EMOJIS);
  assert.doesNotMatch(visibleText, DESIGN_JARGON);
  assert.doesNotMatch(visibleText, GENDERED_ADDRESS);
  assert.doesNotMatch(visibleText, VOSOTROS);
});

test('HubCampDrawer exposes every camp service, full catalogs, Name Wall, Map, Title & legacy banner with zero jargon or arcade emojis', () => {
  const html = renderToStaticMarkup(
    React.createElement(HubCampDrawer, {
      hud: buildMockHubSnapshot(),
      onClose: noop,
      onOpenMap: noop,
      onOpenArmory: noop,
      onOpenLocker: noop,
      onOpenForge: noop,
      onOpenNameWall: noop,
      onOpenNotebook: noop,
      onOpenContracts: noop,
      onOpenCodex: noop,
      onOpenInfirmary: noop,
      onOpenBrunDesk: noop,
      onOpenCrucibleBoard: noop,
      onDispatchDecision: noop,
      onOpenLocalCoop: noop,
      onReturnToTitle: noop,
    }),
  );

  // Every camp entry point remains accessible cleanly inside HubCampDrawer
  assert.ok(html.includes('data-testid="hub-camp-drawer"'));
  assert.ok(html.includes('data-testid="hub-open-map-button"'));
  assert.ok(html.includes('data-testid="hub-open-armory-button"'));
  assert.ok(html.includes('data-testid="hub-open-locker-button"'));
  assert.ok(html.includes('data-testid="hub-open-forge-button"'));
  assert.ok(html.includes('data-testid="hub-open-name-wall-button"'));
  assert.ok(html.includes('data-testid="hub-open-notebook-button"'));
  assert.ok(html.includes('data-testid="hub-open-contracts-button"'));
  assert.ok(html.includes('data-testid="hub-open-codex-button"'));
  assert.ok(html.includes('data-testid="hub-open-infirmary-button"'));
  assert.ok(html.includes('data-testid="hub-open-brun-desk-button"'));
  assert.ok(html.includes('data-testid="hub-return-title-button"'));
  assert.ok(html.includes('data-testid="hub-departure-blessing-button"'));
  assert.ok(html.includes('Estandarte de victoria'));
  assert.ok(html.includes('La cama siete sigue tibia'));
  assert.ok(html.includes('Armería y equipo'));
  assert.ok(html.includes('Mesa de Mara'));

  // Zero design jargon, zero arcade emojis, zero gendered/vosotros slips
  const visibleText = stripHtmlTags(html);
  assert.doesNotMatch(visibleText, ARCADE_EMOJIS);
  assert.doesNotMatch(visibleText, DESIGN_JARGON);
  assert.doesNotMatch(visibleText, GENDERED_ADDRESS);
  assert.doesNotMatch(visibleText, VOSOTROS);

  // All 150 relics, 32 weapons, 18 runes, 18 synergies, and 60 skill nodes remain intact behind Armory/Forge/Locker
  assert.equal(RELIC_CATALOG.length, 150);
  assert.equal(WEAPON_LIST.length, 32);
  assert.equal(RUNE_CATALOG.length, 18);
  assert.equal(TAG_SYNERGIES.length, 18);
  assert.equal(SKILL_NODES.length, 60);
});

test('HubOverlayHud, HubCampDrawer, and HubStationModals perform ZERO direct storage or simulation mutations', () => {
  const uiFiles = [
    'src/ui/hub/HubOverlayHud.tsx',
    'src/ui/hub/HubCampDrawer.tsx',
    'src/ui/hub/HubStationModals.tsx',
  ];
  const forbiddenPatterns = [
    /\blocalStorage\b/,
    /\bsessionStorage\b/,
    /\bsaveWorldSaveV2\b/,
    /\bupdateCachedWorldSaveV2\b/,
    /\bupdateNarrativeMemory\b/,
    /\bupdateCachedRpgProfile\b/,
    /worldSaveStore/,
    /\bcontroller\.world\./,
  ];
  for (const rel of uiFiles) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(src, pattern, `${rel} must route all state reads/mutations through GameController, never match ${pattern}`);
    }
  }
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
