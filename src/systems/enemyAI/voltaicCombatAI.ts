/**
 * Region 2 ("El Sagrario Voltaico") High-Verb Archetype AI (`arc_weaver` & `chrono_bulwark`):
 * - `arc_weaver`: Drops 2 electric anchors (T1 tether) snapping into a T2 whip after 0.8s.
 *   Breaking 1 anchor (1 hit) or Parrying T2 reverses shock (1.8s stun) & energizes adjacent IntGrid 6 rails.
 * - `chrono_bulwark`: Channels T3 (1.3s) stasis dome (130px) slowing incoming shots to 35% before T2 volley.
 *   Dash inside & interrupt T3 (+12 MP, -1.5s CD) or conduit/blast shatters dome & reflects stored volley onto foes.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../../core/types';
import type { World } from '../../core/World';
import { AETHER_SOVEREIGN_PARAMS, VOLTAIC_ARCHETYPE_PARAMS } from '../../data/voltaicEntities';
import { hitSquadAllyOnLine } from '../squadAllyWounds';
import { armUnifiedEnemyTelegraph, scheduleFairT2ImpactDelay, tryInterruptEnemyChannel } from '../telegraphSystem';
import { overloadVoltaicConduitFromEnemyT2, triggerVoltaicConduitPulse } from '../voltaicTerrainSystem';
import type { SquadOrder } from './squadTacticsBrain';

export {
  damageAetherSovereignPhaseNode,
  enterAetherSovereignPhase,
  initAetherSovereignState,
  onAetherSovereignParryCounter,
  releaseAetherSovereignAttack,
  startAetherSovereignWindup,
  tickAetherSovereignArena,
  triggerAetherSovereignShortCircuit,
} from './aetherSovereignAI';

export interface ArcWeaverTetherEntity {
  id: number;
  enemyId: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  anchor1Alive: boolean;
  anchor2Alive: boolean;
  timer: number;
  maxTimer: number;
  snapped: boolean;
}

export interface ChronoStasisDomeEntity {
  id: number;
  enemyId: number;
  x: number;
  y: number;
  radius: number;
  storedCount: number;
  channelTimer: number;
  maxChannelTimer: number;
  shattered: boolean;
  pendingConduitShatter: boolean;
}

export interface SovereignPhaseNodeEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  active: boolean;
}

export interface VoltaicCombatRuntimeState {
  arcTethers: ArcWeaverTetherEntity[];
  stasisDomes: ChronoStasisDomeEntity[];
  sovereignPhaseNodes: SovereignPhaseNodeEntity[];
  sovereignPullCooldown: number;
  sovereignPullActiveTimer: number;
  sovereignLaneGroup: 0 | 1;
  sovereignGateToggleTimer: number;
  sovereignBarriersDropped: boolean;
}

export function createDefaultVoltaicCombatState(): VoltaicCombatRuntimeState {
  return {
    arcTethers: [],
    stasisDomes: [],
    sovereignPhaseNodes: [],
    sovereignPullCooldown: AETHER_SOVEREIGN_PARAMS.p3PullCooldownSec,
    sovereignPullActiveTimer: 0,
    sovereignLaneGroup: 0,
    sovereignGateToggleTimer: AETHER_SOVEREIGN_PARAMS.phaseGateToggleIntervalSec,
    sovereignBarriersDropped: false,
  };
}

export function ensureVoltaicCombatState(world: World): VoltaicCombatRuntimeState {
  if (!world.runtime.voltaicCombat) {
    world.runtime.voltaicCombat = createDefaultVoltaicCombatState();
  }
  return world.runtime.voltaicCombat;
}

function pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-4) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function reverseArcShockOntoWeaver(
  world: World,
  tether: ArcWeaverTetherEntity,
  actorSlot: number,
  reasonLabel: string,
): boolean {
  const cfg = VOLTAIC_ARCHETYPE_PARAMS.arcWeaver;
  const weaver = world.enemies.find((e) => e.id === tether.enemyId && !e.dying && e.hp > 0);
  if (weaver) {
    weaver.stunTimer = Math.max(weaver.stunTimer ?? 0, cfg.counterStunSec);
    weaver.attackState = 'recovery';
    weaver.attackTimer = 0.6;
    weaver.telegraphTier = undefined;
    weaver.isHeavyTelegraph = false;
    const actor = world.getPlayerBySlot(actorSlot) ?? world.getLocalPlayer();
    world.withPlayer(actor, () => world.damageEnemy(weaver, cfg.counterSelfDamage, 0, 0, false));
    world.spawnShockwave(weaver.x, weaver.y, 110, '#38bdf8', 0.34);
    world.spawnFloatingText(weaver.x, weaver.y - weaver.radius - 26, reasonLabel, '#38bdf8', 'callout', 1.12);
    triggerVoltaicConduitPulse(world, weaver.x, weaver.y, 'arc_counter', actorSlot, 160);
  }
  triggerVoltaicConduitPulse(world, (tether.x1 + tether.x2) * 0.5, (tether.y1 + tether.y2) * 0.5, 'arc_counter', actorSlot, 160);
  return true;
}

/** Breaks 1 `arc_weaver` anchor in 1 hit -> reverses shock (`1.8s` stun) & energizes adjacent IntGrid 6 rails. */
export function tryBreakArcWeaverAnchor(
  world: World,
  x: number,
  y: number,
  hitRadius: number,
  actorSlot = world.localSlot,
): boolean {
  const vc = world.runtime.voltaicCombat;
  if (!vc || vc.arcTethers.length === 0) return false;
  const aRad = VOLTAIC_ARCHETYPE_PARAMS.arcWeaver.anchorRadiusPx;
  for (let i = vc.arcTethers.length - 1; i >= 0; i--) {
    const t = vc.arcTethers[i];
    if (t.snapped) continue;
    const hit1 = t.anchor1Alive && Math.hypot(x - t.x1, y - t.y1) <= aRad + hitRadius;
    const hit2 = t.anchor2Alive && Math.hypot(x - t.x2, y - t.y2) <= aRad + hitRadius;
    if (!hit1 && !hit2) continue;
    if (hit1) t.anchor1Alive = false;
    if (hit2) t.anchor2Alive = false;
    t.snapped = true;
    vc.arcTethers.splice(i, 1);
    return reverseArcShockOntoWeaver(world, t, actorSlot, '⚡ ANCLA ROTA · ATURDIDO 1.8s');
  }
  return false;
}

