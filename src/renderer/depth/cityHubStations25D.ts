/** Places of Amarra that can be used: forge, contracts, charts, dummy, names, lockers and the lock gate. */
import { getCampaignActById } from '../../data/campaignActs';
import { ECHO_NAME_LIST } from '../../data/echoNames';
import {
  BREATH_HEX,
  getPalette,
  HIT_FLASH_HEX,
  NIGHT_HEX,
  PROP_GLOW_HEX,
  PROP_HEX,
} from '../../data/visualPalette';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import type { CityHubState, HubStationDef } from '../../core/hub/cityHubState';
import { getReduceMotionPreference } from '../../systems/atmosphereAndCamera';
import { getFurnaceFate } from '../../systems/furnace';
import { mixHex } from '../figures/figureColor';
import { CHART_TABLE, DUMMY, LOCKERS, NAME_WALL, NOTICE_BOARD } from '../figures/props/amarraProps';
import { FORGE } from '../figures/props/campProps';
import {
  LOCK_GATE,
  LOCK_GATE_OPEN_SEC,
  LOCK_GATE_OPEN_STEPS,
  lockGateTargetOpen,
  quantiseLockGateStep,
} from '../figures/props/lockGateProps';
import { drawRegionProp } from '../layers/regionPropDraw';
import { drawAnchoredShadow } from './depth25DMetrics';

interface LockGateMotionState {
  open: number;
  clock: number;
}

const lockGateMotion = new WeakMap<CityHubState, LockGateMotionState>();

/** Advances local-only gate opening over 0.6 s toward the smoothstep distance target. */
export function stepLockGateOpen(
  hub: CityHubState,
  distPx: number,
  clock: number,
  reduceMotion = getReduceMotionPreference(),
): number {
  const target = lockGateTargetOpen(distPx);
  const prev = lockGateMotion.get(hub);
  if (!prev || reduceMotion || !Number.isFinite(clock) || clock < prev.clock || clock - prev.clock > 1) {
    lockGateMotion.set(hub, { open: target, clock: Number.isFinite(clock) ? clock : 0 });
    return target;
  }
  const dt = clock - prev.clock;
  if (dt <= 0) return prev.open;
  const maxStep = dt / LOCK_GATE_OPEN_SEC;
  const delta = target - prev.open;
  const next = Math.abs(delta) <= maxStep ? target : prev.open + Math.sign(delta) * maxStep;
  prev.open = next;
  prev.clock = clock;
  return next;
}

export function drawHubStationHalo(
  ctx: CanvasRenderingContext2D,
  st: HubStationDef,
  color: string,
  isNear: boolean,
  clock: number,
): void {
  if (!isNear) return;
  const pulse = getReduceMotionPreference() ? 1 : 1 + 0.04 * Math.sin(clock * 4.5);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.68;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(
    st.x,
    st.y + 8,
    (st.radius + 22) * pulse,
    (st.radius + 12) * 0.62 * pulse,
    0,
    0,
    Math.PI * 2,
  );
  ctx.stroke();
  ctx.restore();
}

/** Rest, known or neither, for each name of the local player's own save. */
function nameSlots(): string {
  const memory = getNarrativeMemory();
  return ECHO_NAME_LIST.map(({ id }) => {
    if (memory.restedNames.includes(id)) return 'r';
    return memory.knownNames.includes(id) || memory.fallenAllies.includes(id) ? 'k' : '-';
  }).join('');
}

