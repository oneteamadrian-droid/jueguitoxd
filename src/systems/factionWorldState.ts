/**
 * Faction-Reactive Living World & Hub State (`Aliado >= 40`, `Favorito >= 80`, `Rivalidad <= -25`):
 * - Aliado (>= 40): -20% Hub service cost for that faction + Sector A field `npc_hub` supply/contract
 *   + faction banners & lanterns in Hub and Sector A.
 * - Favorito (>= 80): unlocks 1 free `Bendición de Salida` before crossing `expedition_portal`
 *   + dominant faction Hub lighting tint + 1-line reactive dialogue.
 * - Rivalidad (<= -25): 35% deterministic chance (`world.rngs.ai`) for 1 encounter in Sector B/C
 *   or Stage 2-4 to add a Faction Rival Hunter Elite dropping exclusive faction loot + HUD alert.
 * - Exposes `FactionWorldVisualState` for `IGameRenderer` Canvas2D + PixiJS 64x64 parity.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { applyFactionStandingDelta } from '../core/rpg/campaignAndContracts';
import { updateCachedRpgProfile } from '../core/rpg/rpgPersistence';
import { getCachedWorldSaveV2 } from '../core/save/worldSaveStore';
import { CRUCIBLE_REGION_1_ID, VOLTAIC_SANCTUM_2_ID } from '../core/save/worldSaveTypes';
import {
  RPG_FACTION_IDS,
  RPG_FACTION_META,
  type RpgFactionId,
  type RpgProfileV4,
} from '../data/rpgCore';
import { RELIC_CATALOG } from '../data/relics';
import type { EnemyEntity } from '../core/types';
import type { World } from '../core/World';
import { createEnemy } from '../entities/Enemy';
import { assignRuleEliteAffix } from './enemyAI/ruleEliteAffixes';
import { stackExtraEliteAffixes } from './riftPressureRuntime';
import { ensureSafeSpawnClearance } from './encounterDirector';
import { grantRelic } from './RelicSystem';
import { grantSmuggledRelic } from './systemicInterconnect';
import { isCrucibleFactionWarfareActive } from './crucibleRuntime';

export const FACTION_ALLY_THRESHOLD = 40 as const;
export const FACTION_FAVORITE_THRESHOLD = 80 as const;
export const FACTION_RIVAL_THRESHOLD = -25 as const;
export const FACTION_ALLY_HUB_DISCOUNT_PCT = 0.2 as const;
export const FACTION_RIVAL_HUNTER_CHANCE = 0.35 as const;
export const FACTION_RIVAL_ALERT_TEXT = 'Patrulla rival detectada' as const;

export interface FactionWorldRuntimeState {
  claimedDepartureBlessing: boolean;
  activeDepartureBlessingFactionId: RpgFactionId | null;
  rivalHunterTriggeredThisRun: boolean;
  rivalHunterForcedNextEncounter: boolean;
  rivalHunterAlertTimer: number;
  rivalHunterAlertFactionId: RpgFactionId | null;
  sectorASupplyClaimed: boolean;
  forgeDiscountPct: number;
  shrineCostDiscountPct: number;
}

export interface FactionBannerVisual {
  readonly factionId: RpgFactionId;
  readonly label: string;
  readonly glyph: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
}

export interface FactionLanternVisual {
  readonly factionId: RpgFactionId;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface SectorAFieldNpcVisual {
  readonly active: boolean;
  readonly factionId: RpgFactionId;
  readonly name: string;
  readonly glyph: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly dialogue: string;
  readonly supplyAvailable: boolean;
}

/** Read-only backend-agnostic faction visual state exposed via `IGameRenderer.getFactionWorldVisualState?()`. */
export interface FactionWorldVisualState {
  readonly alliedFactionIds: readonly RpgFactionId[];
  readonly favoriteFactionIds: readonly RpgFactionId[];
  readonly rivalFactionIds: readonly RpgFactionId[];
  readonly dominantFactionId: RpgFactionId | null;
  readonly hubLightingTint: { readonly color: string; readonly alpha: number } | null;
  readonly hubDialogueLine: string | null;
  readonly banners: readonly FactionBannerVisual[];
  readonly lanterns: readonly FactionLanternVisual[];
  readonly sectorAFieldNpc: SectorAFieldNpcVisual | null;
  readonly departureBlessingAvailable: boolean;
  readonly rivalAlertText: string | null;
  readonly conqueredRegionBanners?: readonly {
    readonly regionId: string;
    readonly label: string;
    readonly color: string;
    readonly x: number;
    readonly y: number;
  }[];
}

