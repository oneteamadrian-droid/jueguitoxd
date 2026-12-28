/**
 * 2.5D Extruded Station Renderers for the 5 Navigable City-Hub Landmarks:
 * Blacksmith Forge, Contracts Board, Cartographer Table, Training Dummy, and Expedition Portal.
 */
import { getCampaignActById } from '../../data/campaignActs';
import { ECHO_NAME_LIST } from '../../data/echoNames';
import { PICKUP_ROLE_HEX, LOCKER_ACCENT_HEX, LOCKER_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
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
  drawAnchoredShadow(ctx, st.x, st.y + 18, st.radius * 1.25, st.radius * 0.52, 0, 0.78);
  if (st.id === 'blacksmith_forge') {
    const heat = 0.76 + 0.24 * Math.sin(clock * 6.5);
    ctx.fillStyle = '#140e0e';
    ctx.fillRect(st.x - 36, st.y - 54, 72, 52);
    ctx.fillStyle = '#221716';
    ctx.fillRect(st.x - 34, st.y - 52, 68, 16);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.48)';
    ctx.fillRect(st.x - 34, st.y - 52, 68, 1.5);
    ctx.fillStyle = '#070404';
    ctx.fillRect(st.x - 24, st.y - 30, 48, 22);
    ctx.fillStyle = `rgba(234, 88, 12, ${heat.toFixed(2)})`;
    ctx.fillRect(st.x - 21, st.y - 27, 42, 18);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(st.x - 11, st.y - 22, 22, 9);
    ctx.fillStyle = '#1e2736';
    ctx.fillRect(st.x - 22, st.y + 2, 44, 15);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.52)';
    ctx.fillRect(st.x - 22, st.y + 2, 44, 1.5);
  } else if (st.id === 'contract_board') {
    ctx.fillStyle = '#1a120d';
    ctx.fillRect(st.x - 30, st.y - 6, 8, 22);
    ctx.fillRect(st.x + 22, st.y - 6, 8, 22);
    ctx.fillStyle = '#110f12';
    ctx.fillRect(st.x - 36, st.y - 44, 72, 48);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.fillRect(st.x - 36, st.y - 44, 72, 1.8);
    ctx.strokeStyle = 'rgba(201, 151, 62, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(st.x - 35, st.y - 43, 70, 46);
    const cols = ['#fb923c', '#a855f7', '#38bdf8', '#a3e635'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < activeCount ? cols[i] : '#232836';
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
    ctx.fillStyle = '#0c131a';
    ctx.fillRect(st.x - 38, st.y - 12, 76, 26);
    ctx.fillStyle = '#0a161c';
    ctx.fillRect(st.x - 38, st.y - 34, 76, 36);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.fillRect(st.x - 38, st.y - 34, 76, 1.5);
    ctx.strokeStyle = 'rgba(46, 168, 147, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(st.x - 37, st.y - 33, 74, 34);
    const pts = [[-24, -10], [-12, -24], [0, -12], [13, -26], [24, -16]];
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    pts.forEach(([dx, dy], i) => (i === 0 ? ctx.moveTo(st.x + dx, st.y + dy) : ctx.lineTo(st.x + dx, st.y + dy)));
    ctx.stroke();
    pts.forEach(([dx, dy], i) => {
      ctx.fillStyle = i === Math.floor(clock * 2) % 5 ? '#fbbf24' : '#7dd3fc';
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
  } else if (st.id === 'name_wall') {
    const memory = getNarrativeMemory();
    // Solemn 2.5D carved stone memorial slab
    ctx.fillStyle = '#0d1018';
    ctx.fillRect(st.x - 44, st.y + 4, 88, 12);
    ctx.fillStyle = '#151a24';
    ctx.fillRect(st.x - 40, st.y - 50, 80, 56);
    ctx.fillStyle = '#1d2433';
    ctx.fillRect(st.x - 42, st.y - 54, 84, 7);
    ctx.fillStyle = UI_ROLE_HEX;
    ctx.globalAlpha = 0.48;
    ctx.fillRect(st.x - 40, st.y - 54, 80, 1.6);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(st.x - 40, st.y - 50, 80, 56);
    // 8 quiet stone slots reflecting the local player's own save (etched, hanging plate, or smooth stone)
    for (let i = 0; i < ECHO_NAME_LIST.length; i++) {
      const def = ECHO_NAME_LIST[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = st.x - 32 + col * 34;
      const sy = st.y - 43 + row * 11;
      const isRested = memory.restedNames.includes(def.id);
      const isKnown = !isRested && (memory.knownNames.includes(def.id) || memory.fallenAllies.includes(def.id));
      ctx.fillStyle = '#10141d';
      ctx.fillRect(sx, sy, 30, 8);
      if (isRested) {
        ctx.fillStyle = UI_ROLE_HEX;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(sx + 3, sy + 2.5, 22, 1.5);
        ctx.globalAlpha = 0.45;
        ctx.fillRect(sx + 3, sy + 5.2, 16, 1.1);
        ctx.globalAlpha = 1;
      } else if (isKnown) {
        ctx.fillStyle = PICKUP_ROLE_HEX;
        ctx.fillRect(sx + 8, sy + 1.5, 14, 5);
        ctx.fillStyle = INK;
        ctx.fillRect(sx + 10, sy + 3.5, 10, 1);
      }
    }
  } else if (st.id === 'locker') {
    // Three steel doors. The middle one stays open, with a jacket inside.
    ctx.fillStyle = LOCKER_HEX.vent;
    ctx.fillRect(st.x - 42, st.y + 4, 84, 11);
    ctx.fillStyle = LOCKER_HEX.body;
    ctx.fillRect(st.x - 40, st.y - 56, 80, 62);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(st.x - 40, st.y - 56, 80, 62);
    for (const dx of [-37, 13]) {
      ctx.fillStyle = LOCKER_HEX.door;
      ctx.fillRect(st.x + dx, st.y - 52, 24, 55);
      ctx.fillStyle = LOCKER_HEX.vent;
      for (let i = 0; i < 3; i++) ctx.fillRect(st.x + dx + 6, st.y - 47 + i * 4, 12, 1.6);
      ctx.fillStyle = LOCKER_ACCENT_HEX;
      ctx.fillRect(st.x + dx + 18, st.y - 24, 2.4, 8);
    }
    ctx.fillStyle = LOCKER_HEX.shelf;
    ctx.fillRect(st.x - 11, st.y - 52, 22, 55);
    ctx.fillStyle = LOCKER_HEX.cloth;
    ctx.beginPath();
    ctx.moveTo(st.x - 8, st.y - 38);
    ctx.lineTo(st.x, st.y - 43);
    ctx.lineTo(st.x + 8, st.y - 38);
    ctx.lineTo(st.x + 6, st.y - 12);
    ctx.lineTo(st.x - 6, st.y - 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = LOCKER_ACCENT_HEX;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(st.x - 40, st.y - 57, 80, 1.6);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = '#070a12';
    ctx.strokeStyle = act.accentColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(st.x, st.y + 4, st.radius + 12, (st.radius + 8) * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (const sx of [-st.radius - 10, st.radius - 4]) {
      ctx.fillStyle = '#151c2b';
      ctx.fillRect(st.x + sx, st.y - 46, 14, 50);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
      ctx.fillRect(st.x + sx, st.y - 46, 14, 1.5);
      ctx.fillStyle = act.accentColor;
      ctx.fillRect(st.x + sx + 4, st.y - 38, 6, 14);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(st.x + sx + 5.5, st.y - 35, 3, 8);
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