/** Shatters a `chrono_bulwark` stasis dome and reflects its stored volley onto enemies (or cancels on T3 interrupt). */
export function shatterChronoStasisDome(
  world: World,
  dome: ChronoStasisDomeEntity,
  reflectOntoEnemies: boolean,
  actorSlot = world.localSlot,
): number {
  if (dome.shattered) return 0;
  dome.shattered = true;
  const cfg = VOLTAIC_ARCHETYPE_PARAMS.chronoBulwark;
  const caster = world.enemies.find((e) => e.id === dome.enemyId && !e.dying && e.hp > 0);
  if (caster && caster.telegraphTier === 'T3') {
    const actor = world.getPlayerBySlot(actorSlot) ?? world.getLocalPlayer();
    tryInterruptEnemyChannel(world, caster, actor, 'friendly_fire');
  }
  world.spawnShockwave(dome.x, dome.y, dome.radius + 35, '#38bdf8', 0.34);
  if (!reflectOntoEnemies) return 0;

  const bolts = Math.max(cfg.minVolleyBolts, Math.min(cfg.maxStoredBolts, dome.storedCount || cfg.minVolleyBolts));
  const living = world.enemies.filter((e) => !e.dying && e.hp > 0);
  const actor = world.getPlayerBySlot(actorSlot) ?? world.getLocalPlayer();
  world.withPlayer(actor, () => {
    for (let i = 0; i < bolts; i++) {
      const target = living.length > 0 ? living[i % living.length] : null;
      const ang = target ? Math.atan2(target.y - dome.y, target.x - dome.x) : (i * Math.PI * 2) / bolts;
      world.spawnProjectile({
        owner: 'player', kind: 'plasma',
        x: dome.x + Math.cos(ang) * 14, y: dome.y + Math.sin(ang) * 14,
        vx: Math.cos(ang) * 740, vy: Math.sin(ang) * 740,
        radius: 5.5, damage: cfg.reflectedVolleyDamage, manaRefund: 0,
        maxLife: 1.0, pierceLeft: 0, bouncesLeft: 1, derived: true, color: '#38bdf8', relicTint: '#38bdf8',
      });
    }
  });
  world.spawnFloatingText(dome.x, dome.y - 30, `✦ CÚPULA ROTA · SALVA REFLEJADA (×${bolts})`, '#38bdf8', 'callout', 1.14);
  return bolts;
}

