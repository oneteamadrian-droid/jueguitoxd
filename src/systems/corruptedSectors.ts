/**
 * Rift Pressure (0–5) & Post-Conquest Corrupted Sectors Runtime:
 * - Pressure +1 per completed/extracted expedition after Region 1 conquest (+1 more if >= 3 Mutators);
 *   -1 per purified Corrupted Sector.
 * - Corrupted Sector count: 0–1 -> 2, 2–3 -> 3, 4–5 -> 4, chosen deterministically from S2–S8.
 * - Inside a Corrupted Sector: 1 rotating local Mutator, 1 promoted Rift Herald (dual-affix Elite;
 *   3rd affix + 3 Rift Crystals at Pressure 5), and 2 destructible Rift Crystals (2 hits or 1 T2 blast
 *   -> 180px shockwave interrupting T3 channels & applying Fracture).
 * - Purifying: ×2 secured shards, 1 guaranteed Smuggled Relic, +15 rep to dominant faction,
 *   unlocks paired Crucible Relic on first clear, stays purified for session.
 * Pure headless TypeScript (SeededRng only, zero DOM, zero Math.random).
 */
import type {
  CorruptedSectorEntry,
  RiftCrystalEntity,
} from '../core/crucibleEndgameTypes';
import {
  getCachedWorldSaveV2,
  syncWorldSaveFromLiveWorld,
  updateCachedWorldSaveV2,
} from '../core/save/worldSaveStore';
import { CRUCIBLE_REGION_1_ID, VOLTAIC_SANCTUM_2_ID, type WorldSaveV2 } from '../core/save/worldSaveTypes';
import { isRegionUnlocked } from '../core/worldRegion/regionRegistry';
import { SeededRng } from '../engine/SeededRng';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import type { EnemyEntity, RuleEliteAffixId } from '../core/types';
import type { World } from '../core/World';
import type { EncounterZoneEntityIR, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import {
  CORRUPTIBLE_REGION1_SECTORS,
  CORRUPTIBLE_REGION2_SECTORS,
  CRUCIBLE_MUTATOR_IDS,
  CRUCIBLE_MUTATOR_MAP,
  RIFT_PRESSURE_MAX,
  RIFT_PRESSURE_MIN,
  type CrucibleRelicId,
} from '../data/crucibleMutators';
import { RULE_ELITE_AFFIX_CATALOG } from '../data/eliteAffixes';
import { RPG_FACTION_META, type RpgFactionId } from '../data/rpgCore';
import { createEnemy } from '../entities/Enemy';
import { assignRuleEliteAffix, updateRuleEliteAffixTick } from './enemyAI/ruleEliteAffixes';
import { adjustCoreFactionReputation, computeFactionWorldSummary } from './factionWorldState';
import {
  ensureCrucibleState,
  isCrucibleEndgameUnlocked,
  unlockCrucibleRelicForMutator,
} from './crucibleRuntime';
import { grantSmuggledRelic, onT3ChannelInterruptedSystemic } from './systemicInterconnect';
import { triggerCorruptionClarityRelief } from './atmosphereAndCamera';
import { findWalkableSectorPosition } from './worldRegionCollision';

export const RIFT_CRYSTAL_SHOCKWAVE_RADIUS_PX = 180 as const;
export const RIFT_CRYSTAL_HP = 2 as const;
export const RIFT_CRYSTAL_RADIUS_PX = 20 as const;
export const RIFT_CRYSTAL_FRACTURE_SEC = 3.5 as const;
export const PURIFY_FACTION_REP_REWARD = 15 as const;

export function getActiveCorruptedSectorEntry(world: World, sectorId?: string): CorruptedSectorEntry | null {
  const c = world.runtime.crucible;
  const targetId = sectorId ?? world.runtime.worldRegion?.activeSectorId;
  if (!c || !targetId) return null;
  return c.corruptedSectors.find((s) => s.sectorId === targetId) ?? null;
}

/**
 * Multi-Region Corrupted Sector Sync:
 * Once Region II (`voltaic_sanctum_2`) is unlocked (and outside fixed Daily runs),
 * deterministically marks `2` sectors in Region I + `1` sector in Region II.
 */
export function syncMultiRegionCorruptedSectors(
  world: World,
  save: WorldSaveV2 = getCachedWorldSaveV2(),
): CorruptedSectorEntry[] {
  const c = ensureCrucibleState(world);
  if (c.isDaily || !isRegionUnlocked(VOLTAIC_SANCTUM_2_ID, save)) return c.corruptedSectors;
  const r1Set = new Set<string>(CORRUPTIBLE_REGION1_SECTORS);
  const r2Set = new Set<string>(CORRUPTIBLE_REGION2_SECTORS);
  const existingR1 = c.corruptedSectors.filter((s) => r1Set.has(s.sectorId)).slice(0, 2);
  const existingR2 = c.corruptedSectors.filter((s) => r2Set.has(s.sectorId)).slice(0, 1);
  if (existingR1.length === 2 && existingR2.length === 1 && c.corruptedSectors.length === 3) {
    return c.corruptedSectors;
  }
  const rng = new SeededRng(`${c.seedCode}:multiregion_corrupted_v2`);
  const r1Pool = CORRUPTIBLE_REGION1_SECTORS.filter((id) => !existingR1.some((s) => s.sectorId === id));
  while (existingR1.length < 2 && r1Pool.length > 0) {
    const idx = rng.int(0, r1Pool.length - 1);
    const sectorId = r1Pool.splice(idx, 1)[0];
    existingR1.push({
      sectorId,
      rotatingMutatorId: rng.pick(CRUCIBLE_MUTATOR_IDS),
      purified: c.purifiedSectorIds.includes(sectorId),
      heraldZoneId: null, heraldSpawned: false, heraldDefeated: false, crystals: [],
    });
  }
  if (existingR2.length === 0) {
    const sectorId = rng.pick(CORRUPTIBLE_REGION2_SECTORS);
    existingR2.push({
      sectorId,
      rotatingMutatorId: rng.pick(CRUCIBLE_MUTATOR_IDS),
      purified: c.purifiedSectorIds.includes(sectorId),
      heraldZoneId: null, heraldSpawned: false, heraldDefeated: false, crystals: [],
    });
  }
  c.corruptedSectors = [...existingR1, ...existingR2];
  return c.corruptedSectors;
}

/**
 * Updates Rift Pressure on completed/extracted expedition after Region 1 conquest:
 * +1 base (+1 extra if returned with >= 3 active Mutators), clamped 0..5.
 * Also persists `maxCrucibleLevel`.
 */
export function applyRiftPressureOnExpeditionComplete(
  world: World,
  storage?: RunSaveStorageLike | null,
): { pressureBefore: number; pressureAfter: number; delta: number; save: WorldSaveV2 } {
  const save = getCachedWorldSaveV2(storage);
  const c = world.runtime.crucible;
  const activeCount = c?.activeMutators.length ?? 0;
  const pressureBefore = save.riftPressure ?? 0;
  const conquered = save.conqueredRegions.includes(CRUCIBLE_REGION_1_ID);

  let delta = 0;
  if (conquered) {
    delta = activeCount >= 3 ? 2 : 1;
  }
  const pressureAfter = Math.max(RIFT_PRESSURE_MIN, Math.min(RIFT_PRESSURE_MAX, pressureBefore + delta));
  const maxCrucibleLevel = Math.max(save.maxCrucibleLevel ?? 0, activeCount);

  if (c && !c.isDaily) c.riftPressure = pressureAfter;
  const next = updateCachedWorldSaveV2(
    { ...save, savedAt: Date.now(), riftPressure: pressureAfter, maxCrucibleLevel },
    storage,
  );
  return { pressureBefore, pressureAfter, delta, save: next };
}

/** Populates deterministic Rift Crystals when entering an unpurified Corrupted Sector (2 normal; 3 at Pressure 5). */
export function hydrateCorruptedSectorOnEntry(world: World, sector: WorldSectorIR): CorruptedSectorEntry | null {
  const c = ensureCrucibleState(world);
  if (!c.isDaily && !isCrucibleEndgameUnlocked()) return null;
  syncMultiRegionCorruptedSectors(world);
  const entry = c.corruptedSectors.find((s) => s.sectorId === sector.id);
  if (!entry || entry.purified) return entry ?? null;

  if (!entry.heraldZoneId && sector.encounterZones.length > 0) {
    const preferred = sector.encounterZones.find((z) => z.isElite && !z.bossId) ?? sector.encounterZones[0];
    entry.heraldZoneId = preferred.zoneId;
  }

  const targetCrystalCount = c.riftPressure >= RIFT_PRESSURE_MAX ? 3 : 2;
  if (entry.crystals.length === 0) {
    const anchorZone = sector.encounterZones.find((z) => z.zoneId === entry.heraldZoneId) ?? sector.encounterZones[0];
    const cx = anchorZone ? anchorZone.x + anchorZone.width * 0.5 : sector.widthPx * 0.5;
    const cy = anchorZone ? anchorZone.y + anchorZone.height * 0.5 : sector.heightPx * 0.5;
    const offsets =
      targetCrystalCount >= 3
        ? [
            { dx: -150, dy: -60 },
            { dx: 150, dy: -60 },
            { dx: 0, dy: 130 },
          ]
        : [
            { dx: -140, dy: 0 },
            { dx: 140, dy: 0 },
          ];
    entry.crystals = offsets.map((off) => {
      const safe = findWalkableSectorPosition(sector, world.runtime.worldRegion, cx + off.dx, cy + off.dy);
      return {
        id: world.allocId(),
        x: safe.x,
        y: safe.y,
        radius: RIFT_CRYSTAL_RADIUS_PX,
        hp: RIFT_CRYSTAL_HP,
        maxHp: RIFT_CRYSTAL_HP,
        destroyed: false,
        shockwaveVisualTimer: 0,
      };
    });
  }

  const mutDef = CRUCIBLE_MUTATOR_MAP[entry.rotatingMutatorId];
  const local = world.getLocalPlayer();
  world.spawnFloatingText(
    local.x,
    local.y - 52,
    `✦ SECTOR CORRUPTO · ${mutDef.glyph} ${mutDef.shortName.toUpperCase()}`,
    '#c026d3',
    1.18,
  );
  return entry;
}

/**
 * Promotes 1 EncounterZone inside an unpurified Corrupted Sector to spawn a **Rift Herald**:
 * dual-affix Elite (3rd affix at Pressure 5), ZERO HP bloat.
 */
export function maybeSpawnRiftHeraldInZone(
  world: World,
  sector: WorldSectorIR,
  zone: EncounterZoneEntityIR,
): EnemyEntity | null {
  const c = world.runtime.crucible;
  if (!c) return null;
  if (!c.isDaily && !isCrucibleEndgameUnlocked()) return null;
  const entry = c.corruptedSectors.find((s) => s.sectorId === sector.id && !s.purified);
  if (!entry || entry.heraldSpawned) return null;
  if (entry.heraldZoneId && entry.heraldZoneId !== zone.zoneId) return null;

  entry.heraldZoneId = zone.zoneId;
  entry.heraldSpawned = true;
  const affixCount = c.riftPressure >= RIFT_PRESSURE_MAX ? 3 : 2;
  const pool = [...RULE_ELITE_AFFIX_CATALOG.map((a) => a.id)];
  const chosen: RuleEliteAffixId[] = [];
  for (let i = 0; i < affixCount && pool.length > 0; i++) {
    const idx = world.rngs.ai.int(0, pool.length - 1);
    chosen.push(pool[idx]);
    pool.splice(idx, 1);
  }

  const pos = findWalkableSectorPosition(
    sector,
    world.runtime.worldRegion,
    zone.x + zone.width * 0.5,
    zone.y + zone.height * 0.45,
  );
  const herald = createEnemy(world.allocId(), 'aegis_lancer', pos, Math.max(3, sector.biomeIndex + 2), world.rngs.ai, {
    isElite: true,
    ruleAffix: chosen[0],
    noHpBloat: true,
    playerCount: world.playerCount,
  });
  assignRuleEliteAffix(herald, chosen[0]);
  herald.bossName = `Heraldo de Grieta (${affixCount}× Afijo)`;
  c.activeHeraldAffixesByEnemyId[herald.id] = chosen;
  world.enemies.push(herald);
  world.spawnShockwave(herald.x, herald.y, 150, '#c026d3', 0.4);
  world.spawnFloatingText(herald.x, herald.y - 46, `✦ HERALDO DE GRIETA (${chosen.length} AFIJOS)`, '#e879f9', 1.24);
  return herald;
}

/**
 * Damages a destructible Rift Crystal (2 hits or 1 T2 blast).
 * Destruction emits a 180px shockwave that interrupts T3 channels and applies Fracture.
 */
export function damageRiftCrystal(
  world: World,
  crystal: RiftCrystalEntity,
  hits = 1,
  isT2Blast = false,
): { destroyedNow: boolean; fracturedCount: number; interruptedCount: number } {
  if (crystal.destroyed) return { destroyedNow: false, fracturedCount: 0, interruptedCount: 0 };
  crystal.hp = isT2Blast ? 0 : Math.max(0, crystal.hp - Math.max(1, Math.floor(hits)));
  if (crystal.hp > 0) {
    world.spawnParticles(crystal.x, crystal.y, '#e879f9', 8, 160, [2, 3.8]);
    return { destroyedNow: false, fracturedCount: 0, interruptedCount: 0 };
  }

  crystal.destroyed = true;
  crystal.shockwaveVisualTimer = 0.45;
  world.spawnShockwave(crystal.x, crystal.y, RIFT_CRYSTAL_SHOCKWAVE_RADIUS_PX, '#c026d3', 0.42);
  world.spawnParticles(crystal.x, crystal.y, '#f0abfc', 24, 280, [2.4, 5.2]);

  let fracturedCount = 0;
  let interruptedCount = 0;
  const actor = world.getLocalPlayer();
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0) continue;
    const dist = Math.hypot(e.x - crystal.x, e.y - crystal.y);
    if (dist > RIFT_CRYSTAL_SHOCKWAVE_RADIUS_PX + e.radius) continue;

    e.fractureTimer = Math.max(e.fractureTimer ?? 0, RIFT_CRYSTAL_FRACTURE_SEC);
    fracturedCount += 1;

    const isChannelingT3 =
      e.telegraphTier === 'T3' ||
      (e.verbState?.channelTimer ?? 0) > 0 ||
      (e.archetype === 'rift_siphon' && e.attackState === 'windup');
    if (isChannelingT3) {
      if (e.verbState) {
        e.verbState.channelTimer = 0;
        e.verbState.channelDuration = 0;
        e.verbState.tetherTargetIds = [];
      }
      e.attackState = 'recovery';
      e.attackTimer = Math.max(e.attackTimer, 1.0);
      e.stunTimer = Math.max(e.stunTimer ?? 0, 1.1);
      e.telegraphTier = undefined;
      e.isHeavyTelegraph = false;
      onT3ChannelInterruptedSystemic(world, actor);
      interruptedCount += 1;
    }
  }

  world.spawnFloatingText(
    crystal.x,
    crystal.y - 34,
    interruptedCount > 0 ? '✦ CRISTAL ROTO · T3 INTERRUMPIDO + FRACTURA' : '✦ CRISTAL DE GRIETA · FRACTURA 180px',
    '#f0abfc',
    1.16,
  );
  return { destroyedNow: true, fracturedCount, interruptedCount };
}

