/**
 * 2.5D Extruded Station Renderers for the 5 Navigable City-Hub Landmarks:
 * Blacksmith Forge, Contracts Board, Cartographer Table, Training Dummy, and Expedition Portal.
 */
import { getCampaignActById } from '../../data/campaignActs';
import type { CityHubState, HubStationDef } from '../../core/hub/cityHubState';
import { INK } from '../layers/drawUtils';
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
  ctx.strokeStyle = color;
  ctx.globalAlpha = isNear ? 0.88 : 0.3;
  ctx.lineWidth = isNear ? 3 : 1.5;
  ctx.setLineDash(isNear ? [] : [8, 6]);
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
  ctx.setLineDash([]);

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

export function drawHubStation25D(
  ctx: CanvasRenderingContext2D,
  hub: CityHubState,
  st: HubStationDef,
  isNear: boolean,
  activeCount: number,
  claimable: number,
  clock: number,
): void {
  const act = getCampaignActById(hub.selectedActId);
  const accent = st.id === 'expedition_portal' ? act.accentColor : st.accentColor;

  ctx.save();
  drawAnchoredShadow(ctx, st.x, st.y + 18, st.radius * 1.15, st.radius * 0.45, 0, 0.68);
  if (st.id === 'blacksmith_forge') {
    const heat = 0.72 + 0.25 * Math.sin(clock * 6.5);
    ctx.fillStyle = '#241b19';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.fillRect(st.x - 34, st.y - 52, 68, 48);
    ctx.strokeRect(st.x - 34, st.y - 52, 68, 48);
    ctx.fillStyle = '#382a26';
    ctx.fillRect(st.x - 32, st.y - 50, 64, 16);
    ctx.fillStyle = `rgba(251, 146, 60, ${heat.toFixed(2)})`;
    ctx.fillRect(st.x - 20, st.y - 26, 40, 18);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(st.x - 10, st.y - 21, 20, 9);
    ctx.fillStyle = '#475569';
    ctx.fillRect(st.x - 22, st.y + 2, 44, 15);
    ctx.strokeRect(st.x - 22, st.y + 2, 44, 15);
  } else if (st.id === 'contract_board') {
    ctx.fillStyle = '#3b281c';
    ctx.fillRect(st.x - 30, st.y - 6, 8, 22);
    ctx.fillRect(st.x + 22, st.y - 6, 8, 22);
    ctx.fillStyle = '#1d1a16';
    ctx.fillRect(st.x - 36, st.y - 44, 72, 48);
    ctx.strokeStyle = '#c9973e';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(st.x - 36, st.y - 44, 72, 48);
    const cols = ['#fb923c', '#a855f7', '#38bdf8', '#a3e635'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < activeCount ? cols[i] : '#3a3e47';
      ctx.fillRect(st.x - 28 + (i % 2) * 30, st.y - 36 + Math.floor(i / 2) * 19, 24, 14);
    }
    if (claimable > 0) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(st.x + 34, st.y - 42, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#060609';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', st.x + 34, st.y - 38);
    }
  } else if (st.id === 'cartographer_table') {
    ctx.fillStyle = '#1a252a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.fillRect(st.x - 38, st.y - 12, 76, 26);
    ctx.strokeRect(st.x - 38, st.y - 12, 76, 26);
    ctx.fillStyle = '#122120';
    ctx.fillRect(st.x - 38, st.y - 34, 76, 36);
    ctx.strokeStyle = '#2ea893';
    ctx.strokeRect(st.x - 38, st.y - 34, 76, 36);
    const pts = [[-24, -10], [-12, -24], [0, -12], [13, -26], [24, -16]];
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    pts.forEach(([dx, dy], i) => (i === 0 ? ctx.moveTo(st.x + dx, st.y + dy) : ctx.lineTo(st.x + dx, st.y + dy)));
    ctx.stroke();
    pts.forEach(([dx, dy], i) => {
      ctx.fillStyle = i === Math.floor(clock * 2) % 5 ? '#fbbf24' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(st.x + dx, st.y + dy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (st.id === 'training_dummy') {
    const d = hub.dummy;
    ctx.save();
    ctx.translate(d.x + d.recoilKick, d.y);
    ctx.scale(d.squashX, d.squashY);
    ctx.fillStyle = '#252832';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.fillRect(-16, 4, 32, 12);
    ctx.strokeRect(-16, 4, 32, 12);
    ctx.fillStyle = d.hitFlashTimer > 0 ? '#ffffff' : d.mode === 'boss' ? '#581c87' : d.mode === 'armored' ? '#334155' : '#292524';
    ctx.strokeStyle = d.mode === 'boss' ? '#e11d48' : d.mode === 'armored' ? '#38bdf8' : '#f43f5e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -10, d.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -10, 11, 0, Math.PI * 2);
    ctx.stroke();
    if (d.shield > 0) {
      ctx.strokeStyle = d.shieldFlashTimer > 0 ? '#ffffff' : '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -10, d.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const topY = d.y - d.radius - 38;
    ctx.fillStyle = 'rgba(9, 10, 14, 0.9)';
    ctx.fillRect(d.x - 68, topY - 22, 136, 34);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(d.x - 68, topY - 22, 136, 34);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`DPS ${Math.round(d.dps)} · MAX ${Math.round(d.peakHit)}`, d.x, topY - 8);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(d.mode === 'boss' ? 'JEFE (CAP 14%)' : d.mode === 'armored' ? 'BLINDADO' : 'NORMAL', d.x, topY + 5);
  } else {
    ctx.fillStyle = '#11131a';
    ctx.strokeStyle = act.accentColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(st.x, st.y + 4, st.radius + 12, (st.radius + 8) * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (const sx of [-st.radius - 8, st.radius - 4]) {
      ctx.fillStyle = '#242936';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(st.x + sx, st.y - 44, 12, 48);
      ctx.strokeRect(st.x + sx, st.y - 44, 12, 48);
      ctx.fillStyle = act.accentColor;
      ctx.fillRect(st.x + sx + 3, st.y - 38, 6, 12);
    }
    for (let r = 0; r < 3; r++) {
      ctx.save();
      ctx.translate(st.x, st.y - 6);
      ctx.rotate(clock * (r % 2 === 0 ? 1.4 : -1.9) + r);
      ctx.strokeStyle = r === 0 ? act.accentColor : act.secondaryColor;
      ctx.globalAlpha = 0.78 - r * 0.16;
      ctx.lineWidth = 3 - r * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, st.radius - r * 9, 0.3, Math.PI * 1.65);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#e5dfd2';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`ACTO ${act.roman}`, st.x, st.y - 2);
    ctx.fillStyle = 'rgba(9, 10, 14, 0.9)';
    ctx.fillRect(st.x - 108, st.y - st.radius - 52, 216, 24);
    ctx.strokeStyle = act.accentColor;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(st.x - 108, st.y - st.radius - 52, 216, 24);
    ctx.fillStyle = act.accentColor;
    ctx.font = 'bold 11px monospace';
    ctx.fillText(act.name.toUpperCase(), st.x, st.y - st.radius - 36);
  }
  ctx.restore();
  drawHubStationHalo(ctx, st, accent, isNear, clock);
}
