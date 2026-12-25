/**
 * Systemic Region 2 LDtk Tiles (`IntGrid 6` Voltaic Conduits & `IntGrid 7` Phase Gates)
 * + `voltaic_storm` Weather Flash Scheduler:
 * - IntGrid 6 (`voltaic_conduit`): Floor rail; hit by electric attack (`status_conduit`/`tesla_staff`/
 *   `voltaic_ambush`), Vapor Conductor, Perfect Parry, or T3 Interrupt -> fires 160px Grid Pulse
 *   (2.5s CD/node) applying Mark + 0.8s stun to foes on linked rails and refunding +8 MP.
 *   Enemy T2 impacts can overload a rail (clear T2 floor telegraph -> dodge or parry).
 * - IntGrid 7 (`phase_gate`): Cycling barrier (3.5s closed / 2.5s open) or switch-toggled;
 *   blocks normal walk/shots while closed, while `pierce`/`ricochet_artillery` pass/bounce and Dash phases through.
 * - `voltaic_storm`: Every 9.0s, a 0.7s telegraphed static flash charges 1 random (`world.rngs`) IntGrid 6 rail.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { PlayerEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { REGION_CELL, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { evaluatePlayerSynergies, hasFantasyTier } from './synergyEvaluator';
import { VOLTAIC_STORM_INTERVAL_SEC, VOLTAIC_STORM_SECTOR_IDS, VOLTAIC_STORM_TELEGRAPH_SEC } from './atmosphereWeather';

export const VOLTAIC_CONDUIT_PULSE_RADIUS_PX = 160 as const;
export const VOLTAIC_CONDUIT_COOLDOWN_SEC = 2.5 as const;
export const VOLTAIC_CONDUIT_STUN_SEC = 0.8 as const;
export const VOLTAIC_CONDUIT_MARK_SEC = 3.0 as const;
export const VOLTAIC_CONDUIT_MANA_REFUND = 8 as const;
export const VOLTAIC_CONDUIT_PULSE_DAMAGE = 24 as const;
export const VOLTAIC_OVERLOAD_TELEGRAPH_SEC = 0.72 as const;

export const PHASE_GATE_CLOSED_SEC = 3.5 as const;
export const PHASE_GATE_OPEN_SEC = 2.5 as const;
export const PHASE_GATE_CYCLE_SEC = PHASE_GATE_CLOSED_SEC + PHASE_GATE_OPEN_SEC;

export type VoltaicConduitTriggerSource =
  | 'electric_attack'
  | 'vapor_conductor'
  | 'perfect_parry'
  | 't3_interrupt'
  | 'storm'
  | 'arc_counter'
  | 'boss_parry';

export interface EnergizedConduitVisual {
  col: number;
  row: number;
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
  allied: boolean;
}

export interface OverloadedConduitHazard {
  col: number;
  row: number;
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
  enemyId: number;
}

export interface VoltaicTerrainRuntimeState {
  phaseClockSec: number;
  phaseGateOverrideOpenBySector: Record<string, boolean>;
  conduitCooldownsByCell: Record<number, number>;
  energizedConduits: EnergizedConduitVisual[];
  overloadedConduits: OverloadedConduitHazard[];
  stormCooldownSec: number;
  stormTelegraphSec: number;
  stormTargetCol: number;
  stormTargetRow: number;
  lastPulseManaRefund: number;
  lastPulseHits: number;
}

export function createDefaultVoltaicTerrainState(): VoltaicTerrainRuntimeState {
  return {
    phaseClockSec: 0,
    phaseGateOverrideOpenBySector: {},
    conduitCooldownsByCell: {},
    energizedConduits: [],
    overloadedConduits: [],
    stormCooldownSec: VOLTAIC_STORM_INTERVAL_SEC,
    stormTelegraphSec: 0,
    stormTargetCol: -1,
    stormTargetRow: -1,
    lastPulseManaRefund: 0,
    lastPulseHits: 0,
  };
}

export function ensureVoltaicTerrainState(world: World): VoltaicTerrainRuntimeState {
  if (!world.runtime.voltaicTerrain) {
    world.runtime.voltaicTerrain = createDefaultVoltaicTerrainState();
  }
  return world.runtime.voltaicTerrain;
}

export function resetSectorVoltaicTransientState(world: World): void {
  const vt = ensureVoltaicTerrainState(world);
  vt.conduitCooldownsByCell = {};
  vt.energizedConduits = [];
  vt.overloadedConduits = [];
  vt.stormCooldownSec = VOLTAIC_STORM_INTERVAL_SEC;
  vt.stormTelegraphSec = 0;
  vt.stormTargetCol = -1;
  vt.stormTargetRow = -1;
}

function getActiveSector(world: World): WorldSectorIR | null {
  const st = world.runtime.worldRegion;
  if (!st) return null;
  return getWorldRegionById(st.regionId)?.sectorById[st.activeSectorId] ?? null;
}

/** True when `IntGrid 7` phase gate is currently closed (`3.5s` closed / `2.5s` open, unless switch-toggled open). */
export function isPhaseGateClosed(world: World, sector?: WorldSectorIR | null): boolean {
  const vt = ensureVoltaicTerrainState(world);
  const sec = sector ?? getActiveSector(world);
  if (sec && vt.phaseGateOverrideOpenBySector[sec.id]) return false;
  const phase = ((vt.phaseClockSec % PHASE_GATE_CYCLE_SEC) + PHASE_GATE_CYCLE_SEC) % PHASE_GATE_CYCLE_SEC;
  return phase < PHASE_GATE_CLOSED_SEC;
}

