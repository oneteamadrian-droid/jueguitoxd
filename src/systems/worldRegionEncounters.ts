/**
 * WorldRegion EncounterZone Trigger, Rolling-Wave Director & Clear Resolution Helper:
 * - Spawns World Bosses, World Mini-Bosses, Director compositions, Aqueduct pairs, and Rival Hunter Elites.
 * - Lifts the legacy 10-enemy hard cap using `MAX_SIMULTANEOUS_REGION_ENEMIES` + rolling waves
 *   (`horda_media` 12–20, `marea` 30+ scripted once at the Bastión surge).
 * - In Act 1 Bastión: front ownership drives who spawns behind doors (`frontStateSystem.ts`) and hooks
 *   solo Act 1 casts (`truceSystem`, `stalkRoom`, `duelRoom`, `act1RoomsSystem`, `squadAllySystem`).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { crowdFor } from '../core/config';
import type { EnemyArchetype, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { injectActOddity } from './enemyAI/oddArchetypesAI';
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
import { ACT_SQUADS_BY_REGION } from '../data/actSquads';
import { RELIC_CATALOG } from '../data/relics';
import { resolveRelicFantasyTags } from '../data/runFantasies';
import { WEAPON_META_MAP } from '../data/weapons';
import { createEnemy } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import { onAct1CombatRoomSpawned } from './act1RoomsSystem';
import { shouldSuppressNoiseSpawns } from './act1MontesSystem';
import { dismissCentinelaAdds, isCentinelaZone, triggerCentinelaZone } from './bastionCentinelaZone';
import { alignAct1RoomsSlotForBastionSector } from './bastionStoryBridge';
import { maybeSpawnRiftHeraldInZone, purifyCorruptedSector } from './corruptedSectors';
import { getCrucibleShardMultiplier } from './crucibleRuntime';
import { getRiskPactExtraElites } from './decisionNodeEffects';
import { spawnDuelists } from './duelRoom';
import { maybeDropNamePlate } from './echoNamesSystem';
import { ENCOUNTER_COMPOSITION_MAP, spawnDirectedEncounter, type EncounterCompositionId } from './encounterDirector';
import {
  buildEncounterWavePlan,
  MAX_SIMULTANEOUS_REGION_ENEMIES,
  type BastionEncounterKind,
} from './encounterPacingDirector';
import { spawnArenaBoss } from './enemyAI/arenaBossAI';
import { isActFinaleZone, spawnActFinaleBoss } from './regionActBoss';
import { closeZoneClimax, getZoneClimax, midBossName, startZoneClimax } from './roomClimax';
import { assignRuleEliteAffix } from './enemyAI/ruleEliteAffixes';
import { returnEchoToRoom } from './fallenEchoSystem';
import { maybeInjectRivalHunterElite } from './factionWorldState';
import {
  BASTION_REGION_ID,
  getActiveBastionSectorOwner,
  getBastionSectorFrontDef,
  getSectorSpawnProfileForOwner,
} from './frontStateSystem';
import { assignRoomMareaRanks } from './mareaMorale';
import { collectRoomFightSpawns, findPendingRoomFight, isWholeRoomZone, settleRoomFight } from './regionRoomFight';
import { grantRelic } from './RelicSystem';
import { stackExtraEliteAffixes } from './riftPressureRuntime';
import { markSquadBreachOnStageRoomCleared } from './squadAllySystem';
import { spawnStalkers } from './stalkRoom';
import { spawnTruceSquad } from './truceSystem';
import { getEffectiveCollisionCell } from './worldRegionCollision';

const ROLLING_WAVE_COOLDOWN_SEC = 1.6;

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

function spawnAdditionalUnits(
  world: World,
  sector: WorldSectorIR,
  compId: EncounterCompositionId,
  count: number,
  isElite: boolean,
): void {
  if (count <= 0) return;
  const comp = ENCOUNTER_COMPOSITION_MAP[compId];
  const pool: readonly Exclude<EnemyArchetype, 'boss'>[] = comp
    ? [...comp.coreArchetypes, ...comp.fillerArchetypes]
    : ['aegis_lancer', 'phase_stalker', 'feinter', 'sniper', 'cinder_mortar'];
  const spawns = world.room.enemySpawns;
  const stage = Math.max(2, sector.biomeIndex + 2);
  for (let i = 0; i < count; i++) {
    const pt =
      spawns.length > 0
        ? spawns[(world.enemies.length + i) % spawns.length]
        : { x: sector.widthPx * 0.5, y: sector.heightPx * 0.45 };
    const arch = world.rngs.ai.pick(pool);
    const e = createEnemy(world.allocId(), arch, pt, stage, world.rngs.ai, {
      isElite: isElite && i === 0,
      noHpBloat: true,
      playerCount: world.playerCount,
    });
    if (isElite && i === 0) stackExtraEliteAffixes(world, e);
    world.enemies.push(e);
  }
}

export function hasPendingRegionEncounterWaves(state: WorldRegionRuntimeState): boolean {
  return Boolean(state.activeEncounterWaves && state.activeEncounterWaves.remainingWaveSizes.length > 0);
}

/** Spawns queued rolling waves (`horda_media` / `marea`) while respecting `MAX_SIMULTANEOUS_REGION_ENEMIES`. */
export function tickWorldRegionEncounterWaves(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  dt: number,
): number {
  const waves = state.activeEncounterWaves;
  if (!waves || waves.remainingWaveSizes.length === 0) return 0;
  waves.spawnCooldownSec = Math.max(0, waves.spawnCooldownSec - Math.max(0, dt));
  const living = world.livingEnemyCount();
  if (living > waves.reinforcementThreshold && living > 0) return 0;
  if (waves.spawnCooldownSec > 0 && living > 0) return 0;

  const headroom = Math.max(0, MAX_SIMULTANEOUS_REGION_ENEMIES - living);
  if (headroom <= 0) return 0;
  const nextWanted = waves.remainingWaveSizes[0];
  const spawnNow = Math.min(nextWanted, headroom);
  if (spawnNow < nextWanted) {
    waves.remainingWaveSizes[0] = nextWanted - spawnNow;
  } else {
    waves.remainingWaveSizes.shift();
  }
  waves.spawnCooldownSec = ROLLING_WAVE_COOLDOWN_SEC;

  const zone = sector.encounterZones.find((z) => z.zoneId === state.activeEncounterZoneId);
  if (zone && isWholeRoomZone(world, state.regionId, sector, zone)) world.room.enemySpawns = collectRoomFightSpawns(world, sector, state);
  spawnAdditionalUnits(world, sector, waves.compositionId, spawnNow, waves.isElite);
  assignRoomMareaRanks(world, { isEliteEncounter: waves.isElite });
  if (waves.remainingWaveSizes.length === 0) {
    state.activeEncounterWaves = null;
  }
  return spawnNow;
}

