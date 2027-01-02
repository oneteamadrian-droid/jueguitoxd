import assert from 'node:assert/strict';
import test from 'node:test';
import '../World';
import type { World } from '../World';
import { ACT2_CRUCIBLE_WORLD_REGION_ID } from '../worldRegion/act2CrucibleLoader';
import { refugeActsDone } from './controllerAtmosphereBridge';

const at = (regionId: string, activeSectorId: string): number =>
  refugeActsDone({ runtime: { worldRegion: { regionId, activeSectorId } } } as unknown as World);

test('the song of Amarra sounds in the refuges of each act and nowhere else', () => {
  assert.equal(at(ACT2_CRUCIBLE_WORLD_REGION_ID, 'outpost_gate'), 1);
  assert.equal(at(ACT2_CRUCIBLE_WORLD_REGION_ID, 'somewhere_else'), -1);
  assert.equal(at('another_region', 'outpost_gate'), -1);
});
