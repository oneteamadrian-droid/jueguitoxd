/**
 * Total Systemic Interconnection:
 * - Vapor Conductor (water + embers -> 2.5s, 110px, <= 0.40 opacity steam cloud: Mark + +1 chain jump)
 * - Cover Shrapnel (IntGrid 3 break -> 3 neutral derived priority-0 shards, +1 bounce if ricochet >= 2)
 * - Pit Execution (non-boss push/pull onto IntGrid 2 -> instant kill, +10 MP, 55ms hitstop, safe-edge loot)
 * - Factions x Builds x T3 Interrupts (+25% Allied draft weight, Smuggled Relic dual-Fantasy Catalyst bridge,
 *   T3 interrupt trims -1.5s [Q]/[C] CD & triggers `mp_cycle`/`parry_riposte`).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { getCachedWorldSaveV2, hasCodexMilestone, updateCachedWorldSaveV2 } from '../core/save/worldSaveStore';
import { HUB_SMUGGLED_STASH_COST_SHARDS } from '../core/save/worldSaveTypes';
import type { EnemyEntity, PlayerEntity, ProjectileEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { REGION_CELL, TERRAIN_SURFACE_CODE } from '../core/worldRegion/worldRegionTypes';
import { RPG_FACTION_IDS, RPG_FACTION_META, type RpgFactionId } from '../data/rpgCore';
import { FEEL } from '../data/feel';
import { CATALYST_CATALOG, resolveRelicFantasyTags, RUN_FANTASY_MAP, type RunFantasyId } from '../data/runFantasies';
import type { RelicDefinition } from '../data/relics';
import { WEAPON_META_MAP } from '../data/weapons';
import { INCURSION_PROFILE_MAP } from '../data/incursionProfiles';
import { SYNERGY_COMBAT_VALUES } from '../data/synergyBalance';
import { getEffectiveWeaponFantasyTags } from './decisionNodeEffects';
import { completeOnboardingCue, evaluateDiegeticOnboarding } from './diegeticOnboarding';
import { FACTION_ALLY_THRESHOLD, getCoreFactionRep, getHubServiceCostMultiplier } from './factionWorldState';
import { evaluatePlayerSynergies, hasFantasyTier, markPlayerSynergiesDirty } from './synergyEvaluator';
import { advancePeakMomentCharge, onMpCycleCompleted } from './synergyPeakMoments';
import { findWalkableSectorPosition, getActiveSectorLookup, getEffectiveCollisionCell } from './worldRegionCollision';
import { isInRiftWeaverFloodedWater } from './enemyAI/arenaBossAI';
import {
  getCrucibleCatalystDraftWeightMultiplier,
  onCrucibleParryOrT3Interrupt,
  recordCrucibleStyleEvent,
  tickCrucibleRuntime,
} from './crucibleRuntime';
import {
  getWeatherVaporConductorRadiusMultiplier,
  triggerCorruptionClarityRelief,
} from './atmosphereAndCamera';
import { isLevantado, removeBeatingCorpse } from './corpseRising';
import { tryHoldEchoDeath } from './echoWavering';
import { triggerVoltaicConduitPulse } from './voltaicTerrainSystem';

export const STEAM_CLOUD_DURATION_SEC = 2.5 as const;
export const STEAM_CLOUD_RADIUS_PX = 110 as const;
export const STEAM_CLOUD_OPACITY = 0.36 as const;
export const PIT_EXECUTION_MANA_GAIN = 10 as const;
export const PIT_EXECUTION_HITSTOP_MS = Math.round(FEEL.hitstop.pitExecution * 1000);
export const ALLIED_FACTION_DRAFT_WEIGHT_BONUS = 0.25 as const;
export const T3_INTERRUPT_COOLDOWN_TRIM_SEC = 1.5 as const;

export type PitDisplacementSource = 'abyssal_whip' | 'void_harvester' | 'guard_counter' | 'volatile_husk' | 'parry_knockback';

export interface ConductiveSteamCloud {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  opacity: number;
}

export interface SmuggledRelicPair {
  id: string;
  name: string;
  pair: [RunFantasyId, RunFantasyId];
  sourceFactionId?: RpgFactionId;
}

export interface SystemicInterconnectState {
  steamClouds: ConductiveSteamCloud[];
  smuggledRelics: SmuggledRelicPair[];
  displacedByEnemyId: Record<number, { timer: number; source: PitDisplacementSource; ownerSlot: number }>;
  firstDraftAttunementConsumed: boolean;
  shrineFreePenaltyUsed: boolean;
  lastPitExecutionHitstopMs: number;
  lastPitExecutedEnemyId: number | null;
}

/** Each of the 3 real factions bound to a distinct Run Fantasy family (+25% draft weight at Allied >= 40). */
export const FACTION_FANTASY_FAMILIES: Readonly<Record<RpgFactionId, readonly RunFantasyId[]>> = {
  iron_forge: ['overheat_vent', 'guard_counter', 'parry_riposte'],
  sigil_conclave: ['mp_cycle', 'status_conduit', 'zone_deployable'],
  abyss_scavengers: ['dash_assassin', 'crit_execute', 'ricochet_artillery', 'blood_vampiric'],
};

