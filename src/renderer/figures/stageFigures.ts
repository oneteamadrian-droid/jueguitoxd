/**
 * People and things that only exist in the staged scenes (`data/stages/`). `act`, from 0 to 1, is what happens to each: a hand that
 * goes up, a hatch that opens, a tape that is pulled out. It is baked in five steps.
 */
import { ACT1_LAMP_AMBER_HEX, ELEMENTAL_LIGHT_HEX, FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../data/visualPalette';
import type { StageThingId } from '../../data/stages/stageTypes';
import type { Figure } from '../atlas/figureBodies';
import { mixHex } from './figureColor';
import { LIVING_PEN, markName, NAME_PEN, nameLook } from './allyFigures';
import { material, type Pen } from './figureKit';
import { arm, face, farSide, leg, pouch } from './figureParts';
import type { Motion } from './figurePose';
import { FORGE, MEMORIAL_POST, TABLE, TABLE_LAMP } from './props/campProps';
import { box, BRASS, FLAME_GLOW, HOLE, INK, IRON, IRON_DARK, PAPER, prop, slab, STONE_DARK, WOOD, WOOD_DARK } from './props/propKit';

export interface StageThingLook {
  /** 0 to 4. */
  readonly step: number;
  readonly variant: number;
  /** What the other props of the maps ask for. */
  readonly used: boolean;
}

const LINEN = material(PROP_HEX.linen, 'cloth', 0.9);
const SHROUD = material(mixHex(PROP_HEX.linen, FIGURE_HEX.noiseCoat, 0.3), 'cloth', 0.95);
const SKIN = material(mixHex(FIGURE_HEX.skinPale, FIGURE_HEX.noiseBone, 0.3), null, 0.85);
const GLASS = material(PROP_HEX.glassDark, null, 0.8);
const HAT = material(FIGURE_HEX.noiseRust, 'rust', 0.9);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Somebody under a sheet, with the head to the left. The hand comes out from the side and ends on the neck. */
function bed(pen: Pen, t: number, variant: number): void {
  const long = 31 + (variant % 3) * 2;
  for (const x of [-42, 38]) slab(pen, IRON, x, 7, 4, 24, 0.5);
  for (const x of [-42, 38]) slab(pen, IRON_DARK, x, -12, 3, 13, 0.5);
  slab(pen, IRON_DARK, -41, 2, 82, 5, 0.5);
  pen.shape(LINEN, [-40, -19, 40, -19, 42, -2, -42, -2], { round: 2 });
  pen.soft(PAPER, [-39, -20, -24, -22, -22, -7, -38, -6]);
  // Forehead, nose, chest and feet: a face, and nobody's.
  pen.shape(SHROUD, [-37, -14, -35, -22, -30, -24, -25, -21, -20, -22, -8, -26, 6, -23, long - 8, -19, long, -25, long + 5, -21, long + 6, -6, 10, -3, -12, -4, -30, -5], { round: 4 });
  pen.line(SHROUD.dark, 1, [-19, -21, -21, -13, -18, -6], 0.6);
  pen.line(SHROUD.dark, 0.9, [-4, -22, 4, -13, 2, -5], 0.5);
  pen.line(SHROUD.dark, 0.9, [long - 9, -18, long - 14, -10, long - 10, -5], 0.5);
  pen.line(SHROUD.light, 0.8, [-33, -22, -27, -22], 0.6);
  // At rest it hangs out of the sheet.
  const hx = mix(3, -21, t);
  const hy = mix(4, -22, t) - Math.sin(t * Math.PI) * 9;
  const ex = mix(5, 1, t);
  const ey = mix(-9, -25, t) - Math.sin(t * Math.PI) * 6;
  pen.limb(SKIN, [7, -14, ex, ey], 6, 5);
  pen.limb(SKIN, [ex, ey, hx, hy], 5, 4.4);
  pen.oval(SKIN, hx, hy, 4.6, 3.6);
  for (let i = 0; i < 3; i++) pen.line(INK, 0.7, [hx - 2 + i * 1.8, hy - 0.4, hx - 3.4 + i * 1.8, hy + 3], 0.7);
}

/** A round lid on the floor over the fire of below. */
function hatch(pen: Pen, t: number): void {
  pen.shape(STONE_DARK, [-46, -6, -30, -19, 30, -19, 46, -6, 30, 8, -30, 8], { round: 8 });
  pen.oval(IRON_DARK, 0, -6, 36, 12);
  pen.oval(HOLE, 0, -6, 31, 9.6);
  if (t > 0) {
    pen.dot(PROP_GLOW_HEX.flame, 0, -5, 30 * Math.min(1, t * 1.6), 9.2, 0.35 + 0.6 * t);
    pen.dot(PROP_GLOW_HEX.flameCore, 0, -4, 19 * t, 5.4, 0.9 * t);
  }
  // The lid goes up on its hinge, behind the mouth.
  const up = t * 34;
  pen.shape(IRON, [-32, -7 - up * 0.5, -24, -16 - up, 24, -16 - up, 32, -7 - up * 0.5, 24, mix(3, -13, t), -24, mix(3, -13, t)], { round: 6 });
  pen.line(INK, 1.1, [-24, mix(-7, -22, t), 24, mix(-7, -22, t)], 0.6);
  pen.rivets(FIGURE_HEX.noiseBone, [-20, -12 - up * 0.9, 20, -12 - up * 0.9], 1);
  pen.wire(PROP_HEX.iron, 2, [-7, -10 - up, 0, -14 - up, 7, -10 - up]);
}

function paper(pen: Pen, variant: number): void {
  const tilt = [-0.3, 0.2, 0.55, -0.1][variant % 4];
  pen.at(0, 0, tilt, () => {
    pen.shape(PAPER, [-9, -7, 8, -8, 10, 4, -8, 5], { round: 0.5, ink: 0.7 });
    for (const y of [-5, -2.6, -0.2, 2.2]) pen.line(PROP_HEX.iron, 0.7, [-6.4, y, 6 - (variant % 3) * 2, y - 0.5], 0.7);
  });
}

function helmet(pen: Pen): void {
  pen.shape(HAT, [-9, -3, -8.4, -8.6, -3.4, -12.4, 4, -12.4, 8.6, -8.4, 9.2, -3], { round: 3 });
  pen.shape(HAT, [-12, -3.8, 12.4, -4.2, 13, -1, -12, -0.6], { round: 1 });
  pen.line(FIGURE_HEX.noiseRustDark, 1.1, [-5, -10, -3, -4.4], 0.8);
  // The water it kept.
  pen.dot(PROP_HEX.glass, 2, 0.6, 9, 1.6, 0.35);
}

/** It hangs from its own cable. */
function earpiece(pen: Pen): void {
  pen.wire(PROP_HEX.iron, 1.3, [-1, -50, 4, -42, -3, -34, 2, -27]);
  pen.shape(IRON, [-3, -28, 6, -28, 7, -20, -2, -19], { round: 2 });
  pen.dot(ACT1_LAMP_AMBER_HEX, 2.4, -23.4, 1.6, 1.6);
}

function chair(pen: Pen): void {
  for (const x of [-10, 7]) slab(pen, WOOD_DARK, x, -10, 3, 24, 0.5);
  for (const x of [-11, 8]) slab(pen, WOOD_DARK, x, 5, 3, 17, 0.5);
  box(pen, WOOD, -12, -8, 24, 4, 8);
  pen.shape(WOOD, [-11, -35, 11, -35, 11, -27, -11, -27], { round: 1 });
  pen.line(INK, 0.8, [-9, -31, 9, -31], 0.5);
}

/** A tailor's tape along the floor. */
function tape(pen: Pen, t: number): void {
  const w = 14 + t * 66;
  pen.shape(material(PROP_HEX.yellow, 'cloth', 0.8), [0, -3.4, w, -5, w, -1.6, 0, 0], { round: 0.6, ink: 0.7 });
  for (let x = 5; x < w - 3; x += 7) pen.line(INK, 0.7, [x, -3.4 - x * 0.02, x, -1.4 - x * 0.02], 0.7);
  pen.oval(BRASS, 0, -3, 5, 4.4);
}

/** A pane that hangs from the ceiling. What it shows is not in the room. */
function glass(pen: Pen, t: number, variant: number): void {
  const lean = (variant % 3) - 1;
  pen.wire(PROP_HEX.iron, 1, [-14, -92, -13 + lean, -72]);
  pen.wire(PROP_HEX.iron, 1, [14, -92, 13 + lean, -72]);
  pen.shape(GLASS, [-18 + lean * 2, -74, 18 + lean * 2, -74, 19, -14, -19, -14], { round: 1 });
  pen.flat(PROP_HEX.glass, [-14, -70, -4, -70, -16, -20, -17, -20], 0.22);
  if (t <= 0) return;
  const gold = mixHex(PROP_GLOW_HEX.flame, PROP_HEX.paper, 0.4);
  pen.flat(gold, [-12, -38, 12, -38, 13, -34, -13, -34], t);
  for (const x of [-10, 8]) pen.flat(gold, [x, -34, x + 2, -34, x + 2, -23, x, -23], t);
  for (const s of [-1, 1]) {
    pen.flat(gold, [s * 15, -49, s * 17, -49, s * 17, -22, s * 15, -22], t);
    pen.flat(gold, [s * 10.5, -33, s * 15.5, -33, s * 15.5, -30.6, s * 10.5, -30.6], t);
  }
  pen.dot(PROP_GLOW_HEX.flameCore, 0, -42, 2.2, 3, t);
}

function ember(pen: Pen, t: number): void {
  const y = -14 - t * 58;
  pen.dot(PROP_GLOW_HEX.flame, 0, y, 8, 8.6, 0.35);
  pen.dot(PROP_GLOW_HEX.flame, 0, y, 6, 6.4);
  pen.dot(PROP_GLOW_HEX.flameCore, 0, y, 4.4, 4.8);
}

function rifle(pen: Pen): void {
  pen.at(0, 0, -0.14, () => {
    pen.shape(WOOD_DARK, [-26, -3, -12, -4.6, 8, -4, 8, 0, -12, 1, -25, 3], { round: 1.4 });
    pen.shape(IRON, [6, -4.2, 32, -3.6, 32, -1.6, 6, -1.6], { round: 0.4 });
  });
}

/** A frame with no wall. She has measured it before. */
function gate(pen: Pen): void {
  for (const x of [-34, 26]) slab(pen, STONE_DARK, x, 0, 9, 92, 1.2);
  pen.shape(HOLE, [-25, -84, 26, -84, 26, 0, -25, 0], { round: 0.5 });
  slab(pen, IRON, -37, -84, 74, 11, 1.2);
  pen.rivets(FIGURE_HEX.noiseBone, [-30, -90, 30, -90], 1.2);
  pen.line(ELEMENTAL_LIGHT_HEX.void, 1.4, [-22, -2, 24, -2], 0.6);
}

const SMALL = { width: 64, height: 76, originX: 32, originY: 60 } as const;
const WIDE = { width: 120, height: 100, originX: 60, originY: 74 } as const;
const TALL = { width: 100, height: 130, originX: 50, originY: 108 } as const;
type ThingFigure = Figure<StageThingLook>;
const FIRES = ['burning', 'doused', 'rekindled'] as const;
const part = (look: StageThingLook): number => look.step / 4;

export const STAGE_THINGS: Readonly<Record<StageThingId, ThingFigure>> = {
  bed: prop('stage_bed', 30, [], (pen, _m, look) => bed(pen, part(look), look.variant), WIDE),
  hatch: prop('stage_hatch', 40, FLAME_GLOW, (pen, _m, look) => hatch(pen, part(look)), WIDE),
  paper: prop('stage_paper', 10, [], (pen, _m, look) => paper(pen, look.variant), SMALL),
  helmet: prop('stage_helmet', 14, [], (pen) => helmet(pen), SMALL),
  earpiece: prop('stage_earpiece', 50, [ACT1_LAMP_AMBER_HEX], (pen) => earpiece(pen), SMALL),
  chair: prop('stage_chair', 36, [], (pen) => chair(pen), SMALL),
  tape: prop('stage_tape', 8, [], (pen, _m, look) => tape(pen, part(look)), { width: 180, height: 44, originX: 90, originY: 26 }),
  glass: prop('stage_glass', 76, FLAME_GLOW, (pen, _m, look) => glass(pen, part(look), look.variant), TALL),
  ember: prop('stage_ember', 76, FLAME_GLOW, (pen, _m, look) => ember(pen, part(look)), { width: 40, height: 96, originX: 20, originY: 84 }),
  rifle: prop('stage_rifle', 8, [], (pen) => rifle(pen), WIDE),
  gate: prop('stage_gate', 96, [ELEMENTAL_LIGHT_HEX.void], (pen) => gate(pen), TALL),
  furnace: { ...FORGE, id: 'stage_furnace', body: (pen, m, look, back) => FORGE.body(pen, m, { used: false, fire: look.step < 2 ? 'burning' : FIRES[look.variant % 3] }, back) },
  table: TABLE, table_lamp: TABLE_LAMP, post: MEMORIAL_POST,
};

const NERA_COAT = material(mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.noiseBone, 0.34), 'cloth', 0.85);
const NERA_TROUSERS = material(FIGURE_HEX.reyesTrousers, 'cloth', 0.8);
const NERA_SKIN = material(mixHex(FIGURE_HEX.skinWarm, FIGURE_HEX.noiseBone, 0.35), null, 0.8);
const NERA_HAIR = material(FIGURE_HEX.hairChestnut, null, 0.95);
const LEATHER = material(FIGURE_HEX.leather, 'cloth', 0.9);