export interface FactionWorldSummary {
  readonly alliedFactionIds: readonly RpgFactionId[];
  readonly favoriteFactionIds: readonly RpgFactionId[];
  readonly rivalFactionIds: readonly RpgFactionId[];
  readonly dominantFactionId: RpgFactionId | null;
  readonly departureBlessingAvailable: boolean;
  readonly hubLightingTint: { readonly color: string; readonly alpha: number } | null;
  readonly hubDialogueLine: string | null;
}

const FACTION_FAVORITE_DIALOGUE: Readonly<Record<RpgFactionId, string>> = {
  iron_forge: 'Forja Férrea: «Tus golpes honran el yunque; lleva nuestra bendición al frente.»',
  sigil_conclave: 'Cónclave Sigilista: «Los sellos de Amarra resuenan contigo; parte con nuestro favor.»',
  abyss_scavengers: 'Carroñeros del Abismo: «El botín del páramo ya lleva tu marca; toma ventaja al salir.»',
};

const FACTION_FIELD_NPC_NAME: Readonly<Record<RpgFactionId, string>> = {
  iron_forge: 'Enlace de la Forja',
  sigil_conclave: 'Vigía del Cónclave',
  abyss_scavengers: 'Batidor Carroñero',
};

const FACTION_HUNTER_CONFIG: Readonly<
  Record<RpgFactionId, { archetype: 'phase_stalker' | 'aegis_lancer' | 'cinder_mortar'; affix: 'death_echo' | 'rotating_aegis' | 'prismatic_link' }>
> = {
  iron_forge: { archetype: 'aegis_lancer', affix: 'rotating_aegis' },
  sigil_conclave: { archetype: 'cinder_mortar', affix: 'prismatic_link' },
  abyss_scavengers: { archetype: 'phase_stalker', affix: 'death_echo' },
};

export function createDefaultFactionWorldState(): FactionWorldRuntimeState {
  return {
    claimedDepartureBlessing: false,
    activeDepartureBlessingFactionId: null,
    rivalHunterTriggeredThisRun: false,
    rivalHunterForcedNextEncounter: false,
    rivalHunterAlertTimer: 0,
    rivalHunterAlertFactionId: null,
    sectorASupplyClaimed: false,
    forgeDiscountPct: 0,
    shrineCostDiscountPct: 0,
  };
}

export function ensureFactionWorldState(world: World): FactionWorldRuntimeState {
  if (!world.runtime.factionWorld) {
    world.runtime.factionWorld = createDefaultFactionWorldState();
  }
  return world.runtime.factionWorld;
}

export function getCoreFactionRep(profile: RpgProfileV4, factionId: RpgFactionId): number {
  const coreRep = profile.factions?.[factionId];
  if (typeof coreRep === 'number' && Number.isFinite(coreRep)) return coreRep;
  const rankRep = profile.factionRanks?.[factionId]?.reputation;
  return typeof rankRep === 'number' && Number.isFinite(rankRep) ? rankRep : 0;
}

