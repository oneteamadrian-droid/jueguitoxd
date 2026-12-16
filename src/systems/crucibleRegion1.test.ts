import assert from 'node:assert/strict';
import test from 'node:test';
import { World } from '../core/World';
import type { GameEvents } from '../core/types';
import { EventBus } from '../engine/EventBus';
import { launchExpeditionFromCityHub } from '../core/hub/cityHubSimulation';
import { createDefaultWorldSaveV2, getCachedWorldSaveV2, getLivingCodexCount, loadWorldSaveV2, recordRegionConquered, resetWorldSaveV2CacheForTest, saveWorldSaveV2, validateWorldSaveV2 } from '../core/save/worldSaveStore';
import { CRUCIBLE_REGION_1_ID, WORLD_WAYPOINTS } from '../core/save/worldSaveTypes';
import { getCrucibleRegion1 } from '../core/worldRegion/ldtkLoader';
import { REGION_CELL } from '../core/worldRegion/worldRegionTypes';
import { damageRegionSecretWallAtCell, getEffectiveCollisionCell, getSectorSecretId, resolveWorldRegionActorCollision } from './worldRegionCollision';
import { getSystemicDraftWeightMultiplier } from './systemicInterconnect';
import { enterWorldRegion } from './worldRegionRuntime';

const memStore = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
const mkWorld = (seed: string) => { const w = new World(new EventBus<GameEvents>(), seed); w.resetRun(seed, false, 1); return w; };

test('Region 1 LDtk 9-sector topology, IntGrid 5 secret walls, incursion portals & WorldSaveV2 migration', () => {
  const r1 = getCrucibleRegion1();
  assert.equal(r1.sectors.length, 9);
  for (const s of r1.sectors) {
    for (const g of s.gates) {
      const target = r1.sectorById[g.targetSectorId];
      assert.ok(target && target.spawns.some((sp) => sp.spawnId === g.targetSpawnId) && target.gates.some((rg) => rg.targetSectorId === s.id));
    }
  }
  const shortcuts = new Set(r1.sectors.flatMap((s) => s.switches.map((sw) => sw.unlocksGateKey)));
  const secretSectors = r1.sectors.filter((s) => s.collisionGrid.includes(REGION_CELL.SECRET_WALL));
  const portals = r1.sectors.flatMap((s) => s.interactables.filter((n) => n.nodeKind === 'expedition_portal'));
  assert.deepEqual([shortcuts.size, WORLD_WAYPOINTS.length, secretSectors.length, portals.map((p) => p.incursionProfile).sort()], [3, 3, 3, ['abyssal_furnace', 'tide_pit']]);
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100));
  const w = mkWorld('CR1-SECRET');
  enterWorldRegion(w, CRUCIBLE_REGION_1_ID, 'ruined_courtyard', 'from_s1');
  const s2 = r1.sectorById.ruined_courtyard, swIdx = s2.collisionGrid.indexOf(REGION_CELL.SECRET_WALL), sc = swIdx % s2.cols, sr = Math.floor(swIdx / s2.cols);
  const codexBefore = getLivingCodexCount(getCachedWorldSaveV2());
  assert.equal(resolveWorldRegionActorCollision(w, { x: sc * 64 + 32, y: sr * 64 + 32, radius: 14 }, true), true);
  assert.deepEqual([damageRegionSecretWallAtCell(w, sc, sr, 'heavy'), damageRegionSecretWallAtCell(w, sc, sr, 'heavy'), damageRegionSecretWallAtCell(w, sc, sr, 'heavy')], ['cracked', 'cracked', 'opened']);
  assert.equal(getEffectiveCollisionCell(s2, w.runtime.worldRegion, sc, sr), REGION_CELL.EMPTY);
  assert.ok(getCachedWorldSaveV2().discoveredSecrets.includes(getSectorSecretId(CRUCIBLE_REGION_1_ID, 'ruined_courtyard')) && getLivingCodexCount(getCachedWorldSaveV2()) > codexBefore);
  enterWorldRegion(w, CRUCIBLE_REGION_1_ID, 'obsidian_bridge', 'from_s5');
  const s7 = r1.sectorById.obsidian_bridge, idx7 = s7.collisionGrid.indexOf(REGION_CELL.SECRET_WALL);
  assert.equal(damageRegionSecretWallAtCell(w, idx7 % s7.cols, Math.floor(idx7 / s7.cols), 'explosive'), 'opened');
  assert.ok(w.runtime.systemic.smuggledRelics.length >= 1);
  const store = memStore();
  const migrated = validateWorldSaveV2({ ...createDefaultWorldSaveV2(200), discoveredSectors: ['sector_a', 'sector_b', 'sector_c'], unlockedShortcuts: ['west_gate'], recoveryEcho: { regionId: 'outskirts_region', sectorId: 'sector_b', x: 300, y: 300, shards: 40 } })!;
  assert.deepEqual([migrated.discoveredSectors, migrated.recoveryEcho?.regionId, migrated.recoveryEcho?.sectorId], [['outpost_gate', 'ruined_courtyard', 'foundry_watch'], CRUCIBLE_REGION_1_ID, 'ruined_courtyard']);
  saveWorldSaveV2(migrated, store); recordRegionConquered(CRUCIBLE_REGION_1_ID, store, 300);
  assert.ok(loadWorldSaveV2(store).conqueredRegions.includes(CRUCIBLE_REGION_1_ID));
  const incW = mkWorld('CR1-INC');
  launchExpeditionFromCityHub(incW, 'act_1_bastion', 'CR1-INC', 'tide_pit');
  assert.equal(getSystemicDraftWeightMultiplier(incW, ['status_conduit']), 1.3);
  launchExpeditionFromCityHub(incW, 'act_1_bastion', 'CR1-INC', 'abyssal_furnace');
  assert.equal(getSystemicDraftWeightMultiplier(incW, ['overheat_vent']), 1.3);
});