/** The coat and the hair of her brother, years ago. She looks at the tape and not at you. */
function nera(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  leg(pen, m, 1, NERA_TROUSERS, LEATHER, { hipX: -2.5, hipY: -23 + down, footX: -4.4, width: 6.6, reach: 5 });
  leg(pen, m, 0, NERA_TROUSERS, LEATHER, { hipX: 2.5, hipY: -23 + down, footX: 4.4, width: 7, reach: 5 });
  pen.at(0, -21 + down, 0.06 + m.lean * 0.5, () => {
    arm(pen, farSide(NERA_COAT), NERA_SKIN, 6.4, -18, 15, -9, -1, 5.4);
    pen.shape(NERA_COAT, [-8.6, -20.5, -4.4, -24.4, 5, -24.4, 8.8, -20.5, 8.2, -4, 10, 13, -9.6, 13, -8.2, -4], { round: 2.2 });
    pen.strap(FIGURE_HEX.leather, 2, [-8, -4, 8, -4]);
    pouch(pen, LEATHER, -8.6, -3.4, 5, 5.6);
    // The tape round her neck, with both ends loose.
    pen.line(PROP_HEX.yellow, 2, [-4, -23, -4.6, -12, -3.8, -3]);
    pen.line(PROP_HEX.yellow, 2, [3.6, -23, 4.4, -14, 3.8, -7]);
    arm(pen, NERA_COAT, NERA_SKIN, -6, -18, 8, -10, 1, 5.6);
    pen.oval(BRASS, 10, -10, 2.6, 2.6, 0.7);
    pen.limb(NERA_SKIN, [0, -23, 1.6, -27.6], 4.8, 4.6);
    face(pen, 2, -31.6, 5.6, { skin: NERA_SKIN, line: FIGURE_HEX.personLine, pain: 0, eyes: 'closed' });
    pen.soft(NERA_HAIR, [-5.2, -27, -5.8, -37, 0.4, -41, 6.8, -38.6, 7.2, -35, 1, -36.2, -2.6, -33]);
    pen.limb(NERA_HAIR, [-4.6, -32, -7.6, -24, -6.4, -15], 4.2, 2.4);
  });
}

