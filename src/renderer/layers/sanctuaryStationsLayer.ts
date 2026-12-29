import type { World } from '../../core/World';
import { isAct1SupplyFootlocker } from '../../core/world/act1SupplyFootlocker';
import { ACT1_FOOTLOCKER_TEXTS } from '../../data/act1Footlocker';
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, LOCKER_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { drawContactShadow, INK } from './drawUtils';
import { drawCrosshairBrackets, drawRitualSigil } from './sigilArt';

const STATION_EDGE = 'rgba(6, 8, 14, 0.55)';
const STATION_SPEC = 'rgba(226, 232, 240, 0.16)';

const GASHAPON_CAPSULES = [
  { x: -11, y: -15, c: '#c9973e' },
  { x: 0, y: -14, c: '#d92638' },
  { x: 11, y: -16, c: '#dad5c7' },
  { x: -5, y: -25, c: '#c26c38' },
  { x: 7, y: -26, c: '#2ea893' },
] as const;

function drawAct1SupplyFootlocker(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const g = world.room.gashapon;
  if (!g) return;
  const shakeX = g.shakeTimer > 0 ? Math.sin(pulseClock * 55) * 3 : 0;
  const near = world.isNearGashapon();
  const empty = g.exploded || g.usesLeft <= 0;

  ctx.save();
  ctx.translate(g.x + shakeX, g.y);

  drawContactShadow(ctx, 0, 20, 36, 12, 0.72);

  if (near && !empty) {
    drawCrosshairBrackets(ctx, 0, -4, 40, ACT1_LAMP_AMBER_HEX, 1.5);
  }

  // Heavy military steel supply footlocker body
  ctx.fillStyle = LOCKER_HEX.body;
  ctx.fillRect(-28, -14, 56, 32);
  ctx.fillStyle = LOCKER_HEX.shelf;
  ctx.fillRect(-28, 10, 56, 8);
  ctx.fillStyle = STATION_SPEC;
  ctx.fillRect(-27, -13, 54, 1.5);
  ctx.strokeStyle = STATION_EDGE;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-28, -14, 56, 32);

  // Lid & horizontal reinforcement straps
  ctx.fillStyle = LOCKER_HEX.door;
  ctx.fillRect(-29, -24, 58, 12);
  ctx.strokeRect(-29, -24, 58, 12);
  ctx.fillStyle = FIGURE_HEX.noiseSteelDark;
  ctx.fillRect(-22, -24, 6, 42);
  ctx.fillRect(16, -24, 6, 42);

  // Lock clasp & field seal
  ctx.fillStyle = empty ? FIGURE_HEX.noiseSteel : ACT1_LAMP_AMBER_HEX;
  ctx.fillRect(-6, -15, 12, 11);
  ctx.strokeRect(-6, -15, 12, 11);
  ctx.fillStyle = FIGURE_HEX.ink;
  ctx.fillRect(-2, -11, 4, 4);

  const inActiveChallenge = world.room.challengeObelisk?.state === 'active';
  if (!inActiveChallenge || near) {
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.fillStyle = empty ? FIGURE_HEX.noiseRim : near ? UI_ROLE_HEX : ACT1_LAMP_AMBER_HEX;
    const label = empty
      ? ACT1_FOOTLOCKER_TEXTS.canvasEmpty
      : near
        ? `[E] ${ACT1_FOOTLOCKER_TEXTS.canvasTag} · ${g.cost} AU (${g.usesLeft})`
        : `${ACT1_FOOTLOCKER_TEXTS.canvasTag} · ${g.cost} AU`;
    ctx.strokeText(label, 0, -36);
    ctx.fillText(label, 0, -36);
  }

  ctx.restore();
}