export function createDefaultSystemicState(): SystemicInterconnectState {
  return {
    steamClouds: [],
    smuggledRelics: [],
    displacedByEnemyId: {},
    firstDraftAttunementConsumed: false,
    shrineFreePenaltyUsed: false,
    lastPitExecutionHitstopMs: 0,
    lastPitExecutedEnemyId: null,
  };
}

export function ensureSystemicState(world: World): SystemicInterconnectState {
  if (!world.runtime.systemic) world.runtime.systemic = createDefaultSystemicState();
  return world.runtime.systemic;
}

export function isShallowWaterAt(world: World, x: number, y: number): boolean {
  if (isInRiftWeaverFloodedWater(world, x, y)) return true;
  if (world.runtime.activeIncursionProfile === 'tide_pit' && !world.runtime.worldRegion) {
    return y >= world.room.height * 0.25 && y <= world.room.height * 0.75;
  }
  const active = getActiveSectorLookup(world);
  if (!active) return false;
  const { sector } = active;
  const col = Math.floor(x / sector.tileSize);
  const row = Math.floor(y / sector.tileSize);
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return false;
  return sector.terrainSurfaceGrid[row * sector.cols + col] === TERRAIN_SURFACE_CODE.shallow_water;
}

/** Vapor Conductor: embers/slag overlapping `shallow_water` spawn a 2.5s, 110px steam cloud (<= 0.40 opacity). */
export function trySpawnVaporConductorCloud(world: World, x: number, y: number, overlapRadiusPx = 0): ConductiveSteamCloud | null {
  let wx = x;
  let wy = y;
  let found = isShallowWaterAt(world, x, y);
  const active = getActiveSectorLookup(world);
  if (!found && active && overlapRadiusPx > 0) {
    const { sector } = active;
    const ts = sector.tileSize;
    const minC = Math.max(0, Math.floor((x - overlapRadiusPx) / ts));
    const maxC = Math.min(sector.cols - 1, Math.floor((x + overlapRadiusPx) / ts));
    const minR = Math.max(0, Math.floor((y - overlapRadiusPx) / ts));
    const maxR = Math.min(sector.rows - 1, Math.floor((y + overlapRadiusPx) / ts));
    for (let r = minR; r <= maxR && !found; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (sector.terrainSurfaceGrid[r * sector.cols + c] === TERRAIN_SURFACE_CODE.shallow_water) {
          wx = (c + 0.5) * ts; wy = (r + 0.5) * ts; found = true; break;
        }
      }
    }
  }
  if (!found) return null;
  const sys = ensureSystemicState(world);
  const humidRadius = Math.round(
    STEAM_CLOUD_RADIUS_PX *
      getWeatherVaporConductorRadiusMultiplier(
        world.runtime.worldRegion?.activeSectorId,
        world.runtime.activeIncursionProfile,
      ),
  );
  for (let i = 0; i < sys.steamClouds.length; i++) {
    if (Math.hypot(sys.steamClouds[i].x - wx, sys.steamClouds[i].y - wy) <= 72) {
      sys.steamClouds[i].life = STEAM_CLOUD_DURATION_SEC;
      sys.steamClouds[i].radius = Math.max(sys.steamClouds[i].radius, humidRadius);
      return sys.steamClouds[i];
    }
  }
  if (sys.steamClouds.length >= 6) sys.steamClouds.shift();
  const cloud: ConductiveSteamCloud = {
    id: world.allocId(), x: wx, y: wy, radius: humidRadius,
    life: STEAM_CLOUD_DURATION_SEC, maxLife: STEAM_CLOUD_DURATION_SEC, opacity: STEAM_CLOUD_OPACITY,
  };
  sys.steamClouds.push(cloud);
  world.spawnParticles(wx, wy, '#bae6fd', 12, 130, [2.4, 5.2]);
  triggerVoltaicConduitPulse(world, wx, wy, 'vapor_conductor', world.localSlot, 128);
  completeOnboardingCue(world, 'first_terrain_play');
  return cloud;
}