/** Shatters any active `chrono_bulwark` stasis domes caught in a blast and reflects stored volley onto foes. */
export function shatterChronoDomesInBlast(world: World, x: number, y: number, radius: number, actorSlot = world.localSlot): number {
  const vc = world.runtime.voltaicCombat;
  if (!vc || vc.stasisDomes.length === 0) return 0;
  let totalReflected = 0;
  for (let i = vc.stasisDomes.length - 1; i >= 0; i--) {
    const dome = vc.stasisDomes[i];
    if (dome.shattered) { vc.stasisDomes.splice(i, 1); continue; }
    if (Math.hypot(dome.x - x, dome.y - y) <= radius + dome.radius) {
      totalReflected += shatterChronoStasisDome(world, dome, true, actorSlot);
      vc.stasisDomes.splice(i, 1);
    }
  }
  return totalReflected;
}

/** Slows incoming player projectiles inside an active `chrono_bulwark` stasis dome to `35%` speed and stores them. */
export function getChronoDomeProjectileSpeedMult(world: World, proj: ProjectileEntity): number {
  if (proj.owner !== 'player' || proj.derived) return 1.0;
  const vc = world.runtime.voltaicCombat;
  if (!vc || vc.stasisDomes.length === 0) return 1.0;
  for (let i = 0; i < vc.stasisDomes.length; i++) {
    const dome = vc.stasisDomes[i];
    if (dome.shattered) continue;
    if (Math.hypot(proj.x - dome.x, proj.y - dome.y) <= dome.radius) {
      if (!proj.hitIds.includes(-dome.id)) {
        proj.hitIds.push(-dome.id);
        dome.storedCount = Math.min(VOLTAIC_ARCHETYPE_PARAMS.chronoBulwark.maxStoredBolts, dome.storedCount + 1);
      }
      return VOLTAIC_ARCHETYPE_PARAMS.chronoBulwark.projectileSlowMult;
    }
  }
  return 1.0;
}

