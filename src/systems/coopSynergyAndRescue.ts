/**
 * 1-4P Co-op Synergies, Clutch Tactical Revive & World Pings:
 * - Cross-Player Reactions (3.0s per-target ICD): Relevo de Parada, Ignición Cruzada, Red Compartida.
 * - Tactical Revive: 18s bleedout (35% crawl), 2.2s channel (<= 85px), Parry/T3 clutch +60% (<= 220px),
 *   rises at 2 HP, 1.2s invuln, +20 MP (cap 2 revives/encounter; resets at Waypoint/stage clear).
 * - Tactical Ping ([V] / mobile quick button): 3.0s synced ping (target / danger / assist).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { runGuardedProc } from '../core/combat/procExecutionContext';
import { unlockGameplayAchievement } from '../core/platform/achievements';
import type { EnemyEntity, PlayerEntity, TurretPodEntity } from '../core/types';
import type { World } from '../core/World';
import { SYNERGY_COMBAT_VALUES } from '../data/synergyBalance';
import { validateHostAuthority } from '../engine/net/netSecurityGuard';
import { isInRiftWeaverFloodedWater } from './enemyAI/arenaBossAI';
import { spawnChainArc } from './RelicSystem';
import { evaluatePlayerSynergies } from './synergyEvaluator';
import { isShallowWaterAt } from './systemicInterconnect';

export const COOP_REACTION_ICD_SEC = 3.0 as const;
export const PARRY_RELAY_WINDOW_SEC = 2.5 as const;
export const PARRY_RELAY_BURST_RATIO = 0.15 as const;
export const PARRY_RELAY_MANA_GAIN = 10 as const;
export const CROSS_IGNITION_ARC_RADIUS_PX = 130 as const;
export const CROSS_IGNITION_CD_TRIM_SEC = 1.0 as const;
export const SHARED_NETWORK_RANGE_PX = 160 as const;
export const SHARED_NETWORK_PIERCE_BONUS = 1 as const;
export const SHARED_NETWORK_ALLY_OVERDRIVE = 0.15 as const;
export const SHARED_NETWORK_MAX_OVERDRIVE = 0.25 as const;
export const SHARED_NETWORK_OVERDRIVE_SEC = 1.5 as const;

export const REVIVE_BLEEDOUT_SEC = 18.0 as const;
export const REVIVE_CRAWL_SPEED_MULT = 0.35 as const;
export const REVIVE_CHANNEL_RANGE_PX = 85 as const;
export const REVIVE_CHANNEL_DURATION_SEC = 2.2 as const;
export const REVIVE_CLUTCH_RANGE_PX = 220 as const;
export const REVIVE_CLUTCH_PROGRESS_BONUS = 0.6 as const;
export const REVIVE_RISE_HP = 2 as const;
export const REVIVE_RISE_INVULN_SEC = 1.2 as const;
export const REVIVE_RISE_MANA = 20 as const;
export const REVIVE_MAX_PER_ENCOUNTER = 2 as const;
export const TACTICAL_PING_DURATION_SEC = 3.0 as const;

export type CoopReactionKind = 'parry_relay' | 'cross_ignition' | 'shared_network';
export type TacticalPingKind = 'target' | 'danger' | 'assist';

export interface CoopSyncArc {
  id: number; kind: CoopReactionKind; fromSlot: number; toSlot: number;
  x1: number; y1: number; x2: number; y2: number; colorA: string; colorB: string; life: number; maxLife: number;
}
export interface CoopReviveSlotState {
  bleedoutRemainingSec: number; bledOut: boolean; revivesUsedThisEncounter: number;
}
export interface CoopTacticalPing {
  id: number; slot: number; kind: TacticalPingKind; x: number; y: number; label: string; life: number; maxLife: number;
}
export interface CoopSynergyState {
  parrySetupByEnemyId: Record<number, { ownerSlot: number; timer: number }>;
  thermalSetupByEnemyId: Record<number, { ownerSlot: number; timer: number }>;
  reactionIcdByEnemyId: Record<number, number>;
  sharedTurretOverdriveById: Record<number, { timer: number; bonus: number; helperSlot: number }>;
  syncArcs: CoopSyncArc[];
  reviveBySlot: Record<number, CoopReviveSlotState>;
  pings: CoopTacticalPing[];
  lastPingCueAt: number;
}

const PING_LABELS: Readonly<Record<TacticalPingKind, string>> = { target: 'OBJETIVO', danger: 'PELIGRO', assist: 'ASISTENCIA' };

export function createDefaultCoopSynergyState(): CoopSynergyState {
  return {
    parrySetupByEnemyId: {}, thermalSetupByEnemyId: {}, reactionIcdByEnemyId: {},
    sharedTurretOverdriveById: {}, syncArcs: [], reviveBySlot: {}, pings: [], lastPingCueAt: -10,
  };
}

export function ensureCoopSynergyState(world: World): CoopSynergyState {
  if (!world.runtime.coopSynergy) world.runtime.coopSynergy = createDefaultCoopSynergyState();
  return world.runtime.coopSynergy;
}

export function ensureReviveSlotState(world: World, slot: number): CoopReviveSlotState {
  const st = ensureCoopSynergyState(world);
  if (!st.reviveBySlot[slot]) st.reviveBySlot[slot] = { bleedoutRemainingSec: REVIVE_BLEEDOUT_SEC, bledOut: false, revivesUsedThisEncounter: 0 };
  return st.reviveBySlot[slot];
}

function pushSyncArc(
  world: World, kind: CoopReactionKind, fromSlot: number, toSlot: number,
  x1: number, y1: number, x2: number, y2: number, colorA: string, colorB: string, durationSec = 0.65,
): void {
  const st = ensureCoopSynergyState(world);
  if (st.syncArcs.length >= 10) st.syncArcs.shift();
  st.syncArcs.push({ id: world.allocId(), kind, fromSlot, toSlot, x1, y1, x2, y2, colorA, colorB, life: durationSec, maxLife: durationSec });
}

export function recordCoopParryOrFractureSetup(world: World, actor: PlayerEntity, enemy?: EnemyEntity | null): void {
  if (world.players.length <= 1) return;
  const st = ensureCoopSynergyState(world);
  if (enemy && !enemy.dying && enemy.hp > 0) {
    st.parrySetupByEnemyId[enemy.id] = { ownerSlot: actor.slot, timer: PARRY_RELAY_WINDOW_SEC };
    return;
  }
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dying && e.hp > 0 && Math.hypot(e.x - actor.x, e.y - actor.y) <= 420) {
      st.parrySetupByEnemyId[e.id] = { ownerSlot: actor.slot, timer: PARRY_RELAY_WINDOW_SEC };
    }
  }
}

export function recordCoopThermalSetup(world: World, actor: PlayerEntity, enemy: EnemyEntity): void {
  if (world.players.length <= 1 || enemy.dying || enemy.hp <= 0) return;
  ensureCoopSynergyState(world).thermalSetupByEnemyId[enemy.id] = { ownerSlot: actor.slot, timer: 3.0 };
}

function hasConductiveWaterOrShock(world: World, playerB: PlayerEntity, enemy: EnemyEntity, isCrit: boolean): boolean {
  if (isCrit || enemy.freezeTimer > 0) return true;
  if (isShallowWaterAt(world, enemy.x, enemy.y) || isInRiftWeaverFloodedWater(world, enemy.x, enemy.y)) return true;
  if (
    playerB.activeWeapon === 'plasma' || playerB.activeWeapon === 'tesla_staff' ||
    playerB.activeWeapon === 'cryo_bow' || playerB.activeWeapon === 'cryo_halberd' ||
    playerB.activeWeapon === 'voltaic_katana' || playerB.synergies.chainLightning
  ) return true;
  return evaluatePlayerSynergies(world, playerB, { recordCodex: false }).tiers.status_conduit >= 2;
}

/** Evaluates Relevo de Parada & Ignición Cruzada on player hit (strict 3.0s per-target ICD). */
export function onCoopEnemyHitSynergy(
  world: World, attacker: PlayerEntity, enemy: EnemyEntity, hitDamage: number, isCrit: boolean,
): { reaction: Exclude<CoopReactionKind, 'shared_network'> | null; bonusDamage: number } {
  if (world.players.length <= 1 || enemy.dying || enemy.hp <= 0) return { reaction: null, bonusDamage: 0 };
  const st = ensureCoopSynergyState(world);
  if ((enemy.fractureTimer ?? 0) > 0 && !st.parrySetupByEnemyId[enemy.id]) {
    st.parrySetupByEnemyId[enemy.id] = { ownerSlot: attacker.slot, timer: PARRY_RELAY_WINDOW_SEC };
  }
  const thermal =
    (enemy.burnTimer ?? 0) > 0 ||
    ((attacker.triggerHeat ?? 0) >= SYNERGY_COMBAT_VALUES.overheatVentMinHeat &&
      evaluatePlayerSynergies(world, attacker, { recordCodex: false }).tiers.overheat_vent >= 2) ||
    attacker.activeWeapon === 'furnace_hammer' ||
    attacker.activeWeapon === 'brimstone_eye' ||
    attacker.activeWeapon === 'flamethrower';
  if (thermal && (!st.thermalSetupByEnemyId[enemy.id] || st.thermalSetupByEnemyId[enemy.id].ownerSlot === attacker.slot)) {
    st.thermalSetupByEnemyId[enemy.id] = { ownerSlot: attacker.slot, timer: 3.0 };
  }
  if ((st.reactionIcdByEnemyId[enemy.id] ?? 0) > 0) return { reaction: null, bonusDamage: 0 };

  const parrySetup = st.parrySetupByEnemyId[enemy.id];
  if (parrySetup && parrySetup.timer > 0 && parrySetup.ownerSlot !== attacker.slot) {
    const partnerA = world.getPlayerBySlot(parrySetup.ownerSlot);
    delete st.parrySetupByEnemyId[enemy.id];
    st.reactionIcdByEnemyId[enemy.id] = COOP_REACTION_ICD_SEC;
    const bonusDamage = Math.max(6, Math.round(hitDamage * PARRY_RELAY_BURST_RATIO));
    runGuardedProc(world.runtime.procContext, () => { if (!enemy.dying && enemy.hp > 0) world.damageEnemy(enemy, bonusDamage, 0, 0, false); });
    if (partnerA && partnerA.hp > 0) world.withPlayer(partnerA, () => world.restoreMana(PARRY_RELAY_MANA_GAIN, true));
    world.withPlayer(attacker, () => world.restoreMana(PARRY_RELAY_MANA_GAIN, true));
    const ax = partnerA?.x ?? attacker.x; const ay = partnerA?.y ?? attacker.y;
    pushSyncArc(world, 'parry_relay', parrySetup.ownerSlot, attacker.slot, ax, ay, enemy.x, enemy.y, '#fde047', '#22d3ee', 0.7);
    pushSyncArc(world, 'parry_relay', attacker.slot, parrySetup.ownerSlot, attacker.x, attacker.y, enemy.x, enemy.y, '#22d3ee', '#fde047', 0.7);
    spawnChainArc(world, ax, ay, enemy.x, enemy.y, '#fde047');
    spawnChainArc(world, attacker.x, attacker.y, enemy.x, enemy.y, '#22d3ee');
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 26, '✦ RELEVO DE PARADA +10 MP', '#fde047', 'callout', 1.12);
    return { reaction: 'parry_relay', bonusDamage };
  }

  const thermalSetup = st.thermalSetupByEnemyId[enemy.id];
  if (thermalSetup && thermalSetup.timer > 0 && thermalSetup.ownerSlot !== attacker.slot && hasConductiveWaterOrShock(world, attacker, enemy, isCrit)) {
    const partnerA = world.getPlayerBySlot(thermalSetup.ownerSlot);
    delete st.thermalSetupByEnemyId[enemy.id];
    st.reactionIcdByEnemyId[enemy.id] = COOP_REACTION_ICD_SEC;
    const arcDamage = Math.max(14, Math.round(hitDamage * 0.25));
    runGuardedProc(world.runtime.procContext, () => {
      for (let i = 0; i < world.enemies.length; i++) {
        const t = world.enemies[i];
        if (!t.dying && t.hp > 0 && Math.hypot(t.x - enemy.x, t.y - enemy.y) <= CROSS_IGNITION_ARC_RADIUS_PX + t.radius) {
          world.damageEnemy(t, arcDamage, 0, 0, false);
          if (t.id !== enemy.id) spawnChainArc(world, enemy.x, enemy.y, t.x, t.y, '#38bdf8');
        }
      }
    });
    for (const p of [partnerA, attacker]) {
      if (!p || p.hp <= 0) continue;
      p.abilityCooldownTimer = Math.max(0, +(p.abilityCooldownTimer - CROSS_IGNITION_CD_TRIM_SEC).toFixed(3));
      p.classSkillCooldownTimer = Math.max(0, +((p.classSkillCooldownTimer ?? 0) - CROSS_IGNITION_CD_TRIM_SEC).toFixed(3));
    }
    pushSyncArc(world, 'cross_ignition', thermalSetup.ownerSlot, attacker.slot, partnerA?.x ?? attacker.x, partnerA?.y ?? attacker.y, enemy.x, enemy.y, '#f97316', '#38bdf8', 0.7);
    world.spawnShockwave(enemy.x, enemy.y, CROSS_IGNITION_ARC_RADIUS_PX, '#38bdf8', 0.3);
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 26, '⚡ IGNICIÓN CRUZADA -1.0s CD', '#38bdf8', 'callout', 1.12);
    return { reaction: 'cross_ignition', bonusDamage: arcDamage };
  }
  return { reaction: null, bonusDamage: 0 };
}

