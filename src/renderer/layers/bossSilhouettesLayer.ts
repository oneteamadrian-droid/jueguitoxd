import type { EnemyEntity } from '../../core/types';
import { getBossConfig } from '../../data/bosses';
import { drawExtraBossSilhouette } from './bossSilhouettesExtra';
import { INK } from './drawUtils';

export function traceRegularPolygon(
  ctx: CanvasRenderingContext2D,
  sides: number,
  radius: number,
  rotation: number,
  altRatio = 1,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i * Math.PI * 2) / sides;
    const rad = i % 2 === 0 ? radius : radius * altRatio;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawPhaseAura(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  sigilColor: string,
  accentColor: string,
  pulseClock: number,
  isHitFlash: boolean,
): void {
  if (e.bossPhase < 2) return;
  const r = e.radius;
  ctx.save();
  ctx.strokeStyle = isHitFlash ? '#ffffff' : sigilColor;
  ctx.lineWidth = e.bossPhase === 3 ? 3.8 : 3.0;
  ctx.globalAlpha = e.bossPhase === 3 ? 0.9 : 0.72;
  traceRegularPolygon(ctx, 8, r + 13 + Math.sin(pulseClock * 14) * 3, pulseClock * 1.4);
  ctx.stroke();

  if (e.bossPhase === 3) {
    ctx.strokeStyle = isHitFlash ? '#ffffff' : accentColor;
    ctx.lineWidth = 2.4;
    traceRegularPolygon(ctx, 6, r + 21 + Math.cos(pulseClock * 16) * 2.5, -pulseClock * 2.1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawIronWarden(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  accent: string,
  sigil: string,
  ex: number,
  ey: number,
  pulseClock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const heave = Math.sin(pulseClock * (4 + e.bossPhase * 2.5)) * 2.6;

  // Heavy spiked shoulder pauldrons
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#334155';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.55, -r * 0.52 + heave);
    ctx.lineTo(side * r * 1.38, -r * 0.88 + heave);
    ctx.lineTo(side * r * 1.24, r * 0.22 + heave);
    ctx.lineTo(side * r * 0.62, r * 0.35 + heave);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Heavy chamfered hexagonal armor carapace
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#1e293b';
  traceRegularPolygon(ctx, 6, r * 1.05, Math.PI / 6);
  ctx.fill();
  ctx.stroke();

  // Armored crest spikes
  ctx.fillStyle = isHitFlash ? '#ffffff' : accent;
  ctx.beginPath();
  ctx.moveTo(-18, -r * 0.85);
  ctx.lineTo(-10, -r - 17);
  ctx.lineTo(0, -r * 0.9);
  ctx.lineTo(10, -r - 17);
  ctx.lineTo(18, -r * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    // Incandescent molten furnace core + predator visor
    const glow = 0.72 + Math.sin(pulseClock * (8 + e.bossPhase * 4)) * 0.28;
    ctx.fillStyle = '#09090d';
    ctx.fillRect(-19, -4, 38, 22);
    ctx.fillStyle = e.bossPhase === 3 ? sigil : accent;
    ctx.globalAlpha = glow;
    ctx.fillRect(-13, 0, 7, 14);
    ctx.fillRect(-3.5, -2, 7, 18);
    ctx.fillRect(6, 0, 7, 14);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#09090d';
    ctx.fillRect(-21 + ex * 0.4, -20 + ey * 0.3, 42, 10);
    ctx.fillStyle = e.bossPhase >= 2 ? '#fde047' : sigil;
    ctx.fillRect(-15 + ex, -17 + ey * 0.4, 11, 4.5);
    ctx.fillRect(4 + ex, -17 + ey * 0.4, 11, 4.5);
  }
}

function drawSigilOracle(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  accent: string,
  sigil: string,
  ex: number,
  ey: number,
  pulseClock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const speed = 1 + (e.bossPhase - 1) * 0.65;

  // Two counter-rotating geometric rune rings
  ctx.save();
  ctx.strokeStyle = isHitFlash ? '#ffffff' : sigil;
  ctx.lineWidth = 3.2;
  ctx.rotate(pulseClock * 1.15 * speed);
  traceRegularPolygon(ctx, 6, r * 1.32, 0);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = isHitFlash ? '#ffffff' : accent;
  ctx.lineWidth = 2.6;
  ctx.rotate(-pulseClock * 1.65 * speed);
  traceRegularPolygon(ctx, 4, r * 1.14, Math.PI / 4);
  ctx.stroke();
  ctx.restore();

  // Floating beveled obsidian diamond body
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#1c1917';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.12);
  ctx.lineTo(r * 0.92, 0);
  ctx.lineTo(0, r * 1.12);
  ctx.lineTo(-r * 0.92, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    // Inner rune trim + unblinking central eye
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.72);
    ctx.lineTo(r * 0.56, 0);
    ctx.lineTo(0, r * 0.72);
    ctx.lineTo(-r * 0.56, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#09090d';
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sigil;
    ctx.beginPath();
    ctx.arc(ex * 1.35, ey * 1.1, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090d';
    ctx.fillRect(ex * 1.45 - 1.6, ey * 1.1 - 5.5, 3.2, 11);
  }
}

function drawNecroticHive(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  accent: string,
  sigil: string,
  ex: number,
  ey: number,
  pulseClock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const beatRate = 4.5 + e.bossPhase * 4.8;

  // 4 pulsing toxin sacs beating faster in Phase 3
  const sacAngles = [-2.35, -0.78, 0.78, 2.35];
  for (let i = 0; i < sacAngles.length; i++) {
    const a = sacAngles[i];
    const pulse = 1 + Math.sin(pulseClock * beatRate + i * 1.4) * (0.14 + e.bossPhase * 0.05);
    const sx = Math.cos(a) * r * 0.92;
    const sy = Math.sin(a) * r * 0.88;
    ctx.fillStyle = isHitFlash ? '#ffffff' : i % 2 === 0 ? accent : sigil;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.34 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Jagged organic-angular chitin shell
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#14261c';
  traceRegularPolygon(ctx, 10, r * 1.04, Math.PI / 10, 0.82);
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    // Cluster of predatory hive optics + glowing core fissures
    ctx.fillStyle = '#09090d';
    ctx.beginPath();
    ctx.arc(0, -4, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = e.bossPhase === 3 ? '#fde047' : accent;
    ctx.beginPath();
    ctx.arc(-7 + ex * 0.8, -6 + ey * 0.6, 4.2, 0, Math.PI * 2);
    ctx.arc(7 + ex * 0.8, -6 + ey * 0.6, 4.2, 0, Math.PI * 2);
    ctx.arc(ex * 0.8, 4 + ey * 0.6, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVoltaicJudge(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  accent: string,
  sigil: string,
  ex: number,
  ey: number,
  pulseClock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const crackling = e.attackState === 'windup' || e.bossPhase === 3;

  // Twin lateral Tesla coils
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#0f172a';
  for (const side of [-1, 1]) {
    ctx.fillRect(side * r * 0.78 - 7, -r * 0.62, 14, r * 1.24);
    ctx.strokeRect(side * r * 0.78 - 7, -r * 0.62, 14, r * 1.24);
    ctx.fillStyle = isHitFlash ? '#ffffff' : accent;
    ctx.fillRect(side * r * 0.78 - 10, -r * 0.36, 20, 5);
    ctx.fillRect(side * r * 0.78 - 10, r * 0.24, 20, 5);
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#0f172a';
  }

  // Elongated arbiter rhombus chassis
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#132a33';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.26);
  ctx.lineTo(r * 0.76, 0);
  ctx.lineTo(0, r * 1.22);
  ctx.lineTo(-r * 0.76, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    // Stern horizontal tribunal visor
    ctx.fillStyle = '#09090d';
    ctx.fillRect(-19, -12, 38, 9);
    ctx.fillStyle = e.bossPhase === 3 ? '#fef08a' : accent;
    ctx.fillRect(-14 + ex * 0.7, -9.5 + ey * 0.3, 28, 4);

    // Crackling side-coil arcs during windup or Phase 3 permanent overload
    if (crackling) {
      ctx.save();
      ctx.strokeStyle = e.bossPhase === 3 ? '#e0f2fe' : sigil;
      ctx.lineWidth = 2.2;
      const zig = Math.sin(pulseClock * 38) * 7;
      ctx.beginPath();
      ctx.moveTo(-r * 0.84, -r * 0.45);
      ctx.lineTo(-r * 0.3, -r * 0.65 + zig);
      ctx.lineTo(r * 0.3, -r * 0.65 - zig);
      ctx.lineTo(r * 0.84, -r * 0.45);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawAbyssArchitect(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  accent: string,
  sigil: string,
  ex: number,
  ey: number,
  pulseClock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;

  // Multiplying geometric sigil halos (1 in Phase I, 2 in Phase II, 3 in Phase III)
  for (let layer = 0; layer < e.bossPhase; layer++) {
    ctx.save();
    const dir = layer % 2 === 0 ? 1 : -1;
    ctx.rotate(pulseClock * (0.9 + layer * 0.55) * dir);
    ctx.strokeStyle = isHitFlash ? '#ffffff' : layer % 2 === 0 ? sigil : accent;
    ctx.lineWidth = 2.6 - layer * 0.3;
    traceRegularPolygon(ctx, 3 + layer, r * (1.16 + layer * 0.16), 0);
    ctx.stroke();
    ctx.restore();
  }

  // Fractured floating polyhedron shards orbiting the void core
  const split = 3 + e.bossPhase * 2.2 + Math.sin(pulseClock * 6) * 2;
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#1b102b';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const ox = Math.cos(a) * split;
    const oy = Math.sin(a) * split;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(a - 0.55) * r * 0.92, oy + Math.sin(a - 0.55) * r * 0.92);
    ctx.lineTo(ox + Math.cos(a) * r * 1.08, oy + Math.sin(a) * r * 1.08);
    ctx.lineTo(ox + Math.cos(a + 0.55) * r * 0.92, oy + Math.sin(a + 0.55) * r * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (!isHitFlash) {
    // Singularity core + geometric iris
    ctx.fillStyle = '#09040e';
    traceRegularPolygon(ctx, 8, r * 0.44, -pulseClock);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = e.bossPhase === 3 ? '#fde047' : accent;
    ctx.beginPath();
    ctx.arc(ex * 0.9, ey * 0.9, 6.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawBossSilhouette(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  _fill: string,
  toPlayerX: number,
  toPlayerY: number,
  pulseClock: number,
  isHitFlash = false,
): void {
  const cfg = getBossConfig(e.bossArchetype);
  const lookAng = Math.atan2(toPlayerY, toPlayerX);
  const ex = Math.cos(lookAng) * 4.5;
  const ey = Math.sin(lookAng) * 3.5;

  drawPhaseAura(ctx, e, cfg.sigilColor, cfg.accentColor, pulseClock, isHitFlash);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;

  if (cfg.id === 'iron_warden') {
    drawIronWarden(ctx, e, cfg.accentColor, cfg.sigilColor, ex, ey, pulseClock, isHitFlash);
  } else if (cfg.id === 'sigil_oracle') {
    drawSigilOracle(ctx, e, cfg.accentColor, cfg.sigilColor, ex, ey, pulseClock, isHitFlash);
  } else if (cfg.id === 'necrotic_hive') {
    drawNecroticHive(ctx, e, cfg.accentColor, cfg.sigilColor, ex, ey, pulseClock, isHitFlash);
  } else if (cfg.id === 'voltaic_judge') {
    drawVoltaicJudge(ctx, e, cfg.accentColor, cfg.sigilColor, ex, ey, pulseClock, isHitFlash);
  } else if (!drawExtraBossSilhouette(ctx, cfg.id, e, cfg.accentColor, cfg.sigilColor, ex, ey, pulseClock, isHitFlash)) {
    drawAbyssArchitect(ctx, e, cfg.accentColor, cfg.sigilColor, ex, ey, pulseClock, isHitFlash);
  }
}