export function getVaporConductorChainBonus(world: World, x: number, y: number): number {
  const clouds = world.runtime.systemic?.steamClouds;
  if (!clouds || clouds.length === 0) return 0;
  for (let i = 0; i < clouds.length; i++) {
    if (clouds[i].life > 0 && Math.hypot(x - clouds[i].x, y - clouds[i].y) <= clouds[i].radius) return 1;
  }
  return 0;
}

/** Cover Shrapnel: breaking IntGrid 3 emits 3 neutral `derived` shards (ObjectPool priority 0; +1 bounce if ricochet >= 2). */
export function emitCoverShrapnel(world: World, x: number, y: number): ProjectileEntity[] {
  let extraBounce = 0;
  for (let i = 0; i < world.players.length; i++) {
    if (hasFantasyTier(world, world.players[i], 'ricochet_artillery', 2)) { extraBounce = 1; break; }
  }
  const baseAngle = world.rngs.combat.range(0, Math.PI * 2);
  const spawned: ProjectileEntity[] = [];
  for (let i = 0; i < 3; i++) {
    const ang = baseAngle + (i * Math.PI * 2) / 3;
    spawned.push(world.spawnProjectile({
      owner: 'player', kind: 'bolt', x: x + Math.cos(ang) * 10, y: y + Math.sin(ang) * 10,
      vx: Math.cos(ang) * 760, vy: Math.sin(ang) * 760, radius: 4.6, damage: 22, manaRefund: 0,
      maxLife: 0.65, pierceLeft: 0, bouncesLeft: extraBounce, isSplitChild: true, derived: true,
      relicGen: 1, relicTint: '#f59e0b', color: '#d97706',
    }));
  }
  return spawned;
}

export function markEnemyDisplaced(world: World, enemy: EnemyEntity, source: PitDisplacementSource, ownerSlot = world.localSlot): boolean {
  if (enemy.dying || enemy.isBoss) return false;
  ensureSystemicState(world).displacedByEnemyId[enemy.id] = { timer: 0.5, source, ownerSlot };
  return tryExecuteEnemyPitFall(world, enemy, source, ownerSlot).executed;
}