/** Red Compartida: firing <= 160px of ally's turret grants +1 pierce & +15% overdrive (capped +25%, non-stacking). */
export function applyCoopSharedNetworkOnShot(
  world: World, shooter: PlayerEntity, minProjId: number,
): { linkedTurrets: number; pierceGranted: number; overdriveBonus: number } {
  if (world.players.length <= 1 || world.turrets.length === 0) return { linkedTurrets: 0, pierceGranted: 0, overdriveBonus: 0 };
  const st = ensureCoopSynergyState(world);
  let linkedTurrets = 0;
  let lastTurret: TurretPodEntity | null = null;
  for (let i = 0; i < world.turrets.length; i++) {
    const t = world.turrets[i];
    if (t.life > 0 && t.ownerSlot !== shooter.slot && Math.hypot(t.x - shooter.x, t.y - shooter.y) <= SHARED_NETWORK_RANGE_PX) {
      linkedTurrets += 1;
      lastTurret = t;
      st.sharedTurretOverdriveById[t.id] = { timer: SHARED_NETWORK_OVERDRIVE_SEC, bonus: SHARED_NETWORK_ALLY_OVERDRIVE, helperSlot: shooter.slot };
    }
  }
  if (linkedTurrets === 0) return { linkedTurrets: 0, pierceGranted: 0, overdriveBonus: 0 };
  let pierceGranted = 0;
  world.projectiles.forEachActive((p) => {
    if (p.id < minProjId || p.owner !== 'player' || p.ownerSlot !== shooter.slot || p.derived || p.zoneNetworkPierced) return;
    p.pierceLeft += SHARED_NETWORK_PIERCE_BONUS;
    p.zoneNetworkPierced = true;
    pierceGranted += 1;
  });
  if (lastTurret) pushSyncArc(world, 'shared_network', shooter.slot, lastTurret.ownerSlot, shooter.x, shooter.y, lastTurret.x, lastTurret.y, '#38bdf8', '#fde047', 0.4);
  return { linkedTurrets, pierceGranted, overdriveBonus: lastTurret ? getTurretEffectiveOverdriveBonus(world, lastTurret) : SHARED_NETWORK_ALLY_OVERDRIVE };
}