/** Switch-toggles all `IntGrid 7` phase gates in a sector open or back to automatic cycling. */
export function setSectorPhaseGatesOpen(world: World, sectorId: string, open: boolean): void {
  ensureVoltaicTerrainState(world).phaseGateOverrideOpenBySector[sectorId] = open;
}

/** Returns true if a projectile or its owner qualifies as an electric attack for IntGrid 6 conduits. */
export function isElectricConduitAttack(world: World, proj: ProjectileEntity, owner: PlayerEntity): boolean {
  if (proj.owner !== 'player') return false;
  if (proj.kind === 'plasma' || proj.chainLeft > 0 || owner.activeWeapon === 'tesla_staff') return true;
  if (owner.synergies.chainLightning) return true;
  const syn = evaluatePlayerSynergies(world, owner, { recordCodex: false });
  return syn.tiers.status_conduit >= 2 || syn.activeCatalysts.includes('voltaic_ambush');
}

/** Returns true if a player projectile bounces cleanly off a closed IntGrid 7 phase gate. */
export function canProjectileRicochetPhaseGate(world: World, proj: ProjectileEntity): boolean {
  if (proj.kind === 'rocket') return false;
  if (proj.bouncesLeft > 0) return true;
  if (proj.owner === 'player') {
    const owner = world.getPlayerBySlot(proj.ownerSlot) ?? world.getLocalPlayer();
    return hasFantasyTier(world, owner, 'ricochet_artillery', 2);
  }
  return false;
}

/** Collects orthogonally connected `IntGrid 6` conduit rail cells (bounded to 48 cells). */
export function collectLinkedConduitCluster(
  sector: WorldSectorIR,
  startCol: number,
  startRow: number,
): Array<{ col: number; row: number; idx: number; x: number; y: number }> {
  const out: Array<{ col: number; row: number; idx: number; x: number; y: number }> = [];
  const visited = new Set<number>();
  const stack: Array<[number, number]> = [[startCol, startRow]];
  const ts = sector.tileSize;
  while (stack.length > 0 && out.length < 48) {
    const [c, r] = stack.pop()!;
    if (c < 0 || c >= sector.cols || r < 0 || r >= sector.rows) continue;
    const idx = r * sector.cols + c;
    if (visited.has(idx) || sector.collisionGrid[idx] !== REGION_CELL.VOLTAIC_CONDUIT) continue;
    visited.add(idx);
    out.push({ col: c, row: r, idx, x: (c + 0.5) * ts, y: (r + 0.5) * ts });
    stack.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
  }
  return out;
}