/** Pit Execution: non-boss pushed/pulled onto IntGrid 2 dies instantly (+10 MP, 55ms hitstop, safe-edge loot). */
export function tryExecuteEnemyPitFall(
  world: World,
  enemy: EnemyEntity,
  source?: PitDisplacementSource,
  ownerSlot = world.localSlot,
): { executed: boolean; manaRestored: number; hitstopMs: number; safeLootPos: Vec2 | null } {
  if (enemy.dying || enemy.isBoss) return { executed: false, manaRestored: 0, hitstopMs: 0, safeLootPos: null };
  const active = getActiveSectorLookup(world);
  if (!active) return { executed: false, manaRestored: 0, hitstopMs: 0, safeLootPos: null };
  const { sector, state } = active;
  if (getEffectiveCollisionCell(sector, state, Math.floor(enemy.x / sector.tileSize), Math.floor(enemy.y / sector.tileSize)) !== REGION_CELL.PIT) {
    return { executed: false, manaRestored: 0, hitstopMs: 0, safeLootPos: null };
  }
  const sys = ensureSystemicState(world);
  const rec = sys.displacedByEnemyId[enemy.id];
  if (!source && !rec) return { executed: false, manaRestored: 0, hitstopMs: 0, safeLootPos: null };
  delete sys.displacedByEnemyId[enemy.id];
  const actor = world.getPlayerBySlot(rec?.ownerSlot ?? ownerSlot) ?? world.getLocalPlayer();
  const safeEdge = findWalkableSectorPosition(sector, state, enemy.x, enemy.y);
  // A named echo wavers at the edge of the pit, where the squad can still reach it.
  if (tryHoldEchoDeath(world, enemy, safeEdge)) return { executed: false, manaRestored: 0, hitstopMs: 0, safeLootPos: null };
  const twiceDead = isLevantado(enemy);
  const pickupsBefore = world.pickups.length;
  sys.lastPitExecutionHitstopMs = PIT_EXECUTION_HITSTOP_MS;
  sys.lastPitExecutedEnemyId = enemy.id;
  world.withPlayer(actor, () => {
    finalizeEnemyDeath(world, enemy, Math.max(enemy.hp, 999), 0, 1);
    if (!twiceDead) world.restoreMana(PIT_EXECUTION_MANA_GAIN, true);
  });
  removeBeatingCorpse(world, enemy.id);
  if (twiceDead) return { executed: true, manaRestored: 0, hitstopMs: PIT_EXECUTION_HITSTOP_MS, safeLootPos: null };
  for (let i = pickupsBefore; i < world.pickups.length; i++) {
    world.pickups[i].x = safeEdge.x; world.pickups[i].y = safeEdge.y;
    world.pickups[i].vx *= 0.2; world.pickups[i].vy *= 0.2;
  }
  world.spawnShockwave(enemy.x, enemy.y, 88, '#38bdf8', 0.3);
  world.spawnFloatingText(safeEdge.x, safeEdge.y - 30, '✦ CAÍDA AL ABISMO +10 MP', '#38bdf8', 'callout', 1.15);
  recordCrucibleStyleEvent(world, 'pit_kill');
  completeOnboardingCue(world, 'first_terrain_play');
  return { executed: true, manaRestored: PIT_EXECUTION_MANA_GAIN, hitstopMs: PIT_EXECUTION_HITSTOP_MS, safeLootPos: safeEdge };
}

export function updateSystemicInterconnect(world: World, dt: number): void {
  if (!world.runtime.worldRegion) tickCrucibleRuntime(world, dt);
  const sys = ensureSystemicState(world);
  for (let i = 0; i < world.statusZones.length; i++) {
    const z = world.statusZones[i];
    if (z.kind === 'fire' && z.life > 0) trySpawnVaporConductorCloud(world, z.x, z.y, z.radius);
  }
  for (let i = sys.steamClouds.length - 1; i >= 0; i--) {
    const c = sys.steamClouds[i];
    c.life -= dt;
    if (c.life <= 0) { sys.steamClouds.splice(i, 1); continue; }
    for (let ei = 0; ei < world.enemies.length; ei++) {
      const e = world.enemies[ei];
      if (!e.dying && Math.hypot(e.x - c.x, e.y - c.y) <= c.radius + e.radius) e.markTimer = Math.max(e.markTimer ?? 0, 2.5);
    }
  }
  for (const idStr of Object.keys(sys.displacedByEnemyId)) {
    const id = Number(idStr);
    const rec = sys.displacedByEnemyId[id];
    rec.timer -= dt;
    const enemy = rec.timer > 0 ? world.enemies.find((e) => e.id === id) : undefined;
    if (!enemy || enemy.dying) { delete sys.displacedByEnemyId[id]; continue; }
    tryExecuteEnemyPitFall(world, enemy, rec.source, rec.ownerSlot);
  }
  evaluateDiegeticOnboarding(world, dt);
}

export function getSystemicDraftWeightMultiplier(
  world: World,
  fantasyTags: readonly RunFantasyId[],
  opts?: { applyFirstDraftAttunement?: boolean },
): number {
  let mult = 1.0;
  for (let i = 0; i < RPG_FACTION_IDS.length; i++) {
    const fId = RPG_FACTION_IDS[i];
    if (getCoreFactionRep(world.rpgProfile, fId) >= FACTION_ALLY_THRESHOLD && fantasyTags.some((t) => FACTION_FANTASY_FAMILIES[fId].includes(t))) {
      mult *= 1 + ALLIED_FACTION_DRAFT_WEIGHT_BONUS;
      break;
    }
  }
  const incId = world.runtime.activeIncursionProfile;
  if (incId) {
    const incDef = INCURSION_PROFILE_MAP[incId];
    if (incDef && fantasyTags.some((t) => incDef.boostedFantasies.includes(t))) {
      mult *= 1 + incDef.draftWeightBonus;
    }
  }
  if (fantasyTags.length >= 2) {
    mult *= getCrucibleCatalystDraftWeightMultiplier(world);
  }
  if (opts?.applyFirstDraftAttunement) {
    const sys = ensureSystemicState(world);
    const save = getCachedWorldSaveV2();
    if (!sys.firstDraftAttunementConsumed && save.hubAttunementTag && hasCodexMilestone(save, 'hub_attunement') && fantasyTags.includes(save.hubAttunementTag)) {
      mult *= 1.5;
    }
  }
  return +mult.toFixed(4);
}