export function getTurretEffectiveOverdriveBonus(world: World, turret: TurretPodEntity): number {
  const ownerBonus = (turret.overdriveTimer ?? 0) > 0 ? SYNERGY_COMBAT_VALUES.zoneOverdriveFireRateBonus : 0;
  const shared = world.runtime.coopSynergy?.sharedTurretOverdriveById[turret.id];
  const allyBonus = shared && shared.timer > 0 ? shared.bonus : 0;
  return +Math.min(SHARED_NETWORK_MAX_OVERDRIVE, ownerBonus + allyBonus).toFixed(4);
}

export function onCoopPlayerDowned(world: World, player: PlayerEntity): void {
  if (world.players.length <= 1) return;
  const rs = ensureReviveSlotState(world, player.slot);
  rs.bledOut = rs.revivesUsedThisEncounter >= REVIVE_MAX_PER_ENCOUNTER;
  rs.bleedoutRemainingSec = rs.bledOut ? 0 : REVIVE_BLEEDOUT_SEC;
}

export function canPlayerCrawlWhileDowned(world: World, player: PlayerEntity): boolean {
  if (world.players.length <= 1 || player.hp > 0 || !player.downed) return false;
  const rs = ensureReviveSlotState(world, player.slot);
  return !rs.bledOut && rs.bleedoutRemainingSec > 0 && rs.revivesUsedThisEncounter < REVIVE_MAX_PER_ENCOUNTER;
}

