/**
 * Crucible Mutators (6 combinable, ZERO flat HP bloat) Runtime & Style Score Tracker:
 * - Mutators 1–2 selectable anytime; 3–6 + Corrupted Sectors unlock after Region 1 conquest OR Codex >= 14.
 * - Delegates the 6 Crucible Relic runtime hooks to `crucibleRelicHooks.ts`.
 * Pure headless TypeScript (SeededRng only, zero DOM, zero Math.random).
 */
import { recordCodexDiscovery } from '../core/codex';
import type {
  CorruptedSectorEntry,
  CrucibleRunSavePayload,
  CrucibleRuntimeState,
} from '../core/crucibleEndgameTypes';
import {
  getCachedWorldSaveV2,
  getLivingCodexCount,
  updateCachedWorldSaveV2,
} from '../core/save/worldSaveStore';
import { CRUCIBLE_REGION_1_ID, type WorldSaveV2 } from '../core/save/worldSaveTypes';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  applyDeterministicSeedStreams,
  computeCrucibleStyleScore,
  createEmptyStyleMetrics,
  deriveSeedCrucibleConfig,
} from '../core/seeds/runSeedManager';
import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import {
  CRUCIBLE_CODEX_UNLOCK_THRESHOLD,
  CRUCIBLE_MAX_LEVEL,
  CRUCIBLE_PRECONQUEST_MAX_LEVEL,
  getCrucibleRelicForMutator,
  isCrucibleMutatorId,
  isCrucibleRelicId,
  RIFT_PRESSURE_MAX,
  RIFT_PRESSURE_MIN,
  type CrucibleMutatorId,
  type CrucibleRelicId,
} from '../data/crucibleMutators';
import { RELIC_CATALOG, type RelicTag } from '../data/relics';
import { resolveRelicFantasyTags } from '../data/runFantasies';
import { REGION_CELL } from '../core/worldRegion/worldRegionTypes';
import { getActiveWorldRegion } from './worldRegionRuntime';
import { grantRelic } from './RelicSystem';
import {
  CRUCIBLE_CHALICE_COOLDOWN_SEC,
  CRUCIBLE_VALVE_COOLDOWN_SEC,
  CRUCIBLE_VALVE_RADIUS_PX,
  getCrucibleEstandarteFantasyBonus,
  markFirstEliteForSelloVanguardia,
  onCruciblePrismaAstilladoBounce,
  resolveSelloVanguardiaKill,
  triggerCalizHambrientoSustain,
  triggerEspejoRotoVolley,
  tryTriggerCrucibleValvulaCrisol,
} from './crucibleRelicHooks';

export {
  CRUCIBLE_CHALICE_COOLDOWN_SEC,
  CRUCIBLE_VALVE_COOLDOWN_SEC,
  CRUCIBLE_VALVE_RADIUS_PX,
  getCrucibleEstandarteFantasyBonus,
  onCruciblePrismaAstilladoBounce,
};

export const CRUCIBLE_MIRROR_ECHO_CHANCE = 0.25 as const;
export const CRUCIBLE_THERMAL_HEAT_MULT = 1.2 as const;

export function isCrucibleEndgameUnlocked(save: WorldSaveV2 = getCachedWorldSaveV2()): boolean {
  return (
    save.conqueredRegions.includes(CRUCIBLE_REGION_1_ID) ||
    getLivingCodexCount(save) >= CRUCIBLE_CODEX_UNLOCK_THRESHOLD
  );
}

export function getSelectableCrucibleLimit(save: WorldSaveV2 = getCachedWorldSaveV2()): number {
  return isCrucibleEndgameUnlocked(save) ? CRUCIBLE_MAX_LEVEL : CRUCIBLE_PRECONQUEST_MAX_LEVEL;
}

export function isCrucibleRelicUnlockedInSave(relicId: string, save: WorldSaveV2 = getCachedWorldSaveV2()): boolean {
  if (!isCrucibleRelicId(relicId)) return true;
  return Boolean(save.unlockedCrucibleRelics?.includes(relicId));
}

