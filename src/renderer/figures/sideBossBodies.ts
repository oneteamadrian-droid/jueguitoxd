/**
 * Painted side & extra campaign bosses completing 100% boss atlas coverage (`BOSS_CATALOG`).
 * Covers `obsidian_pendulum`, `ashen_tyrant`, `blight_matriarch`, and `breach_foreman`
 * (`visualPalette.ts` only — zero hardcoded hex, zero glow, zero danger hues, `clipped === 0`).
 */
import type { BossPhase } from '../../core/types';
import {
  ACT1_LAMP_AMBER_HEX,
  ACT1_LAMP_HOT_HEX,
  AMMO_EXPLOSIVE_HEX,
  AMMO_HEAVY_HEX,
  ELEMENTAL_LIGHT_HEX,
  FIGURE_HEX,
  getPalette,
  UI_ROLE_HEX,
} from '../../data/visualPalette';
import type { BodyCell } from '../atlas/bakedBody';
import type { Figure } from '../atlas/figureBodies';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, farSide, ragged } from './figureParts';
import { footOf, jointOf, type Motion } from './figurePose';

export interface SideBossLook { readonly phase: BossPhase; }

export const obsidianPendulumLookKey = (look: SideBossLook): string => `side:obsidian_pendulum:p${look.phase}`;
export const ashenTyrantLookKey = (look: SideBossLook): string => `side:ashen_tyrant:p${look.phase}`;
export const blightMatriarchLookKey = (look: SideBossLook): string => `side:blight_matriarch:p${look.phase}`;
export const breachForemanLookKey = (look: SideBossLook): string => `side:breach_foreman:p${look.phase}`;

const TECH = getPalette('tech');
const LAVA = getPalette('lava');
const TOXIC = getPalette('toxic');

const OBSIDIAN_HEX = mixHex(FIGURE_HEX.noiseSteelDark, TECH.world, 0.45);
const BENCH_STEEL_HEX = mixHex(FIGURE_HEX.noiseSteelPale, UI_ROLE_HEX, 0.34);
const DIAL_GOLD_HEX = mixHex(FIGURE_HEX.brass, ACT1_LAMP_HOT_HEX, 0.32);
const SOOT_COAT_HEX = mixHex(FIGURE_HEX.noiseCoat, FIGURE_HEX.noiseRustDark, 0.46);
const EMBER_BRASS_HEX = mixHex(AMMO_HEAVY_HEX, LAVA.construct, 0.38);
const SLAG_ORANGE_HEX = mixHex(AMMO_EXPLOSIVE_HEX, ACT1_LAMP_AMBER_HEX, 0.42);
const CHOIR_PIPE_HEX = mixHex(FIGURE_HEX.noiseCoatOlive, TOXIC.construct, 0.34);
const CHOIR_MIST_HEX = mixHex(ELEMENTAL_LIGHT_HEX.toxic, FIGURE_HEX.noisePaper, 0.4);
const BREACH_IRON_HEX = mixHex(FIGURE_HEX.noiseSteel, FIGURE_HEX.gunmetal, 0.45);

const SIDE_BOSS_PEN: PenStyle = {
  rim: mixHex(FIGURE_HEX.noiseRim, UI_ROLE_HEX, 0.34),
  ink: FIGURE_HEX.ink,
  rimWidth: 1.85,
  inkWidth: 1.3,
  rimShade: 0.5,
};

const MAT = {
  obsidian: material(OBSIDIAN_HEX, 'metal', 0.96),
  benchSteel: material(BENCH_STEEL_HEX, 'metal', 0.94),
  ironDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95),
  ironPale: material(FIGURE_HEX.noiseSteelPale, 'metal', 0.92),
  breachIron: material(BREACH_IRON_HEX, 'metal', 0.96),
  brass: material(FIGURE_HEX.brass, 'metal', 0.94),
  dialGold: material(DIAL_GOLD_HEX, 'metal', 0.85),
  sootCoat: material(SOOT_COAT_HEX, 'cloth', 0.84),
  rust: material(FIGURE_HEX.noiseRust, 'rust', 0.9),
  rustDark: material(FIGURE_HEX.noiseRustDark, 'rust', 0.92),
  ember: material(EMBER_BRASS_HEX, 'metal', 0.72),
  choirPipe: material(CHOIR_PIPE_HEX, 'metal', 0.88),
  choirCloth: material(FIGURE_HEX.noiseCoatOlive, 'cloth', 0.84),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.88),
  hollow: material(FIGURE_HEX.hollow, null, 0.2),
} as const;