export function completeTacticalRevive(world: World, target: PlayerEntity): boolean {
  if (!validateHostAuthority(world.netRole, 'revive_complete').allowed) return false;
  const rs = ensureReviveSlotState(world, target.slot);
  if (rs.revivesUsedThisEncounter >= REVIVE_MAX_PER_ENCOUNTER || rs.bledOut) return false;
  rs.revivesUsedThisEncounter += 1;
  rs.bleedoutRemainingSec = REVIVE_BLEEDOUT_SEC;
  rs.bledOut = false;
  world.revivePlayer(target, Math.min(target.maxHp, REVIVE_RISE_HP));
  target.invulnTimer = REVIVE_RISE_INVULN_SEC;
  world.withPlayer(target, () => world.restoreMana(REVIVE_RISE_MANA, true));
  world.spawnFloatingText(target.x, target.y - 46, `¡RESCATE TÁCTICO! +${REVIVE_RISE_MANA} MP`, '#34d399', 'callout', 1.12);
  return true;
}

export function applyClutchReviveShortcut(world: World, actor: PlayerEntity, source: 'parry' | 't3_interrupt'): number {
  if (world.players.length <= 1) return 0;
  let boosted = 0;
  for (let i = 0; i < world.players.length; i++) {
    const ally = world.players[i];
    if (ally.slot === actor.slot || ally.hp > 0) continue;
    const rs = ensureReviveSlotState(world, ally.slot);
    if (rs.bledOut || rs.revivesUsedThisEncounter >= REVIVE_MAX_PER_ENCOUNTER) continue;
    if (Math.hypot(ally.x - actor.x, ally.y - actor.y) > REVIVE_CLUTCH_RANGE_PX) continue;
    ally.downed = true;
    ally.reviveProgress = Math.min(1, +(ally.reviveProgress + REVIVE_CLUTCH_PROGRESS_BONUS).toFixed(4));
    boosted += 1;
    pushSyncArc(world, 'parry_relay', actor.slot, ally.slot, actor.x, actor.y, ally.x, ally.y, '#34d399', '#fde047', 0.6);
    world.spawnFloatingText(ally.x, ally.y - 38, source === 'parry' ? '✦ PARRY RESCATE +60%' : '✦ INTERRUPCIÓN RESCATE +60%', '#34d399', 'callout', 1.08);
    if (ally.reviveProgress >= 1 && completeTacticalRevive(world, ally)) {
      unlockGameplayAchievement('ACH_CLUTCH_PARRY_REVIVE');
    }
  }
  return boosted;
}

