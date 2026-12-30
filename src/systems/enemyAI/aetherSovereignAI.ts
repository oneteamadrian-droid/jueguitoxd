/**
 * Act 2 Dynamic Boss `aether_sovereign` (*La Soberana del Éter*) 3-Phase AI:
 * - P1 (100-65%): energizes 2 of 4 IntGrid 6 lanes with T1->T2 sweeps + shifting IntGrid 7 dividers;
 *   rail shock or T2 Parry applies Fracture.
 * - P2 (65-30%): summons 1 `chrono_bulwark` + 2 Phase Nodes & channels T3 (*Pulso de Singularidad*, 1.5s);
 *   interrupting T3 or breaking both Nodes deals 10% max-HP short-circuit, Exposes (+40% 3.0s) & drops barriers.
 * - P3 (<30%): gentle pull pulse + staggered T2 fan lances (<350ms max-2 cap) + 0.9s Death Echo post-dash;
 *   Parrying any T2 or Echo triggers 75ms hitstop, 2.8s stagger, +25 MP party-wide & allied IntGrid 6 discharge.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { AETHER_SOVEREIGN_PARAMS } from '../../data/voltaicEntities';
import { createEnemy } from '../../entities/Enemy';
import { ensureSafeSpawnClearance } from '../encounterDirector';
import { armHeldBossTelegraph } from '../bossBreaking';
import { armUnifiedEnemyTelegraph, scheduleFairT2ImpactDelay } from '../telegraphSystem';
import {
  overloadVoltaicConduitFromEnemyT2,
  setSectorPhaseGatesOpen,
  triggerVoltaicConduitPulse,
} from '../voltaicTerrainSystem';
import type { ArenaBossRuntimeState } from './arenaBossAI';
import { ensureVoltaicCombatState } from './voltaicCombatAI';

export function initAetherSovereignState(world: World): void {
  const vc = ensureVoltaicCombatState(world);
  vc.sovereignPhaseNodes = [];
  vc.sovereignPullCooldown = AETHER_SOVEREIGN_PARAMS.p3PullCooldownSec;
  vc.sovereignPullActiveTimer = 0;
  vc.sovereignLaneGroup = 0;
  vc.sovereignGateToggleTimer = AETHER_SOVEREIGN_PARAMS.phaseGateToggleIntervalSec;
  vc.sovereignBarriersDropped = false;
}

export function triggerAetherSovereignShortCircuit(world: World, boss: EnemyEntity, st: ArenaBossRuntimeState): number {
  const vc = ensureVoltaicCombatState(world);
  for (let i = 0; i < vc.sovereignPhaseNodes.length; i++) {
    vc.sovereignPhaseNodes[i].active = false;
    vc.sovereignPhaseNodes[i].hp = 0;
  }
  const dmg = Math.max(1, Math.round(boss.maxHp * AETHER_SOVEREIGN_PARAMS.t3ShortCircuitHpRatio));
  boss.hp = Math.max(1, boss.hp - dmg);
  boss.stunTimer = Math.max(boss.stunTimer ?? 0, 1.6);
  st.bossExposedTimer = AETHER_SOVEREIGN_PARAMS.t3ExposeSec;
  st.bossExposedMult = AETHER_SOVEREIGN_PARAMS.t3ExposeMult;
  (boss.verbState ??= {}).exposedTimer = Math.max(boss.verbState.exposedTimer ?? 0, st.bossExposedTimer);
  vc.sovereignBarriersDropped = true;
  if (world.runtime.worldRegion) setSectorPhaseGatesOpen(world, world.runtime.worldRegion.activeSectorId, true);
  world.spawnShockwave(boss.x, boss.y, 170, '#38bdf8', 0.42);
  world.spawnFloatingText(boss.x, boss.y - boss.radius - 30, `⚡ CORTOCIRCUITO -${dmg} HP (10%) · EXPUESTA +40%`, '#38bdf8', 'callout', 1.24);
  return dmg;
}

export function damageAetherSovereignPhaseNode(world: World, x: number, y: number, radius: number, damage: number): boolean {
  const vc = world.runtime.voltaicCombat;
  const st = world.runtime.arenaBoss;
  if (!vc || !st || st.bossId !== 'aether_sovereign' || vc.sovereignPhaseNodes.length === 0) return false;
  let hit = false;
  for (let i = 0; i < vc.sovereignPhaseNodes.length; i++) {
    const nd = vc.sovereignPhaseNodes[i];
    if (!nd.active || Math.hypot(nd.x - x, nd.y - y) > nd.radius + radius) continue;
    nd.hp = Math.max(0, nd.hp - damage);
    hit = true;
    if (nd.hp <= 0) {
      nd.active = false;
      world.spawnShockwave(nd.x, nd.y, 88, '#c084fc', 0.32);
      world.spawnFloatingText(nd.x, nd.y - 24, '✦ NODO DE FASE DESTRUIDO', '#38bdf8', 'callout', 1.06);
    }
    break;
  }
  if (hit && vc.sovereignPhaseNodes.every((n) => !n.active)) {
    const boss = world.enemies.find((e) => e.id === st.bossEntityId && !e.dying);
    if (boss) triggerAetherSovereignShortCircuit(world, boss, st);
  }
  return hit;
}

export function enterAetherSovereignPhase(world: World, boss: EnemyEntity, nextPhase: 2 | 3): void {
  const vc = ensureVoltaicCombatState(world);
  const cfg = AETHER_SOVEREIGN_PARAMS;
  if (nextPhase === 2) {
    const cx = world.room.width * 0.5;
    const cy = world.room.height * 0.46;
    const ox = Math.min(260, world.room.width * 0.24);
    vc.sovereignPhaseNodes = [
      { id: world.allocId(), x: Math.round(cx - ox), y: Math.round(cy), radius: cfg.phaseNodeRadiusPx, hp: cfg.phaseNodeHp, maxHp: cfg.phaseNodeHp, active: true },
      { id: world.allocId(), x: Math.round(cx + ox), y: Math.round(cy), radius: cfg.phaseNodeRadiusPx, hp: cfg.phaseNodeHp, maxHp: cfg.phaseNodeHp, active: true },
    ];
    vc.sovereignBarriersDropped = false;
    armUnifiedEnemyTelegraph(world, boss, 'T3', cfg.t3SingularityDurationSec);
    const addPos = ensureSafeSpawnClearance(world.room, { x: cx, y: Math.max(160, cy - 140) }, world.livingPlayers());
    world.enemies.push(createEnemy(world.allocId(), 'chrono_bulwark', addPos, Math.max(3, world.room.roomNumber), world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount }));
  } else {
    for (let i = 0; i < vc.sovereignPhaseNodes.length; i++) vc.sovereignPhaseNodes[i].active = false;
    vc.sovereignPullCooldown = 0.25;
  }
}

export function tickAetherSovereignArena(world: World, boss: EnemyEntity, dt: number, ambientOnly: boolean): void {
  const vc = ensureVoltaicCombatState(world);
  const cfg = AETHER_SOVEREIGN_PARAMS;
  if (boss.bossPhase === 1 && world.runtime.worldRegion) {
    vc.sovereignGateToggleTimer -= dt;
    if (vc.sovereignGateToggleTimer <= 0) {
      vc.sovereignGateToggleTimer = cfg.phaseGateToggleIntervalSec;
      vc.sovereignLaneGroup = vc.sovereignLaneGroup === 0 ? 1 : 0;
      setSectorPhaseGatesOpen(world, world.runtime.worldRegion.activeSectorId, vc.sovereignLaneGroup === 1);
    }
  }
  if (boss.bossPhase === 3 && !ambientOnly) {
    if (vc.sovereignPullActiveTimer > 0) {
      vc.sovereignPullActiveTimer = Math.max(0, vc.sovereignPullActiveTimer - dt);
      for (let i = 0; i < world.players.length; i++) {
        const p = world.players[i];
        if (p.hp <= 0 || p.dashTimer > 0) continue;
        const dx = boss.x - p.x;
        const dy = boss.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 48 && d <= cfg.p3PullRadiusPx) {
          p.x += (dx / d) * cfg.p3PullSpeedPx * dt;
          p.y += (dy / d) * cfg.p3PullSpeedPx * dt;
        }
      }
    } else if ((vc.sovereignPullCooldown -= dt) <= 0) {
      vc.sovereignPullActiveTimer = cfg.p3PullDurationSec;
      vc.sovereignPullCooldown = cfg.p3PullCooldownSec;
      world.spawnShockwave(boss.x, boss.y, cfg.p3PullRadiusPx, '#c084fc', 0.4);
    }
  }
}

export function startAetherSovereignWindup(world: World, boss: EnemyEntity, angleToPlayer: number): void {
  const cfg = AETHER_SOVEREIGN_PARAMS;
  const even = boss.bossPatternIndex % 2 === 0;
  boss.telegraphAngle = angleToPlayer;
  if (boss.bossPhase === 1) {
    armHeldBossTelegraph(world, boss, even ? 'T1' : 'T2', even ? cfg.t1SweepWindupSec : cfg.t2SweepWindupSec);
  } else if (boss.bossPhase === 2) {
    armHeldBossTelegraph(world, boss, even ? 'T3' : 'T1', even ? cfg.t3SingularityDurationSec : 0.44);
  } else {
    armHeldBossTelegraph(world, boss, 'T2', cfg.p3FanLanceWindupSec);
  }
}

export function releaseAetherSovereignAttack(world: World, boss: EnemyEntity, player: PlayerEntity, angleToPlayer: number): void {
  const vc = ensureVoltaicCombatState(world);
  const cfg = AETHER_SOVEREIGN_PARAMS;
  const tier = boss.telegraphTier ?? 'T1';
  if (boss.bossPhase === 1 && tier === 'T2') {
    const laneCols = vc.sovereignLaneGroup === 0 ? [8, 20] : [14, 26];
    for (let i = 0; i < laneCols.length; i++) {
      const lx = (laneCols[i] + 0.5) * 64;
      const dur = scheduleFairT2ImpactDelay(world, 0.72 + i * 0.36, boss.id);
      world.bossBeams.push({ id: world.allocId(), x1: lx, y1: 320, x2: lx, y2: 1120, width: 28, timer: dur, maxTimer: dur, damage: 2, color: '#38bdf8', telegraphTier: 'T2', isHeavyTelegraph: true, label: 'Barrido Voltaico', fromBoss: true });
      overloadVoltaicConduitFromEnemyT2(world, lx, 640, boss.id);
    }
  } else if (boss.bossPhase === 2 && tier === 'T3') {
    world.spawnShockwave(boss.x, boss.y, 210, '#c084fc', 0.4);
  } else if (boss.bossPhase === 3 && tier === 'T2') {
    for (let k = 0; k < 2; k++) {
      const ang = boss.telegraphAngle + (k === 0 ? -0.24 : 0.24);
      const dur = scheduleFairT2ImpactDelay(world, 0.72 + k * 0.36, boss.id);
      world.bossBeams.push({ id: world.allocId(), x1: boss.x, y1: boss.y, x2: boss.x + Math.cos(ang) * 700, y2: boss.y + Math.sin(ang) * 700, width: 26, timer: dur, maxTimer: dur, damage: 2, color: '#c084fc', telegraphTier: 'T2', isHeavyTelegraph: true, label: 'Lanza Etérea', fromBoss: true });
    }
    boss.vx = Math.cos(angleToPlayer) * 380;
    boss.vy = Math.sin(angleToPlayer) * 380;
    world.runtime.deathEchoes.push({
      id: world.allocId(), sourceArchetype: 'boss', x: boss.x, y: boss.y, radius: boss.radius,
      angle: angleToPlayer, targetX: player.x, targetY: player.y, attackKind: 'slash', attackRadius: 118,
      timer: cfg.p3DeathEchoSec, maxTimer: cfg.p3DeathEchoSec,
    });
  } else {
    for (let k = -1; k <= 1; k++) {
      const ang = boss.telegraphAngle + k * 0.25;
      world.spawnProjectile({ owner: 'enemy', kind: 'bolt', x: boss.x, y: boss.y, vx: Math.cos(ang) * 440, vy: Math.sin(ang) * 440, radius: 7, damage: 1, damageAmount: 1, bouncesLeft: 1, maxLife: 1.9, pierceLeft: 0, color: '#38bdf8', fromBoss: true });
    }
  }
}

export function onAetherSovereignParryCounter(world: World, boss: EnemyEntity, st: ArenaBossRuntimeState): { hitstopMs: number; staggerSec: number; partyMana: number } {
  const cfg = AETHER_SOVEREIGN_PARAMS;
  if (boss.bossPhase === 1) {
    boss.fractureTimer = Math.max(boss.fractureTimer ?? 0, cfg.p1RailFractureSec);
  }
  st.lastParryHitstopMs = cfg.p3ParryHitstopMs;
  boss.stunTimer = Math.max(boss.stunTimer ?? 0, cfg.p3ParryStaggerSec);
  boss.attackState = 'recovery';
  boss.attackTimer = 0.8;
  boss.telegraphTier = undefined;
  boss.isHeavyTelegraph = false;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp > 0) world.withPlayer(p, () => world.restoreMana(cfg.p3ParryPartyMana, true));
  }
  triggerVoltaicConduitPulse(world, boss.x, boss.y, 'boss_parry', world.localSlot, 420);
  world.spawnShockwave(boss.x, boss.y, 175, '#38bdf8', 0.38);
  world.spawnFloatingText(boss.x, boss.y - boss.radius - 32, `⚡ CONTRAGOLPE ETÉREO · +${cfg.p3ParryPartyMana} MP GRUPO`, '#38bdf8', 'callout', 1.24);
  return { hitstopMs: cfg.p3ParryHitstopMs, staggerSec: cfg.p3ParryStaggerSec, partyMana: cfg.p3ParryPartyMana };
}