/** Pure evaluator for Aliado (>= 40), Favorito (>= 80), Rivalidad (<= -25), dominant faction, tint & dialogue. */
export function computeFactionWorldSummary(
  profile: RpgProfileV4,
  state?: Partial<FactionWorldRuntimeState> | null,
): FactionWorldSummary {
  const allied: RpgFactionId[] = [];
  const favorite: RpgFactionId[] = [];
  const rival: RpgFactionId[] = [];

  let dominantFactionId: RpgFactionId | null = null;
  let highestRep = -Infinity;

  for (let i = 0; i < RPG_FACTION_IDS.length; i++) {
    const id = RPG_FACTION_IDS[i];
    const rep = getCoreFactionRep(profile, id);
    if (rep >= FACTION_ALLY_THRESHOLD) allied.push(id);
    if (rep >= FACTION_FAVORITE_THRESHOLD) favorite.push(id);
    if (rep <= FACTION_RIVAL_THRESHOLD) rival.push(id);
    if (rep >= FACTION_ALLY_THRESHOLD && rep > highestRep) {
      highestRep = rep;
      dominantFactionId = id;
    }
  }

  const hasFavorite = favorite.length > 0 && dominantFactionId !== null;
  const domMeta = dominantFactionId ? RPG_FACTION_META[dominantFactionId] : null;
  const departureBlessingAvailable = hasFavorite && !(state?.claimedDepartureBlessing ?? false);

  return {
    alliedFactionIds: allied,
    favoriteFactionIds: favorite,
    rivalFactionIds: rival,
    dominantFactionId,
    departureBlessingAvailable,
    hubLightingTint: hasFavorite && domMeta ? { color: domMeta.accentColor, alpha: 0.14 } : null,
    hubDialogueLine: hasFavorite && dominantFactionId ? FACTION_FAVORITE_DIALOGUE[dominantFactionId] : null,
  };
}

/** Aliado (>= 40 rep) grants -20% Hub service cost for that faction. */
export function getHubServiceCostMultiplier(profile: RpgProfileV4, factionId: RpgFactionId): number {
  return getCoreFactionRep(profile, factionId) >= FACTION_ALLY_THRESHOLD
    ? +(1 - FACTION_ALLY_HUB_DISCOUNT_PCT).toFixed(2)
    : 1.0;
}

/** Applies faction standing change cleanly to both `factions` and `factionRanks` and persists profile cache. */
export function adjustCoreFactionReputation(
  world: World,
  factionId: RpgFactionId,
  delta: number,
  repMultiplier = 1,
): number {
  const scaled = Math.round(delta * (delta > 0 ? repMultiplier : 1));
  const updated = applyFactionStandingDelta(world.rpgProfile, factionId, scaled);
  world.rpgProfile = updateCachedRpgProfile(updated);
  return getCoreFactionRep(world.rpgProfile, factionId);
}

/** Favorito (>= 80 rep): claims 1 free Bendición de Salida before crossing `expedition_portal`. */
export function claimDepartureBlessing(world: World): {
  ok: boolean;
  factionId?: RpgFactionId;
  label?: string;
} {
  const fw = ensureFactionWorldState(world);
  const summary = computeFactionWorldSummary(world.rpgProfile, fw);
  if (!summary.departureBlessingAvailable || !summary.dominantFactionId) {
    return { ok: false };
  }
  const fId = summary.dominantFactionId;
  fw.claimedDepartureBlessing = true;
  fw.activeDepartureBlessingFactionId = fId;

  for (const p of world.livingPlayers()) {
    if (fId === 'iron_forge') {
      p.stats.maxHp += 1;
      p.maxHp = p.stats.maxHp;
      p.hp = Math.min(p.maxHp, p.hp + 1);
      p.trailHp = Math.max(p.trailHp, p.hp);
    } else if (fId === 'sigil_conclave') {
      p.stats.maxMana += 20;
      p.maxMana = p.stats.maxMana;
      p.mana = p.maxMana;
    } else {
      world.shards += 65;
    }
  }
  const label = `✦ BENDICIÓN: ${RPG_FACTION_META[fId].shortName}`;
  const local = world.getLocalPlayer();
  world.spawnFloatingText(local.x, local.y - 44, label, RPG_FACTION_META[fId].accentColor, 'callout', 1.18);
  return { ok: true, factionId: fId, label };
}

/** Aliado (>= 40 rep): Sector A field `npc_hub` quick supply/contract interaction. */
export function claimSectorAFieldSupply(world: World): {
  ok: boolean;
  factionId?: RpgFactionId;
  message: string;
} {
  const fw = ensureFactionWorldState(world);
  const summary = computeFactionWorldSummary(world.rpgProfile, fw);
  if (!summary.dominantFactionId) {
    return { ok: false, message: 'Requiere Rango Aliado (≥ 40 rep) con una facción.' };
  }
  if (fw.sectorASupplyClaimed) {
    return { ok: false, message: 'Suministro de campaña ya reclamado en esta salida.' };
  }
  fw.sectorASupplyClaimed = true;
  world.shards += 50;
  for (const p of world.livingPlayers()) {
    p.mana = p.maxMana;
  }
  const meta = RPG_FACTION_META[summary.dominantFactionId];
  const local = world.getLocalPlayer();
  world.spawnFloatingText(local.x, local.y - 40, `${meta.glyph} SUMINISTRO ALIADO (+50 AU)`, meta.accentColor, 'callout', 1.12);
  return { ok: true, factionId: summary.dominantFactionId, message: `${meta.shortName}: +50 AU y recarga de MP.` };
}

