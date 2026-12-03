import { WEAPON_META_MAP } from '../../core/config';
import type { World } from '../../core/World';
import { INK } from './drawUtils';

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
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 5);

  ctx.save();
  ctx.translate(npc.x, npc.y);

  // Ground shadow & interaction ring
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(-34, 16, 68, 14);

  if (cleared && !exhausted) {
    ctx.strokeStyle =
      npc.kind === 'blacksmith'
        ? `rgba(251, 146, 60, ${near ? 0.9 : 0.35 + pulse * 0.25})`
        : `rgba(52, 211, 153, ${near ? 0.9 : 0.35 + pulse * 0.25})`;
    ctx.lineWidth = near ? 2.5 : 1.6;
    ctx.beginPath();
    ctx.arc(0, 4, npc.radius + 14 + (near ? 3 : 0), 0, Math.PI * 2);
    ctx.stroke();
  }

  if (npc.kind === 'blacksmith') {
    // Forge hearth glow behind anvil
    if (!exhausted) {
      ctx.fillStyle = `rgba(249, 115, 22, ${0.18 + pulse * 0.14})`;
      ctx.beginPath();
      ctx.arc(-14, -8, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ember furnace block (left)
    ctx.fillStyle = '#292524';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillRect(-30, -28, 24, 42);
    ctx.strokeRect(-30, -28, 24, 42);
    ctx.fillStyle = exhausted ? '#57534e' : '#f97316';
    ctx.fillRect(-24, -14, 12, 16);
    if (!exhausted) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-21, -8, 6, 8);
    }

    // Heavy steel anvil (right)
    ctx.fillStyle = '#44403c';
    ctx.fillRect(-4, 4, 30, 14);
    ctx.strokeRect(-4, 4, 30, 14);
    ctx.fillStyle = '#78716c';
    ctx.beginPath();
    ctx.moveTo(-8, -4);
    ctx.lineTo(30, -4);
    ctx.lineTo(24, 6);
    ctx.lineTo(-2, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hooded angular Blacksmith figure behind anvil
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(0, -34, 22, 30);
    ctx.strokeRect(0, -34, 22, 30);
    // Forge apron + glowing goggles
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(4, -22, 14, 18);
    ctx.fillStyle = exhausted ? '#78716c' : '#fbbf24';
    ctx.fillRect(5, -30, 5, 3);
    ctx.fillRect(13, -30, 5, 3);
  } else {
    // Emerald sanctuary glow
    if (!exhausted) {
      ctx.fillStyle = `rgba(16, 185, 129, ${0.18 + pulse * 0.14})`;
      ctx.beginPath();
      ctx.arc(0, -10, 32, 0, Math.PI * 2);
      ctx.fill();
    }

    // Apothecary table / shrine base
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillRect(-26, -2, 52, 22);
    ctx.strokeRect(-26, -2, 52, 22);

    // Luminous medical cross on front of altar
    ctx.fillStyle = exhausted ? '#475569' : '#34d399';
    ctx.fillRect(-3, 2, 6, 14);
    ctx.fillRect(-7, 6, 14, 6);

    // Hooded Healer figure
    ctx.fillStyle = '#0f3f38';
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(16, -22);
    ctx.lineTo(14, -2);
    ctx.lineTo(-14, -2);
    ctx.lineTo(-16, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Luminous hood trim & eyes
    ctx.fillStyle = '#09090d';
    ctx.fillRect(-8, -32, 16, 10);
    ctx.fillStyle = exhausted ? '#64748b' : '#a7f3d0';
    ctx.fillRect(-5, -28, 3, 3);
    ctx.fillRect(2, -28, 3, 3);

    // Floating alchemy vial
    const vialBob = Math.sin(pulseClock * 4) * 2.5;
    ctx.fillStyle = '#10b981';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(15, -18 + vialBob, 8, 12);
    ctx.strokeRect(15, -18 + vialBob, 8, 12);
  }

  // Crisp overhead label
  ctx.font = '900 11.5px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(8, 6, 12, 0.95)';
  ctx.lineWidth = 4;

  let label = '';
  if (exhausted) {
    label = npc.kind === 'blacksmith' ? 'FORJA AGOTADA' : 'CURANDERO AGOTADO';
    ctx.fillStyle = '#94a3b8';
  } else if (!cleared) {
    label = npc.kind === 'blacksmith' ? 'HERRERO (LIMPIA LA SALA)' : 'CURANDERO (LIMPIA LA SALA)';
    ctx.fillStyle = '#cbd5e1';
  } else if (near) {
    label =
      npc.kind === 'blacksmith'
        ? `[E] HERRERO · FORJAR ARMA (${npc.usesLeft})`
        : `[E] CURANDERO · SERVICIOS (${npc.usesLeft})`;
    ctx.fillStyle = '#fde047';
  } else {
    label = npc.kind === 'blacksmith' ? 'HERRERO · MEJORAR ARMA' : 'CURANDERO · VIDA Y CURA';
    ctx.fillStyle = npc.kind === 'blacksmith' ? '#fdba74' : '#6ee7b7';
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
  const bob = Math.sin(pulseClock * 4.5) * 4;
  const pulse = 0.6 + 0.4 * Math.sin(pulseClock * 5.5);

  ctx.save();
  ctx.translate(drop.x, drop.y);

  // Shadow & pedestal
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(-22, 10, 44, 10);

  ctx.fillStyle = '#1f192c';
  ctx.strokeStyle = cleared ? meta.color : '#475569';
  ctx.lineWidth = 2.2;
  ctx.fillRect(-20, -2, 40, 16);
  ctx.strokeRect(-20, -2, 40, 16);

  // Energy halo when room cleared
  if (cleared) {
    ctx.fillStyle = `rgba(251, 191, 36, ${0.14 + pulse * 0.14})`;
    ctx.beginPath();
    ctx.arc(0, -18 + bob, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Floating angular weapon crate/emblem
  ctx.save();
  ctx.translate(0, -18 + bob);
  ctx.fillStyle = cleared ? meta.color : '#64748b';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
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

  // Accent strip
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-6, -2, 14, 3);
  ctx.restore();

  // Label
  ctx.font = '900 11.5px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(8, 6, 12, 0.95)';
  ctx.lineWidth = 4;
  ctx.fillStyle = !cleared ? '#94a3b8' : near ? '#fde047' : '#fbbf24';
  const label = !cleared
    ? `ARMA: ${meta.shortLabel.toUpperCase()} (SELLADA)`
    : near
      ? `[E] EQUIPAR ${meta.label.toUpperCase()}`
      : `ARMA: ${meta.label.toUpperCase()}`;
  ctx.strokeText(label, 0, -44);
  ctx.fillText(label, 0, -44);

  ctx.restore();
}