/** Advances active `arc_weaver` tethers and `chrono_bulwark` stasis domes. */
export function tickVoltaicCombatEntities(world: World, dt: number): void {
  const vc = world.runtime.voltaicCombat;
  if (!vc) return;
  const awCfg = VOLTAIC_ARCHETYPE_PARAMS.arcWeaver;

  for (let i = vc.arcTethers.length - 1; i >= 0; i--) {
    const t = vc.arcTethers[i];
    t.timer -= dt;
    if (!t.snapped && t.timer <= 0.24) {
      let parried = false;
      for (let pi = 0; pi < world.players.length; pi++) {
        const p = world.players[pi];
        if (p.hp <= 0 || (p.parryWindowTimer ?? 0) <= 0) continue;
        if (pointToSegmentDist(p.x, p.y, t.x1, t.y1, t.x2, t.y2) <= awCfg.whipHitWidthPx + p.radius + 18) {
          t.snapped = true;
          vc.arcTethers.splice(i, 1);
          reverseArcShockOntoWeaver(world, t, p.slot, '⚡ LÁTIGO PARREADO · ATURDIDO 1.8s');
          parried = true;
          break;
        }
      }
      if (parried) continue;
    }
    if (t.timer <= 0) {
      t.snapped = true;
      world.spawnBeamFlash(t.x1, t.y1, t.x2, t.y2, '#f43f5e', 8, 0.22);
      for (let pi = 0; pi < world.players.length; pi++) {
        const p = world.players[pi];
        if (p.hp <= 0) continue;
        if (pointToSegmentDist(p.x, p.y, t.x1, t.y1, t.x2, t.y2) <= awCfg.whipHitWidthPx + p.radius) {
          if ((p.parryWindowTimer ?? 0) > 0) {
            reverseArcShockOntoWeaver(world, t, p.slot, '⚡ LÁTIGO PARREADO · ATURDIDO 1.8s');
            continue;
          }
          world.withPlayer(p, () => world.damagePlayer(2, 'Látigo del Tejedor de Arco'));
        }
      }
      hitSquadAllyOnLine(world, t, awCfg.whipHitWidthPx, { source: 'enemy', heavy: true });
      overloadVoltaicConduitFromEnemyT2(world, (t.x1 + t.x2) * 0.5, (t.y1 + t.y2) * 0.5, t.enemyId);
      vc.arcTethers.splice(i, 1);
    }
  }

  for (let i = vc.stasisDomes.length - 1; i >= 0; i--) {
    const dome = vc.stasisDomes[i];
    if (dome.shattered) { vc.stasisDomes.splice(i, 1); continue; }
    if (dome.pendingConduitShatter) {
      shatterChronoStasisDome(world, dome, true, world.localSlot);
      vc.stasisDomes.splice(i, 1);
      continue;
    }
    const caster = world.enemies.find((e) => e.id === dome.enemyId && !e.dying && e.hp > 0);
    if (!caster || (caster.stunTimer ?? 0) > 0 || caster.attackState !== 'windup' || caster.telegraphTier !== 'T3') {
      vc.stasisDomes.splice(i, 1);
      continue;
    }
    dome.x = caster.x;
    dome.y = caster.y;
    dome.channelTimer = Math.max(0, caster.attackTimer);
    for (let pi = 0; pi < world.players.length; pi++) {
      const p = world.players[pi];
      if (p.hp > 0 && p.dashTimer > 0 && Math.hypot(p.x - caster.x, p.y - caster.y) <= caster.radius + p.radius + 26) {
        tryInterruptEnemyChannel(world, caster, p, 'melee_finisher');
        dome.shattered = true;
        vc.stasisDomes.splice(i, 1);
        break;
      }
    }
  }
}

export function updateArcWeaverAI(
  world: World, e: EnemyEntity, player: PlayerEntity, dt: number, ambientOnly: boolean,
  distToPlayer: number, angleToPlayer: number, chillMult: number, eliteCadence: number, _order?: SquadOrder,
): void {
  if ((e.stunTimer ?? 0) > 0) { e.stunTimer = Math.max(0, (e.stunTimer ?? 0) - dt); e.vx *= 0.84; e.vy *= 0.84; return; }
  const cfg = VOLTAIC_ARCHETYPE_PARAMS.arcWeaver;
  if (e.attackState === 'windup') {
    e.vx *= 0.85; e.vy *= 0.85; e.attackTimer -= dt * chillMult;
    if (e.attackTimer <= 0) { e.attackState = 'recovery'; e.attackTimer = 0.48; e.telegraphTier = undefined; e.isHeavyTelegraph = false; }
    return;
  }
  if (e.attackState === 'recovery') {
    e.vx *= 0.86; e.vy *= 0.86; e.attackTimer -= dt;
    if (e.attackTimer <= 0) { e.attackState = 'idle'; e.attackCooldown = cfg.cooldownSec * eliteCadence; }
    return;
  }
  const moveSign = distToPlayer < 200 ? -1 : distToPlayer > 300 ? 1 : 0;
  const strafeAng = angleToPlayer + Math.PI * 0.5 * e.zigzagSign;
  const speed = e.baseSpeed * chillMult;
  e.vx += (Math.cos(angleToPlayer) * moveSign * speed + Math.cos(strafeAng) * speed * 0.55 - e.vx) * Math.min(1, dt * 4.5);
  e.vy += (Math.sin(angleToPlayer) * moveSign * speed + Math.sin(strafeAng) * speed * 0.55 - e.vy) * Math.min(1, dt * 4.5);
  e.angle = angleToPlayer;

  if (!ambientOnly && e.attackCooldown <= 0 && distToPlayer <= 420) {
    const vc = ensureVoltaicCombatState(world);
    const snapSec = scheduleFairT2ImpactDelay(world, cfg.tetherSnapSec, e.id);
    armUnifiedEnemyTelegraph(world, e, 'T2', snapSec);
    const perp = angleToPlayer + Math.PI * 0.5;
    vc.arcTethers.push({
      id: world.allocId(), enemyId: e.id,
      x1: Math.round(player.x + Math.cos(perp) * cfg.tetherHalfSpanPx),
      y1: Math.round(player.y + Math.sin(perp) * cfg.tetherHalfSpanPx),
      x2: Math.round(player.x - Math.cos(perp) * cfg.tetherHalfSpanPx),
      y2: Math.round(player.y - Math.sin(perp) * cfg.tetherHalfSpanPx),
      anchor1Alive: true, anchor2Alive: true, timer: snapSec, maxTimer: snapSec, snapped: false,
    });
  }
}

