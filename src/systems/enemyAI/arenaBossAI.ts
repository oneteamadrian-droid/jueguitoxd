/**
 * 3-Phase Dynamic Arena Boss AI & Systemic Arena Transformations:
 * - `crucible_architect` (El Maestro de Hornada — Sector C World Boss / Stage 3-5):
 *   P1 (100-65%): 4 slag pillars (block T2 molten beam; shatter -> 3 derived shards) + T1 sweeping arcs.
 *   P2 (65-30%): perimeter flames + T3 1.5s Recarga de Horno + 2 adds; T3 interrupt clears flames 4s & Exposes +40% 3s.
 *   P3 (<30%): T1->T2->T2 dash-slash + 0.9s Death Echo; Parry triggers 75ms hitstop, 3s stagger, +25 MP party-wide.
 * - `rift_weaver` (La Tejedora de Mareas — Incursion / Expedition Boss):
 *   P1 (100-65%): alternating shallow_water quadrants (Vapor Conductor) + bouncing T1 orbs + dash-through MP rings.
 *   P2 (65-30%): 2 Conduit Pylons (50% DR); destroying both or interrupting T3 Colapso de Red (1.4s) deals 12% max-HP backlash.
 *   P3 (<30%): central void pull vortex (5.5s CD, 1.2s pull) + staggered T2 radial lances (< 350ms max-2 T2 cap).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { recordCodexDiscovery } from '../../core/codex';
import { computeBossEnemyHpScale, resolveWorldDifficultyContext } from '../../core/difficultyCurve';
import { getCachedWorldSaveV2, recordRegionConquered, recordWeaponMasteryKill, syncWorldSaveFromLiveWorld, updateCachedWorldSaveV2 } from '../../core/save/worldSaveStore';
import { CRUCIBLE_REGION_1_ID, VOLTAIC_SANCTUM_2_ID } from '../../core/save/worldSaveTypes';
import { getWorldCampaignContext } from '../../core/rpg/campaignAndContracts';
import type { BossPhase, EnemyEntity, PlayerEntity, Vec2, WeaponId } from '../../core/types';
import type { World } from '../../core/World';
import { ARENA_BOSS_MAP, ARENA_BOSS_PARAMS, type ArenaBossId } from '../../data/arenaBosses';
import { BOSS_PHASE_FLASH_SEC, BOSS_PHASE_TRANSITION_SEC, BOSS_TAUNT_DURATION_SEC } from '../../data/bosses';
import { NEW_ARCHETYPE_PARAMS } from '../../data/enemyArchetypesNew';
import { createEnemy } from '../../entities/Enemy';
import { ensureSafeSpawnClearance } from '../encounterDirector';
import { emitCoverShrapnel, grantSmuggledRelic, type SmuggledRelicPair } from '../systemicInterconnect';
import { armHeldBossTelegraph, bossRestMult, bossSpeedLeft, isKneeling } from '../bossBreaking';
import { armUnifiedEnemyTelegraph, scheduleFairT2ImpactDelay } from '../telegraphSystem';
import {
  damageAetherSovereignPhaseNode,
  enterAetherSovereignPhase,
  initAetherSovereignState,
  onAetherSovereignParryCounter,
  releaseAetherSovereignAttack,
  startAetherSovereignWindup,
  tickAetherSovereignArena,
  triggerAetherSovereignShortCircuit,
} from './voltaicCombatAI';

export interface ArenaSlagPillar { id: number; x: number; y: number; radius: number; hp: number; maxHp: number; broken: boolean; }
export interface ArenaConduitPylon { id: number; x: number; y: number; radius: number; hp: number; maxHp: number; active: boolean; overloaded: boolean; }
export interface ArenaBossRuntimeState {
  bossEntityId: number; bossId: ArenaBossId; phase: BossPhase;
  slagPillars: ArenaSlagPillar[]; perimeterFlamesActive: boolean; perimeterClearTimer: number; perimeterDamageTick: number;
  bossExposedTimer: number; bossExposedMult: number; p3ComboStep: 0 | 1 | 2 | 3;
  floodedQuadrantParity: 0 | 1; floodSwapTimer: number; conduitPylons: ArenaConduitPylon[];
  vortexCooldown: number; vortexActiveTimer: number; vortexX: number; vortexY: number; vortexRadius: number;
  lastDefeatHitstopMs: number; lastParryHitstopMs: number; lastDefeatedBossId: ArenaBossId | null;
}

export const getActiveArenaBossState = (world: World): ArenaBossRuntimeState | null => world.runtime.arenaBoss ?? null;
export function isArenaBossEntity(world: World, enemy: EnemyEntity | null | undefined): ArenaBossId | null {
  const st = enemy?.isBoss ? world.runtime.arenaBoss : null;
  return st && enemy && st.bossEntityId === enemy.id ? st.bossId : null;
}

function buildSlagPillars(world: World): ArenaSlagPillar[] {
  const cx = world.room.width * 0.5; const cy = world.room.height * 0.5;
  const ox = Math.min(240, world.room.width * 0.22); const oy = Math.min(155, world.room.height * 0.22);
  const { slagPillarHp: hp, slagPillarRadius: radius } = ARENA_BOSS_PARAMS.crucible;
  return [{ x: cx - ox, y: cy - oy }, { x: cx + ox, y: cy - oy }, { x: cx - ox, y: cy + oy }, { x: cx + ox, y: cy + oy }]
    .map((pt) => ({ id: world.allocId(), x: Math.round(pt.x), y: Math.round(pt.y), radius, hp, maxHp: hp, broken: false }));
}

function buildConduitPylons(world: World): ArenaConduitPylon[] {
  const cx = world.room.width * 0.5; const cy = world.room.height * 0.5; const ox = Math.min(260, world.room.width * 0.25);
  const { pylonHp: hp, pylonRadius: radius } = ARENA_BOSS_PARAMS.riftWeaver;
  return [
    { id: world.allocId(), x: Math.round(cx - ox), y: Math.round(cy), radius, hp, maxHp: hp, active: true, overloaded: false },
    { id: world.allocId(), x: Math.round(cx + ox), y: Math.round(cy), radius, hp, maxHp: hp, active: true, overloaded: false },
  ];
}

export function spawnArenaBoss(world: World, bossId: ArenaBossId, pos?: Vec2, roomNumber = Math.max(1, world.room.floorNumber)): EnemyEntity {
  const def = ARENA_BOSS_MAP[bossId];
  const diff = resolveWorldDifficultyContext(world);
  const boss = createEnemy(world.allocId(), 'boss', pos ?? { x: world.room.width * 0.5, y: Math.max(180, world.room.height * 0.3) }, diff.stageIndex, world.rngs.ai, {
    bossArchetype: bossId === 'crucible_architect' ? 'sigil_oracle' : bossId === 'aether_sovereign' ? 'voltaic_judge' : 'abyss_architect',
    bossName: def.name, hasShield: false, playerCount: world.playerCount,
    actOrder: diff.actOrder, stageIndex: diff.stageIndex, roomStepFromEntry: diff.roomStepFromEntry,
  });
  boss.maxHp = Math.round(def.baseHp * computeBossEnemyHpScale(diff.actOrder, diff.stageIndex));
  void roomNumber;
  boss.hp = boss.maxHp; boss.radius = def.radius; boss.baseSpeed = def.baseSpeed; boss.speed = def.baseSpeed;
  boss.shield = 0; boss.maxShield = 0; boss.bossPhase = 1; boss.attackCooldown = 0.7;
  world.runtime.arenaBoss = {
    bossEntityId: boss.id, bossId, phase: 1,
    slagPillars: bossId === 'crucible_architect' ? buildSlagPillars(world) : [],
    perimeterFlamesActive: false, perimeterClearTimer: 0, perimeterDamageTick: 0,
    bossExposedTimer: 0, bossExposedMult: ARENA_BOSS_PARAMS.crucible.t3InterruptExposeMult, p3ComboStep: 0,
    floodedQuadrantParity: 0, floodSwapTimer: ARENA_BOSS_PARAMS.riftWeaver.floodSwapIntervalSec, conduitPylons: [],
    vortexCooldown: ARENA_BOSS_PARAMS.riftWeaver.vortexCooldownSec, vortexActiveTimer: 0,
    vortexX: world.room.width * 0.5, vortexY: world.room.height * 0.5, vortexRadius: ARENA_BOSS_PARAMS.riftWeaver.vortexRadiusPx,
    lastDefeatHitstopMs: 0, lastParryHitstopMs: 0, lastDefeatedBossId: null,
  };
  if (bossId === 'aether_sovereign') initAetherSovereignState(world);
  world.enemies.push(boss);
  world.encounter.bossTaunt = def.phaseTaunts.intro;
  world.encounter.bossTauntTimer = BOSS_TAUNT_DURATION_SEC;
  world.spawnFloatingText(boss.x, boss.y - boss.radius - 28, `★ ${def.name}`, def.sigilColor, 'warning', 1.32);
  return boss;
}

export function isInRiftWeaverFloodedWater(world: World, x: number, y: number): boolean {
  const st = world.runtime.arenaBoss;
  if (!st || st.bossId !== 'rift_weaver') return false;
  return (((x >= world.room.width * 0.5 ? 1 : 0) + (y >= world.room.height * 0.5 ? 1 : 0)) % 2) === st.floodedQuadrantParity;
}

export function getArenaBossDamageMultiplier(world: World, enemy: EnemyEntity): number {
  const st = world.runtime.arenaBoss;
  if (!st || st.bossEntityId !== enemy.id) return 1.0;
  let mult = st.bossId === 'rift_weaver' && st.conduitPylons.some((p) => p.active) ? ARENA_BOSS_PARAMS.riftWeaver.pylonBossDamageMult : 1.0;
  if (st.bossExposedTimer > 0) mult *= st.bossExposedMult;
  return +mult.toFixed(4);
}

export function isBeamBlockedBySlagPillar(world: World, x1: number, y1: number, x2: number, y2: number): boolean {
  const st = world.runtime.arenaBoss;
  if (!st || st.slagPillars.length === 0) return false;
  const dx = x2 - x1; const dy = y2 - y1; const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-4) return false;
  for (let i = 0; i < st.slagPillars.length; i++) {
    const p = st.slagPillars[i];
    if (p.broken) continue;
    const t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / lenSq));
    if (Math.hypot(p.x - (x1 + t * dx), p.y - (y1 + t * dy)) <= p.radius + 8) return true;
  }
  return false;
}

function triggerRiftWeaverPylonOverload(world: World, boss: EnemyEntity, st: ArenaBossRuntimeState): number {
  for (let i = 0; i < st.conduitPylons.length; i++) {
    st.conduitPylons[i].active = false; st.conduitPylons[i].overloaded = true; st.conduitPylons[i].hp = 0;
    world.spawnShockwave(st.conduitPylons[i].x, st.conduitPylons[i].y, 92, '#c084fc', 0.34);
  }
  const backlash = Math.max(1, Math.round(boss.maxHp * ARENA_BOSS_PARAMS.riftWeaver.overloadBacklashHpRatio));
  boss.hp = Math.max(1, boss.hp - backlash);
  boss.stunTimer = Math.max(boss.stunTimer ?? 0, 1.8);
  world.spawnShockwave(boss.x, boss.y, 150, '#38bdf8', 0.38);
  world.spawnFloatingText(boss.x, boss.y - boss.radius - 28, `⚡ SOBRECARGA -${backlash} HP (12%)`, '#38bdf8', 'callout', 1.24);
  return backlash;
}

export function damageArenaBossConstruct(world: World, x: number, y: number, radius: number, damage: number): boolean {
  const st = world.runtime.arenaBoss;
  if (!st || damage <= 0) return false;
  if (st.bossId === 'aether_sovereign') {
    return damageAetherSovereignPhaseNode(world, x, y, radius, damage);
  }
  for (let i = 0; i < st.slagPillars.length; i++) {
    const pl = st.slagPillars[i];
    if (pl.broken || Math.hypot(pl.x - x, pl.y - y) > pl.radius + radius) continue;
    pl.hp = Math.max(0, pl.hp - damage);
    if (pl.hp <= 0) {
      pl.broken = true;
      emitCoverShrapnel(world, pl.x, pl.y);
      world.spawnShockwave(pl.x, pl.y, 82, '#f97316', 0.3);
      world.spawnFloatingText(pl.x, pl.y - 26, '✦ ESQUIRLAS DE ESCORIA (×3)', '#fbbf24', 'callout', 1.0);
    }
    return true;
  }
  let hitPylon = false;
  for (let i = 0; i < st.conduitPylons.length; i++) {
    const py = st.conduitPylons[i];
    if (!py.active || Math.hypot(py.x - x, py.y - y) > py.radius + radius) continue;
    py.hp = Math.max(0, py.hp - damage); hitPylon = true;
    if (py.hp <= 0) { py.active = false; py.overloaded = true; world.spawnShockwave(py.x, py.y, 84, '#38bdf8', 0.3); world.spawnFloatingText(py.x, py.y - 26, '✦ PILÓN DESTRUIDO', '#38bdf8', 'callout', 1.04); }
    break;
  }
  if (hitPylon && st.conduitPylons.length > 0 && st.conduitPylons.every((py) => !py.active)) {
    const boss = world.enemies.find((e) => e.id === st.bossEntityId && !e.dying);
    if (boss) triggerRiftWeaverPylonOverload(world, boss, st);
  }
  return hitPylon;
}

export function onArenaBossT3Interrupted(world: World, boss: EnemyEntity): { clearedFlamesSec: number; exposedSec: number; overloadBacklashDmg: number } {
  const st = world.runtime.arenaBoss;
  if (!st || st.bossEntityId !== boss.id) return { clearedFlamesSec: 0, exposedSec: 0, overloadBacklashDmg: 0 };
  if (st.bossId === 'crucible_architect') {
    st.perimeterFlamesActive = false;
    st.perimeterClearTimer = ARENA_BOSS_PARAMS.crucible.t3InterruptFlameClearSec;
    st.bossExposedTimer = ARENA_BOSS_PARAMS.crucible.t3InterruptExposeSec;
    st.bossExposedMult = ARENA_BOSS_PARAMS.crucible.t3InterruptExposeMult;
    (boss.verbState ??= {}).exposedTimer = Math.max(boss.verbState.exposedTimer ?? 0, st.bossExposedTimer);
    world.spawnFloatingText(boss.x, boss.y - boss.radius - 30, '✦ LLAMAS APAGADAS · EXPUESTO +40%', '#22d3ee', 'callout', 1.18);
    return { clearedFlamesSec: st.perimeterClearTimer, exposedSec: st.bossExposedTimer, overloadBacklashDmg: 0 };
  }
  if (st.bossId === 'aether_sovereign') {
    const dmg = triggerAetherSovereignShortCircuit(world, boss, st);
    return { clearedFlamesSec: 0, exposedSec: st.bossExposedTimer, overloadBacklashDmg: dmg };
  }
  return { clearedFlamesSec: 0, exposedSec: 0, overloadBacklashDmg: triggerRiftWeaverPylonOverload(world, boss, st) };
}

export function onArenaBossParryCounter(world: World, boss: EnemyEntity): { hitstopMs: number; staggerSec: number; partyMana: number } {
  const st = world.runtime.arenaBoss;
  if (!st || st.bossEntityId !== boss.id) return { hitstopMs: 0, staggerSec: 0, partyMana: 0 };
  if (st.bossId === 'aether_sovereign') return onAetherSovereignParryCounter(world, boss, st);
  if (st.bossId !== 'crucible_architect') return { hitstopMs: 0, staggerSec: 0, partyMana: 0 };
  const cfg = ARENA_BOSS_PARAMS.crucible;
  st.lastParryHitstopMs = cfg.p3ParryHitstopMs;
  boss.stunTimer = Math.max(boss.stunTimer ?? 0, cfg.p3ParryStaggerSec);
  boss.attackState = 'recovery'; boss.attackTimer = 0.8; boss.telegraphTier = undefined; boss.isHeavyTelegraph = false;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp > 0) world.withPlayer(p, () => world.restoreMana(cfg.p3ParryPartyMana, true));
  }
  world.spawnShockwave(boss.x, boss.y, 170, '#fde047', 0.36);
  world.spawnFloatingText(boss.x, boss.y - boss.radius - 32, `✦ CONTRAGOLPE · +${cfg.p3ParryPartyMana} MP GRUPO`, '#fde047', 'callout', 1.24);
  return { hitstopMs: cfg.p3ParryHitstopMs, staggerSec: cfg.p3ParryStaggerSec, partyMana: cfg.p3ParryPartyMana };
}

export function onArenaBossDefeated(
  world: World, boss: EnemyEntity,
): { hitstopMs: number; masteredWeapon: WeaponId; smuggledRelic: SmuggledRelicPair; codexId: ArenaBossId } | null {
  const st = world.runtime.arenaBoss;
  if (!st || st.bossEntityId !== boss.id) return null;
  const def = ARENA_BOSS_MAP[st.bossId];
  const actor = world.player;
  st.lastDefeatHitstopMs = def.defeatHitstopMs; st.lastDefeatedBossId = st.bossId;
  st.perimeterFlamesActive = false; st.vortexActiveTimer = 0;
  for (let i = 0; i < st.conduitPylons.length; i++) st.conduitPylons[i].active = false;
  const save = getCachedWorldSaveV2();
  recordWeaponMasteryKill(save, actor.activeWeapon, true);
  updateCachedWorldSaveV2(save);
  // In the campaign they stand halfway through an act: beating them conquers nothing.
  const isMidAct = getWorldCampaignContext(world).inCampaignExpedition;
  if (isMidAct) world.runtime.arenaBoss = { ...st, slagPillars: [], conduitPylons: [] };
  else if (st.bossId === 'crucible_architect' && world.runtime.worldRegion?.regionId === CRUCIBLE_REGION_1_ID) {
    if (!world.runtime.worldRegion.unlockedShortcuts.includes('bastion_lift')) {
      world.runtime.worldRegion.unlockedShortcuts.push('bastion_lift');
    }
    recordRegionConquered(CRUCIBLE_REGION_1_ID);
    updateCachedWorldSaveV2(syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2()));
  } else if (st.bossId === 'aether_sovereign') {
    if (world.runtime.worldRegion?.regionId === VOLTAIC_SANCTUM_2_ID && !world.runtime.worldRegion.unlockedShortcuts.includes('spire_elevator')) {
      world.runtime.worldRegion.unlockedShortcuts.push('spire_elevator');
    }
    recordRegionConquered(VOLTAIC_SANCTUM_2_ID);
    updateCachedWorldSaveV2(syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2()));
  }
  recordCodexDiscovery('bosses', st.bossId);
  const smuggledRelic = grantSmuggledRelic(world, actor, { pair: def.smuggledPair, sourceFactionId: def.sourceFactionId });
  return { hitstopMs: def.defeatHitstopMs, masteredWeapon: actor.activeWeapon, smuggledRelic, codexId: st.bossId };
}

function enterArenaBossPhase(world: World, boss: EnemyEntity, st: ArenaBossRuntimeState, nextPhase: 2 | 3): void {
  const def = ARENA_BOSS_MAP[st.bossId];
  boss.bossPhase = nextPhase; st.phase = nextPhase; boss.phaseTransitionTimer = BOSS_PHASE_TRANSITION_SEC;
  boss.attackState = 'idle'; boss.attackTimer = 0; boss.attackCooldown = 0.45; boss.bossPatternIndex = 0; st.p3ComboStep = 0;
  world.bossBeams = [];
  if (st.bossId === 'crucible_architect' && nextPhase === 2) {
    st.perimeterFlamesActive = true; st.perimeterClearTimer = 0;
    armUnifiedEnemyTelegraph(world, boss, 'T3', ARENA_BOSS_PARAMS.crucible.t3FurnaceDurationSec);
    const living = world.livingPlayers();
    const adds: Array<'cinder_mortar' | 'volatile_husk'> = ['cinder_mortar', 'volatile_husk'];
    const diff = resolveWorldDifficultyContext(world);
    for (let i = 0; i < adds.length; i++) {
      const safe = ensureSafeSpawnClearance(world.room, { x: world.room.width * (i === 0 ? 0.25 : 0.75), y: world.room.height * 0.28 }, living);
      world.enemies.push(createEnemy(world.allocId(), adds[i], safe, diff.stageIndex, world.rngs.ai, {
        noHpBloat: true, playerCount: world.playerCount,
        actOrder: diff.actOrder, stageIndex: diff.stageIndex, roomStepFromEntry: diff.roomStepFromEntry,
      }));
    }
  } else if (st.bossId === 'rift_weaver' && nextPhase === 2) {
    st.conduitPylons = buildConduitPylons(world);
    armUnifiedEnemyTelegraph(world, boss, 'T3', ARENA_BOSS_PARAMS.riftWeaver.t3CollapseDurationSec);
  } else if (st.bossId === 'rift_weaver' && nextPhase === 3) {
    st.vortexCooldown = 0.2;
  } else if (st.bossId === 'aether_sovereign') {
    enterAetherSovereignPhase(world, boss, nextPhase);
  }
  const taunt = nextPhase === 2 ? def.phaseTaunts.phase2 : def.phaseTaunts.phase3;
  world.encounter.bossTaunt = taunt; world.encounter.bossTauntTimer = BOSS_TAUNT_DURATION_SEC; world.encounter.bossPhaseFlashTimer = BOSS_PHASE_FLASH_SEC;
  world.spawnShockwave(boss.x, boss.y, 240, def.sigilColor, 0.5);
  world.spawnFloatingText(boss.x, boss.y - boss.radius - 26, `FASE ${nextPhase === 2 ? 'II' : 'III'}`, def.sigilColor, 'warning', 1.38);
  world.bus.emit('bossPhaseChanged', { x: boss.x, y: boss.y, phase: nextPhase, taunt });
}

export function evaluateArenaBossPhaseTransition(world: World, boss: EnemyEntity): boolean {
  const st = world.runtime.arenaBoss;
  if (!st || st.bossEntityId !== boss.id || boss.dying || boss.hp <= 0 || boss.phaseTransitionTimer > 0) return false;
  const [p2, p3] = ARENA_BOSS_MAP[st.bossId].phaseThresholds;
  const ratio = boss.hp / Math.max(1, boss.maxHp);
  if (boss.bossPhase === 1 && ratio <= p2) { enterArenaBossPhase(world, boss, st, 2); return true; }
  if (boss.bossPhase === 2 && ratio <= p3) { enterArenaBossPhase(world, boss, st, 3); return true; }
  return false;
}

export function updateArenaBossAI(
  world: World, boss: EnemyEntity, player: PlayerEntity, dt: number, ambientOnly: boolean, angleToPlayer: number, chillMult: number,
): boolean {
  const st = world.runtime.arenaBoss;
  if (!st || st.bossEntityId !== boss.id) return false;
  if (st.bossExposedTimer > 0) st.bossExposedTimer = Math.max(0, st.bossExposedTimer - dt);
  if (st.perimeterClearTimer > 0) {
    st.perimeterClearTimer = Math.max(0, st.perimeterClearTimer - dt);
    if (st.perimeterClearTimer <= 0 && st.bossId === 'crucible_architect' && boss.bossPhase >= 2) st.perimeterFlamesActive = true;
  }
  if (st.bossId === 'crucible_architect' && st.perimeterFlamesActive && !ambientOnly) {
    st.perimeterDamageTick += dt;
    if (st.perimeterDamageTick >= 0.6) {
      st.perimeterDamageTick = 0;
      const m = ARENA_BOSS_PARAMS.crucible.perimeterFlameMarginPx;
      for (const p of world.players) {
        if (p.hp > 0 && (p.x < m || p.x > world.room.width - m || p.y < m || p.y > world.room.height - m)) {
          world.withPlayer(p, () => world.damagePlayer(1, 'Perímetro del Crisol'));
        }
      }
    }
  }
  if (st.bossId === 'rift_weaver') {
    if ((st.floodSwapTimer -= dt) <= 0) {
      st.floodSwapTimer = ARENA_BOSS_PARAMS.riftWeaver.floodSwapIntervalSec;
      st.floodedQuadrantParity = st.floodedQuadrantParity === 0 ? 1 : 0;
    }
    if (boss.bossPhase === 3 && !ambientOnly) {
      if (st.vortexActiveTimer > 0) {
        st.vortexActiveTimer = Math.max(0, st.vortexActiveTimer - dt);
        for (const p of world.players) {
          if (p.hp <= 0 || p.dashTimer > 0) continue;
          const dx = st.vortexX - p.x; const dy = st.vortexY - p.y; const d = Math.hypot(dx, dy);
          if (d > 18 && d <= st.vortexRadius) { p.x += (dx / d) * ARENA_BOSS_PARAMS.riftWeaver.vortexPullSpeedPx * dt; p.y += (dy / d) * ARENA_BOSS_PARAMS.riftWeaver.vortexPullSpeedPx * dt; }
        }
      } else if ((st.vortexCooldown -= dt) <= 0) {
        st.vortexActiveTimer = ARENA_BOSS_PARAMS.riftWeaver.vortexPullDurationSec;
        st.vortexCooldown = ARENA_BOSS_PARAMS.riftWeaver.vortexCooldownSec;
        world.spawnShockwave(st.vortexX, st.vortexY, st.vortexRadius, '#c084fc', 0.4);
      }
    }
  }
  if (st.bossId === 'aether_sovereign') tickAetherSovereignArena(world, boss, dt, ambientOnly);
  if (boss.phaseTransitionTimer > 0) {
    boss.phaseTransitionTimer = Math.max(0, boss.phaseTransitionTimer - dt); boss.vx *= 0.82; boss.vy *= 0.82;
    if (boss.phaseTransitionTimer <= 0) evaluateArenaBossPhaseTransition(world, boss);
    return true;
  }
  if ((boss.stunTimer ?? 0) > 0) { boss.stunTimer = Math.max(0, (boss.stunTimer ?? 0) - dt); boss.vx *= 0.85; boss.vy *= 0.85; return true; }
  if (evaluateArenaBossPhaseTransition(world, boss)) return true;
  if (isKneeling(boss)) { boss.vx *= 0.82; boss.vy *= 0.82; return true; }

  if (boss.attackState === 'windup') {
    boss.vx *= 0.84; boss.vy *= 0.84; boss.attackTimer -= dt * chillMult;
    if (boss.verbState?.channelTimer && boss.verbState.channelTimer > 0) boss.verbState.channelTimer = Math.max(0, boss.attackTimer);
    if (boss.attackTimer <= 0) releaseArenaBossAttack(world, boss, player, st, angleToPlayer);
    return true;
  }
  if (boss.attackState === 'recovery') {
    boss.vx *= 0.86; boss.vy *= 0.86; boss.attackTimer -= dt;
    if (boss.attackTimer <= 0) { boss.attackState = 'idle'; boss.bossPatternIndex += 1; boss.attackCooldown = (boss.bossPhase === 3 ? 0.68 : 0.92) * bossRestMult(boss); }
    return true;
  }
  const speed = boss.baseSpeed * (1 + (boss.bossPhase - 1) * 0.14) * chillMult * bossSpeedLeft(boss);
  boss.vx += (Math.cos(angleToPlayer + 0.35) * speed - boss.vx) * Math.min(1, dt * 4);
  boss.vy += (Math.sin(angleToPlayer + 0.35) * speed - boss.vy) * Math.min(1, dt * 4);
  boss.angle = angleToPlayer;
  if (!ambientOnly && boss.attackCooldown <= 0) startArenaBossWindup(world, boss, st, angleToPlayer);
  return true;
}

function startArenaBossWindup(world: World, boss: EnemyEntity, st: ArenaBossRuntimeState, angleToPlayer: number): void {
  boss.telegraphAngle = angleToPlayer;
  const even = boss.bossPatternIndex % 2 === 0;
  if (st.bossId === 'crucible_architect') {
    if (boss.bossPhase === 1) armHeldBossTelegraph(world, boss, even ? 'T1' : 'T2', even ? ARENA_BOSS_PARAMS.crucible.t1ArcWindupSec : ARENA_BOSS_PARAMS.crucible.t2BeamWindupSec);
    else if (boss.bossPhase === 2) armHeldBossTelegraph(world, boss, even ? 'T3' : 'T2', even ? ARENA_BOSS_PARAMS.crucible.t3FurnaceDurationSec : ARENA_BOSS_PARAMS.crucible.t2BeamWindupSec);
    else { const tier = st.p3ComboStep === 0 ? 'T1' : 'T2'; armHeldBossTelegraph(world, boss, tier, tier === 'T1' ? 0.4 : 0.68); }
    return;
  }
  if (st.bossId === 'aether_sovereign') {
    startAetherSovereignWindup(world, boss, angleToPlayer);
    return;
  }
  if (boss.bossPhase === 1) armHeldBossTelegraph(world, boss, 'T1', ARENA_BOSS_PARAMS.riftWeaver.t1OrbWindupSec);
  else if (boss.bossPhase === 2) armHeldBossTelegraph(world, boss, even ? 'T3' : 'T1', even ? ARENA_BOSS_PARAMS.riftWeaver.t3CollapseDurationSec : 0.44);
  else armHeldBossTelegraph(world, boss, 'T2', ARENA_BOSS_PARAMS.riftWeaver.t2LanceWindupSec);
}

function releaseArenaBossAttack(world: World, boss: EnemyEntity, player: PlayerEntity, st: ArenaBossRuntimeState, angleToPlayer: number): void {
  const tier = boss.telegraphTier ?? 'T1';
  if (boss.verbState) boss.verbState.channelTimer = 0;
  if (st.bossId === 'aether_sovereign') {
    releaseAetherSovereignAttack(world, boss, player, angleToPlayer);
  } else if (st.bossId === 'crucible_architect') {
    if (tier === 'T3') {
      st.perimeterFlamesActive = true; boss.hp = Math.min(boss.maxHp, boss.hp + Math.round(boss.maxHp * 0.04));
      world.spawnShockwave(boss.x, boss.y, 175, '#f97316', 0.36);
    } else if (tier === 'T2' && boss.bossPhase < 3) {
      const endX = boss.x + Math.cos(boss.telegraphAngle) * 760; const endY = boss.y + Math.sin(boss.telegraphAngle) * 760;
      if (isBeamBlockedBySlagPillar(world, boss.x, boss.y, endX, endY)) {
        world.spawnFloatingText(boss.x, boss.y - 34, '⛨ RAYO BLOQUEADO POR PILAR', '#38bdf8', 'callout', 1.0);
      } else {
        const dur = scheduleFairT2ImpactDelay(world, 0.72, boss.id);
        world.bossBeams.push({ id: world.allocId(), x1: boss.x, y1: boss.y, x2: endX, y2: endY, width: 32, timer: dur, maxTimer: dur, damage: 2, color: '#f97316', telegraphTier: 'T2', isHeavyTelegraph: true, label: 'Rayo Fundido del Crisol', fromBoss: true });
      }
    } else if (boss.bossPhase === 3) {
      boss.vx = Math.cos(angleToPlayer) * 420; boss.vy = Math.sin(angleToPlayer) * 420;
      if (Math.hypot(player.x - boss.x, player.y - boss.y) <= 135) {
        if (tier === 'T2' && (player.parryWindowTimer ?? 0) > 0) { onArenaBossParryCounter(world, boss); return; }
        world.withPlayer(player, () => world.damagePlayer(tier === 'T2' ? 2 : 1, 'Maestro de Hornada'));
      }
      if (st.p3ComboStep === 2) {
        world.runtime.deathEchoes.push({ id: world.allocId(), sourceArchetype: 'boss', x: boss.x, y: boss.y, radius: boss.radius, angle: angleToPlayer, targetX: player.x, targetY: player.y, attackKind: 'slash', attackRadius: 118, timer: ARENA_BOSS_PARAMS.crucible.p3DeathEchoSec, maxTimer: ARENA_BOSS_PARAMS.crucible.p3DeathEchoSec });
      }
      st.p3ComboStep = ((st.p3ComboStep + 1) % 3) as 0 | 1 | 2;
    } else {
      for (let k = -2; k <= 2; k++) {
        const ang = boss.telegraphAngle + k * 0.22;
        world.spawnProjectile({ owner: 'enemy', kind: 'bolt', x: boss.x, y: boss.y, vx: Math.cos(ang) * 430, vy: Math.sin(ang) * 430, radius: 7, damage: 1, damageAmount: 1, maxLife: 1.6, pierceLeft: 0, color: '#f97316', fromBoss: true });
      }
    }
  } else if (tier === 'T3') {
    world.spawnShockwave(boss.x, boss.y, 190, '#c084fc', 0.36);
  } else if (boss.bossPhase === 3 && tier === 'T2') {
    for (let k = 0; k < 2; k++) {
      const ang = boss.telegraphAngle + k * 0.42;
      const fairDur = scheduleFairT2ImpactDelay(world, 0.72 + k * 0.36, boss.id);
      world.bossBeams.push({ id: world.allocId(), x1: boss.x, y1: boss.y, x2: boss.x + Math.cos(ang) * 680, y2: boss.y + Math.sin(ang) * 680, width: 26, timer: fairDur, maxTimer: fairDur, damage: 2, color: '#38bdf8', telegraphTier: 'T2', isHeavyTelegraph: true, label: 'Lanza Radial de Marea', fromBoss: true });
    }
  } else {
    for (let k = -1; k <= 1; k++) {
      const ang = boss.telegraphAngle + k * 0.26;
      world.spawnProjectile({ owner: 'enemy', kind: 'bolt', x: boss.x, y: boss.y, vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420, radius: 7, damage: 1, damageAmount: 1, bouncesLeft: 1, maxLife: 2.0, pierceLeft: 0, color: '#38bdf8', fromBoss: true });
    }
    const nCfg = NEW_ARCHETYPE_PARAMS.nullSentinel;
    world.runtime.nullRings.push({ id: world.allocId(), enemyId: boss.id, x: boss.x, y: boss.y, radius: boss.radius + 10, maxRadius: nCfg.ringMaxRadiusPx, speed: nCfg.ringSpeedPxPerSec, thickness: nCfg.ringThicknessPx, hitSlots: [] });
  }
  boss.attackState = 'recovery'; boss.attackTimer = 0.45; boss.telegraphTier = undefined; boss.isHeavyTelegraph = false;
  world.bus.emit('enemyAttack', { enemyId: boss.id, archetype: 'boss', variant: st.bossId, x: boss.x, y: boss.y });
}