export const SIDE_BOSS_CELL: BodyCell = { width: 236, height: 210, originX: 118, originY: 132 };
export const SIDE_BOSS_PART_CELL: BodyCell = { width: 204, height: 204, originX: 102, originY: 102 };

const UPWARDS = (facing: number): boolean => Math.sin(facing) < -0.35;
const swayOf = (m: Motion): number => m.breath * 0.7 + Math.sin(m.step) * 1.9 * m.stride;

function bossLegs(
  pen: Pen,
  m: Motion,
  fallen: boolean,
  cloth: Material,
  shoe: Material,
  hipY: number,
  spread: number,
  w: number,
  bootScale: number,
  knee?: Material,
): void {
  if (fallen) {
    pen.limb(farSide(cloth), [-spread * 0.8, -18, -spread * 1.45, -6, -spread * 1.9, -2], w * 0.92, w * 0.74);
    boot(pen, farSide(shoe), -spread * 1.9, 0, bootScale * 0.94);
    pen.limb(cloth, [spread * 0.6, -16, spread * 1.25, -5, spread * 0.85, -1.5], w * 0.95, w * 0.76);
    boot(pen, shoe, spread * 0.85, 0, bootScale * 0.96);
    return;
  }
  for (const side of [1, 0] as const) {
    const [dx, dy] = footOf(m, side, 8.5, 4.2);
    const hipX = side ? -spread : spread * 0.9;
    const fx = (side ? -spread * 1.2 : spread * 1.1) + dx;
    const bone = (-hipY - 7) * 0.55;
    const [kx, ky] = jointOf(hipX, hipY, fx, dy - 7, bone, bone, -1);
    pen.limb(side ? farSide(cloth) : cloth, [hipX, hipY, kx, ky, fx, dy - 5], w, w * 0.78);
    if (knee) pen.shape(side ? farSide(knee) : knee, [kx - w * 0.4, ky - 4, kx + w * 0.46, ky - 3.6, kx + w * 0.46, ky + 3, kx - w * 0.35, ky + 4.2], { round: 1.3 });
    boot(pen, side ? farSide(shoe) : shoe, fx, dy, bootScale);
    pen.occlude(kx, ky, w * 0.52, 4.8, 0.42);
  }
}

/** 1. Péndulo de Obsidiana (`obsidian_pendulum`): black metronome blade suspended between two empty steel benches. */
function paintPendulumBlade(pen: Pen, m: Motion, phase: BossPhase): void {
  const push = m.strike * 8 - m.wind * 6;
  pen.shape(MAT.ironDark, [-20 + push * 0.4, -2.6, 26 + push * 0.7, -2.2, 26 + push * 0.7, 2.2, -20 + push * 0.4, 2.6], { round: 0.9 });
  pen.shape(MAT.obsidian, [18 + push * 0.7, -14, 44 + push, -8, 48 + push, 0, 44 + push, 8, 18 + push * 0.7, 14, 26 + push * 0.8, 0], { round: 1.2 });
  pen.line(phase >= 2 || m.wind > 0.35 ? ACT1_LAMP_HOT_HEX : DIAL_GOLD_HEX, 1.8, [28 + push * 0.8, -9, 44 + push, 0, 28 + push * 0.8, 9], 0.92);
}

