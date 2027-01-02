/**
 * Hour and weather of Amarra by acts finished (`hub.evolutionTier` clamped 0..4):
 * 0 rainy afternoon, 1 sooty night, 2 foggy dawn, 3 ash at noon, 4 last dawn.
 * Strictly deterministic from `clock` and `hashUnitFloat`, palette-driven, zero per-frame allocations.
 */
import type { CityHubState } from '../../core/hub/cityHubState';
import {
  BREATH_HEX,
  NIGHT_HEX,
  PROP_GLOW_HEX,
  PROP_HEX,
  TILE_HEX,
  UI_ROLE_HEX,
} from '../../data/visualPalette';
import { getReduceMotionPreference } from '../../systems/atmosphereAndCamera';
import { getFurnaceFate } from '../../systems/furnace';
import { mixHex } from '../figures/figureColor';
import { hashUnitFloat } from './depth25DMetrics';
import { hubLightsFor } from './hubFurnaceLight';

export type AmarraHourTier = 0 | 1 | 2 | 3 | 4;

export const AMARRA_MAX_WEATHER_PARTICLES = 90;
const GATE_BEAM_LAYERS = 8;

const RAIN_DROPS = 68;
const SOOT_FLAKES = 54;
const FORGE_SPARKS = 16;
const ASH_FLAKES = 72;

const GRADE_RAIN = mixHex(TILE_HEX.frost, NIGHT_HEX, 0.44);
const VEIL_RAIN = mixHex(PROP_HEX.glassDark, NIGHT_HEX, 0.52);
const RAIN_STREAK = mixHex(BREATH_HEX, PROP_HEX.glass, 0.45);

const GRADE_SOOT = mixHex(TILE_HEX.mud, NIGHT_HEX, 0.64);
const VEIL_SOOT = mixHex(PROP_HEX.woodDark, NIGHT_HEX, 0.72);

const GRADE_FOG = mixHex(PROP_HEX.stone, NIGHT_HEX, 0.46);
const VEIL_FOG = mixHex(BREATH_HEX, PROP_HEX.stone, 0.5);
const FOG_BANK_HEX = mixHex(BREATH_HEX, PROP_HEX.stone, 0.32);

const GRADE_ASH = mixHex(TILE_HEX.ash, NIGHT_HEX, 0.4);
const VEIL_ASH = mixHex(TILE_HEX.ash, PROP_HEX.stoneDark, 0.52);
const ASH_DRIFT_HEX = mixHex(TILE_HEX.ash, PROP_HEX.linen, 0.35);
const ASH_PALE_HEX = mixHex(PROP_HEX.linen, TILE_HEX.ash, 0.55);

const GRADE_DAWN = mixHex(PROP_HEX.glassDark, NIGHT_HEX, 0.52);
const DAWN_NORTH_HEX = mixHex(BREATH_HEX, PROP_HEX.glass, 0.3);
const DAWN_GATE_HEX = mixHex(BREATH_HEX, UI_ROLE_HEX, 0.4);

interface SkyGradientCache {
  readonly width: number;
  readonly height: number;
  readonly wallThickness: number;
  readonly fogBank: CanvasGradient;
  readonly ashNorth: CanvasGradient;
  readonly ashSouth: CanvasGradient;
  readonly ashWest: CanvasGradient;
  readonly ashEast: CanvasGradient;
  readonly dawnNorth: CanvasGradient;
  readonly dawnGate: CanvasGradient;
}

const gradientCaches = new WeakMap<CanvasRenderingContext2D, SkyGradientCache>();

export function resolveAmarraHourTier(evolutionTier: number): AmarraHourTier {
  const n = Number.isFinite(evolutionTier) ? Math.floor(evolutionTier) : 0;
  return Math.max(0, Math.min(4, n)) as AmarraHourTier;
}

