/**
 * WorldRegion EncounterZone Trigger & Clear Resolution Helper:
 * - Spawns World Boss (`crucible_architect`), World Mini-Boss (*Capataz de Escoria* dual-affix),
 *   Director compositions, Aqueduct `rift_siphon`+`cinder_mortar` pairs, and Rival Hunter Elites.
 * - Handles zone-clear rewards: targeted Relics, `bastion_lift` shortcut unlock, and `conqueredRegions[]`.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import {
  getCachedWorldSaveV2,
  recordRegionConquered,
  syncWorldSaveFromLiveWorld,
  updateCachedWorldSaveV2,
} from '../core/save/worldSaveStore';
import {
  REGION_CELL,
  type EncounterZoneEntityIR,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import { pickArenaBossForContext } from '../data/arenaBosses';
import { RELIC_CATALOG } from '../data/relics';
import { resolveRelicFantasyTags } from '../data/runFantasies';
import { WEAPON_META_MAP } from '../data/weapons';
import { createEnemy } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import { getRiskPactExtraElites } from './decisionNodeEffects';
import { spawnDirectedEncounter } from './encounterDirector';
import { spawnArenaBoss } from './enemyAI/arenaBossAI';
import { assignRuleEliteAffix } from './enemyAI/ruleEliteAffixes';
import { maybeInjectRivalHunterElite } from './factionWorldState';
import { grantRelic } from './RelicSystem';
import { maybeSpawnRiftHeraldInZone, purifyCorruptedSector } from './corruptedSectors';
import { getCrucibleShardMultiplier } from './crucibleRuntime';
import { maybeDropNamePlate } from './echoNamesSystem';
import { stackExtraEliteAffixes } from './riftPressureRuntime';
import { getEffectiveCollisionCell } from './worldRegionCollision';

function collectWalkableZoneSpawns(sector: WorldSectorIR, state: WorldRegionRuntimeState, zone: EncounterZoneEntityIR): Vec2[] {
  const ts = sector.tileSize;
  const minCol = Math.max(1, Math.floor(zone.x / ts));
  const maxCol = Math.min(sector.cols - 2, Math.floor((zone.x + zone.width - 1) / ts));
  const minRow = Math.max(1, Math.floor(zone.y / ts));
  const maxRow = Math.min(sector.rows - 2, Math.floor((zone.y + zone.height - 1) / ts));
  const pts: Vec2[] = [];
  for (let row = minRow; row <= maxRow; row += 2) {
    for (let col = minCol; col <= maxCol; col += 2) {
      const cell = getEffectiveCollisionCell(sector, state, col, row);
      if (cell === REGION_CELL.EMPTY || cell === REGION_CELL.BRIDGE) {
        pts.push({ x: (col + 0.5) * ts, y: (row + 0.5) * ts });
      }
    }
  }
  return pts;
}

export function triggerRegionEncounterZone(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  zone: EncounterZoneEntityIR,
): void {
  state.triggeredZoneIds.push(zone.zoneId);
  state.activeEncounterZoneId = zone.zoneId;
  world.room.enemySpawns = collectWalkableZoneSpawns(sector, state, zone);
  world.room.isEliteRoom = zone.isElite;

  const bossId =
    zone.bossId ?? (sector.id === 'sector_c' && zone.isElite ? pickArenaBossForContext('sector_c', world.seed).id : undefined);
  if (bossId) {
    world.room.isBossRoom = true;
    const bossPos = { x: zone.x + zone.width * 0.5, y: zone.y + zone.height * 0.45 };
    spawnArenaBoss(world, bossId, bossPos, Math.max(10, sector.biomeIndex + 3));
    return;
  }

  const compId = world.rngs.ai.pick(zone.squadPool);
  const maxUnits = Math.max(4, Math.min(10, Math.round(zone.budget / 2.2) + (world.playerCount - 1) * 2));
  const plan = spawnDirectedEncounter(world, Math.max(2, sector.biomeIndex + 2), {
    compositionId: compId,
    extraElites: (zone.isElite ? 1 : 0) + getRiskPactExtraElites(world),
  });
  if (world.enemies.length > maxUnits) world.enemies.length = maxUnits;

  if (sector.id === 'sunken_aqueduct') {
    const pos = world.room.enemySpawns[0] ?? { x: zone.x + zone.width * 0.5, y: zone.y + zone.height * 0.5 };
    if (!world.enemies.some((e) => e.archetype === 'rift_siphon')) {
      world.enemies.push(createEnemy(world.allocId(), 'rift_siphon', pos, 2, world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount }));
    }
    if (!world.enemies.some((e) => e.archetype === 'cinder_mortar')) {
      world.enemies.push(createEnemy(world.allocId(), 'cinder_mortar', { x: pos.x + 80, y: pos.y }, 2, world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount }));
    }
  }

  if (zone.miniBossName) {
    const mbPos = { x: zone.x + zone.width * 0.5, y: zone.y + zone.height * 0.45 };
    const affixes = zone.dualAffixes && zone.dualAffixes.length > 0 ? zone.dualAffixes : (['thermal_seal'] as const);
    const mbArch = sector.id === 'static_promenade' ? 'chrono_bulwark' : 'aegis_lancer';
    const mb = createEnemy(world.allocId(), mbArch, mbPos, Math.max(4, sector.biomeIndex + 3), world.rngs.ai, {
      isElite: true,
      ruleAffixes: affixes,
      noHpBloat: sector.id === 'static_promenade',
      playerCount: world.playerCount,
    });
    for (const affixId of affixes) assignRuleEliteAffix(mb, affixId);
    stackExtraEliteAffixes(world, mb);
    mb.maxHp = Math.round(mb.maxHp * (sector.id === 'static_promenade' ? 1.35 : 1.45));
    mb.hp = mb.maxHp;
    mb.bossName = zone.miniBossName;
    world.enemies.push(mb);
    world.spawnFloatingText(mb.x, mb.y - 44, `★ MINI-JEFE: ${zone.miniBossName.toUpperCase()}`, '#f97316', 'warning', 1.28);
  }

  if (sector.id !== 'sector_a' && sector.id !== 'outpost_gate' && sector.id !== 'sanctum_threshold') {
    maybeInjectRivalHunterElite(world, sector.biomeIndex >= 1 ? 'sector_c' : 'sector_b');
  }
  maybeSpawnRiftHeraldInZone(world, sector, zone);

  world.spawnFloatingText(
    zone.x + zone.width * 0.5,
    zone.y + zone.height * 0.5 - 28,
    zone.isElite ? `★ ÉLITE: ${plan.composition.name.toUpperCase()}` : `⚔ ${plan.composition.name.toUpperCase()}`,
    zone.isElite ? '#c084fc' : '#fbbf24',
    zone.isElite ? 'warning' : 'callout',
    1.18,
  );
}

export function resolveRegionEncounterCleared(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  alive: readonly PlayerEntity[],
): string {
  const clearedId = state.activeEncounterZoneId!;
  const clearedZone = sector.encounterZones.find((z) => z.zoneId === clearedId);
  state.activeEncounterZoneId = null;
  if (!state.clearedZoneIds.includes(clearedId)) state.clearedZoneIds.push(clearedId);
  world.addScore(clearedZone?.bossId ? 1600 : clearedZone?.miniBossName ? 900 : 450);
  const lead = alive[0] ?? world.player;
  const baseDrop = clearedZone?.bossId ? 85 : 28;
  const scaledDrop = Math.round(baseDrop * getCrucibleShardMultiplier(world));
  world.pickups.push(createPickup(world.allocId(), 'shard', lead.x + 24, lead.y, 0, -40, scaledDrop));
  if (!clearedZone?.bossId) maybeDropNamePlate(world, `${sector.id}:${clearedId}`, lead.x - 24, lead.y);
  const cSector = world.runtime.crucible?.corruptedSectors.find((s) => s.sectorId === sector.id && !s.purified);
  if (cSector && (cSector.heraldZoneId === clearedId || cSector.heraldSpawned)) {
    purifyCorruptedSector(world, sector.id);
  }

  if (clearedZone?.miniBossName) {
    const wTags = WEAPON_META_MAP[lead.activeWeapon]?.fantasyTags ?? [];
    const targeted = RELIC_CATALOG.filter(
      (r) => (r.rarity === 'rare' || r.rarity === 'epic') && resolveRelicFantasyTags(r.id, r.tags).some((t) => wTags.includes(t)),
    );
    const pool = targeted.length > 0 ? targeted : RELIC_CATALOG.filter((r) => r.rarity === 'rare' || r.rarity === 'epic');
    if (pool.length > 0) grantRelic(world, lead, world.rngs.loot.pick(pool).id);
    world.spawnFloatingText(lead.x, lead.y - 52, `★ ${clearedZone.miniBossName.toUpperCase()} CAÍDO · RELIQUIA`, '#fde047', 'callout', 1.24);
  } else if (clearedZone?.bossId === 'crucible_architect') {
    if (!state.unlockedShortcuts.includes('bastion_lift')) state.unlockedShortcuts.push('bastion_lift');
    recordRegionConquered(state.regionId);
    updateCachedWorldSaveV2(syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2()));
    world.spawnFloatingText(lead.x, lead.y - 54, '♛ REGIÓN CONQUISTADA · ASCENSOR S1 ABIERTO', '#fde047', 'callout', 1.3);
  } else if (clearedZone?.bossId === 'aether_sovereign') {
    if (!state.unlockedShortcuts.includes('spire_elevator')) state.unlockedShortcuts.push('spire_elevator');
    recordRegionConquered(state.regionId);
    updateCachedWorldSaveV2(syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2()));
    world.spawnFloatingText(lead.x, lead.y - 54, '♛ SAGRARIO VOLTAICO CONQUISTADO · ASCENSOR V1 ABIERTO', '#38bdf8', 'callout', 1.3);
  } else {
    world.spawnFloatingText(lead.x, lead.y - 44, '✓ SECTOR DESPEJADO', '#34d399', 'callout', 1.18);
  }

  world.bus.emit('roomCleared', {
    roomNumber: world.room.roomNumber,
    floorNumber: world.room.floorNumber,
    isBossRoom: Boolean(clearedZone?.bossId),
  });
  return clearedId;
}
