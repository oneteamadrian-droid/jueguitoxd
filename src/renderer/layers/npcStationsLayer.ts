import { WEAPON_META_MAP, WEAPON_RARITY_META } from '../../core/config';
import type { World } from '../../core/World';
import { WEAPON_PICTURE, weaponPicture } from '../figures/weaponArt';
import { compactActorY, compactAround } from '../atlas/compactActor';
import { drawContactShadow, INK } from './drawUtils';
import { drawCrosshairBrackets } from './sigilArt';

function isPlayerCloseTo(world: World, x: number, y: number, threshold: number): boolean {
  const p = world.getLocalPlayer();
  return Math.hypot(p.x - x, p.y - y) <= threshold;
}

/** Where a room NPC and its bench touch the floor, below their centre. */
const ROOM_NPC_FOOT_Y = 21;

export function drawRoomNpc(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const npc = world.room.npc;
  if (!npc) return;

  const cleared = world.room.exitGate.unlocked;
  const near = world.isNearNpc();
  const closeDuringCombat = !cleared && isPlayerCloseTo(world, npc.x, npc.y, npc.radius + 76);
  const exhausted = npc.usesLeft <= 0;
  const accent = npc.kind === 'blacksmith' ? '#c26c38' : '#2ea893';

  ctx.save();
  ctx.translate(npc.x, npc.y);

  // Clean industrial / apothecary service pad beneath active NPC (no occult pentagram)
  if (cleared && !exhausted) {
    ctx.save();
    ctx.globalAlpha = near ? 0.85 : 0.45;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(-npc.radius - 10, -npc.radius * 0.52, (npc.radius + 10) * 2, npc.radius * 1.38);
    ctx.globalAlpha = near ? 0.14 : 0.06;
    ctx.fillStyle = accent;
    ctx.fillRect(-npc.radius - 8, -npc.radius * 0.5 + 2, (npc.radius + 8) * 2, npc.radius * 1.38 - 4);
    ctx.restore();
  }

  drawContactShadow(ctx, 0, ROOM_NPC_FOOT_Y, 38, 12, 0.72);

  if (cleared && !exhausted && near) {
    drawCrosshairBrackets(ctx, 0, -10, 42, '#e5dfd2', 1.9);
  }

  ctx.save();
  compactAround(ctx, 0, ROOM_NPC_FOOT_Y);
  if (npc.kind === 'blacksmith') {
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

    ctx.fillStyle = '#171515';
    ctx.fillRect(0, -34, 22, 30);
    ctx.strokeRect(0, -34, 22, 30);
    ctx.fillStyle = '#6b2814';
    ctx.fillRect(4, -22, 14, 18);
    ctx.fillStyle = exhausted ? '#6d6964' : '#c9973e';
    ctx.fillRect(5, -30, 5, 3);
    ctx.fillRect(13, -30, 5, 3);
  } else {
    ctx.fillStyle = '#192129';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.fillRect(-26, -2, 52, 22);
    ctx.strokeRect(-26, -2, 52, 22);

    ctx.fillStyle = exhausted ? '#47505a' : '#2ea893';
    ctx.fillRect(-3, 2, 6, 14);
    ctx.fillRect(-7, 6, 14, 6);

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
  ctx.restore();

  // Hide distracting locked station labels during active combat unless player walks right up to it
  if (cleared || closeDuringCombat) {
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;

    let label = '';
    if (exhausted) {
      label = npc.kind === 'blacksmith' ? 'FORJA AGOTADA' : 'CURANDERO AGOTADO';
      ctx.fillStyle = '#7e7a72';
    } else if (!cleared) {
      label = npc.kind === 'blacksmith' ? 'HERRERO · LIMPIA SALA' : 'CURANDERO · LIMPIA SALA';
      ctx.fillStyle = '#a39e93';
    } else if (near) {
      label =
        npc.kind === 'blacksmith'
          ? `[E] HERRERO (${npc.usesLeft})`
          : `[E] CURANDERO (${npc.usesLeft})`;
      ctx.fillStyle = '#e5dfd2';
    } else {
      label = npc.kind === 'blacksmith' ? 'HERRERO' : 'CURANDERO';
      ctx.fillStyle = accent;
    }

    const labelY = compactActorY(-44, ROOM_NPC_FOOT_Y) - 10;
    ctx.strokeText(label, 0, labelY);
    ctx.fillText(label, 0, labelY);
  }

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
  const rarityMeta = WEAPON_RARITY_META[meta.rarity];
  const cleared = world.room.exitGate.unlocked;
  const near = world.isNearWeaponDrop();
  const closeDuringCombat = !cleared && isPlayerCloseTo(world, drop.x, drop.y, 92);
  const bob = Math.sin(pulseClock * 4.5) * 3.5;

  ctx.save();
  ctx.translate(drop.x, drop.y);

  // Clean armory weapon cradle halo colored by rarity
  ctx.save();
  ctx.globalAlpha = cleared ? (near ? 0.85 : 0.48) : 0.16;
  ctx.strokeStyle = cleared ? rarityMeta.color : '#686d78';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 6, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  drawContactShadow(ctx, 0, 15, 26, 9, 0.72);

  if (cleared && near) {
    drawCrosshairBrackets(ctx, 0, -14, 32, '#e5dfd2', 1.8);
  }

  ctx.fillStyle = '#181a20';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.fillRect(-20, -2, 40, 16);
  ctx.strokeRect(-20, -2, 40, 16);

  ctx.strokeStyle = cleared ? rarityMeta.border : '#4b4f5a';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-17, 1, 34, 10);

  ctx.save();
  ctx.translate(0, -18 + bob);
  const picture = weaponPicture(drop.weaponId);
  if (!cleared) ctx.globalAlpha = 0.65;
  if (picture) ctx.drawImage(picture, -WEAPON_PICTURE.width / 2, -WEAPON_PICTURE.height / 2, WEAPON_PICTURE.width, WEAPON_PICTURE.height);
  ctx.restore();

  // Hide sealed weapon labels during active combat unless player walks up to the pedestal
  if (cleared || closeDuringCombat) {
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.fillStyle = !cleared ? '#7e7a72' : near ? '#e5dfd2' : rarityMeta.color;
    const label = !cleared
      ? `${meta.shortLabel.toUpperCase()} · SELLADA`
      : near
        ? `[E] ${meta.label.toUpperCase()} · ${rarityMeta.label.toUpperCase()}`
        : `${meta.label.toUpperCase()} · ${rarityMeta.label.toUpperCase()}`;
    ctx.strokeText(label, 0, -44);
    ctx.fillText(label, 0, -44);
  }

  ctx.restore();
}
