import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultNarrativeMemory } from '../core/narrative/narrativeMemory';
import { STORY_FACT_IDS } from '../core/narrative/storyFacts';
import { createEmptyRpgProfile } from '../core/rpg/rpgCharacter';
import { resolveHubNpcDialogue } from '../core/rpg/campaignSanitizer';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { createDefaultWorldSaveV2, getNarrativeMemory, saveWorldSaveV2 } from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { BED7_CANON_LINES } from '../data/amarraScenes';
import { HUB_NPC_MAP } from '../data/hubNpcs';
import { EventBus } from '../engine/EventBus';
import {
  evaluateAmarraLivingState,
  getActiveAmarraVignettes,
  interactWithAmarraBed7,
  onEnterAmarraAfterExpedition,
  resolveAmarraResidentLine,
  resolveCoreHubNpcReactiveLine,
} from './amarraLivingHub';
import { getSomaticFearSignals } from './somaticFearSystem';

function createMemoryStorage(): RunSaveStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

function seedStorage(patch: Partial<ReturnType<typeof createDefaultNarrativeMemory>>): RunSaveStorageLike {
  const store = createMemoryStorage();
  const save = createDefaultWorldSaveV2(1);
  save.narrativeMemory = { ...createDefaultNarrativeMemory(), ...patch };
  saveWorldSaveV2(save, store);
  return store;
}

test('STORY_FACT_IDS contains NO Bed 7 fact', () => {
  for (const id of STORY_FACT_IDS) {
    assert.equal(/bed7|bed_7|cama/i.test(id), false, `Bed 7 must never add a StoryFactId: ${id}`);
  }
});

test('evaluateAmarraLivingState covers every pre- and post-Centinela branch deterministically', () => {
  const base = evaluateAmarraLivingState(createDefaultNarrativeMemory());
  assert.equal(base.postCentinela, false);
  assert.equal(base.bellShouldRingNow, false);
  assert.equal(base.bedCount, 6);
  assert.equal(base.bed7HasAllyTag, false);
  assert.equal(base.quarterState, 'default');
  assert.equal(base.brunState, 'absent');
  assert.equal(base.ilsaSquareState, 'absent');
  assert.equal(base.candelaGreets, true);
  assert.equal(base.reyesNotebookVisible, false);
  assert.equal(base.serenArrivedWithSuitcases, false);
  assert.equal(base.montesWallPencilNote, false);
  assert.equal(base.civilianWallNamesAdded, false);
  assert.equal(base.kidsHelmetJoyActive, true);
  assert.equal(base.ilsaCheats, true);

  // Branch A: post-Centinela, batteries cut, Brun saved, Ilsa alive + letter read, Montes relieved, Reyes fallen
  const branchA = evaluateAmarraLivingState({
    ...createDefaultNarrativeMemory(),
    facts: [
      'act1.boss.defeated',
      'act1.gate.batteries',
      'act1.brun.saved',
      'act1.ilsa.letter.read',
      'act1.montes.relieved',
      'act1.reyes.fallen',
    ],
  });
  assert.equal(branchA.postCentinela, true);
  assert.equal(branchA.bellShouldRingNow, true);
  assert.equal(branchA.bedCount, 7);
  assert.equal(branchA.bed7HasAllyTag, false);
  assert.equal(branchA.quarterState, 'lit_laundry');
  assert.equal(branchA.brunState, 'desk');
  assert.equal(branchA.ilsaSquareState, 'postman_letter');
  assert.equal(branchA.candelaGreets, true);
  assert.equal(branchA.reyesNotebookVisible, true);
  assert.equal(branchA.serenArrivedWithSuitcases, true);
  assert.equal(branchA.montesWallPencilNote, true);
  assert.equal(branchA.civilianWallNamesAdded, false);
  assert.equal(branchA.kidsHelmetJoyActive, true);
  assert.equal(branchA.ilsaCheats, true);

  // Branch B: post-Centinela, gate preserved (23 civilians lost), Brun lure, Ilsa alive without letter
  const branchB = evaluateAmarraLivingState({
    ...createDefaultNarrativeMemory(),
    facts: ['act1.boss.defeated', 'act1.gate.preserved', 'act1.brun.lure'],
  });
  assert.equal(branchB.quarterState, 'untouched_laundry');
  assert.equal(branchB.brunState, 'sealed_crate');
  assert.equal(branchB.ilsaSquareState, 'present');
  assert.equal(branchB.candelaGreets, false);
  assert.equal(branchB.civilianWallNamesAdded, true);
  assert.equal(branchB.montesWallPencilNote, false);

  // Branch C: post-Centinela, gate sacrificed Ilsa
  const branchC = evaluateAmarraLivingState({
    ...createDefaultNarrativeMemory(),
    facts: ['act1.boss.defeated', 'act1.gate.sacrificed', 'act1.ilsa.letter.read'],
    fallenAllies: ['ilsa'],
    act1GateSacrificedAllyId: 'ilsa',
  });
  assert.equal(branchC.quarterState, 'lit_laundry');
  assert.equal(branchC.bed7HasAllyTag, true);
  assert.equal(branchC.bed7SacrificedAllyId, 'ilsa');
  assert.equal(branchC.ilsaSquareState, 'mila_asking');
  assert.equal(branchC.ilsaCheats, false);
});