/**
 * Rivalidad (<= -25 rep): 35% deterministic chance (`world.rngs.ai`) for 1 encounter in Sector B/C
 * or Stage 2-4 to inject a Faction Rival Hunter Elite dropping exclusive faction loot + HUD alert.
 */
export function maybeInjectRivalHunterElite(
  world: World,
  context: 'sector_b' | 'sector_c' | 'stage_2_4',
): EnemyEntity | null {
  const fw = ensureFactionWorldState(world);
  const warfareActive = isCrucibleFactionWarfareActive(world);
  if (!warfareActive && fw.rivalHunterTriggeredThisRun && !fw.rivalHunterForcedNextEncounter) return null;

  const summary = computeFactionWorldSummary(world.rpgProfile, fw);
  const rivalIds = summary.rivalFactionIds;
  if (!warfareActive && rivalIds.length === 0 && !fw.rivalHunterForcedNextEncounter) return null;

  const forced = fw.rivalHunterForcedNextEncounter || warfareActive;
  if (!forced && !world.rngs.ai.chance(FACTION_RIVAL_HUNTER_CHANCE)) {
    return null;
  }

  const spawnCount = warfareActive ? 2 : 1;
  let firstHunter: EnemyEntity | null = null;
  let chosenFaction: RpgFactionId = RPG_FACTION_IDS[0];
  for (let h = 0; h < spawnCount; h++) {
    chosenFaction = rivalIds.length > 0 ? world.rngs.ai.pick(rivalIds) : world.rngs.ai.pick(RPG_FACTION_IDS);
    const cfg = FACTION_HUNTER_CONFIG[chosenFaction];
    const activePlayers = world.livingPlayers();
    const basePos = world.room.enemySpawns[h % Math.max(1, world.room.enemySpawns.length)] ?? {
      x: world.room.width * 0.5 + h * 72,
      y: world.room.height * 0.25,
    };
    const safePos = ensureSafeSpawnClearance(world.room, basePos, activePlayers);
    const hunter = createEnemy(world.allocId(), cfg.archetype, safePos, Math.max(2, world.room.floorNumber), world.rngs.ai, {
      isElite: true,
      ruleAffixes: [cfg.affix],
      noHpBloat: true,
      playerCount: world.playerCount,
    });
    assignRuleEliteAffix(hunter, cfg.affix);
    stackExtraEliteAffixes(world, hunter);
    hunter.rivalFactionId = chosenFaction;
    world.enemies.push(hunter);
    if (!firstHunter) firstHunter = hunter;
  }

  fw.rivalHunterTriggeredThisRun = true;
  fw.rivalHunterForcedNextEncounter = false;
  fw.rivalHunterAlertTimer = 4.5;
  fw.rivalHunterAlertFactionId = chosenFaction;

  const meta = RPG_FACTION_META[chosenFaction];
  world.relicBanner = {
    title: `⚠ ${FACTION_RIVAL_ALERT_TEXT.toUpperCase()}`,
    subtitle: `Cazador Élite de ${meta.name} (${context}) — botín exclusivo de facción`,
    accentColor: '#f43f5e',
    kind: 'synergy',
    life: 3.6,
    maxLife: 3.6,
  };
  return firstHunter;
}

/** Drops exclusive faction loot when a Faction Rival Hunter Elite is defeated. */
export function onRivalHunterKilled(world: World, enemy: EnemyEntity): boolean {
  if (!enemy.rivalFactionId) return false;
  const meta = RPG_FACTION_META[enemy.rivalFactionId];
  world.shards += 75;
  const rarePool = RELIC_CATALOG.filter((r) => r.rarity === 'rare' || r.rarity === 'epic');
  if (rarePool.length > 0) {
    const picked = world.rngs.loot.pick(rarePool);
    grantRelic(world, world.getLocalPlayer(), picked.id);
  }
  grantSmuggledRelic(world, world.getLocalPlayer(), { sourceFactionId: enemy.rivalFactionId });
  world.spawnFloatingText(enemy.x, enemy.y - 36, `★ BOTÍN RIVAL (${meta.shortName}) +75 AU`, meta.accentColor, 'callout', 1.2);
  return true;
}

