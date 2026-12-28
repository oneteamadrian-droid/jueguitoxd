import assert from 'node:assert/strict';
import test from 'node:test';
import type { RunSavePreview } from '../../core/save/runSaveTypes';
import type { HudRpgSnapshot } from '../../core/types';
import { CAMPAIGN_ACTS } from '../../data/campaignActs';
import { TITLE_ACT_VIEWS } from '../../data/titleTable';
import { resolveTitleMenu } from './titleMenu';

const NOTHING = { savedRun: null, rpg: undefined, runsPlayed: 0, challenge: null };
const SAVED = { actId: 'act_3_veil', stageIndex: 2, roomNodeId: 'n', classId: null, level: 4, runSeconds: 90, roomHostile: false } as RunSavePreview;

test('the title always offers the same four options', () => {
  for (const input of [NOTHING, { ...NOTHING, savedRun: SAVED }, { ...NOTHING, runsPlayed: 3 }]) {
    assert.deepEqual(resolveTitleMenu(input).options.map((o) => o.label), ['Continuar', 'Nueva campaña', 'Cooperativo', 'Ajustes']);
  }
});

test('someone new starts a campaign, and someone with progress continues it', () => {
  const fresh = resolveTitleMenu(NOTHING);
  assert.equal(fresh.defaultOption, 'new_campaign');
  assert.equal(fresh.options[0].disabled, true);

  const saved = resolveTitleMenu({ ...NOTHING, savedRun: SAVED });
  assert.equal(saved.defaultOption, 'continue');
  assert.equal(saved.options[0].disabled, false);
  assert.equal(saved.actId, 'act_3_veil', 'the window shows the Act of the waiting expedition');
  assert.match(saved.options[0].detail, /^Acto 3 · /);

  const veteran = { level: 1, campaignState: { completedActIds: ['act_1_bastion'], expeditionLog: [], selectedActId: 'act_2_crucible' } } as unknown as HudRpgSnapshot;
  assert.equal(resolveTitleMenu({ ...NOTHING, rpg: veteran }).actId, 'act_2_crucible');
});

test('a challenge from a friend waits on the new campaign', () => {
  const menu = resolveTitleMenu({ ...NOTHING, runsPlayed: 5, challenge: { seed: 'AB12', targetScore: 900 } as never });
  assert.equal(menu.defaultOption, 'new_campaign');
  assert.match(menu.options[1].detail, /AB12.*900/);
});

test('every Act has its own view from the window', () => {
  for (const act of CAMPAIGN_ACTS) assert.ok(TITLE_ACT_VIEWS[act.id].line.length > 0);
  assert.equal(new Set(CAMPAIGN_ACTS.map((act) => TITLE_ACT_VIEWS[act.id].weather)).size, CAMPAIGN_ACTS.length);
});