export function unlockCrucibleRelicForMutator(
  mutatorId: CrucibleMutatorId,
  storage?: RunSaveStorageLike | null,
): { unlockedNow: boolean; relicId: CrucibleRelicId; save: WorldSaveV2 } {
  const relicId = getCrucibleRelicForMutator(mutatorId);
  const save = getCachedWorldSaveV2(storage);
  const current = save.unlockedCrucibleRelics ?? [];
  const unlockedNow = !current.includes(relicId);
  const nextRelics = unlockedNow ? [...current, relicId] : [...current];
  recordCodexDiscovery('relics', relicId);
  const next = updateCachedWorldSaveV2(
    { ...save, savedAt: Date.now(), unlockedCrucibleRelics: nextRelics },
    storage,
  );
  return { unlockedNow, relicId, save: next };
}

function buildInitialCorruptedEntries(
  plan: readonly { readonly sectorId: string; readonly rotatingMutatorId: CrucibleMutatorId }[],
): CorruptedSectorEntry[] {
  return plan.map((p) => ({
    sectorId: p.sectorId,
    rotatingMutatorId: p.rotatingMutatorId,
    purified: false,
    heraldZoneId: null,
    heraldSpawned: false,
    heraldDefeated: false,
    crystals: [],
  }));
}

export function ensureCrucibleState(world: World, storage?: RunSaveStorageLike | null): CrucibleRuntimeState {
  if (world.runtime.crucible) return world.runtime.crucible;
  const save = getCachedWorldSaveV2(storage);
  const derived = deriveSeedCrucibleConfig(world.seed, {
    selectedMutators: [],
    // A guest's own save never decides the squad's pressure: the host syncs it.
    riftPressure: world.netRole === 'client' ? 0 : (save.riftPressure ?? 0),
  });
  const state: CrucibleRuntimeState = {
    seedCode: derived.seedCode,
    isDaily: derived.isDaily,
    dailyDateUtc: derived.dailyDateUtc,
    activeMutators: [...derived.activeMutators],
    riftPressure: derived.riftPressure,
    corruptedSectors: buildInitialCorruptedEntries(derived.corruptedSectorPlan),
    purifiedSectorIds: [],
    style: createEmptyStyleMetrics(),
    valveCooldownBySlot: {},
    chaliceCooldownBySlot: {},
    markedEliteIdBySector: {},
    extraRerollsBySlot: {},
    coverTrimmedKeys: [],
  };
  world.runtime.crucible = state;
  return state;
}

export function configureCrucibleRun(
  world: World,
  options: {
    seedCode?: string;
    selectedMutators?: readonly CrucibleMutatorId[];
    riftPressure?: number;
    reseedWorldRng?: boolean;
    ignoreUnlockCap?: boolean;
    storage?: RunSaveStorageLike | null;
  },
): CrucibleRuntimeState {
  const save = getCachedWorldSaveV2(options.storage);
  const rawSeed = options.seedCode ?? world.seed;
  const maxAllowed = options.ignoreUnlockCap ? CRUCIBLE_MAX_LEVEL : getSelectableCrucibleLimit(save);
  const requestedMutators = options.selectedMutators
    ? [...new Set(options.selectedMutators.filter(isCrucibleMutatorId))].slice(0, maxAllowed)
    : undefined;

  const derived = deriveSeedCrucibleConfig(rawSeed, {
    selectedMutators: requestedMutators,
    riftPressure: options.riftPressure,
  });

  if (options.reseedWorldRng !== false) applyDeterministicSeedStreams(world, derived.seedCode);
  else world.seed = derived.seedCode;

  const state: CrucibleRuntimeState = {
    seedCode: derived.seedCode,
    isDaily: derived.isDaily,
    dailyDateUtc: derived.dailyDateUtc,
    activeMutators: [...derived.activeMutators],
    riftPressure: derived.riftPressure,
    corruptedSectors: buildInitialCorruptedEntries(derived.corruptedSectorPlan),
    purifiedSectorIds: [],
    style: createEmptyStyleMetrics(),
    valveCooldownBySlot: {},
    chaliceCooldownBySlot: {},
    markedEliteIdBySector: {},
    extraRerollsBySlot: {},
    coverTrimmedKeys: [],
  };
  world.runtime.crucible = state;
  return state;
}