function paintObsidianPendulum(pen: Pen, m: Motion, { phase }: SideBossLook): void {
  const flat = m.fall;
  const hipY = -42 + m.crouch * 0.9 + m.hurt * 3.2 + flat * 20 - m.bob * 0.6;
  const tick = (Math.sin(m.t * Math.PI * 2 + m.step) * (0.26 + phase * 0.08) + m.wind * 0.3 - m.strike * 0.35) * (1 - flat * 0.85);
  pen.at(flat * 14, flat * 5, flat * 0.56, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.ironDark, MAT.obsidian, hipY, 18, 11.4, 1.45, MAT.benchSteel);
    pen.at(0, hipY, m.lean * 0.26 - m.wind * 0.08 + m.strike * 0.1 - m.recoil * 0.12 + m.hurt * 0.06, () => {
      // Two empty side benches framing the obsidian metronome core
      for (const dir of [-1, 1] as const) {
        pen.shape(MAT.benchSteel, [dir * 16, -48, dir * 36, -48, dir * 38, -22, dir * 16, -22], { round: 1.8 });
        pen.shape(MAT.ironDark, [dir * 18, -32, dir * 35, -32, dir * 35, -24, dir * 18, -24], { round: 1.0 });
        pen.rivets(MAT.dialGold.light, [dir * 20, -44, dir * 32, -44], 1.0);
      }
      pen.shape(MAT.obsidian, [-20, -68, 20, -68, 24, -12, 16, 4, -16, 4, -24, -12], { round: 3.0 });
      pen.oval(MAT.dialGold, 0, -46, 14, 14);
      pen.oval(MAT.hollow, 0, -46, 10.5, 10.5);
      // Swinging black pendulum needle inside the namar interval dial
      pen.at(0, -46, tick, () => {
        pen.wire(MAT.obsidian.mid, 3.0, [0, 0, 0, 44]);
        pen.shape(MAT.obsidian, [-8, 38, 8, 38, 0, 52], { round: 0.9 });
        if (flat < 0.65) pen.dot(phase === 3 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX, 0, 42, 2.5, 2.5, 0.92);
      });
      pen.occlude(0, -62, 18, 5, 0.5);
      pen.occlude(0, -14, 24, 6, 0.52);
    });
  });
  if (flat > 0.35) pen.at(16, -4, 0.1, () => paintPendulumBlade(pen, m, phase));
}

export const OBSIDIAN_PENDULUM_FIGURE: Figure<SideBossLook> = {
  id: 'obsidian_pendulum',
  height: 128,
  radius: 42,
  pen: SIDE_BOSS_PEN,
  glow: [],
  cell: SIDE_BOSS_CELL,
  body: paintObsidianPendulum,
  parts: [{
    id: 'pendulum_blade',
    facings: 12,
    turns: true,
    cell: SIDE_BOSS_PART_CELL,
    key: (look) => `p${look.phase}`,
    behind: UPWARDS,
    at: (m) => [12 + m.lean * 5 - m.wind * 5 + m.strike * 7, -64 + m.crouch * 0.9 + m.hurt * 3.2 - m.bob * 0.6],
    paint(pen, m, look) {
      pen.at(0, 0, -m.wind * 0.38 + m.strike * 0.24, () => paintPendulumBlade(pen, m, look.phase));
    },
  }],
};

/** 2. Tirano de Ceniza (`ashen_tyrant`): tall foundry shift-captain with chamber keys pinned across his back like spears. */
function paintTyrantKeyLance(pen: Pen, m: Motion, phase: BossPhase): void {
  const thrust = m.strike * 9 - m.wind * 6;
  pen.shape(MAT.ironDark, [-24 + thrust * 0.5, -2.5, 36 + thrust, -2.0, 36 + thrust, 2.0, -24 + thrust * 0.5, 2.5], { round: 0.8 });
  pen.oval(MAT.brass, -22 + thrust * 0.5, 0, 7.2, 7.2);
  pen.dot(FIGURE_HEX.hollow, -22 + thrust * 0.5, 0, 3.0, 3.0, 0.85);
  pen.shape(MAT.ember, [26 + thrust * 0.9, -2.2, 46 + thrust, 0, 26 + thrust * 0.9, 9.5, 22 + thrust * 0.85, 9.5, 22 + thrust * 0.85, 2.2], { round: 0.8 });
  if (phase >= 2 || m.wind > 0.35) pen.line(ACT1_LAMP_HOT_HEX, 1.6, [28 + thrust * 0.9, 0, 42 + thrust, 0], 0.9);
}