test('onEnterAmarraAfterExpedition rings the Amarra iron bell strictly once after Centinela', () => {
  const preStore = seedStorage({ facts: [] });
  const preEntry = onEnterAmarraAfterExpedition(preStore);
  assert.equal(preEntry.ringBellNow, false);
  assert.equal(preEntry.state.bellRung, false);

  const postStore = seedStorage({ facts: ['act1.boss.defeated'] });
  const firstReturn = onEnterAmarraAfterExpedition(postStore);
  assert.equal(firstReturn.ringBellNow, true);
  assert.equal(firstReturn.state.bellRung, true);
  assert.equal(firstReturn.state.bellShouldRingNow, false);
  assert.equal(getNarrativeMemory(postStore).amarraBellRung, true);

  const secondReturn = onEnterAmarraAfterExpedition(postStore);
  assert.equal(secondReturn.ringBellNow, false);
  assert.equal(secondReturn.state.bellRung, true);
  assert.deepEqual(getNarrativeMemory(postStore).facts, ['act1.boss.defeated']);
});

test('Bed 7 appears once post-Centinela (7 -> 6 beds), triggers bed_7 fear cue, and writes ZERO story facts', () => {
  const preStore = seedStorage({ facts: [] });
  assert.equal(interactWithAmarraBed7(preStore).triggered, false);

  const store = seedStorage({ facts: ['act1.boss.defeated', 'act1.montes.relieved'] });
  const factsBefore = [...getNarrativeMemory(store).facts];
  assert.equal(evaluateAmarraLivingState(getNarrativeMemory(store)).bedCount, 7);

  const world = new World(new EventBus<GameEvents>(), 'BED7-TEST');
  const first = interactWithAmarraBed7(store, world);
  assert.equal(first.triggered, true);
  assert.equal(first.hadAllyTag, false);
  assert.equal(first.musicFadeToSilence, true);
  assert.equal(first.somaticFearBeat, 'bed_7');
  assert.equal(first.scene?.examineLine, BED7_CANON_LINES.examineLine);
  assert.equal(first.scene?.radioEchoLine, BED7_CANON_LINES.radioEchoLine);
  assert.equal(first.scene?.maraLine, BED7_CANON_LINES.maraDefaultLine);
  assert.equal(first.scene?.writesStoryFact, false);
  assert.equal(first.nextState.bedCount, 6);

  // Somatic fear beat fired cleanly on world
  const fear = getSomaticFearSignals(world);
  assert.equal(fear.state, 'fear');
  assert.equal(fear.activeKind, 'bed_7');

  // CRITICAL: ZERO story facts written
  assert.deepEqual(getNarrativeMemory(store).facts, factsBefore);
  assert.equal(getNarrativeMemory(store).amarraBed7Seen, true);

  // Next return: 6 beds, cannot trigger a second time
  assert.equal(evaluateAmarraLivingState(getNarrativeMemory(store)).bedCount, 6);
  const second = interactWithAmarraBed7(store, world);
  assert.equal(second.triggered, false);
  assert.equal(second.scene, null);
  assert.deepEqual(getNarrativeMemory(store).facts, factsBefore);
});