export const markFirstDraftAttunementConsumed = (world: World): void => {
  ensureSystemicState(world).firstDraftAttunementConsumed = true;
};

/**
 * Extends first-draft attunement: on the first relic draft/chest of any run, deterministically
 * (`world.rngs.loot`) guarantees >= 1 offered relic shares a Fantasy tag with the equipped starting
 * weapon so the player can activate a Tier-2 Synergy immediately, while respecting Hub Attunement.
 */
export function applyFirstDraftAttunement(
  world: World,
  player: PlayerEntity,
  pool: readonly RelicDefinition[],
): RelicDefinition[] {
  const sys = ensureSystemicState(world);
  if (sys.firstDraftAttunementConsumed || pool.length === 0) return [];
  const equippedId = player.activeWeapon ?? player.unlockedWeapons[0];
  const baseTags = equippedId ? WEAPON_META_MAP[equippedId].fantasyTags : WEAPON_META_MAP.flick.fantasyTags;
  const weaponTags: readonly RunFantasyId[] = equippedId
    ? getEffectiveWeaponFantasyTags(world, player.slot, equippedId, baseTags)
    : baseTags;
  const save = getCachedWorldSaveV2();
  const attunedTag =
    save.hubAttunementTag && hasCodexMilestone(save, 'hub_attunement') ? save.hubAttunementTag : undefined;

  const weaponMatches = pool.filter((def) =>
    resolveRelicFantasyTags(def.id, def.tags).some((t) => weaponTags.includes(t)),
  );
  const bothMatches = attunedTag
    ? weaponMatches.filter((def) => resolveRelicFantasyTags(def.id, def.tags).includes(attunedTag))
    : [];

  if (bothMatches.length > 0) {
    return [world.rngs.loot.pick(bothMatches)];
  }
  const guaranteed: RelicDefinition[] = [];
  if (weaponMatches.length > 0) {
    guaranteed.push(world.rngs.loot.pick(weaponMatches));
  }
  if (attunedTag) {
    const attunedMatches = pool.filter(
      (def) =>
        !guaranteed.some((g) => g.id === def.id) &&
        resolveRelicFantasyTags(def.id, def.tags).includes(attunedTag),
    );
    if (attunedMatches.length > 0) {
      guaranteed.push(world.rngs.loot.pick(attunedMatches));
    }
  }
  return guaranteed;
}

/** Grants a Smuggled Relic adding +1 rank to 2 distinct Fantasies simultaneously (Catalyst bridge). */
export function grantSmuggledRelic(
  world: World,
  player: PlayerEntity,
  opts?: { pair?: readonly [RunFantasyId, RunFantasyId]; sourceFactionId?: RpgFactionId },
): SmuggledRelicPair {
  const sys = ensureSystemicState(world);
  let chosenPair: [RunFantasyId, RunFantasyId];
  if (opts?.pair && opts.pair[0] !== opts.pair[1]) {
    chosenPair = [opts.pair[0], opts.pair[1]];
  } else {
    const fam = opts?.sourceFactionId ? FACTION_FANTASY_FAMILIES[opts.sourceFactionId] : null;
    const preferred = fam ? CATALYST_CATALOG.filter((c) => fam.includes(c.pair[0]) || fam.includes(c.pair[1])) : CATALYST_CATALOG;
    const cat = world.rngs.loot.pick(preferred.length > 0 ? preferred : CATALYST_CATALOG);
    chosenPair = [cat.pair[0], cat.pair[1]];
  }
  const fA = RUN_FANTASY_MAP[chosenPair[0]];
  const fB = RUN_FANTASY_MAP[chosenPair[1]];
  const relic: SmuggledRelicPair = {
    id: `smuggled_${chosenPair[0]}_${chosenPair[1]}_${sys.smuggledRelics.length + 1}`,
    name: `Contrabando: ${fA.name} × ${fB.name}`,
    pair: chosenPair,
    ...(opts?.sourceFactionId ? { sourceFactionId: opts.sourceFactionId } : {}),
  };
  sys.smuggledRelics.push(relic);
  markPlayerSynergiesDirty(world, player.slot);
  evaluatePlayerSynergies(world, player, { recordCodex: true, announceChanges: true, force: true });
  const suffix = opts?.sourceFactionId ? ` (${RPG_FACTION_META[opts.sourceFactionId].shortName})` : '';
  world.spawnFloatingText(player.x, player.y - 44, `✦ CONTRABANDO${suffix}: +1 ${fA.glyph} / +1 ${fB.glyph}`, '#c084fc', 'callout', 1.18);
  return relic;
}