export function triggerRegionEncounterZone(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  zone: EncounterZoneEntityIR,
): void {
  state.triggeredZoneIds.push(zone.zoneId);
  state.activeEncounterZoneId = zone.zoneId;
  state.activeEncounterWaves = null;
  const wholeRoom = isWholeRoomZone(world, state.regionId, sector, zone);
  world.room.enemySpawns = wholeRoom ? collectRoomFightSpawns(world, sector, state) : collectWalkableZoneSpawns(sector, state, zone);
  spawnZoneSquad(world, sector, state, zone);
  if (!wholeRoom || state.activeEncounterZoneId !== zone.zoneId) return;
  settleRoomFight(world, sector, state);
  returnEchoToRoom(world, sector, state, zone);
}

function spawnZoneSquad(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  zone: EncounterZoneEntityIR,
): void {
  world.room.isEliteRoom = zone.isElite;
  world.room.exitGate.unlocked = false;

  if (triggerCentinelaZone(world, sector, state, zone)) return;
  if (isActFinaleZone(world, zone.zoneId)) {
    spawnActFinaleBoss(world, sector, state, zone);
    return;
  }

  const bossId =
    zone.bossId ?? (sector.id === 'sector_c' && zone.isElite ? pickArenaBossForContext('sector_c', world.seed).id : undefined);
  if (bossId) {
    world.room.isBossRoom = true;
    const bossPos = { x: zone.x + zone.width * 0.5, y: zone.y + zone.height * 0.45 };
    spawnArenaBoss(world, bossId, bossPos, Math.max(10, sector.biomeIndex + 3));
    return;
  }

  if (shouldSuppressNoiseSpawns(world)) {
    state.activeEncounterZoneId = null;
    world.room.exitGate.unlocked = true;
    return;
  }

  const isBastion = state.regionId === BASTION_REGION_ID;
  if (isBastion) {
    alignAct1RoomsSlotForBastionSector(world, sector.id);
    if (spawnTruceSquad(world) || startZoneClimax(world, sector, state, zone) || spawnStalkers(world) || spawnDuelists(world)) {
      onAct1CombatRoomSpawned(world);
      return;
    }
  } else if (startZoneClimax(world, sector, state, zone)) return;

  const owner = isBastion ? getActiveBastionSectorOwner(world) : null;
  const ownerProfile = owner ? getSectorSpawnProfileForOwner(owner) : null;
  const squadPool = ownerProfile && ownerProfile.squadPool.length > 0 ? ownerProfile.squadPool : zone.squadPool;
  const actSquads = owner === 'grieta' ? [] : (ACT_SQUADS_BY_REGION[state.regionId] ?? []);
  const compId = world.rngs.ai.pick([...squadPool, ...actSquads]);

  // Lift the legacy 10-enemy hard cap: use Bastión pacing kind or zone budget with rolling wave cap.
  const bastionKind: BastionEncounterKind | null = isBastion
    ? (state.activeSectorEncounterKind ?? (getBastionSectorFrontDef(sector.id)?.isSurgeSector ? 'marea' : 'escuadra'))
    : null;
  const baseBudgetUnits = Math.max(
    4,
    Math.round((zone.budget / 2.2) * (ownerProfile?.unitCountMultiplier ?? 1)),
  );
  const aloneTotal =
    bastionKind === 'marea'
      ? Math.max(30, baseBudgetUnits)
      : bastionKind === 'horda_media'
        ? Math.max(12, Math.min(20, Math.max(14, baseBudgetUnits)))
        : bastionKind === 'acecho'
          ? Math.min(2, Math.max(1, baseBudgetUnits))
          : bastionKind === 'duelo'
            ? Math.min(3, Math.max(1, baseBudgetUnits))
            : bastionKind === 'escuadra'
              ? Math.max(5, Math.min(9, baseBudgetUnits))
              : baseBudgetUnits;
  const desiredTotal = crowdFor(aloneTotal, world.playerCount);

  const wavePlan = buildEncounterWavePlan(bastionKind ?? 'escuadra', desiredTotal, MAX_SIMULTANEOUS_REGION_ENEMIES);
  const firstWaveSize = wavePlan.waveSizes[0] ?? Math.min(desiredTotal, MAX_SIMULTANEOUS_REGION_ENEMIES);

  spawnDirectedEncounter(world, Math.max(2, sector.biomeIndex + 2), {
    compositionId: compId,
    extraElites: (zone.isElite ? 1 : 0) + (ownerProfile?.extraElites ?? 0) + getRiskPactExtraElites(world),
  });
  if (world.enemies.length > firstWaveSize) {
    world.enemies.length = firstWaveSize;
  } else if (world.enemies.length < firstWaveSize) {
    spawnAdditionalUnits(world, sector, compId, firstWaveSize - world.enemies.length, zone.isElite);
  }
  if (bastionKind === null || bastionKind === 'escuadra' || bastionKind === 'horda_media') injectActOddity(world, state.regionId);
  if (wavePlan.waveSizes.length > 1) {
    state.activeEncounterWaves = {
      kind: wavePlan.kind,
      remainingWaveSizes: wavePlan.waveSizes.slice(1),
      compositionId: compId,
      ...(owner ? { owner } : {}),
      isElite: zone.isElite,
      reinforcementThreshold: wavePlan.reinforcementThreshold,
      spawnCooldownSec: ROLLING_WAVE_COOLDOWN_SEC,
    };
  }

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

  if (!isBastion && sector.id !== 'sector_a' && sector.id !== 'outpost_gate' && sector.id !== 'sanctum_threshold') {
    maybeInjectRivalHunterElite(world, sector.biomeIndex >= 1 ? 'sector_c' : 'sector_b');
  }
  maybeSpawnRiftHeraldInZone(world, sector, zone);
  assignRoomMareaRanks(world, { isEliteEncounter: zone.isElite });
  if (isBastion) onAct1CombatRoomSpawned(world);
}