export function updateChronoBulwarkAI(
  world: World, e: EnemyEntity, _player: PlayerEntity, dt: number, ambientOnly: boolean,
  distToPlayer: number, angleToPlayer: number, chillMult: number, eliteCadence: number, _order?: SquadOrder,
): void {
  if ((e.stunTimer ?? 0) > 0) { e.stunTimer = Math.max(0, (e.stunTimer ?? 0) - dt); e.vx *= 0.84; e.vy *= 0.84; return; }
  const cfg = VOLTAIC_ARCHETYPE_PARAMS.chronoBulwark;
  const vc = ensureVoltaicCombatState(world);
  if (e.attackState === 'windup') {
    e.vx *= 0.82; e.vy *= 0.82; e.attackTimer -= dt * chillMult;
    if (e.verbState) e.verbState.channelTimer = Math.max(0, e.attackTimer);
    if (e.attackTimer <= 0) {
      const domeIdx = vc.stasisDomes.findIndex((d) => d.enemyId === e.id && !d.shattered);
      const stored = domeIdx >= 0 ? vc.stasisDomes[domeIdx].storedCount : 0;
      if (domeIdx >= 0) vc.stasisDomes.splice(domeIdx, 1);
      const count = Math.max(cfg.minVolleyBolts, Math.min(cfg.maxStoredBolts, stored || cfg.minVolleyBolts));
      for (let k = 0; k < count; k++) {
        const ang = angleToPlayer + (k - (count - 1) * 0.5) * 0.22;
        world.spawnProjectile({
          owner: 'enemy', kind: 'bolt', x: e.x + Math.cos(ang) * (e.radius + 6), y: e.y + Math.sin(ang) * (e.radius + 6),
          vx: Math.cos(ang) * 440, vy: Math.sin(ang) * 440, radius: 7.5, damage: 2, damageAmount: 2,
          isHeavyTelegraph: true, maxLife: 1.8, pierceLeft: 0, color: '#c084fc',
        });
      }
      if (e.verbState) e.verbState.channelTimer = 0;
      e.attackState = 'recovery'; e.attackTimer = 0.62; e.telegraphTier = undefined; e.isHeavyTelegraph = false;
    }
    return;
  }
  if (e.attackState === 'recovery') {
    e.vx *= 0.86; e.vy *= 0.86; e.attackTimer -= dt;
    if (e.attackTimer <= 0) { e.attackState = 'idle'; e.attackCooldown = cfg.cooldownSec * eliteCadence; }
    return;
  }
  const speed = e.baseSpeed * chillMult;
  const step = distToPlayer > 210 ? 1 : distToPlayer < 130 ? -0.4 : 0;
  e.vx += (Math.cos(angleToPlayer) * speed * step - e.vx) * Math.min(1, dt * 4);
  e.vy += (Math.sin(angleToPlayer) * speed * step - e.vy) * Math.min(1, dt * 4);
  e.angle = angleToPlayer;

  if (!ambientOnly && e.attackCooldown <= 0 && distToPlayer <= 380) {
    const dur = armUnifiedEnemyTelegraph(world, e, 'T3', cfg.t3ChannelSec);
    vc.stasisDomes.push({
      id: world.allocId(), enemyId: e.id, x: e.x, y: e.y, radius: cfg.domeRadiusPx,
      storedCount: 0, channelTimer: dur, maxChannelTimer: dur, shattered: false, pendingConduitShatter: false,
    });
  }
}
