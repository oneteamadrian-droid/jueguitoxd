import { WEAPON_META_MAP } from '../../core/config';
import type { World } from '../../core/World';
import { drawContactShadow, INK } from './drawUtils';
import { drawCrosshairBrackets, drawRitualSigil } from './sigilArt';

export function drawRoomNpc(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const npc = world.room.npc;
  if (!npc) return;

  const cleared = world.room.exitGate.unlocked;
  const near = world.isNearNpc();
  const exhausted = npc.usesLeft <= 0;
  const accent = npc.kind === 'blacksmith' ? '#c26c38' : '#2ea893';

  ctx.save();
  ctx.translate(npc.x, npc.y);

  // Functional floor interaction seal when NPC is active
  if (cleared && !exhausted) {
    ctx.save();
    ctx.globalAlpha = near ? 0.85 : 0.42;
    drawRitualSigil(ctx, 0, 6, npc.radius + 18, pulseClock * 0.35, accent, 1);
    ctx.restore();
  }

  drawContactShadow(ctx, 0, 21, 38, 12, 0.72);

  if (cleared && !exhausted && near) {
    drawCrosshairBrackets(ctx, 0, -10, 42, '#e5dfd2', 1.9);
  }

  if (npc.kind === 'blacksmith') {
    // Ember furnace block (left)
    ctx.fillStyle = '#241f1d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.fillRect(-30, -28, 24, 42);
    ctx.strokeRect(-30, -28, 24, 42);
    ctx.fillStyle = exhausted ? '#474340' : '#c26c38';
    ctx.fillRect(-24, -14, 12, 16);
    if (!exhausted) {
      ctx.fillStyle = '#e5dfd2';
      ctx.fillRect(-21, -8, 6, 8);
    }

    // Heavy iron anvil (right)
    ctx.fillStyle = '#383635';
    ctx.fillRect(-4, 4, 30, 14);
    ctx.strokeRect(-4, 4, 30, 14);
    ctx.fillStyle = '#686460';
    ctx.beginPath();
    ctx.moveTo(-8, -4);
    ctx.lineTo(30, -4);
    ctx.lineTo(24, 6);
    ctx.lineTo(-2, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hooded angular Blacksmith silhouette behind anvil
    ctx.fillStyle = '#171515';
    ctx.fillRect(0, -34, 22, 30);
    ctx.strokeRect(0, -34, 22, 30);
    ctx.fillStyle = '#6b2814';
    ctx.fillRect(4, -22, 14, 18);
    ctx.fillStyle = exhausted ? '#6d6964' : '#c9973e';
    ctx.fillRect(5, -30, 5, 3);
    ctx.fillRect(13, -30, 5, 3);
  } else {
    // Apothecary concrete altar base
    ctx.fillStyle = '#192129';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.fillRect(-26, -2, 52, 22);
    ctx.strokeRect(-26, -2, 52, 22);

    // Sharp medical cross on front of altar
    ctx.fillStyle = exhausted ? '#47505a' : '#2ea893';
    ctx.fillRect(-3, 2, 6, 14);
    ctx.fillRect(-7, 6, 14, 6);

    // Hooded angular Healer figure
    ctx.fillStyle = '#132d2b';
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(16, -22);
    ctx.lineTo(14, -2);
    ctx.lineTo(-14, -2);
    ctx.lineTo(-16, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.fillRect(-8, -32, 16, 10);
    ctx.fillStyle = exhausted ? '#5f6870' : '#e5dfd2';
    ctx.fillRect(-5, -28, 3, 3);
    ctx.fillRect(2, -28, 3, 3);

    const vialBob = Math.sin(pulseClock * 4) * 2.5;
    ctx.fillStyle = '#2ea893';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.fillRect(15, -18 + vialBob, 8, 12);
    ctx.strokeRect(15, -18 + vialBob, 8, 12);
  }

  // Crisp mono overhead label
  ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;

  let label = '';
  if (exhausted) {
    label = npc.kind === 'blacksmith' ? 'FORJA AGOTADA' : 'CURANDERO AGOTADO';
    ctx.fillStyle = '#7e7a72';
  } else if (!cleared) {
    label = npc.kind === 'blacksmith' ? 'HERRERO (LIMPIA SALA)' : 'CURANDERO (LIMPIA SALA)';
    ctx.fillStyle = '#a39e93';
  } else if (near) {
    label =
      npc.kind === 'blacksmith'
        ? `[E] HERRERO · FORJAR (${npc.usesLeft})`
        : `[E] CURANDERO · SERVICIOS (${npc.usesLeft})`;
    ctx.fillStyle = '#e5dfd2';
  } else {
    label = npc.kind === 'blacksmith' ? 'HERRERO · FORJA' : 'CURANDERO · CURA';
    ctx.fillStyle = accent;
  }

  ctx.strokeText(label, 0, -54);
  ctx.fillText(label, 0, -54);

  ctx.restore();
}

export function drawWeaponDrop(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const drop = world.room.weaponDrop;
  if (!drop || drop.collected) return;

  const meta = WEAPON_META_MAP[drop.weaponId];
  const cleared = world.room.exitGate.unlocked;
  const near = world.isNearWeaponDrop();
  const bob = Math.sin(pulseClock * 4.5) * 3.5;

  ctx.save();
  ctx.translate(drop.x, drop.y);

  // Functional sigil beneath weapon pedestal
  ctx.save();
  ctx.globalAlpha = cleared ? (near ? 0.88 : 0.56) : 0.22;
  drawRitualSigil(
    ctx,
    0,
    6,
    42,
    cleared ? pulseClock * 0.65 : 0,
    cleared ? meta.color : '#686d78',
    2,
  );
  ctx.restore();

  drawContactShadow(ctx, 0, 15, 26, 9, 0.72);

  if (cleared && near) {
    drawCrosshairBrackets(ctx, 0, -14, 32, '#e5dfd2', 1.8);
  }

  // Brutalist weapon pedestal block
  ctx.fillStyle = '#181a20';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.fillRect(-20, -2, 40, 16);
  ctx.strokeRect(-20, -2, 40, 16);

  ctx.strokeStyle = cleared ? meta.color : '#4b4f5a';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-17, 1, 34, 10);

  // Floating angular weapon emblem
  ctx.save();
  ctx.translate(0, -18 + bob);
  ctx.fillStyle = cleared ? meta.color : '#595d68';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-16, -5);
  ctx.lineTo(14, -5);
  ctx.lineTo(18, 0);
  ctx.lineTo(12, 5);
  ctx.lineTo(-4, 5);
  ctx.lineTo(-8, 10);
  ctx.lineTo(-14, 10);
  ctx.lineTo(-12, 3);
  ctx.lineTo(-16, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e5dfd2';
  ctx.fillRect(-6, -2, 14, 3);
  ctx.restore();

  ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.fillStyle = !cleared ? '#7e7a72' : near ? '#e5dfd2' : '#c9973e';
  const label = !cleared
    ? `ARMA: ${meta.shortLabel.toUpperCase()} (SELLADA)`
    : near
      ? `[E] EQUIPAR ${meta.label.toUpperCase()}`
      : `ARMA: ${meta.label.toUpperCase()}`;
  ctx.strokeText(label, 0, -44);
  ctx.fillText(label, 0, -44);

  ctx.restore();
}