const FELT = nameLook(FIGURE_HEX.noiseSteelPale);

/** Somebody who had a grey hat, of felt, and remembers the hat. */
function hatMan(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  leg(pen, m, 1, FELT.trousers, FELT.leather, { hipX: -3, hipY: -23 + down, footX: -4.6, width: 6.8, reach: 5 });
  leg(pen, m, 0, FELT.trousers, FELT.leather, { hipX: 3, hipY: -23 + down, footX: 4.6, width: 7.2, reach: 5 });
  pen.at(0, -21 + down, 0.02 + m.lean * 0.5, () => {
    arm(pen, farSide(FELT.coat), FELT.skin, 6.6, -18, 7, -2, -1, 5.6);
    pen.shape(FELT.coat, [-9, -20.5, -4.6, -24.4, 5.2, -24.4, 9.2, -20.5, 8.6, -4, 11, 15, -10.6, 15, -8.8, -4], { round: 2.4 });
    pen.line(FELT.line, 1, [1.6, -23, 1.4, -4, 2.4, 14], 0.6);
    arm(pen, FELT.coat, FELT.skin, -6.4, -18, -6, -1, 1, 5.8);
    pen.limb(FELT.skin, [0, -23, 1.2, -27.6], 4.8, 4.6);
    face(pen, 1.6, -31.6, 5.6, { skin: FELT.skin, line: FELT.line, pain: 0, eyes: 'open' });
    pen.shape(FELT.second, [-11, -35.6, 14, -36.6, 15, -34, -11.6, -32.8], { round: 1.4 });
    pen.shape(FELT.second, [-5.6, -35, -4.8, -43.4, 1, -45, 7, -43.6, 8, -35.8], { round: 2 });
    pen.line(FELT.line, 1.8, [-5.4, -36.6, 8, -37.2], 0.8);
  });
  markName(pen, m, 62, -32, -25, -4);
}

export const HAT_FIGURE: Figure<StageThingLook> = { id: 'stage_hat', height: 62, size: 0.9, radius: 14, pen: NAME_PEN, glow: [FIGURE_HEX.nameCut], body: hatMan };
export const NERA_FIGURE: Figure<StageThingLook> = { id: 'stage_nera', kind: 'friendly', height: 60, size: 0.9, radius: 14, pen: LIVING_PEN, glow: [], body: nera };