export function getActiveCrucibleMutators(world: World): CrucibleMutatorId[] {
  const c = world.runtime.crucible;
  if (!c) return [];
  const out = new Set<CrucibleMutatorId>(c.activeMutators);
  const activeSectorId = world.runtime.worldRegion?.activeSectorId;
  if (activeSectorId) {
    const entry = c.corruptedSectors.find((s) => s.sectorId === activeSectorId && !s.purified);
    if (entry) out.add(entry.rotatingMutatorId);
  }
  return [...out];
}

export function hasActiveCrucibleMutator(world: World, id: CrucibleMutatorId): boolean {
  const c = world.runtime.crucible;
  if (!c) return false;
  if (c.activeMutators.includes(id)) return true;
  const activeSectorId = world.runtime.worldRegion?.activeSectorId;
  if (!activeSectorId) return false;
  return c.corruptedSectors.some((s) => s.sectorId === activeSectorId && !s.purified && s.rotatingMutatorId === id);
}

export const getCrucibleShardMultiplier = (world: World): number =>
  hasActiveCrucibleMutator(world, 'shattered_horizon') ? 1.25 : 1.0;

export const getCrucibleCatalystDraftWeightMultiplier = (world: World): number =>
  hasActiveCrucibleMutator(world, 'shattered_horizon') ? 1.25 : 1.0;

export function decorateEnemyProjectileForCrucible(world: World, proj: ProjectileEntity): void {
  if (proj.owner !== 'enemy' || proj.isHeavyTelegraph) return;
  if (hasActiveCrucibleMutator(world, 'shattered_horizon')) proj.bouncesLeft = Math.max(proj.bouncesLeft, 1);
}

export function applyShatteredHorizonCoverReduction(world: World): boolean {
  if (!hasActiveCrucibleMutator(world, 'shattered_horizon')) return false;
  const c = ensureCrucibleState(world);
  const wr = getActiveWorldRegion(world);
  if (wr) {
    const key = `sector:${wr.sector.id}`;
    if (c.coverTrimmedKeys.includes(key)) return false;
    c.coverTrimmedKeys.push(key);
    const broken = (wr.state.brokenCoverBySector[wr.sector.id] ??= []);
    const candidates: number[] = [];
    for (let r = 1; r < wr.sector.rows - 1; r++) {
      for (let col = 1; col < wr.sector.cols - 1; col++) {
        const idx = r * wr.sector.cols + col;
        if (wr.sector.collisionGrid[idx] === REGION_CELL.COVER && !broken.includes(idx)) candidates.push(idx);
      }
    }
    if (candidates.length === 0) return false;
    broken.push(world.rngs.props.pick(candidates));
    return true;
  }
  const key = `room:${world.room.floorNumber}:${world.room.roomNumber}`;
  if (c.coverTrimmedKeys.includes(key)) return false;
  c.coverTrimmedKeys.push(key);
  const props = world.runtime.tacticalProps.props;
  const idx = props.findIndex((p) => p.state === 'intact' && p.kind === 'collapsible_pillar');
  if (idx < 0) return false;
  props[idx].state = 'collapsed';
  world.runtime.tacticalProps.rubbleVersion += 1;
  return true;
}

export const getCrucibleHeatBuildMultiplier = (world: World): number =>
  hasActiveCrucibleMutator(world, 'thermal_pressure') ? CRUCIBLE_THERMAL_HEAT_MULT : 1.0;

export const shouldBlockPassiveHeatCooling = (world: World, player: PlayerEntity): boolean =>
  hasActiveCrucibleMutator(world, 'thermal_pressure') && Math.hypot(player.vx, player.vy) > 36 && player.dashTimer <= 0;

export function applyCrucibleThermalFracturePulse(world: World, originX: number, originY: number, radiusPx = 155): number {
  if (!hasActiveCrucibleMutator(world, 'thermal_pressure')) return 0;
  let count = 0;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0) continue;
    if (Math.hypot(e.x - originX, e.y - originY) <= radiusPx + e.radius) {
      e.fractureTimer = Math.max(e.fractureTimer ?? 0, 2.8);
      count += 1;
    }
  }
  return count;
}

export const getCrucibleMinElitesPerSquad = (world: World): number =>
  hasActiveCrucibleMutator(world, 'elite_vanguard') ? 1 : 0;

export const isCrucibleBloodEconomyActive = (world: World): boolean =>
  hasActiveCrucibleMutator(world, 'blood_economy');