export function resetEncounterReviveCaps(world: World): void {
  const st = ensureCoopSynergyState(world);
  for (const key of Object.keys(st.reviveBySlot)) {
    const s = st.reviveBySlot[Number(key)];
    s.revivesUsedThisEncounter = 0; s.bledOut = false; s.bleedoutRemainingSec = REVIVE_BLEEDOUT_SEC;
  }
}

export function emitTacticalPing(world: World, slot: number, kind?: TacticalPingKind, x?: number, y?: number): CoopTacticalPing | null {
  const actor = world.getPlayerBySlot(slot) ?? world.getLocalPlayer();
  if (!actor) return null;
  const st = ensureCoopSynergyState(world);
  const px = Number.isFinite(x) ? Math.round(x as number) : Math.round(actor.x + Math.cos(actor.aimAngle) * 110);
  const py = Number.isFinite(y) ? Math.round(y as number) : Math.round(actor.y + Math.sin(actor.aimAngle) * 110);
  let resolved: TacticalPingKind = kind ?? 'target';
  if (!kind) {
    if (actor.downed || world.players.some((p) => p.downed && Math.hypot(p.x - px, p.y - py) <= 130)) resolved = 'assist';
    else if (world.enemies.some((e) => !e.dying && Math.hypot(e.x - px, e.y - py) <= 130)) resolved = 'target';
    else if (world.mortarTelegraphs.length > 0 || world.bossBeams.length > 0) resolved = 'danger';
  }
  st.pings = st.pings.filter((p) => p.slot !== slot);
  const ping: CoopTacticalPing = { id: world.allocId(), slot, kind: resolved, x: px, y: py, label: PING_LABELS[resolved], life: TACTICAL_PING_DURATION_SEC, maxLife: TACTICAL_PING_DURATION_SEC };
  st.pings.push(ping);
  st.lastPingCueAt = world.roomElapsedTime;
  return ping;
}

