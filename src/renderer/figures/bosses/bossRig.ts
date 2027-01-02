/**
 * Shared rig of the bosses. Every boss is a body with three pieces that come off (`src/data/bossParts.ts`): `gone`
 * says which ones are missing, and each file paints both the whole body and what is left without them.
 * Feet at y = 0, up is negative, looking to the right. No glow: lamps and embers are paint, not light.
 */
import type { BossPhase } from '../../../core/types';
import {
  ACT1_LAMP_AMBER_HEX,
  ACT1_LAMP_HOT_HEX,
  AMMO_EXPLOSIVE_HEX,
  FIGURE_HEX,
  MUZZLE_WARM_WHITE_HEX,
  UI_ROLE_HEX,
} from '../../../data/visualPalette';
import type { BodyCell } from '../../atlas/bakedBody';
import type { Figure, FigurePart } from '../../atlas/figureBodies';
import { mixHex } from '../figureColor';
import { material, type Material, type Pen, type PenStyle } from '../figureKit';
import { boot, farSide } from '../figureParts';
import { footOf, jointOf, type Motion } from '../figurePose';

export interface BossLook {
  readonly phase: BossPhase;
  /** Bit i: piece i of `BOSS_PARTS` has been torn off. */
  readonly broken?: number;
  /** Lamps of hers that are out, in a scene. */
  readonly dark?: number;
}

export function bossLookKey(id: string, look: BossLook): string {
  return `boss:${id}:p${look.phase}${look.broken ? `:b${look.broken}` : ''}${look.dark ? `:d${look.dark}` : ''}`;
}

export const gone = (look: BossLook, piece: 0 | 1 | 2): boolean => ((look.broken ?? 0) & (1 << piece)) !== 0;

export const EMBER_HEX = mixHex(AMMO_EXPLOSIVE_HEX, ACT1_LAMP_AMBER_HEX, 0.42);
export const LAMP_HEX = ACT1_LAMP_AMBER_HEX;
export const LAMP_HOT_HEX = ACT1_LAMP_HOT_HEX;
export const LINEN_HEX = mixHex(MUZZLE_WARM_WHITE_HEX, FIGURE_HEX.bandage, 0.62);

export const MAT = {
  iron: material(FIGURE_HEX.noiseSteel, 'metal', 1),
  ironDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95),
  ironPale: material(FIGURE_HEX.noiseSteelPale, 'metal', 0.92),
  black: material(mixHex(FIGURE_HEX.noiseSteelDark, FIGURE_HEX.ink, 0.58), 'metal', 1),
  concrete: material(mixHex(FIGURE_HEX.noiseSteelPale, FIGURE_HEX.noisePaper, 0.3), 'rust', 0.9, 0.7),
  rust: material(FIGURE_HEX.noiseRust, 'rust', 0.92),
  rustDark: material(FIGURE_HEX.noiseRustDark, 'rust', 0.9),
  brass: material(FIGURE_HEX.brass, 'metal', 0.94),
  bronze: material(mixHex(FIGURE_HEX.brass, FIGURE_HEX.noiseRustDark, 0.5), 'metal', 0.95),
  wood: material(mixHex(FIGURE_HEX.crateWood, FIGURE_HEX.leather, 0.4), 'rust', 0.85, 0.8),
  coat: material(FIGURE_HEX.noiseCoat, 'cloth', 0.84),
  olive: material(FIGURE_HEX.noiseCoatOlive, 'cloth', 0.84),
  brown: material(FIGURE_HEX.noiseCoatBrown, 'cloth', 0.86),
  linen: material(LINEN_HEX, 'cloth', 0.78),
  sheet: material(mixHex(LINEN_HEX, FIGURE_HEX.noiseSteel, 0.34), 'cloth', 0.8),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.88),
  skin: material(FIGURE_HEX.skinPale, null, 0.8),
  dead: material(mixHex(FIGURE_HEX.skinPale, FIGURE_HEX.noiseSteelPale, 0.55), null, 0.8),
  bone: material(FIGURE_HEX.noiseBone, null, 0.7),
  ember: material(EMBER_HEX, 'metal', 0.72),
  hollow: material(FIGURE_HEX.hollow, null, 0.2),
} as const;

export function bossPen(tone: string, amount = 0.3): PenStyle {
  return { rim: mixHex(mixHex(FIGURE_HEX.noiseRim, UI_ROLE_HEX, 0.3), tone, amount), ink: FIGURE_HEX.ink, rimWidth: 1.9, inkWidth: 1.35, rimShade: 0.55 };
}

const BOSS_CELL: BodyCell = { width: 320, height: 270, originX: 160, originY: 180 };
const BOSS_PART_CELL: BodyCell = { width: 270, height: 270, originX: 135, originY: 135 };
export const UPWARDS = (facing: number): boolean => Math.sin(facing) < -0.35;