export function tickFactionWorldRuntime(world: World, dt: number): void {
  const fw = world.runtime.factionWorld;
  if (!fw) return;
  if (fw.rivalHunterAlertTimer > 0) {
    fw.rivalHunterAlertTimer = Math.max(0, fw.rivalHunterAlertTimer - dt);
  }
}

/** Builds backend-agnostic faction visual state for Canvas2D & PixiJS 64x64 parity. */
export function buildFactionWorldVisualState(world: World): FactionWorldVisualState {
  const fw = world.runtime.factionWorld;
  const summary = computeFactionWorldSummary(world.rpgProfile, fw);
  const inHub = Boolean(world.runtime.cityHub);
  const activeSector = world.runtime.worldRegion?.activeSectorId;
  const inSectorA = activeSector === 'sector_a' || activeSector === 'outpost_gate';
  const worldSave = getCachedWorldSaveV2();
  const conqueredRegionBanners: Array<{ regionId: string; label: string; color: string; x: number; y: number }> = [];
  if (inHub && worldSave.conqueredRegions.includes(CRUCIBLE_REGION_1_ID)) {
    conqueredRegionBanners.push({ regionId: CRUCIBLE_REGION_1_ID, label: '♛ CRISOL CONQUISTADO', color: '#fde047', x: 640, y: 118 });
  }
  if (inHub && worldSave.conqueredRegions.includes(VOLTAIC_SANCTUM_2_ID)) {
    conqueredRegionBanners.push({ regionId: VOLTAIC_SANCTUM_2_ID, label: '⚡ ACTO II · SAGRARIO CONQUISTADO', color: '#38bdf8', x: 920, y: 118 });
  }

  const banners: FactionBannerVisual[] = [];
  const lanterns: FactionLanternVisual[] = [];

  if (inHub || inSectorA) {
    const baseY = inHub ? 176 : 210;
    const baseXs = inHub ? [310, 640, 970] : [480, 768, 1056];
    for (let i = 0; i < summary.alliedFactionIds.length; i++) {
      const fId = summary.alliedFactionIds[i];
      const meta = RPG_FACTION_META[fId];
      const bx = baseXs[i % baseXs.length];
      banners.push({ factionId: fId, label: meta.shortName, glyph: meta.glyph, color: meta.accentColor, x: bx, y: baseY });
      lanterns.push({ factionId: fId, color: meta.accentColor, x: bx, y: baseY + 34, radius: 135 });
    }
  }

  let sectorAFieldNpc: SectorAFieldNpcVisual | null = null;
  if (summary.dominantFactionId && (inSectorA || inHub)) {
    const fId = summary.dominantFactionId;
    const meta = RPG_FACTION_META[fId];
    sectorAFieldNpc = {
      active: inSectorA,
      factionId: fId,
      name: FACTION_FIELD_NPC_NAME[fId],
      glyph: meta.glyph,
      color: meta.accentColor,
      x: 1024,
      y: 320,
      dialogue: summary.hubDialogueLine ?? `${meta.shortName}: Suministros de campaña listos.`,
      supplyAvailable: !(fw?.sectorASupplyClaimed ?? false),
    };
  }

  return {
    alliedFactionIds: summary.alliedFactionIds,
    favoriteFactionIds: summary.favoriteFactionIds,
    rivalFactionIds: summary.rivalFactionIds,
    dominantFactionId: summary.dominantFactionId,
    hubLightingTint: summary.hubLightingTint,
    hubDialogueLine: summary.hubDialogueLine,
    banners,
    lanterns,
    sectorAFieldNpc,
    departureBlessingAvailable: summary.departureBlessingAvailable,
    rivalAlertText: fw && fw.rivalHunterAlertTimer > 0 ? FACTION_RIVAL_ALERT_TEXT : null,
    ...(conqueredRegionBanners.length > 0 ? { conqueredRegionBanners } : {}),
  };
}