function paintAshenTyrant(pen: Pen, m: Motion, { phase }: SideBossLook): void {
  const flat = m.fall;
  const s = swayOf(m);
  const hipY = -46 + m.crouch * 0.9 + m.hurt * 3.4 + flat * 21 - m.bob * 0.65;
  pen.at(flat * 14, flat * 5, flat * 0.64, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.sootCoat, MAT.ironDark, hipY, 12, 11.4, 1.46, MAT.rust);
    pen.at(0, hipY, m.lean * 0.28 - m.wind * 0.08 + m.strike * 0.1 - m.recoil * 0.12 + m.hurt * 0.06, () => {
      // Forged foundry chamber keys pinned across his back like spears ("llaves clavadas en la espalda como lanzas")
      for (const [ang, tx] of [[-0.46, -24], [-0.22, -12], [0.22, 12], [0.46, 24]] as const) {
        pen.at(tx, -54, ang, () => {
          pen.shape(MAT.ironPale, [-2.2, -24, 2.2, -24, 2.2, 8, -2.2, 8], { round: 0.6 });
          pen.oval(MAT.brass, 0, -28, 5.2, 5.2);
          pen.dot(FIGURE_HEX.hollow, 0, -28, 2.0, 2.0, 0.85);
        });
      }
      if (flat < 0.5) arm(pen, farSide(MAT.sootCoat), MAT.ironDark, -18, -46, -24 - m.wind * 3, -22, 1, 9.2);
      pen.shape(MAT.sootCoat, [-22, -52, -12, -58, 12, -58, 22, -52, 23, -8, 27 + s, 22, ...ragged(25 + s, -25 + s, 22, 5, 4, -s), -27 + s, 22, -23, -8], { round: 2.8 });
      pen.shape(MAT.rustDark, [-18, -50, 18, -50, 16, -20, -16, -20], { round: 2.0 });
      pen.strap(SLAG_ORANGE_HEX, 2.8, [-20, -10, 20, -10]);
      pen.rivets(MAT.brass.light, [-14, -44, 14, -44, -12, -24, 12, -24], 1.1);
      pen.occlude(0, -12, 20, 5.5, 0.52);
      pen.occlude(0, -52, 16, 5, 0.54);
      // Furnace-mask captain helm with hot amber slit
      pen.at(2 + m.lean * 4, -70 + m.recoil * 1.6, m.lean * 0.12, () => {
        pen.shape(MAT.ironDark, [-12, 6, -13, -12, -5, -20, 6, -20, 14, -10, 12, 6], { round: 2.0 });
        pen.shape(MAT.hollow, [-5, -10, 10, -10, 10, -2, -5, -2], { round: 0.7, edge: false });
        if (flat < 0.65) pen.flat(phase === 3 ? ACT1_LAMP_HOT_HEX : SLAG_ORANGE_HEX, [-3, -8, 8.5, -8, 8.5, -4, -3, -4], 0.94);
      });
    });
  });
  if (flat > 0.35) pen.at(16, -4, 0.1, () => paintTyrantKeyLance(pen, m, phase));
}

export const ASHEN_TYRANT_FIGURE: Figure<SideBossLook> = {
  id: 'ashen_tyrant',
  height: 136,
  radius: 42,
  pen: SIDE_BOSS_PEN,
  glow: [],
  cell: SIDE_BOSS_CELL,
  body: paintAshenTyrant,
  parts: [{
    id: 'tyrant_key_lance',
    facings: 12,
    turns: true,
    cell: SIDE_BOSS_PART_CELL,
    key: (look) => `p${look.phase}`,
    behind: UPWARDS,
    at: (m) => [12 + m.lean * 6 - m.wind * 5 + m.strike * 8, -70 + m.crouch * 0.9 + m.hurt * 3.4 - m.bob * 0.65],
    paint(pen, m, look) {
      pen.at(0, 0, -m.wind * 0.32 + m.strike * 0.18, () => {
        paintTyrantKeyLance(pen, m, look.phase);
        arm(pen, MAT.sootCoat, MAT.ironDark, -16, 4, 4 + m.strike * 3, 2, 1, 9.0);
      });
    },
  }],
};

/** 3. Matriarca del Llanto (`blight_matriarch`): bell of voices crowned with refinery intercom pipe-mouths. */
function paintChoirPipe(pen: Pen, m: Motion, phase: BossPhase): void {
  const push = m.strike * 8 - m.wind * 5;
  pen.shape(MAT.choirPipe, [-18 + push * 0.4, -3.5, 22 + push * 0.7, -4.2, 38 + push, -10, 38 + push, 10, 22 + push * 0.7, 4.2, -18 + push * 0.4, 3.5], { round: 1.6 });
  pen.oval(MAT.hollow, 37 + push, 0, 3.8, 8.2);
  if (phase >= 2 || m.wind > 0.35) pen.dot(CHOIR_MIST_HEX, 37 + push, 0, 2.0, 4.2, 0.9);
}