function findNearestConduitCell(
  sector: WorldSectorIR,
  x: number,
  y: number,
  maxRadiusPx: number,
): { col: number; row: number; idx: number } | null {
  const ts = sector.tileSize;
  const c0 = Math.floor(x / ts);
  const r0 = Math.floor(y / ts);
  if (c0 >= 0 && c0 < sector.cols && r0 >= 0 && r0 < sector.rows) {
    const idx0 = r0 * sector.cols + c0;
    if (sector.collisionGrid[idx0] === REGION_CELL.VOLTAIC_CONDUIT) return { col: c0, row: r0, idx: idx0 };
  }
  const radCells = Math.max(1, Math.ceil(maxRadiusPx / ts));
  let best: { col: number; row: number; idx: number } | null = null;
  let bestDistSq = maxRadiusPx * maxRadiusPx;
  for (let r = Math.max(0, r0 - radCells); r <= Math.min(sector.rows - 1, r0 + radCells); r++) {
    for (let c = Math.max(0, c0 - radCells); c <= Math.min(sector.cols - 1, c0 + radCells); c++) {
      const idx = r * sector.cols + c;
      if (sector.collisionGrid[idx] !== REGION_CELL.VOLTAIC_CONDUIT) continue;
      const dx = (c + 0.5) * ts - x;
      const dy = (r + 0.5) * ts - y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        best = { col: c, row: r, idx };
      }
    }
  }
  return best;
}

/**
 * Triggers a `160px` allied Grid Pulse along linked `IntGrid 6` rails (`2.5s` CD/node):
 * applies Mark + `0.8s` stun to foes on linked rails, Fractures P1 `aether_sovereign`,
 * shatters nearby `chrono_bulwark` stasis domes, and refunds `+8 MP`.
 */
export function triggerVoltaicConduitPulse(
  world: World,
  x: number,
  y: number,
  source: VoltaicConduitTriggerSource,
  actorSlot = world.localSlot,
  searchRadiusPx = 112,
): { pulsed: boolean; hits: number; manaRefunded: number; shatteredDomes: number } {
  const sector = getActiveSector(world);
  if (!sector) return { pulsed: false, hits: 0, manaRefunded: 0, shatteredDomes: 0 };
  const origin = findNearestConduitCell(sector, x, y, searchRadiusPx);
  if (!origin) return { pulsed: false, hits: 0, manaRefunded: 0, shatteredDomes: 0 };

  const vt = ensureVoltaicTerrainState(world);
  if ((vt.conduitCooldownsByCell[origin.idx] ?? 0) > 0) {
    return { pulsed: false, hits: 0, manaRefunded: 0, shatteredDomes: 0 };
  }

  const cluster = collectLinkedConduitCluster(sector, origin.col, origin.row);
  if (cluster.length === 0) return { pulsed: false, hits: 0, manaRefunded: 0, shatteredDomes: 0 };

  vt.conduitCooldownsByCell[origin.idx] = VOLTAIC_CONDUIT_COOLDOWN_SEC;
  for (let i = 0; i < cluster.length; i++) {
    const node = cluster[i];
    vt.energizedConduits.push({
      col: node.col,
      row: node.row,
      x: node.x,
      y: node.y,
      timer: 0.55,
      maxTimer: 0.55,
      allied: true,
    });
  }
  if (vt.energizedConduits.length > 64) vt.energizedConduits.splice(0, vt.energizedConduits.length - 64);

  const actor = world.getPlayerBySlot(actorSlot) ?? world.getLocalPlayer();
  let hits = 0;
  const hitIds = new Set<number>();
  const ox = (origin.col + 0.5) * sector.tileSize;
  const oy = (origin.row + 0.5) * sector.tileSize;

  for (let ei = 0; ei < world.enemies.length; ei++) {
    const e = world.enemies[ei];
    if (e.dying || e.hp <= 0 || hitIds.has(e.id)) continue;
    let inPulse = Math.hypot(e.x - ox, e.y - oy) <= VOLTAIC_CONDUIT_PULSE_RADIUS_PX + e.radius;
    if (!inPulse) {
      for (let ci = 0; ci < cluster.length; ci++) {
        if (Math.hypot(e.x - cluster[ci].x, e.y - cluster[ci].y) <= 58 + e.radius) {
          inPulse = true;
          break;
        }
      }
    }
    if (!inPulse) continue;
    hitIds.add(e.id);
    hits += 1;
    e.markTimer = Math.max(e.markTimer ?? 0, VOLTAIC_CONDUIT_MARK_SEC);
    e.stunTimer = Math.max(e.stunTimer ?? 0, VOLTAIC_CONDUIT_STUN_SEC);
    if (e.isBoss && world.runtime.arenaBoss?.bossId === 'aether_sovereign') {
      e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.5);
    }
    world.withPlayer(actor, () => {
      world.damageEnemy(e, VOLTAIC_CONDUIT_PULSE_DAMAGE, 0, 0, false);
    });
  }

  let shatteredDomes = 0;
  const vc = world.runtime.voltaicCombat;
  if (vc && vc.stasisDomes.length > 0) {
    for (let i = 0; i < vc.stasisDomes.length; i++) {
      const dome = vc.stasisDomes[i];
      if (dome.shattered) continue;
      if (Math.hypot(dome.x - ox, dome.y - oy) <= VOLTAIC_CONDUIT_PULSE_RADIUS_PX + dome.radius) {
        dome.pendingConduitShatter = true;
        shatteredDomes += 1;
      }
    }
  }

  let manaRefunded = 0;
  if (source !== 'storm' && actor && actor.hp > 0) {
    world.withPlayer(actor, () => world.restoreMana(VOLTAIC_CONDUIT_MANA_REFUND, true));
    manaRefunded = VOLTAIC_CONDUIT_MANA_REFUND;
  }

  vt.lastPulseManaRefund = manaRefunded;
  vt.lastPulseHits = hits;
  world.spawnShockwave(ox, oy, VOLTAIC_CONDUIT_PULSE_RADIUS_PX, '#38bdf8', 0.34);
  world.spawnParticles(ox, oy, '#7dd3fc', 16, 230, [2.0, 4.4]);
  if (manaRefunded > 0) {
    world.spawnFloatingText(ox, oy - 28, `⚡ PULSO DE RED +${manaRefunded} MP`, '#38bdf8', 'callout', 1.08);
  }
  return { pulsed: true, hits, manaRefunded, shatteredDomes };
}