export const isCrucibleFactionWarfareActive = (world: World): boolean =>
  hasActiveCrucibleMutator(world, 'faction_warfare');

export function recordCrucibleStyleEvent(world: World, kind: 'parry' | 't3_interrupt' | 'pit_kill' | 'catalyst'): void {
  const c = world.runtime.crucible;
  if (!c) return;
  if (kind === 'parry') c.style.parries += 1;
  else if (kind === 't3_interrupt') c.style.t3Interrupts += 1;
  else if (kind === 'pit_kill') c.style.envPitKills += 1;
  else if (kind === 'catalyst') c.style.catalysts += 1;
  c.style.styleScore = computeCrucibleStyleScore(c.style);
}

export function persistDailyBestScore(
  world: World,
  storage?: RunSaveStorageLike | null,
): { saved: boolean; score: number; dateUtc: string | null } {
  const c = world.runtime.crucible;
  if (!c || !c.isDaily || !c.dailyDateUtc) return { saved: false, score: 0, dateUtc: null };
  c.style.styleScore = computeCrucibleStyleScore(c.style);
  const save = getCachedWorldSaveV2(storage);
  const prev = save.dailyBestScores?.[c.dailyDateUtc] ?? 0;
  if (c.style.styleScore <= prev) return { saved: false, score: prev, dateUtc: c.dailyDateUtc };
  const nextMap = { ...(save.dailyBestScores ?? {}), [c.dailyDateUtc]: c.style.styleScore };
  updateCachedWorldSaveV2({ ...save, savedAt: Date.now(), dailyBestScores: nextMap }, storage);
  return { saved: true, score: c.style.styleScore, dateUtc: c.dailyDateUtc };
}

export function onCrucibleEnemyDamaged(world: World, player: PlayerEntity, enemy: EnemyEntity): void {
  if (!enemy.isElite || enemy.isBoss) return;
  markFirstEliteForSelloVanguardia(world, player, enemy, ensureCrucibleState(world));
}

export function onCrucibleParryOrT3Interrupt(world: World, player: PlayerEntity, source: 'parry' | 't3_interrupt'): void {
  recordCrucibleStyleEvent(world, source);
  if (source === 'parry') applyCrucibleThermalFracturePulse(world, player.x, player.y, 145);
  triggerCalizHambrientoSustain(world, player, ensureCrucibleState(world));
}

export function onCrucibleDeathEchoParried(world: World, player: PlayerEntity, echoX: number, echoY: number): void {
  if (hasActiveCrucibleMutator(world, 'mirror_protocol')) {
    player.dashCooldownTimer = 0;
    world.withPlayer(player, () => world.restoreMana(15, true));
    world.spawnFloatingText(player.x, player.y - 48, '◈ PROTOCOLO ESPEJO · DASH +15 MP', '#e879f9', 'callout', 1.08);
  }
  triggerEspejoRotoVolley(world, player, echoX, echoY);
}

export function onCrucibleEnemyKilled(world: World, player: PlayerEntity, enemy: EnemyEntity): void {
  const c = world.runtime.crucible;
  if (!c) return;
  if (!enemy.isBoss && !enemy.ruleAffixes?.includes('death_echo') && hasActiveCrucibleMutator(world, 'mirror_protocol')) {
    if (world.rngs.ai.chance(CRUCIBLE_MIRROR_ECHO_CHANCE)) {
      const target = world.nearestLivingPlayer(enemy.x, enemy.y) ?? player;
      const ang = Math.atan2(target.y - enemy.y, target.x - enemy.x);
      world.runtime.deathEchoes.push({
        id: world.allocId(), sourceArchetype: enemy.archetype, x: enemy.x, y: enemy.y, radius: enemy.radius,
        angle: ang, targetX: enemy.x + Math.cos(ang) * 120, targetY: enemy.y + Math.sin(ang) * 120,
        attackKind: 'radial', attackRadius: 96, timer: 0.9, maxTimer: 0.9, lockInFired: false, parried: false,
      });
      world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 16, '◈ ECO ESPEJO 0.9s', '#e879f9', 'warning', 0.96);
    }
  }
  if (enemy.isElite && !enemy.isBoss && hasActiveCrucibleMutator(world, 'elite_vanguard')) {
    if (world.rngs.loot.chance(0.5)) {
      const inv = (world.rpgProfile.runeInventory ??= {});
      inv.rune_sigil = (inv.rune_sigil ?? 0) + 1;
      world.spawnFloatingText(enemy.x, enemy.y - 34, '♛ VANGUARDIA: +1 RUNA', '#c084fc', 'callout', 1.05);
    } else {
      const unlocked = RELIC_CATALOG.filter((r) => isCrucibleRelicUnlockedInSave(r.id));
      const pool = unlocked.filter((r) => r.rarity === 'rare' || r.rarity === 'epic');
      const pick = world.rngs.loot.pick(pool.length > 0 ? pool : unlocked);
      grantRelic(world, player, pick.id);
      world.spawnFloatingText(enemy.x, enemy.y - 34, `♛ VANGUARDIA: ${pick.name.toUpperCase()}`, '#c084fc', 'callout', 1.05);
    }
  }
  resolveSelloVanguardiaKill(world, player, enemy, c);
}