function paintBlightMatriarch(pen: Pen, m: Motion, { phase }: SideBossLook): void {
  const flat = m.fall;
  const s = swayOf(m);
  const pulse = m.pose === 'idle' ? Math.sin(m.t * Math.PI * 2) * 1.6 : 0;
  const hipY = -42 + m.crouch * 0.9 + m.hurt * 3.4 + flat * 21 - m.bob * 0.65 + pulse;
  pen.at(flat * 14, flat * 5, -flat * 0.6, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.choirCloth, MAT.ironDark, hipY, 15, 11.2, 1.44);
    pen.at(0, hipY, m.lean * 0.28 - m.wind * 0.08 + m.strike * 0.1 - m.recoil * 0.12 + m.hurt * 0.06, () => {
      // Crown of refinery intercom pipes ("una campana de voces, con bocas de tubería")
      for (const [px, py, ph] of [[-26, -54, 18], [-12, -62, 24], [12, -62, 24], [26, -54, 18]] as const) {
        pen.shape(MAT.choirPipe, [px - 5, py, px + 5, py, px + 7, py - ph, px - 7, py - ph], { round: 1.2 });
        pen.oval(MAT.hollow, px, py - ph, 5.2, 2.4);
      }
      // Flared choir bell body with refinery grilles
      pen.shape(MAT.choirCloth, [-22, -54, 22, -54, 32 + s, 14, 12 + s, 20, -12 + s, 20, -32 + s, 14], { round: 3.0 });
      pen.shape(MAT.choirPipe, [-18, -48, 18, -48, 22, -12, -22, -12], { round: 2.2 });
      for (const gy of [-38, -28, -18]) pen.line(FIGURE_HEX.ink, 1.5, [-14, gy, 14, gy], 0.86);
      pen.strap(CHOIR_MIST_HEX, 2.4, [-24, -10, 24, -10]);
      pen.occlude(0, -12, 24, 6, 0.54);
      pen.occlude(0, -50, 18, 5, 0.52);
      pen.at(2 + m.lean * 3.8, -68 + m.recoil * 1.5, m.lean * 0.1, () => {
        pen.shape(MAT.choirPipe, [-12, 6, -13, -12, 0, -18, 13, -12, 12, 6], { round: 2.2 });
        pen.shape(MAT.hollow, [-6, -8, 10, -8, 10, 1, -6, 1], { round: 0.9, edge: false });
        if (flat < 0.65) {
          pen.dot(phase === 3 ? ELEMENTAL_LIGHT_HEX.toxic : CHOIR_MIST_HEX, -1, -3.5, 2.4, 2.2, 0.92);
          pen.dot(phase === 3 ? ELEMENTAL_LIGHT_HEX.toxic : CHOIR_MIST_HEX, 6.5, -3.5, 2.4, 2.2, 0.92);
        }
      });
    });
  });
  if (flat > 0.35) pen.at(16, -4, 0.1, () => paintChoirPipe(pen, m, phase));
}

export const BLIGHT_MATRIARCH_FIGURE: Figure<SideBossLook> = {
  id: 'blight_matriarch',
  height: 132,
  radius: 42,
  pen: SIDE_BOSS_PEN,
  glow: [],
  cell: SIDE_BOSS_CELL,
  body: paintBlightMatriarch,
  parts: [{
    id: 'choir_pipe',
    facings: 12,
    turns: true,
    cell: SIDE_BOSS_PART_CELL,
    key: (look) => `p${look.phase}`,
    behind: UPWARDS,
    at: (m) => [14 + m.lean * 6 - m.wind * 5 + m.strike * 7, -64 + m.crouch * 0.9 + m.hurt * 3.4 - m.bob * 0.65],
    paint(pen, m, look) {
      pen.at(0, 0, -m.wind * 0.28 + m.strike * 0.16, () => paintChoirPipe(pen, m, look.phase));
    },
  }],
};

/** 4. Capataz de Brecha (`breach_foreman`): Act 1 Bastión heavy gate-siege hydraulic piston guardian. */
function paintBreachRam(pen: Pen, m: Motion, phase: BossPhase): void {
  const push = m.strike * 10 - m.wind * 6;
  pen.shape(MAT.ironDark, [-22 + push * 0.4, -5.5, 16 + push * 0.6, -5.0, 16 + push * 0.6, 5.0, -22 + push * 0.4, 5.5], { round: 1.4 });
  pen.shape(MAT.breachIron, [14 + push * 0.7, -11, 40 + push, -12, 46 + push, -6, 46 + push, 6, 40 + push, 12, 14 + push * 0.7, 11], { round: 2.0 });
  pen.strap(phase >= 2 || m.wind > 0.35 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX, 2.4, [18 + push * 0.8, -8, 18 + push * 0.8, 8]);
  pen.rivets(MAT.ironPale.edge, [26 + push * 0.85, -7, 26 + push * 0.85, 7, 38 + push * 0.95, -7, 38 + push * 0.95, 7], 1.1);
}

