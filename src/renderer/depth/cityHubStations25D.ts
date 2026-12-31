/** Places of Amarra that can be used: forge, contracts, charts, dummy, names, lockers and the way to the front. */
import { getCampaignActById } from '../../data/campaignActs';
import { ECHO_NAME_LIST } from '../../data/echoNames';
import { HIT_FLASH_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../data/visualPalette';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import type { CityHubState, HubStationDef } from '../../core/hub/cityHubState';
import { CHART_TABLE, DUMMY, LOCKERS, NAME_WALL, NOTICE_BOARD } from '../figures/props/amarraProps';
import { getFurnaceFate } from '../../systems/furnace';
import { FORGE } from '../figures/props/campProps';
import { ARCH } from '../figures/props/machineProps';
import { drawRegionProp } from '../layers/regionPropDraw';
import { drawAnchoredShadow } from './depth25DMetrics';

export function drawHubStationHalo(
  ctx: CanvasRenderingContext2D,
  st: HubStationDef,
  color: string,
  isNear: boolean,
  clock: number,
): void {
  const pulse = 1 + 0.05 * Math.sin(clock * 4.5);
  ctx.save();
  if (isNear) {
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(
    st.x,
    st.y + 8,
    (st.radius + (isNear ? 24 : 16)) * pulse,
    (st.radius + (isNear ? 14 : 9)) * 0.62 * pulse,
    0,
    0,
    Math.PI * 2,
  );
  ctx.stroke();
  }

  const labelY = st.y + st.radius + 26;
  ctx.globalAlpha = 1;
  ctx.fillStyle = isNear ? '#090a0e' : 'rgba(9, 10, 14, 0.84)';
  ctx.fillRect(st.x - 76, labelY - 13, 152, 22);
  ctx.strokeStyle = isNear ? color : '#3a3e47';
  ctx.lineWidth = isNear ? 2 : 1;
  ctx.strokeRect(st.x - 76, labelY - 13, 152, 22);
  ctx.fillStyle = isNear ? color : '#e5dfd2';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(isNear ? `[E] ${st.shortLabel}` : `${st.glyph} ${st.shortLabel}`, st.x, labelY + 2);
  ctx.restore();
}

/** Rest, known or neither, for the eight names of the local player's own save. */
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
  if (d.dps <= 0 && d.peakHit <= 0 && d.mode === 'normal') return;
  const y = footY - 96;
  ctx.save();
  ctx.fillStyle = 'rgba(9, 10, 14, 0.82)';
  ctx.fillRect(d.x - 68, y - 14, 136, 30);
  ctx.textAlign = 'center';
  ctx.fillStyle = PROP_HEX.shell;
  ctx.font = 'bold 11px monospace';
  ctx.fillText(`DPS ${Math.round(d.dps)} · MAX ${Math.round(d.peakHit)}`, d.x, y - 1);
  ctx.fillStyle = PROP_HEX.paper;
  ctx.font = 'bold 9px monospace';
  ctx.fillText(d.mode === 'boss' ? 'JEFE (CAP 14%)' : d.mode === 'armored' ? 'BLINDADO' : 'NORMAL', d.x, y + 11);
  ctx.restore();
}

/** The old ring that opens on the front. Its plate says which act waits on the other side. */
function drawPassage(ctx: CanvasRenderingContext2D, hub: CityHubState, st: HubStationDef, clock: number): void {
  const act = getCampaignActById(hub.selectedActId);
  drawRegionProp(ctx, ARCH, { used: false }, '', st.x, st.y + 22, clock);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(9, 10, 14, 0.84)';
  ctx.fillRect(st.x - 104, st.y + 20, 208, 22);
  ctx.fillStyle = act.accentColor;
  ctx.font = 'bold 11px monospace';
  ctx.fillText(`ACTO ${act.roman} · ${act.name.toUpperCase()}`, st.x, st.y + 35);
  ctx.restore();
}

export function drawHubStation25D(ctx: CanvasRenderingContext2D, hub: CityHubState, st: HubStationDef, isNear: boolean, activeCount: number, claimable: number, clock: number): void {
  drawAnchoredShadow(ctx, st.x, st.y + 17, st.radius * 1.15, st.radius * 0.36, 0, 0.66);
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
  else drawPassage(ctx, hub, st, clock);
  drawHubStationHalo(ctx, st, PROP_GLOW_HEX.flame, isNear, clock);
}