function getSkyGradients(ctx: CanvasRenderingContext2D, hub: CityHubState): SkyGradientCache {
  const existing = gradientCaches.get(ctx);
  if (
    existing &&
    existing.width === hub.width &&
    existing.height === hub.height &&
    existing.wallThickness === hub.wallThickness
  ) {
    return existing;
  }

  const { width: w, height: h, wallThickness: wt } = hub;

  const fogBank = ctx.createRadialGradient(0, 0, 20, 0, 0, 260);
  fogBank.addColorStop(0, `${FOG_BANK_HEX}cc`);
  fogBank.addColorStop(0.55, `${FOG_BANK_HEX}55`);
  fogBank.addColorStop(1, `${FOG_BANK_HEX}00`);

  const ashNorth = ctx.createLinearGradient(0, wt, 0, wt + 34);
  ashNorth.addColorStop(0, `${ASH_DRIFT_HEX}90`);
  ashNorth.addColorStop(1, `${ASH_DRIFT_HEX}00`);

  const ashSouth = ctx.createLinearGradient(0, h - wt, 0, h - wt - 30);
  ashSouth.addColorStop(0, `${ASH_DRIFT_HEX}80`);
  ashSouth.addColorStop(1, `${ASH_DRIFT_HEX}00`);

  const ashWest = ctx.createLinearGradient(wt, 0, wt + 28, 0);
  ashWest.addColorStop(0, `${ASH_DRIFT_HEX}78`);
  ashWest.addColorStop(1, `${ASH_DRIFT_HEX}00`);

  const ashEast = ctx.createLinearGradient(w - wt, 0, w - wt - 28, 0);
  ashEast.addColorStop(0, `${ASH_DRIFT_HEX}78`);
  ashEast.addColorStop(1, `${ASH_DRIFT_HEX}00`);

  const dawnNorth = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  dawnNorth.addColorStop(0, `${DAWN_NORTH_HEX}52`);
  dawnNorth.addColorStop(0.5, `${DAWN_NORTH_HEX}1c`);
  dawnNorth.addColorStop(1, `${DAWN_NORTH_HEX}00`);

  const gateX = hub.spawnPoint.x;
  const dawnGate = ctx.createLinearGradient(gateX, wt + 110, gateX, h - wt - 60);
  dawnGate.addColorStop(0, `${DAWN_GATE_HEX}66`);
  dawnGate.addColorStop(0.45, `${DAWN_GATE_HEX}26`);
  dawnGate.addColorStop(1, `${DAWN_GATE_HEX}00`);

  const cache: SkyGradientCache = {
    width: w,
    height: h,
    wallThickness: wt,
    fogBank,
    ashNorth,
    ashSouth,
    ashWest,
    ashEast,
    dawnNorth,
    dawnGate,
  };
  gradientCaches.set(ctx, cache);
  return cache;
}