function drawDummy(ctx: CanvasRenderingContext2D, d: CityHubState['dummy']): void {
  const footY = d.y + 16;
  ctx.save();
  // It is hung on a cross: a hit pushes the coat back.
  drawRegionProp(ctx, DUMMY, { mode: d.mode }, d.mode, d.x + d.recoilKick, footY, 0, d.hitFlashTimer > 0 ? 1 : 0);
  if (d.shield > 0) {
    ctx.strokeStyle = d.shieldFlashTimer > 0 ? HIT_FLASH_HEX : PROP_GLOW_HEX.rune;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(d.x, footY - 34, d.radius + 12, d.radius + 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  if (d.dps <= 0) return;
  const y = footY - 96;
  ctx.save();
  ctx.fillStyle = NIGHT_HEX;
  ctx.globalAlpha = 0.82;
  ctx.fillRect(d.x - 68, y - 14, 136, 30);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = PROP_HEX.shell;
  ctx.font = 'bold 11px monospace';
  ctx.fillText(`DPS ${Math.round(d.dps)} · MAX ${Math.round(d.peakHit)}`, d.x, y - 1);
  ctx.fillStyle = PROP_HEX.paper;
  ctx.font = 'bold 9px monospace';
  ctx.fillText(d.mode === 'boss' ? 'JEFE (CAP 14%)' : d.mode === 'armored' ? 'BLINDADO' : 'NORMAL', d.x, y + 11);
  ctx.restore();
}

/** The harbour lock gate opening onto the night of the selected act. */
function drawLockGate(
  ctx: CanvasRenderingContext2D,
  hub: CityHubState,
  st: HubStationDef,
  clock: number,
  localPlayer?: { readonly x: number; readonly y: number } | null,
): void {
  const act = getCampaignActById(hub.selectedActId);
  const skyHex = getPalette(act.biomeId).world;
  const dist = localPlayer ? Math.hypot(localPlayer.x - st.x, localPlayer.y - st.y) : Infinity;
  const open = stepLockGateOpen(hub, dist, clock);
  const step = quantiseLockGateStep(open);
  const qOpen = step / (LOCK_GATE_OPEN_STEPS - 1);
  const footY = st.y + 20;

  // Thin cold floor light spilling through the parted iron leaves
  if (qOpen > 0) {
    const gapHalf = Math.max(2, qOpen * 19);
    const reach = 14 + qOpen * 30;
    ctx.save();
    ctx.fillStyle = mixHex(skyHex, BREATH_HEX, 0.34);
    ctx.globalAlpha = 0.16 * qOpen;
    ctx.beginPath();
    ctx.moveTo(st.x - gapHalf, footY - 1);
    ctx.lineTo(st.x + gapHalf, footY - 1);
    ctx.lineTo(st.x + gapHalf * 1.45, footY + reach);
    ctx.lineTo(st.x - gapHalf * 1.45, footY + reach);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawRegionProp(ctx, LOCK_GATE, { open: qOpen, skyHex }, `${act.biomeId}:${step}`, st.x, footY, clock);
}

export function drawHubStation25D(
  ctx: CanvasRenderingContext2D,
  hub: CityHubState,
  st: HubStationDef,
  isNear: boolean,
  activeCount: number,
  claimable: number,
  clock: number,
  localPlayer?: { readonly x: number; readonly y: number } | null,
): void {
  const shadowRx = st.id === 'expedition_portal' ? 76 : st.radius * 1.15;
  const shadowRy = st.id === 'expedition_portal' ? 14 : st.radius * 0.36;
  drawAnchoredShadow(ctx, st.x, st.y + 17, shadowRx, shadowRy, 0, 0.66);
  const footY = st.y + 16;
  if (st.id === 'blacksmith_forge') {
    const fire = getFurnaceFate() ?? undefined;
    drawRegionProp(ctx, FORGE, { used: false, fire }, fire ?? '0', st.x, footY, clock);
  } else if (st.id === 'contract_board') {
    const taken = Math.min(4, activeCount);
    drawRegionProp(ctx, NOTICE_BOARD, { taken, due: claimable > 0 }, `${taken}${claimable > 0 ? 1 : 0}`, st.x, footY);
  } else if (st.id === 'cartographer_table') drawRegionProp(ctx, CHART_TABLE, null, '', st.x, footY);
  else if (st.id === 'training_dummy') drawDummy(ctx, hub.dummy);
  else if (st.id === 'name_wall') {
    const slots = nameSlots();
    drawRegionProp(ctx, NAME_WALL, { slots }, slots, st.x, footY);
  } else if (st.id === 'locker') drawRegionProp(ctx, LOCKERS, null, '', st.x, footY);
  else drawLockGate(ctx, hub, st, clock, localPlayer);
  drawHubStationHalo(ctx, st, PROP_GLOW_HEX.flame, isNear, clock);
}