/** Checks projectile hits against active Rift Crystals in the current sector. */
export function tryHitRiftCrystalWithProjectile(world: World, x: number, y: number, radius: number, isT2Blast: boolean): boolean {
  const entry = getActiveCorruptedSectorEntry(world);
  if (!entry || entry.purified) return false;
  for (let i = 0; i < entry.crystals.length; i++) {
    const cr = entry.crystals[i];
    if (cr.destroyed) continue;
    if (Math.hypot(x - cr.x, y - cr.y) <= cr.radius + radius) {
      damageRiftCrystal(world, cr, 1, isT2Blast);
      return true;
    }
  }
  return false;
}

/** Damages any active Rift Crystals caught inside a blast (T2 explosion destroys immediately). */
export function damageRiftCrystalsInBlast(world: World, x: number, y: number, radius: number, isT2Blast = true): number {
  const entry = getActiveCorruptedSectorEntry(world);
  if (!entry || entry.purified) return 0;
  let hits = 0;
  for (let i = 0; i < entry.crystals.length; i++) {
    const cr = entry.crystals[i];
    if (cr.destroyed) continue;
    if (Math.hypot(cr.x - x, cr.y - y) <= radius + cr.radius) {
      damageRiftCrystal(world, cr, 1, isT2Blast);
      hits += 1;
    }
  }
  return hits;
}