function drawMultiplyGrade(ctx: CanvasRenderingContext2D, w: number, h: number, multiplyHex: string, multiplyAlpha: number, veilHex: string, veilAlpha: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = multiplyAlpha;
  ctx.fillStyle = multiplyHex;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  if (veilAlpha > 0) {
    ctx.globalAlpha = veilAlpha;
    ctx.fillStyle = veilHex;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function drawWetLampReflections(ctx: CanvasRenderingContext2D, hub: CityHubState): void {
  const lights = hubLightsFor(hub, getFurnaceFate());
  ctx.save();
  ctx.fillStyle = NIGHT_HEX;
  ctx.globalAlpha = 0.2;
  ctx.beginPath();
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.intensity <= 0) continue;
    const rx = l.radius * 0.34;
    const ry = l.radius * 0.14;
    ctx.moveTo(l.x + rx, l.y + 18);
    ctx.ellipse(l.x, l.y + 18, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  const sheen = mixHex(PROP_GLOW_HEX.flame, PROP_HEX.glassDark, 0.52);
  ctx.fillStyle = sheen;
  ctx.globalAlpha = 0.11;
  ctx.beginPath();
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.intensity <= 0) continue;
    const rx = l.radius * 0.2;
    const ry = l.radius * 0.08;
    ctx.moveTo(l.x + rx, l.y + 22);
    ctx.ellipse(l.x, l.y + 22, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

function drawAshWallLayer(ctx: CanvasRenderingContext2D, hub: CityHubState, grads: SkyGradientCache): void {
  const { width: w, height: h, wallThickness: wt } = hub;
  const innerW = w - wt * 2;
  const innerH = h - wt * 2;
  ctx.save();
  ctx.globalAlpha = 0.44;
  ctx.fillStyle = grads.ashNorth;
  ctx.fillRect(wt, wt, innerW, 34);
  ctx.fillStyle = grads.ashSouth;
  ctx.fillRect(wt, h - wt - 30, innerW, 30);
  ctx.fillStyle = grads.ashWest;
  ctx.fillRect(wt, wt, 28, innerH);
  ctx.fillStyle = grads.ashEast;
  ctx.fillRect(w - wt - 28, wt, 28, innerH);

  // Thin broken drift line right along the north hull foot
  ctx.fillStyle = ASH_DRIFT_HEX;
  ctx.globalAlpha = 0.26;
  ctx.beginPath();
  for (let i = 0; i < 18; i++) {
    const x = wt + 18 + hashUnitFloat(7301, i) * (innerW - 36);
    const rw = 24 + hashUnitFloat(7302, i) * 34;
    const rh = 4 + hashUnitFloat(7303, i) * 5;
    ctx.rect(x - rw * 0.5, wt + 1, rw, rh);
  }
  ctx.fill();
  ctx.restore();
}

/** Several shafts one inside the other: together they have no edge. */
function fillGateBeam(ctx: CanvasRenderingContext2D, hub: CityHubState): void {
  const x = hub.spawnPoint.x;
  const top = hub.wallThickness + 112;
  const end = hub.height - hub.wallThickness - 60;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha / GATE_BEAM_LAYERS;
  for (let i = 1; i <= GATE_BEAM_LAYERS; i++) {
    const k = (i / GATE_BEAM_LAYERS) * 1.35;
    ctx.beginPath();
    ctx.moveTo(x - 38 * Math.min(1, k), top);
    ctx.lineTo(x + 38 * Math.min(1, k), top);
    ctx.lineTo(x + 132 * k, end);
    ctx.lineTo(x - 132 * k, end);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = alpha;
}

function drawDawnFloorLight(ctx: CanvasRenderingContext2D, hub: CityHubState, grads: SkyGradientCache): void {
  const { width: w, height: h, wallThickness: wt } = hub;
  const gateX = hub.spawnPoint.x;
  ctx.save();
  ctx.fillStyle = grads.dawnNorth;
  ctx.fillRect(wt, wt, w - wt * 2, h * 0.6 - wt);

  // Long soft light cast south from the lock gate across the central deck
  ctx.fillStyle = grads.dawnGate;
  fillGateBeam(ctx, hub);
  ctx.restore();
}

/**
 * Floor color grade and grounded hour effects. Drawn right after the baked deck and before
 * lamps and actors so warm lanterns and figures stay readable.
 */
export function drawAmarraGrade(ctx: CanvasRenderingContext2D, hub: CityHubState, _clock: number): void {
  const tier = resolveAmarraHourTier(hub.evolutionTier);
  const { width: w, height: h } = hub;
  if (tier === 0) {
    drawMultiplyGrade(ctx, w, h, GRADE_RAIN, 0.66, VEIL_RAIN, 0.08);
    drawWetLampReflections(ctx, hub);
    return;
  }
  if (tier === 1) {
    drawMultiplyGrade(ctx, w, h, GRADE_SOOT, 0.72, VEIL_SOOT, 0.08);
    return;
  }
  if (tier === 2) {
    drawMultiplyGrade(ctx, w, h, GRADE_FOG, 0.68, VEIL_FOG, 0.15);
    return;
  }
  if (tier === 3) {
    drawMultiplyGrade(ctx, w, h, GRADE_ASH, 0.74, VEIL_ASH, 0.2);
    drawAshWallLayer(ctx, hub, getSkyGradients(ctx, hub));
    return;
  }
  drawMultiplyGrade(ctx, w, h, GRADE_DAWN, 0.72, VEIL_RAIN, 0.08);
  drawDawnFloorLight(ctx, hub, getSkyGradients(ctx, hub));
}

function drawRainWeather(ctx: CanvasRenderingContext2D, hub: CityHubState, tClock: number, still: boolean): void {
  const { width: w, height: h, wallThickness: wt } = hub;
  const innerW = Math.max(64, w - wt * 2);
  const innerH = Math.max(64, h - wt * 2);
  const rate = 1.45;
  const airShare = 0.76;
  const fallPx = 150;
  const slant = 0.18;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = RAIN_STREAK;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = 0.36;
  ctx.beginPath();
  for (let i = 0; i < RAIN_DROPS; i++) {
    const at = tClock * rate + hashUnitFloat(7001, i);
    const turn = Math.floor(at);
    const t = at - turn;
    if (still ? i % 4 === 0 : t >= airShare) continue;
    const tx = wt + hashUnitFloat(7002 + turn * 17, i) * innerW;
    const ty = wt + hashUnitFloat(7003 + turn * 29, i) * innerH;
    const high = (1 - (still ? (i % 7) / 7 : t / airShare)) * fallPx;
    const sx = tx + high * slant;
    const sy = ty - high;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 24 * slant, sy - 24);
  }
  ctx.stroke();

  ctx.strokeStyle = BREATH_HEX;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.32;
  ctx.beginPath();
  for (let i = 0; i < RAIN_DROPS; i++) {
    const at = tClock * rate + hashUnitFloat(7001, i);
    const turn = Math.floor(at);
    const t = at - turn;
    if (still ? i % 4 !== 0 : t < airShare) continue;
    const tx = wt + hashUnitFloat(7002 + turn * 17, i) * innerW;
    const ty = wt + hashUnitFloat(7003 + turn * 29, i) * innerH;
    const age = still ? 0.5 : (t - airShare) / (1 - airShare);
    const rx = 2.2 + age * 4.2;
    const ry = rx * 0.42;
    ctx.moveTo(tx + rx, ty);
    ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();
}

function drawSootWeather(ctx: CanvasRenderingContext2D, hub: CityHubState, tClock: number): void {
  const { width: w, height: h, wallThickness: wt } = hub;
  const innerW = Math.max(64, w - wt * 2);
  const innerH = Math.max(64, h - wt * 2);

  ctx.save();
  ctx.fillStyle = NIGHT_HEX;
  ctx.globalAlpha = 0.62;
  ctx.beginPath();
  for (let i = 0; i < SOOT_FLAKES; i++) {
    const u = hashUnitFloat(7101, i);
    const v = hashUnitFloat(7102, i);
    const speed = 0.7 + hashUnitFloat(7103, i) * 0.6;
    const sway = Math.sin(tClock * 0.8 + i * 1.3) * 5;
    const x = wt + (((u * innerW + tClock * 9 * speed + sway) % innerW) + innerW) % innerW;
    const y = wt + (((v * innerH + tClock * 13 * speed) % innerH) + innerH) % innerH;
    const sz = 2.1 + (i % 3) * 0.75;
    ctx.rect(x, y, sz, sz * 0.85);
  }
  ctx.fill();

  // Few warm sparks drifting from the forge on the west side
  ctx.fillStyle = PROP_GLOW_HEX.flame;
  ctx.globalAlpha = 0.58;
  ctx.beginPath();
  for (let i = 0; i < FORGE_SPARKS; i++) {
    const cycle = (tClock * (0.28 + hashUnitFloat(7111, i) * 0.22) + hashUnitFloat(7112, i)) % 1;
    const sx = 240 + hashUnitFloat(7113, i) * 55 + cycle * (130 + hashUnitFloat(7114, i) * 90);
    const sy = 385 - hashUnitFloat(7115, i) * 45 - cycle * 150 + Math.sin(tClock * 2.1 + i) * 6;
    ctx.rect(sx, sy, 2, 2);
  }
  ctx.fill();

  ctx.fillStyle = PROP_GLOW_HEX.flameCore;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  for (let i = 0; i < FORGE_SPARKS; i += 3) {
    const cycle = (tClock * (0.28 + hashUnitFloat(7111, i) * 0.22) + hashUnitFloat(7112, i)) % 1;
    const sx = 240 + hashUnitFloat(7113, i) * 55 + cycle * (130 + hashUnitFloat(7114, i) * 90);
    const sy = 385 - hashUnitFloat(7115, i) * 45 - cycle * 150 + Math.sin(tClock * 2.1 + i) * 6;
    ctx.rect(sx + 0.4, sy + 0.4, 1.2, 1.2);
  }
  ctx.fill();
  ctx.restore();
}

function drawFogWeather(ctx: CanvasRenderingContext2D, hub: CityHubState, grads: SkyGradientCache, tClock: number): void {
  const { width: w, height: h, wallThickness: wt } = hub;
  const span = w + 520;
  ctx.save();
  ctx.beginPath();
  ctx.rect(wt, wt, w - wt * 2, h - wt * 2);
  ctx.clip();

  // Three slow low-contrast fog banks drifting over the decks
  const banks = [
    [0.24, 240, 6.2, 1.65, 0.42, 0.16],
    [0.62, 460, -4.4, 1.85, 0.48, 0.18],
    [0.85, 650, 5.1, 1.7, 0.4, 0.14],
  ] as const;
  for (let i = 0; i < banks.length; i++) {
    const [phase, y, speed, sx, sy, alpha] = banks[i];
    const x = (((phase * span + tClock * speed) % span) + span) % span - 260;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grads.fogBank;
    ctx.fillRect(-260, -260, 520, 520);
    ctx.restore();
  }

  ctx.globalAlpha = 0.09;
  ctx.fillStyle = VEIL_FOG;
  ctx.fillRect(wt, wt, w - wt * 2, h - wt * 2);
  ctx.restore();
}

function drawAshWeather(ctx: CanvasRenderingContext2D, hub: CityHubState, tClock: number): void {
  const { width: w, height: h, wallThickness: wt } = hub;
  const innerW = Math.max(64, w - wt * 2);
  const innerH = Math.max(64, h - wt * 2);

  ctx.save();
  ctx.fillStyle = ASH_PALE_HEX;
  ctx.globalAlpha = 0.44;
  ctx.beginPath();
  for (let i = 0; i < ASH_FLAKES; i++) {
    if (i % 3 === 0) continue;
    const u = hashUnitFloat(7311, i);
    const v = hashUnitFloat(7312, i);
    const speed = 0.65 + hashUnitFloat(7313, i) * 0.65;
    const drift = Math.sin(tClock * 0.7 + i * 1.1) * 7;
    const x = wt + (((u * innerW + tClock * 5 * speed + drift) % innerW) + innerW) % innerW;
    const y = wt + (((v * innerH + tClock * 16 * speed) % innerH) + innerH) % innerH;
    ctx.rect(x, y, 2.2, 1.8);
  }
  ctx.fill();

  ctx.fillStyle = TILE_HEX.ash;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  for (let i = 0; i < ASH_FLAKES; i += 3) {
    const u = hashUnitFloat(7311, i);
    const v = hashUnitFloat(7312, i);
    const speed = 0.65 + hashUnitFloat(7313, i) * 0.65;
    const drift = Math.sin(tClock * 0.7 + i * 1.1) * 7;
    const x = wt + (((u * innerW + tClock * 5 * speed + drift) % innerW) + innerW) % innerW;
    const y = wt + (((v * innerH + tClock * 16 * speed) % innerH) + innerH) % innerH;
    ctx.rect(x, y, 2.6, 2.1);
  }
  ctx.fill();
  ctx.restore();
}

function drawLastDawnAir(ctx: CanvasRenderingContext2D, hub: CityHubState, grads: SkyGradientCache): void {
  const { width: w, height: h, wallThickness: wt } = hub;
  const gateX = hub.spawnPoint.x;
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = grads.dawnNorth;
  ctx.fillRect(wt, wt, w - wt * 2, h * 0.55 - wt);
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = grads.dawnGate;
  fillGateBeam(ctx, hub);
  ctx.restore();
}

/** Weather and sky pass drawn on top of everything in Amarra. */
export function drawAmarraWeather(ctx: CanvasRenderingContext2D, hub: CityHubState, clock: number): void {
  const tier = resolveAmarraHourTier(hub.evolutionTier);
  const still = getReduceMotionPreference();
  const tClock = still ? 0 : clock;
  if (tier === 0) {
    drawRainWeather(ctx, hub, tClock, still);
    return;
  }
  if (tier === 1) {
    drawSootWeather(ctx, hub, tClock);
    return;
  }
  if (tier === 2) {
    drawFogWeather(ctx, hub, getSkyGradients(ctx, hub), tClock);
    return;
  }
  if (tier === 3) {
    drawAshWeather(ctx, hub, tClock);
    return;
  }
  drawLastDawnAir(ctx, hub, getSkyGradients(ctx, hub));
}