test('Bed 7 ally-sacrificed variant shows ally tag and Mara says «Esa la dejé yo.» with ZERO story facts', () => {
  const store = seedStorage({
    facts: ['act1.boss.defeated', 'act1.gate.sacrificed'],
    fallenAllies: ['teo'],
    act1GateSacrificedAllyId: 'teo',
  });
  const factsBefore = [...getNarrativeMemory(store).facts];

  const res = interactWithAmarraBed7(store);
  assert.equal(res.triggered, true);
  assert.equal(res.hadAllyTag, true);
  assert.equal(res.sacrificedAllyId, 'teo');
  assert.equal(res.scene?.variant, 'ally_sacrificed');
  assert.equal(res.scene?.examineLine, 'Está tibia.');
  assert.equal(res.scene?.radioEchoLine, 'Llegaste tarde.');
  assert.equal(res.scene?.maraLine, 'Esa la dejé yo.');
  assert.deepEqual(getNarrativeMemory(store).facts, factsBefore);
  assert.equal(res.nextState.bedCount, 6);
});

test('reactive Hub NPCs, Amarra residents, and vignettes respond accurately to Act 1 facts', () => {
  const profile = createEmptyRpgProfile();
  const relievedMem = {
    ...createDefaultNarrativeMemory(),
    facts: ['act1.boss.defeated', 'act1.montes.relieved', 'act1.brun.saved', 'act1.ilsa.letter.read', 'act1.reyes.fallen'],
  };

  assert.match(resolveHubNpcDialogue(HUB_NPC_MAP.npc_korvus, profile, relievedMem), /relevo/i);
  assert.match(resolveHubNpcDialogue(HUB_NPC_MAP.npc_kael, profile, relievedMem), /entregó la puerta/i);
  assert.match(resolveCoreHubNpcReactiveLine('npc_orin', relievedMem) ?? '', /amanecer/i);
  assert.match(resolveAmarraResidentLine('mara', relievedMem) ?? '', /relevo/i);
  assert.match(resolveAmarraResidentLine('brun', relievedMem) ?? '', /Firma aquí/i);
  assert.match(resolveAmarraResidentLine('ilsa', relievedMem) ?? '', /cartero/i);

  const vignettes = getActiveAmarraVignettes(relievedMem);
  assert.ok(vignettes.some((v) => v.id === 'amarra_bell'));
  assert.ok(vignettes.some((v) => v.id === 'brun_desk'));
  assert.ok(vignettes.some((v) => v.id === 'ilsa_postman_letter'));
  assert.ok(vignettes.some((v) => v.id === 'seren_two_suitcases'));
  assert.ok(vignettes.some((v) => v.id === 'reyes_notebook_red_ink'));
  assert.ok(vignettes.some((v) => v.id === 'kids_helmet_ilsa_cheats'));

  const lostIlsaAndPreserved = {
    ...createDefaultNarrativeMemory(),
    facts: ['act1.boss.defeated', 'act1.gate.preserved', 'act1.brun.lure', 'act1.truce.broken'],
    fallenAllies: ['ilsa'],
  };
  assert.equal(resolveAmarraResidentLine('brun', lostIlsaAndPreserved), null);
  assert.equal(resolveAmarraResidentLine('ilsa', lostIlsaAndPreserved), null);
  assert.match(resolveAmarraResidentLine('mila', lostIlsaAndPreserved) ?? '', /escudera|madre/i);
  assert.match(resolveAmarraResidentLine('candela', lostIlsaAndPreserved) ?? '', /saludes|pestillo/i);
  assert.match(resolveHubNpcDialogue(HUB_NPC_MAP.npc_seren, profile, lostIlsaAndPreserved), /Marea|cañones/i);
  assert.match(resolveHubNpcDialogue(HUB_NPC_MAP.npc_vex, profile, lostIlsaAndPreserved), /Veintitrés/i);

  const lostVignettes = getActiveAmarraVignettes(lostIlsaAndPreserved);
  assert.ok(lostVignettes.some((v) => v.id === 'brun_sealed_crate'));
  assert.ok(lostVignettes.some((v) => v.id === 'mila_burnt_bread'));
  assert.ok(lostVignettes.some((v) => v.id === 'candela_refuses_greeting'));
  assert.ok(lostVignettes.some((v) => v.id === 'kids_helmet_ball'));
  assert.equal(lostVignettes.some((v) => v.id === 'kids_helmet_ilsa_cheats'), false);
});