/**
 * Purifies a Corrupted Sector:
 * - ×2 secured shards, 1 guaranteed Smuggled Relic, +15 rep to dominant faction
 * - Rift Pressure -1 (min 0), `purifiedSectorsCount + 1`, stays purified for the session
 * - Unlocks paired Crucible Relic on first purification while its Mutator is active + Codex entry.
 */
export function purifyCorruptedSector(
  world: World,
  sectorId: string,
  storage?: RunSaveStorageLike | null,
): {
  purifiedNow: boolean;
  securedBonusShards: number;
  factionId: RpgFactionId;
  unlockedRelicId: CrucibleRelicId | null;
  pressureAfter: number;
  save: WorldSaveV2;
} {
  const c = ensureCrucibleState(world);
  const entry = c.corruptedSectors.find((s) => s.sectorId === sectorId);
  const summary = computeFactionWorldSummary(world.rpgProfile, world.runtime.factionWorld);
  const dominantFaction: RpgFactionId = summary.dominantFactionId ?? 'iron_forge';
  const currentSave = getCachedWorldSaveV2(storage);

  if (!entry || entry.purified) {
    return {
      purifiedNow: false,
      securedBonusShards: 0,
      factionId: dominantFaction,
      unlockedRelicId: null,
      pressureAfter: currentSave.riftPressure ?? c.riftPressure,
      save: currentSave,
    };
  }

  entry.purified = true;
  entry.heraldDefeated = true;
  triggerCorruptionClarityRelief(world);
  for (const cr of entry.crystals) cr.destroyed = true;
  if (!c.purifiedSectorIds.includes(sectorId)) c.purifiedSectorIds.push(sectorId);

  const carried = Math.max(25, Math.floor(world.shards));
  const securedBonusShards = carried * 2;
  world.shards = 0;

  const local = world.getLocalPlayer();
  grantSmuggledRelic(world, local, { sourceFactionId: dominantFaction });
  adjustCoreFactionReputation(world, dominantFaction, PURIFY_FACTION_REP_REWARD, 1);

  const relicUnlock = unlockCrucibleRelicForMutator(entry.rotatingMutatorId, storage);
  const synced = syncWorldSaveFromLiveWorld(world, relicUnlock.save);
  const nextPressure = Math.max(RIFT_PRESSURE_MIN, (synced.riftPressure ?? c.riftPressure) - 1);
  if (!c.isDaily) c.riftPressure = nextPressure;

  const saved = updateCachedWorldSaveV2(
    {
      ...synced,
      savedAt: Date.now(),
      securedShards: synced.securedShards + securedBonusShards,
      riftPressure: nextPressure,
      purifiedSectorsCount: (synced.purifiedSectorsCount ?? 0) + 1,
      maxCrucibleLevel: Math.max(synced.maxCrucibleLevel ?? 0, c.activeMutators.length),
    },
    storage,
  );

  const fMeta = RPG_FACTION_META[dominantFaction];
  world.spawnShockwave(local.x, local.y, 180, '#fde047', 0.45);
  world.spawnFloatingText(
    local.x,
    local.y - 54,
    `✦ SECTOR PURIFICADO · +${securedBonusShards} AU · +15 ${fMeta.shortName.toUpperCase()}`,
    '#fde047',
    1.26,
  );
  if (relicUnlock.unlockedNow) {
    const mutDef = CRUCIBLE_MUTATOR_MAP[entry.rotatingMutatorId];
    world.spawnFloatingText(
      local.x,
      local.y - 76,
      `♛ RELIQUIA DE CRISOL DESBLOQUEADA: ${mutDef.relicName.toUpperCase()}`,
      '#e879f9',
      1.22,
    );
  }

  return {
    purifiedNow: true,
    securedBonusShards,
    factionId: dominantFaction,
    unlockedRelicId: relicUnlock.unlockedNow ? relicUnlock.relicId : null,
    pressureAfter: nextPressure,
    save: saved,
  };
}