interface BossSpec {
  readonly id: string;
  /** Drawing px from the feet to the top, before `size`. */
  readonly tall: number;
  readonly size: number;
  readonly pen: PenStyle;
  body(pen: Pen, m: Motion, look: BossLook): void;
  /** What it aims with: it turns towards the target. */
  readonly arm?: Pick<FigurePart<BossLook>, 'at' | 'paint'>;
  /** Height of its hip if it walks on two legs: on the knee the whole chest comes down. The others just lean. */
  readonly hip?: number;
}

const KNEEL_TILT = 0.13;
/** What a hip still has to come down, over being hurt, for a knee to touch the floor. */
const kneelSink = (hipY: number): number => Math.max(0, -hipY * 0.52 - 11);

export function bossFigure(s: BossSpec): Figure<BossLook> {
  return {
    id: s.id,
    height: s.tall * s.size,
    radius: 42,
    size: s.size,
    pen: s.pen,
    glow: [],
    cell: BOSS_CELL,
    body: (pen, m, look) => (m.kneel ? pen.at(0, 0, KNEEL_TILT, () => s.body(pen, m, look)) : s.body(pen, m, look)),
    parts: s.arm && [{
      id: `${s.id}_arm`, facings: 12, turns: true, cell: BOSS_PART_CELL,
      behind: UPWARDS,
      paint: s.arm.paint,
      at: (m, facing, look) => {
        const [x, y] = s.arm!.at(m, facing, look);
        if (!m.kneel) return [x, y];
        const low = y + kneelSink(s.hip ?? 0);
        return [x * Math.cos(KNEEL_TILT) - low * Math.sin(KNEEL_TILT), x * Math.sin(KNEEL_TILT) + low * Math.cos(KNEEL_TILT)];
      },
    }],
  };
}

/** Lowest line of the chest for a boss that walks: it sinks when hurt, on the knee or falling. */
export const hipOf = (m: Motion, hipY: number): number => hipY + m.crouch * 1.1 + m.hurt * 4 + m.kneel * kneelSink(hipY) + m.fall * -hipY * 0.5 - m.bob * 0.7;
/** Turn of the chest over the hip. */
export const trunkOf = (m: Motion): number => m.lean * 0.28 - m.wind * 0.1 + m.strike * 0.12 - m.recoil * 0.13 + m.hurt * 0.07 + m.kneel * 0.1;
export const swayOf = (m: Motion): number => m.breath * 0.8 + Math.sin(m.step) * 2 * m.stride;
/** What hangs keeps moving after the body has stopped. */
export const hangOf = (m: Motion): number => (m.breath * 0.06 + Math.sin(m.step + 0.9) * 0.13 * m.stride - m.strike * 0.3 + m.wind * 0.2 + m.recoil * 0.25) * (1 - m.fall);

/** Topples: the whole body turns over its feet. */
export function toppled(pen: Pen, m: Motion, turn: number, paint: () => void): void {
  pen.at(m.fall * 12, m.fall * 5, m.fall * turn, paint);
}


interface LegSpec {
  readonly hipY: number;
  readonly spread: number;
  readonly width: number;
  readonly boots: number;
  readonly cloth: Material;
  readonly shoe: Material;
  readonly knee?: Material;
}

export function bossLegs(pen: Pen, m: Motion, { hipY, spread, width: w, boots, cloth, shoe, knee }: LegSpec): void {
  if (m.kneel) {
    // The far knee on the floor with the shin behind; the near foot holds the weight.
    pen.limb(farSide(cloth), [-spread * 0.8, hipY, -spread - 3, -w * 0.45, -spread - 24, -w * 0.4], w, w * 0.8);
    boot(pen, farSide(shoe), -spread - 27, 0, boots * 0.8);
    const kx = spread + 15;
    pen.limb(cloth, [spread * 0.8, hipY, kx, hipY - 2, kx, -5], w, w * 0.8);
    if (knee) pen.shape(knee, [kx - w * 0.5, hipY - 8, kx + w * 0.6, hipY - 7, kx + w * 0.6, hipY + 3, kx - w * 0.4, hipY + 4], { round: 1.4 });
    boot(pen, shoe, kx, 0, boots);
    return;
  }
  for (const side of [1, 0] as const) {
    const [dx, dy] = footOf(m, side, 9, 5);
    const near = side === 0;
    const hipX = near ? spread * 0.9 : -spread;
    const fx = (near ? spread * 1.15 : -spread * 1.25) + dx + (near ? 1 : -1) * m.fall * spread;
    const bone = Math.max(6, (-hipY - 7) * 0.56);
    const [kx, ky] = jointOf(hipX, hipY, fx, dy - 7, bone, bone, -1);
    pen.limb(near ? cloth : farSide(cloth), [hipX, hipY, kx, ky, fx, dy - 5], w, w * 0.78);
    if (knee) pen.shape(near ? knee : farSide(knee), [kx - w * 0.45, ky - 5, kx + w * 0.55, ky - 4.4, kx + w * 0.55, ky + 4, kx - w * 0.4, ky + 5], { round: 1.4 });
    boot(pen, near ? shoe : farSide(shoe), fx, dy, boots);
    pen.occlude(kx, ky, w * 0.5, 4.6, 0.4);
  }
}