export function updateCoopSynergyAndRescue(world: World, dt: number): void {
  const st = ensureCoopSynergyState(world);
  for (const k of Object.keys(st.parrySetupByEnemyId)) { const id = Number(k); if ((st.parrySetupByEnemyId[id].timer -= dt) <= 0) delete st.parrySetupByEnemyId[id]; }
  for (const k of Object.keys(st.thermalSetupByEnemyId)) { const id = Number(k); if ((st.thermalSetupByEnemyId[id].timer -= dt) <= 0) delete st.thermalSetupByEnemyId[id]; }
  for (const k of Object.keys(st.reactionIcdByEnemyId)) { const id = Number(k); if ((st.reactionIcdByEnemyId[id] -= dt) <= 0) delete st.reactionIcdByEnemyId[id]; }
  for (const k of Object.keys(st.sharedTurretOverdriveById)) { const id = Number(k); if ((st.sharedTurretOverdriveById[id].timer -= dt) <= 0) delete st.sharedTurretOverdriveById[id]; }
  for (let i = st.syncArcs.length - 1; i >= 0; i--) { if ((st.syncArcs[i].life -= dt) <= 0) st.syncArcs.splice(i, 1); }
  for (let i = st.pings.length - 1; i >= 0; i--) { if ((st.pings[i].life -= dt) <= 0) st.pings.splice(i, 1); }

  if (world.players.length > 1) {
    for (let zi = 0; zi < world.statusZones.length; zi++) {
      const z = world.statusZones[zi];
      if (z.kind !== 'fire' || z.life <= 0 || z.ownerSlot === undefined) continue;
      for (let ei = 0; ei < world.enemies.length; ei++) {
        const e = world.enemies[ei];
        if (!e.dying && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) st.thermalSetupByEnemyId[e.id] = { ownerSlot: z.ownerSlot, timer: 3.0 };
      }
    }
  }
  if (world.players.length <= 1) return;
  for (let i = 0; i < world.players.length; i++) {
    const d = world.players[i];
    if (d.hp > 0) continue;
    d.downed = true;
    const rs = ensureReviveSlotState(world, d.slot);
    if (rs.revivesUsedThisEncounter >= REVIVE_MAX_PER_ENCOUNTER) { rs.bledOut = true; rs.bleedoutRemainingSec = 0; d.reviveProgress = 0; continue; }
    if (rs.bledOut) continue;
    let helpers = 0;
    for (let j = 0; j < world.players.length; j++) {
      const h = world.players[j];
      if (h.hp > 0 && Math.hypot(h.x - d.x, h.y - d.y) <= REVIVE_CHANNEL_RANGE_PX) helpers += 1;
    }
    if (helpers > 0) {
      d.reviveProgress = Math.min(1, d.reviveProgress + (dt / REVIVE_CHANNEL_DURATION_SEC) * (1 + 0.5 * (helpers - 1)));
    } else {
      rs.bleedoutRemainingSec = Math.max(0, +(rs.bleedoutRemainingSec - dt).toFixed(3));
      if (rs.bleedoutRemainingSec <= 0) { rs.bledOut = true; d.reviveProgress = 0; world.spawnFloatingText(d.x, d.y - 34, `${d.name} DESANGRADO`, '#fbbf24', 'warning', 1.02); continue; }
      d.reviveProgress = Math.max(0, d.reviveProgress - dt * 0.25);
    }
    if (d.reviveProgress >= 1) completeTacticalRevive(world, d);
  }
}