export function tickCrucibleRuntime(world: World, dt: number): void {
  const c = world.runtime.crucible;
  if (!c) return;
  if (!world.runtime.cityHub) {
    c.style.elapsedSec = +(c.style.elapsedSec + dt).toFixed(3);
    c.style.styleScore = computeCrucibleStyleScore(c.style);
  }
  for (const k of Object.keys(c.valveCooldownBySlot)) {
    const slot = Number(k);
    if (c.valveCooldownBySlot[slot] > 0) c.valveCooldownBySlot[slot] = Math.max(0, +(c.valveCooldownBySlot[slot] - dt).toFixed(3));
  }
  for (const k of Object.keys(c.chaliceCooldownBySlot)) {
    const slot = Number(k);
    if (c.chaliceCooldownBySlot[slot] > 0) c.chaliceCooldownBySlot[slot] = Math.max(0, +(c.chaliceCooldownBySlot[slot] - dt).toFixed(3));
  }
  for (let i = 0; i < world.players.length; i++) tryTriggerCrucibleValvulaCrisol(world, world.players[i], c);
}

export function captureCrucibleSavePayload(world: World): CrucibleRunSavePayload | undefined {
  const c = world.runtime.crucible;
  if (!c) return undefined;
  return {
    seedCode: c.seedCode,
    isDaily: c.isDaily,
    dailyDateUtc: c.dailyDateUtc,
    activeMutators: [...c.activeMutators],
    riftPressure: Math.max(RIFT_PRESSURE_MIN, Math.min(RIFT_PRESSURE_MAX, Math.floor(c.riftPressure))),
    corruptedSectors: c.corruptedSectors.map((s) => ({ ...s, crystals: s.crystals.map((cr) => ({ ...cr })) })),
    purifiedSectorIds: [...c.purifiedSectorIds],
    style: { ...c.style },
  };
}

export function restoreCrucibleSavePayload(world: World, payload?: CrucibleRunSavePayload): void {
  if (!payload) return;
  world.runtime.crucible = {
    seedCode: payload.seedCode,
    isDaily: Boolean(payload.isDaily),
    dailyDateUtc: payload.dailyDateUtc ?? null,
    activeMutators: [...payload.activeMutators.filter(isCrucibleMutatorId)],
    riftPressure: Math.max(RIFT_PRESSURE_MIN, Math.min(RIFT_PRESSURE_MAX, Math.floor(payload.riftPressure))),
    corruptedSectors: payload.corruptedSectors.map((s) => ({ ...s, crystals: s.crystals.map((cr) => ({ ...cr })) })),
    purifiedSectorIds: [...payload.purifiedSectorIds],
    style: { ...payload.style },
    valveCooldownBySlot: {},
    chaliceCooldownBySlot: {},
    markedEliteIdBySector: {},
    extraRerollsBySlot: {},
    coverTrimmedKeys: [],
  };
}

export const resolveCatalystWeightBonusForRelic = (world: World, relicId: string, tags: readonly [RelicTag, RelicTag]): number =>
  resolveRelicFantasyTags(relicId, tags).length >= 2 ? getCrucibleCatalystDraftWeightMultiplier(world) : 1.0;