/** A hand seen whole, with its fingers towards +x. `grip` closes it. */
export function openHand(pen: Pen, m: Material, x: number, y: number, rot: number, s = 1, grip = 0): void {
  pen.at(x, y, rot, () => {
    for (const [fy, reach] of [[-2.6, 6.4], [-0.9, 7.6], [0.9, 7.4], [2.5, 6]] as const) {
      const tip = reach * (1 - grip * 0.6);
      pen.limb(m, [1.5 * s, fy * s, tip * s, (fy * 1.25 + grip * 2) * s], 2 * s, 1.5 * s, 0.7);
    }
    pen.limb(m, [0, -1.5 * s, 2.6 * s, -5.4 * s], 2.1 * s, 1.5 * s, 0.7);
    pen.oval(m, 0, 0, 3.5 * s, 3.2 * s, 0.9);
  });
}

/** Arm that reaches from (x0, y0) with an open hand at the end. */
export function reaching(pen: Pen, sleeve: Material, skin: Material, x0: number, y0: number, x1: number, y1: number, w = 6, bend: 1 | -1 = 1, grip = 0): void {
  const bone = Math.max(6, Math.hypot(x1 - x0, y1 - y0) * 0.55);
  const [ex, ey] = jointOf(x0, y0, x1, y1, bone, bone, bend);
  pen.limb(sleeve, [x0, y0, ex, ey, (ex + x1) / 2, (ey + y1) / 2], w, w * 0.86);
  pen.limb(skin, [(ex + x1) / 2, (ey + y1) / 2, x1, y1], w * 0.62, w * 0.5);
  openHand(pen, skin, x1, y1, Math.atan2(y1 - ey, x1 - ex), w / 6.4, grip);
}

export function chain(pen: Pen, x0: number, y0: number, x1: number, y1: number, tone: string = FIGURE_HEX.noiseSteelPale): void {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 4.4));
  pen.wire(tone, 1.5, [x0, y0, x1, y1]);
  for (let i = 1; i < n; i++) pen.dot(FIGURE_HEX.ink, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 1, 1, 0.85);
}

/** Lamp in its cage, hanging from (0, 0). */
export function lantern(pen: Pen, x: number, y: number, s: number, lit: boolean, swing = 0): void {
  pen.at(x, y, swing, () => {
    pen.wire(FIGURE_HEX.noiseSteelPale, 1.2, [0, 0, 0, 5 * s]);
    pen.shape(MAT.ironDark, [-4.4 * s, 5 * s, 4.4 * s, 5 * s, 5.6 * s, 8 * s, -5.6 * s, 8 * s], { round: 0.8 });
    pen.shape(lit ? MAT.ember : MAT.hollow, [-4.8 * s, 8 * s, 4.8 * s, 8 * s, 4 * s, 18 * s, -4 * s, 18 * s], { round: 1 });
    if (lit) pen.dot(LAMP_HOT_HEX, 0, 13.4 * s, 2 * s, 3 * s, 0.9);
    for (const bx of [-2.2, 2.2]) pen.line(FIGURE_HEX.ink, 0.9, [bx * s, 8 * s, bx * 0.9 * s, 18 * s], 0.75);
    pen.shape(MAT.ironDark, [-5 * s, 18 * s, 5 * s, 18 * s, 3.6 * s, 21 * s, -3.6 * s, 21 * s], { round: 0.8 });
  });
}

/** Where a piece was: bent sheet around a black hole, with its cables hanging out. */
export function ripped(pen: Pen, x: number, y: number, w: number, h: number, cable: string = FIGURE_HEX.noiseRust): void {
  pen.shape(MAT.hollow, [x - w, y - h * 0.7, x - w * 0.3, y - h, x + w * 0.35, y - h * 0.62, x + w, y - h * 0.8, x + w * 0.72, y + h * 0.1, x + w * 0.95, y + h * 0.8, x + w * 0.1, y + h * 0.6, x - w * 0.5, y + h, x - w * 0.8, y + h * 0.2], { round: 0.5, edge: false });
  pen.line(MAT.ironPale.edge, 0.9, [x - w, y - h * 0.7, x - w * 0.3, y - h, x + w * 0.35, y - h * 0.62], 0.8);
  pen.wire(cable, 1.3, [x - w * 0.3, y, x - w * 0.5, y + h * 0.9, x - w * 0.15, y + h * 1.5]);
  pen.wire(FIGURE_HEX.noiseSteelPale, 1, [x + w * 0.3, y + h * 0.1, x + w * 0.5, y + h * 1.2]);
}

/** Slit of a visor. It goes out when the boss is down. */
export function slit(pen: Pen, m: Motion, look: BossLook, x: number, y: number, w: number, h: number): void {
  pen.shape(MAT.hollow, [x, y, x + w, y, x + w, y + h, x, y + h], { round: 0.7, edge: false });
  if (m.fall < 0.65) pen.flat(look.phase === 3 || m.wind > 0.35 ? LAMP_HOT_HEX : LAMP_HEX, [x + 1.8, y + h * 0.3, x + w - 1.4, y + h * 0.3, x + w - 1.4, y + h * 0.72, x + 1.8, y + h * 0.72], 0.94);
}