export function getSmuggledRelicFantasyBonus(world: World, fantasyId: RunFantasyId): number {
  const list = world.runtime.systemic?.smuggledRelics;
  if (!list || list.length === 0) return 0;
  let bonus = 0;
  for (let i = 0; i < list.length; i++) if (list[i].pair[0] === fantasyId || list[i].pair[1] === fantasyId) bonus += 1;
  return bonus;
}

export function purchaseHubSmuggledStash(world: World): { ok: boolean; relic?: SmuggledRelicPair; reason?: string } {
  const save = getCachedWorldSaveV2();
  if (!hasCodexMilestone(save, 'hub_smuggled_stash')) return { ok: false, reason: 'Requiere 36 entradas en el Códice Vivo.' };
  const cost = Math.round(HUB_SMUGGLED_STASH_COST_SHARDS * getHubServiceCostMultiplier(world.rpgProfile, 'abyss_scavengers'));
  if (save.securedShards >= cost) save.securedShards -= cost;
  else if (world.shards >= cost) world.shards -= cost;
  else return { ok: false, reason: `Requiere ${cost} AU asegurados.` };
  save.smuggledStashPurchases = (save.smuggledStashPurchases ?? 0) + 1;
  updateCachedWorldSaveV2(save);
  return { ok: true, relic: grantSmuggledRelic(world, world.getLocalPlayer()) };
}

/** T3 Channel Interrupt Payoff: trims -1.5s off [Q]/[C] CD and triggers `mp_cycle` / `parry_riposte`. */
export function onT3ChannelInterruptedSystemic(
  world: World,
  interrupter: PlayerEntity | null,
): { cdTrimmedSec: number; triggeredMpCycle: boolean; triggeredParryRiposte: boolean } {
  if (!interrupter || interrupter.hp <= 0) return { cdTrimmedSec: 0, triggeredMpCycle: false, triggeredParryRiposte: false };
  interrupter.abilityCooldownTimer = Math.max(0, interrupter.abilityCooldownTimer - T3_INTERRUPT_COOLDOWN_TRIM_SEC);
  interrupter.classSkillCooldownTimer = Math.max(0, (interrupter.classSkillCooldownTimer ?? 0) - T3_INTERRUPT_COOLDOWN_TRIM_SEC);
  const rt = evaluatePlayerSynergies(world, interrupter, { recordCodex: false });
  let triggeredMpCycle = false;
  let triggeredParryRiposte = false;
  if (rt.tiers.mp_cycle >= 2) {
    rt.mpCycleArmed = true;
    onMpCycleCompleted(world, interrupter, rt);
    triggeredMpCycle = true;
  }
  if (rt.tiers.parry_riposte >= 2) {
    rt.riposteBuffTimer = Math.max(rt.riposteBuffTimer, SYNERGY_COMBAT_VALUES.parryRiposteWindowSec);
    advancePeakMomentCharge(world, interrupter, 'parry_riposte', 1);
    triggeredParryRiposte = true;
  }
  onCrucibleParryOrT3Interrupt(world, interrupter, 't3_interrupt');
  triggerVoltaicConduitPulse(world, interrupter.x, interrupter.y, 't3_interrupt', interrupter.slot, 160);
  triggerCorruptionClarityRelief(world);
  if (interrupter.slot === world.localSlot) completeOnboardingCue(world, 'first_t3_interrupt');
  return { cdTrimmedSec: T3_INTERRUPT_COOLDOWN_TRIM_SEC, triggeredMpCycle, triggeredParryRiposte };
}