/** Ticks Rift Crystal shockwave VFX timers and extra Rift Herald affixes (2nd / 3rd affix). */
export function tickCorruptedSectorRuntime(world: World, dt: number): void {
  const c = world.runtime.crucible;
  if (!c) return;
  const entry = getActiveCorruptedSectorEntry(world);
  if (entry) {
    for (let i = 0; i < entry.crystals.length; i++) {
      if (entry.crystals[i].shockwaveVisualTimer > 0) {
        entry.crystals[i].shockwaveVisualTimer = Math.max(0, +(entry.crystals[i].shockwaveVisualTimer - dt).toFixed(3));
      }
    }
  }

  const heraldEntries = Object.entries(c.activeHeraldAffixesByEnemyId);
  if (heraldEntries.length === 0) return;
  const target = world.livingPlayers()[0] ?? world.player;
  for (let i = 0; i < heraldEntries.length; i++) {
    const [idStr, affixes] = heraldEntries[i];
    const enemy = world.enemies.find((e) => e.id === Number(idStr) && !e.dying && e.hp > 0);
    if (!enemy) {
      delete c.activeHeraldAffixesByEnemyId[Number(idStr)];
      continue;
    }
    const primary = enemy.ruleAffix;
    for (let a = 1; a < affixes.length; a++) {
      enemy.ruleAffix = affixes[a];
      updateRuleEliteAffixTick(world, enemy, target, dt);
    }
    enemy.ruleAffix = primary;
  }
}