function paintBreachForeman(pen: Pen, m: Motion, { phase }: SideBossLook): void {
  const flat = m.fall;
  const hipY = -42 + m.crouch * 1.0 + m.hurt * 3.5 + flat * 21 - m.bob * 0.65;
  pen.at(flat * 14, flat * 5, flat * 0.56, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.ironDark, MAT.breachIron, hipY, 19, 13.0, 1.56, MAT.ironPale);
    pen.at(0, hipY, m.lean * 0.3 - m.wind * 0.08 + m.strike * 0.12 - m.recoil * 0.12 + m.hurt * 0.06, () => {
      // Twin back pressure pistons & gate-bulkhead shoulders
      for (const dir of [-1, 1] as const) {
        pen.shape(MAT.ironDark, [dir * 20, -64, dir * 32, -64, dir * 34, -26, dir * 20, -26], { round: 1.8 });
        pen.shape(MAT.brass, [dir * 23, -72 - m.wind * 5, dir * 29, -72 - m.wind * 5, dir * 29, -62, dir * 23, -62], { round: 1.0 });
      }
      pen.shape(MAT.breachIron, [-32, -52, -20, -60, 20, -60, 32, -52, 28, -4, -28, -4], { round: 3.4 });
      pen.shape(MAT.ironDark, [-22, -46, 22, -46, 20, -14, -20, -14], { round: 2.0 });
      // Bastión lamp-amber furnace gauge at center chest
      pen.oval(MAT.brass, 0, -30, 8.5, 8.5);
      pen.oval(MAT.hollow, 0, -30, 5.8, 5.8);
      if (flat < 0.65) pen.dot(phase === 3 || m.wind > 0.35 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX, 0, -30, 3.6, 3.6, 0.94);
      pen.strap(FIGURE_HEX.leather, 3.6, [-26, -8, 26, -8]);
      pen.rivets(MAT.ironPale.edge, [-18, -42, 18, -42, -16, -18, 16, -18], 1.15);
      pen.occlude(0, -10, 26, 6, 0.56);
      pen.occlude(0, -54, 20, 5.5, 0.54);
      // Heavy gate-visor helm
      pen.at(2 + m.lean * 4, -68 + m.recoil * 1.6, m.lean * 0.12, () => {
        pen.shape(MAT.breachIron, [-14, 6, -15, -10, -7, -18, 8, -18, 15, -9, 14, 6], { round: 2.2 });
        pen.shape(MAT.hollow, [-5, -9, 12, -9, 12, -2, -5, -2], { round: 0.7, edge: false });
        if (flat < 0.65) pen.flat(phase >= 2 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX, [-3, -7, 10, -7, 10, -4, -3, -4], 0.94);
      });
    });
  });
  if (flat > 0.35) pen.at(18, -4, 0.1, () => paintBreachRam(pen, m, phase));
}

export const BREACH_FOREMAN_FIGURE: Figure<SideBossLook> = {
  id: 'breach_foreman',
  height: 132,
  radius: 42,
  pen: SIDE_BOSS_PEN,
  glow: [],
  cell: SIDE_BOSS_CELL,
  body: paintBreachForeman,
  parts: [{
    id: 'breach_ram',
    facings: 12,
    turns: true,
    cell: SIDE_BOSS_PART_CELL,
    key: (look) => `p${look.phase}`,
    behind: UPWARDS,
    at: (m) => [16 + m.lean * 6 - m.wind * 6 + m.strike * 9, -64 + m.crouch * 1.0 + m.hurt * 3.5 - m.bob * 0.65],
    paint(pen, m, look) {
      pen.at(0, 0, -m.wind * 0.3 + m.strike * 0.2, () => {
        paintBreachRam(pen, m, look.phase);
        arm(pen, MAT.ironDark, MAT.breachIron, -18, 4, 4 + m.strike * 3, 2, 1, 10.2);
      });
    },
  }],
};