export function resolveRegionEncounterCleared(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  alive: readonly PlayerEntity[],
): string {
  const clearedId = state.activeEncounterZoneId!;
  const clearedZone = sector.encounterZones.find((z) => z.zoneId === clearedId);
  const isCentinela = isCentinelaZone(state.regionId, clearedId);
  const isActFinale = isActFinaleZone(world, clearedId);
  const isBossZone = isCentinela || isActFinale || Boolean(clearedZone?.bossId);
  const climax = getZoneClimax(world, state, clearedId);
  const midBoss = closeZoneClimax(world, state, clearedId);
  if (isCentinela) dismissCentinelaAdds(world);
  state.activeEncounterZoneId = null;
  state.activeEncounterWaves = null;
  world.room.exitGate.unlocked = true;
  if (!state.clearedZoneIds.includes(clearedId)) state.clearedZoneIds.push(clearedId);
  if (state.regionId === BASTION_REGION_ID) {
    markSquadBreachOnStageRoomCleared(world);
  }
  // The map names whoever used to stand here: this time the room may have ended another way.
  const fallenName = midBoss ? midBossName(midBoss) : isActFinale || (climax && climax.kind !== 'squad') ? undefined : clearedZone?.miniBossName;
  world.addScore(isBossZone ? 1600 : fallenName ? 900 : 450);
  const lead = alive[0] ?? world.player;
  const baseDrop = isBossZone ? 85 : 28;
  const scaledDrop = Math.round(baseDrop * getCrucibleShardMultiplier(world));
  world.pickups.push(createPickup(world.allocId(), 'shard', lead.x + 24, lead.y, 0, -40, scaledDrop));
  if (!isBossZone) maybeDropNamePlate(world, `${sector.id}:${clearedId}`, lead.x - 24, lead.y);
  const cSector = world.runtime.crucible?.corruptedSectors.find((s) => s.sectorId === sector.id && !s.purified);
  if (cSector && (cSector.heraldZoneId === clearedId || cSector.heraldSpawned)) {
    purifyCorruptedSector(world, sector.id);
  }

  if (fallenName) {
    const wTags = WEAPON_META_MAP[lead.activeWeapon]?.fantasyTags ?? [];
    const targeted = RELIC_CATALOG.filter(
      (r) => (r.rarity === 'rare' || r.rarity === 'epic') && resolveRelicFantasyTags(r.id, r.tags).some((t) => wTags.includes(t)),
    );
    const pool = targeted.length > 0 ? targeted : RELIC_CATALOG.filter((r) => r.rarity === 'rare' || r.rarity === 'epic');
    if (pool.length > 0) grantRelic(world, lead, world.rngs.loot.pick(pool).id);
    world.spawnFloatingText(lead.x, lead.y - 52, midBoss ? `${fallenName} · RELIQUIA` : `★ ${fallenName.toUpperCase()} CAÍDO · RELIQUIA`, '#fde047', 'callout', 1.24);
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
  } else if (climax?.kind !== 'quiet') {
    const more = findPendingRoomFight(world, sector, state) !== null;
    world.spawnFloatingText(lead.x, lead.y - 44, more ? 'VIENEN MÁS' : '✓ SECTOR DESPEJADO', more ? '#f97316' : '#34d399', 'callout', 1.18);
  }

  world.bus.emit('roomCleared', {
    roomNumber: world.room.roomNumber,
    floorNumber: world.room.floorNumber,
    isBossRoom: isBossZone,
  });
  return clearedId;
}