/** Enemy T2 impact overloads a nearby `IntGrid 6` rail with a clear T2 floor telegraph (dodge or parry). */
export function overloadVoltaicConduitFromEnemyT2(
  world: World,
  x: number,
  y: number,
  enemyId: number,
): boolean {
  const sector = getActiveSector(world);
  if (!sector) return false;
  const origin = findNearestConduitCell(sector, x, y, 128);
  if (!origin) return false;
  const vt = ensureVoltaicTerrainState(world);
  const cluster = collectLinkedConduitCluster(sector, origin.col, origin.row);
  let added = false;
  for (let i = 0; i < Math.min(cluster.length, 6); i++) {
    const node = cluster[i];
    if (vt.overloadedConduits.some((o) => o.col === node.col && o.row === node.row)) continue;
    vt.overloadedConduits.push({
      col: node.col,
      row: node.row,
      x: node.x,
      y: node.y,
      timer: VOLTAIC_OVERLOAD_TELEGRAPH_SEC,
      maxTimer: VOLTAIC_OVERLOAD_TELEGRAPH_SEC,
      enemyId,
    });
    added = true;
  }
  if (added) {
    world.spawnFloatingText(
      (origin.col + 0.5) * sector.tileSize,
      (origin.row + 0.5) * sector.tileSize - 24,
      '⚠ SOBRECARGA DE RIEL (T2)',
      '#f43f5e',
      'warning',
      1.04,
    );
  }
  return added;
}