export function drawGashaponMachine(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const g = world.room.gashapon;
  if (!g) return;
  if (isAct1SupplyFootlocker(world)) {
    drawAct1SupplyFootlocker(ctx, world, pulseClock);
    return;
  }
  const shakeX = g.shakeTimer > 0 ? Math.sin(pulseClock * 65) * 4 : 0;
  const near = world.isNearGashapon();

  ctx.save();
  ctx.translate(g.x + shakeX, g.y);

  drawContactShadow(ctx, 0, 22, 34, 12, 0.72);

  if (g.exploded) {
    ctx.fillStyle = '#202229';
    ctx.strokeStyle = STATION_EDGE;
    ctx.lineWidth = 1;
    ctx.fillRect(-24, -8, 48, 28);
    ctx.strokeRect(-24, -8, 48, 28);
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b877d';
    ctx.fillText('DESTRUIDA', 0, -20);
    ctx.restore();
    return;
  }

  if (near) {
    drawCrosshairBrackets(ctx, 0, -8, 38, '#c9973e', 1.5);
  }

  // Brutalist riveted crimson-iron dispenser base with tonal bevel
  ctx.fillStyle = '#5e151f';
  ctx.fillRect(-24, -6, 48, 30);
  ctx.fillStyle = 'rgba(5, 6, 10, 0.34)';
  ctx.fillRect(-24, 14, 48, 10);
  ctx.fillStyle = STATION_SPEC;
  ctx.fillRect(-23, -5, 46, 1.5);
  ctx.strokeStyle = STATION_EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(-24, -6, 48, 30);
  ctx.fillStyle = 'rgba(248, 113, 113, 0.32)';
  ctx.fillRect(-24, -6, 48, 1.4);

  // Brass coin slot + crank plate
  ctx.fillStyle = '#b88a36';
  ctx.fillRect(-10, 2, 20, 12);
  ctx.strokeRect(-10, 2, 20, 12);
  ctx.fillStyle = '#090b10';
  ctx.fillRect(-2, 5, 4, 6);

  // Armored glass capsule chamber
  ctx.fillStyle = 'rgba(229, 223, 210, 0.1)';
  ctx.strokeStyle = 'rgba(218, 213, 199, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.fillRect(-22, -40, 44, 34);
  ctx.strokeRect(-22, -40, 44, 34);

  for (let i = 0; i < GASHAPON_CAPSULES.length; i++) {
    const c = GASHAPON_CAPSULES[i];
    ctx.fillStyle = c.c;
    ctx.strokeStyle = STATION_EDGE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Heavy top cap
  ctx.fillStyle = '#b88a36';
  ctx.fillRect(-25, -47, 50, 8);
  ctx.fillStyle = STATION_SPEC;
  ctx.fillRect(-24, -46, 48, 1.5);
  ctx.strokeStyle = STATION_EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(-25, -47, 50, 8);
  ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
  ctx.fillRect(-25, -47, 50, 1.4);

  const inActiveChallenge = world.room.challengeObelisk?.state === 'active';
  if (!inActiveChallenge || near) {
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.fillStyle = near ? '#e5dfd2' : '#c9973e';
    const label = near
      ? `[E] GASHAPON · ${g.cost} AU (${g.usesLeft})`
      : `GASHAPON · ${g.cost} AU`;
    ctx.strokeText(label, 0, -58);
    ctx.fillText(label, 0, -58);
  }

  ctx.restore();
}

export function drawBonusAltar(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const altar = world.room.bonusAltar;
  if (!altar) return;
  const near = world.isNearBonusAltar();
  const inActiveChallenge = world.room.challengeObelisk?.state === 'active';
  const pulse = 0.7 + 0.3 * Math.sin(pulseClock * 4);
  const bob = Math.sin(pulseClock * 3.5) * 3.5;

  ctx.save();

  // Functional floor ritual sigil beneath Sacrifice Altar
  ctx.save();
  ctx.globalAlpha = altar.used ? 0.16 : near ? 0.85 : 0.45 + pulse * 0.18;
  drawRitualSigil(
    ctx,
    altar.x,
    altar.y + 8,
    56,
    altar.used ? 0 : pulseClock * 0.45,
    altar.used ? '#686d78' : '#d92638',
    2,
  );
  ctx.restore();

  drawContactShadow(ctx, altar.x, altar.y + 22, 40, 12, 0.72);

  // Obsidian stone pedestal with tonal bevels & soft contact shadow
  ctx.fillStyle = '#181620';
  ctx.fillRect(altar.x - 32, altar.y - 10, 64, 34);
  ctx.fillStyle = 'rgba(5, 6, 10, 0.36)';
  ctx.fillRect(altar.x - 32, altar.y + 12, 64, 12);
  ctx.strokeStyle = STATION_EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(altar.x - 32, altar.y - 10, 64, 34);

  ctx.fillStyle = '#282332';
  ctx.fillRect(altar.x - 28, altar.y - 18, 56, 14);
  ctx.fillStyle = STATION_SPEC;
  ctx.fillRect(altar.x - 27, altar.y - 17, 54, 1.5);
  ctx.strokeRect(altar.x - 28, altar.y - 18, 56, 14);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.44)';
  ctx.fillRect(altar.x - 28, altar.y - 18, 56, 1.4);

  if (!altar.used) {
    if (near) {
      drawCrosshairBrackets(ctx, altar.x, altar.y - 14, 44, '#e5dfd2', 1.5);
    }

    // Razor blood-crimson monolith crystal with faceted sheen
    ctx.fillStyle = '#be183b';
    ctx.beginPath();
    ctx.moveTo(altar.x, altar.y - 56 + bob);
    ctx.lineTo(altar.x + 12, altar.y - 35 + bob);
    ctx.lineTo(altar.x, altar.y - 18 + bob);
    ctx.lineTo(altar.x - 12, altar.y - 35 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 164, 175, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#e5dfd2';
    ctx.fillRect(altar.x - 2.5, altar.y - 39 + bob, 5, 7);

    if (!inActiveChallenge || near) {
      ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = near ? '#e5dfd2' : '#d92638';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      const prompt = near ? '[E] PACTO DE SACRIFICIO' : 'ALTAR DE SACRIFICIO';
      ctx.strokeText(prompt, altar.x, altar.y - 68);
      ctx.fillText(prompt, altar.x, altar.y - 68);
    }
  } else if (!inActiveChallenge) {
    ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7e7a72';
    ctx.fillText('PACTO SELLADO', altar.x, altar.y - 28);
  }

  ctx.restore();
}

export function drawChallengeObelisk(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const ob = world.room.challengeObelisk;
  if (!ob) return;
  const near = world.isNearChallengeObelisk();
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 6);
  const sigilColor =
    ob.state === 'completed' ? '#2ea893' : ob.state === 'active' ? '#d92638' : '#c9973e';

  ctx.save();
  ctx.translate(ob.x, ob.y);

  // Functional sigil beneath Challenge Obelisk (accelerates during active combat waves)
  ctx.save();
  ctx.globalAlpha = ob.state === 'completed' ? 0.25 : ob.state === 'active' ? 0.78 : near ? 0.85 : 0.48;
  drawRitualSigil(
    ctx,
    0,
    8,
    ob.state === 'active' ? 62 : 52,
    ob.state === 'completed' ? 0 : pulseClock * (ob.state === 'active' ? 1.55 : 0.5),
    sigilColor,
    ob.state === 'active' ? 3 : 2,
  );
  ctx.restore();

  drawContactShadow(ctx, 0, 22, 30, 11, 0.72);

  if (near && ob.state === 'idle') {
    drawCrosshairBrackets(ctx, 0, -14, 38, '#e5dfd2', 1.9);
  }

  // Tall sharp gothic-iron obelisk with tonal bevel
  ctx.fillStyle = ob.state === 'completed' ? '#252a32' : '#181a22';
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(18, -16);
  ctx.lineTo(22, 22);
  ctx.lineTo(-22, 22);
  ctx.lineTo(-18, -16);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = STATION_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(-18, -16);
  ctx.lineTo(-22, 22);
  ctx.stroke();

  // Sharp vertical emissive rune slit
  ctx.fillStyle =
    ob.state === 'completed'
      ? '#34d399'
      : ob.state === 'active'
        ? `rgba(255, 107, 107, ${0.76 + pulse * 0.24})`
        : '#f43f5e';
  ctx.fillRect(-3.2, -36, 6.4, 40);

  ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.fillStyle = ob.state === 'completed' ? '#2ea893' : near ? '#e5dfd2' : '#c9973e';
  const label =
    ob.state === 'completed'
      ? 'DESAFÍO COMPLETADO'
      : ob.state === 'active'
        ? `OLEADA ${ob.currentWave}/${ob.totalWaves}`
        : near
          ? '[E] INICIAR DESAFÍO (3 OLEADAS)'
          : 'OBELISCO DE DESAFÍO';
  ctx.strokeText(label, 0, -68);
  ctx.fillText(label, 0, -68);

  ctx.restore();
}
