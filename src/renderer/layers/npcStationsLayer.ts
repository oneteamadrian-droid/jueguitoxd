import { WEAPON_META_MAP, WEAPON_RARITY_META } from '../../core/config';
import type { World } from '../../core/World';
import { getPalette } from '../../data/visualPalette';
import { drawPedestalWeaponSprite } from '../weaponSprites';
import {
  drawArchitectShrinePedestal,
  drawArchitectTerminalChassis,
} from './architectPropsPrimitives';
import { drawCrosshairBrackets } from './sigilArt';

function isPlayerCloseTo(world: World, x: number, y: number, threshold: number): boolean {
  const p = world.getLocalPlayer();
  return Math.hypot(p.x - x, p.y - y) <= threshold;
}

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
  const accent = npc.kind === 'blacksmith' ? getPalette(world.room.biomeId).pickup : '#7dd3fc';

  ctx.save();
  ctx.translate(npc.x, npc.y);

  if (cleared && !exhausted) {
    ctx.save();
    ctx.globalAlpha = near ? 0.72 : 0.34;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-npc.radius - 10, -npc.radius * 0.52, (npc.radius + 10) * 2, npc.radius * 1.38);
    ctx.restore();
  }

  if (cleared && !exhausted && near) {
    drawCrosshairBrackets(ctx, 0, -10, 42, accent, 1.4);
  }

  if (npc.kind === 'blacksmith') {
    drawArchitectTerminalChassis(ctx, -14, -4, world.room.biomeId, pulseClock, {
      active: !exhausted,
      near,
      width: 26,
      height: 30,
      heightPx: 16,
      stripColor: accent,
    });
    drawArchitectTerminalChassis(ctx, 14, 6, world.room.biomeId, pulseClock, {
      active: !exhausted,
      near,
      width: 26,
      height: 16,
      heightPx: 12,
      stripColor: accent,
    });
  } else {
    drawArchitectShrinePedestal(ctx, 0, 4, world.room.biomeId, pulseClock, {
      active: !exhausted,
      near,
      width: 48,
      height: 24,
      heightPx: 14,
      coreColor: '#bae6fd',
      glyph: '+',
    });
  }

  // Hide distracting locked station labels during active combat unless player walks right up to it
  if (cleared || closeDuringCombat) {
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';

    let label = '';
    if (exhausted) {
      label = npc.kind === 'blacksmith' ? 'FORJA AGOTADA' : 'CURANDERO AGOTADO';
      ctx.fillStyle = '#64748b';
    } else if (!cleared) {
      label = npc.kind === 'blacksmith' ? 'HERRERO · LIMPIA SALA' : 'CURANDERO · LIMPIA SALA';
      ctx.fillStyle = '#94a3b8';
    } else if (near) {
      label =
        npc.kind === 'blacksmith'
          ? `[E] HERRERO (${npc.usesLeft})`
          : `[E] CURANDERO (${npc.usesLeft})`;
      ctx.fillStyle = '#fff7d6';
    } else {
      label = npc.kind === 'blacksmith' ? 'HERRERO' : 'CURANDERO';
      ctx.fillStyle = accent;
    }

    ctx.fillText(label, 0, -48);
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

  drawArchitectShrinePedestal(ctx, 0, 6, world.room.biomeId, pulseClock, {
    active: cleared,
    near,
    width: 40,
    height: 18,
    heightPx: 12,
    coreColor: cleared ? rarityMeta.color : undefined,
  });

  if (cleared && near) {
    drawCrosshairBrackets(ctx, 0, -14, 32, rarityMeta.color, 1.4);
  }

  ctx.save();
  ctx.translate(0, -18 + bob);
  drawPedestalWeaponSprite(ctx, drop.weaponId, cleared, pulseClock);
  ctx.restore();

  // Hide sealed weapon labels during active combat unless player walks up to the pedestal
  if (cleared || closeDuringCombat) {
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = !cleared ? '#64748b' : near ? '#fff7d6' : rarityMeta.color;
    const label = !cleared
      ? `${meta.shortLabel.toUpperCase()} · SELLADA`
      : near
        ? `[E] ${meta.label.toUpperCase()} · ${rarityMeta.label.toUpperCase()}`
        : `${meta.label.toUpperCase()} · ${rarityMeta.label.toUpperCase()}`;
    ctx.fillText(label, 0, -44);
  }

  ctx.restore();
}