/** Steps Phase Gate cycles, Conduit cooldowns, Enemy T2 Rail Overloads, and `voltaic_storm` 9.0s/0.7s flashes. */
export function tickVoltaicTerrainSystem(world: World, dt: number): void {
  const vt = ensureVoltaicTerrainState(world);
  const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);
  vt.phaseClockSec = +(vt.phaseClockSec + safeDt).toFixed(4);

  for (const key of Object.keys(vt.conduitCooldownsByCell)) {
    const idx = Number(key);
    vt.conduitCooldownsByCell[idx] = Math.max(0, +(vt.conduitCooldownsByCell[idx] - safeDt).toFixed(4));
    if (vt.conduitCooldownsByCell[idx] <= 0) delete vt.conduitCooldownsByCell[idx];
  }

  for (let i = vt.energizedConduits.length - 1; i >= 0; i--) {
    vt.energizedConduits[i].timer -= safeDt;
    if (vt.energizedConduits[i].timer <= 0) vt.energizedConduits.splice(i, 1);
  }

  // Resolve enemy T2 rail overloads (dodge or parry!)
  for (let i = vt.overloadedConduits.length - 1; i >= 0; i--) {
    const ov = vt.overloadedConduits[i];
    ov.timer -= safeDt;
    if (ov.timer <= 0.22) {
      let parried = false;
      for (let pi = 0; pi < world.players.length; pi++) {
        const p = world.players[pi];
        if (p.hp <= 0 || (p.parryWindowTimer ?? 0) <= 0) continue;
        if (Math.hypot(p.x - ov.x, p.y - ov.y) <= 68 + p.radius) {
          vt.overloadedConduits.splice(i, 1);
          triggerVoltaicConduitPulse(world, ov.x, ov.y, 'perfect_parry', p.slot, 64);
          parried = true;
          break;
        }
      }
      if (parried) continue;
    }
    if (ov.timer <= 0) {
      world.spawnShockwave(ov.x, ov.y, 76, '#f43f5e', 0.28);
      for (const victim of world.playersInCircle(ov.x, ov.y, 52)) {
        if (victim.dashTimer > 0) continue;
        world.withPlayer(victim, () => world.damagePlayer(2, 'Sobrecarga de Riel Voltaico'));
      }
      vt.overloadedConduits.splice(i, 1);
    }
  }

  // Systemic `voltaic_storm`: every 9.0s, a 0.7s telegraphed static flash charges 1 random IntGrid 6 rail
  const sector = getActiveSector(world);
  if (!sector || !VOLTAIC_STORM_SECTOR_IDS.has(sector.id)) {
    vt.stormTelegraphSec = 0;
    vt.stormTargetCol = -1;
    vt.stormTargetRow = -1;
    return;
  }

  if (vt.stormTelegraphSec > 0) {
    vt.stormTelegraphSec = Math.max(0, +(vt.stormTelegraphSec - safeDt).toFixed(4));
    if (vt.stormTelegraphSec <= 0 && vt.stormTargetCol >= 0 && vt.stormTargetRow >= 0) {
      const tx = (vt.stormTargetCol + 0.5) * sector.tileSize;
      const ty = (vt.stormTargetRow + 0.5) * sector.tileSize;
      triggerVoltaicConduitPulse(world, tx, ty, 'storm', world.localSlot, 48);
      vt.stormTargetCol = -1;
      vt.stormTargetRow = -1;
      vt.stormCooldownSec = VOLTAIC_STORM_INTERVAL_SEC;
    }
    return;
  }

  vt.stormCooldownSec = Math.max(0, +(vt.stormCooldownSec - safeDt).toFixed(4));
  if (vt.stormCooldownSec <= 0) {
    const conduits: Array<{ col: number; row: number }> = [];
    for (let r = 0; r < sector.rows; r++) {
      for (let c = 0; c < sector.cols; c++) {
        if (sector.collisionGrid[r * sector.cols + c] === REGION_CELL.VOLTAIC_CONDUIT) {
          conduits.push({ col: c, row: r });
        }
      }
    }
    if (conduits.length > 0) {
      const chosen = world.rngs.props.pick(conduits);
      vt.stormTargetCol = chosen.col;
      vt.stormTargetRow = chosen.row;
      vt.stormTelegraphSec = VOLTAIC_STORM_TELEGRAPH_SEC;
      world.spawnShockwave(
        (chosen.col + 0.5) * sector.tileSize,
        (chosen.row + 0.5) * sector.tileSize,
        92,
        '#7dd3fc',
        0.35,
      );
    } else {
      vt.stormCooldownSec = VOLTAIC_STORM_INTERVAL_SEC;
    }
  }
}
