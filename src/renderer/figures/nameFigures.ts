/** The echoes that are still someone: a human figure, upright, with a face and a cut. Lía, and the six of the plates. */
import type { EchoNameId } from '../../data/echoNames';
import { ELEMENTAL_LIGHT_HEX, FIGURE_HEX, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import type { Figure } from '../atlas/figureBodies';
import { markName, NAME_PEN, nameLook, painOf, type PersonLook } from './allyFigures';
import { material, type Pen } from './figureKit';
import { arm, face, farSide, leg, pouch, ragged } from './figureParts';
import type { Motion } from './figurePose';
import { hollow, NOISE, NOISE_GLOW, NOISE_PEN, slit, stutter, tape, unspool } from './noiseKit';

const sway = (m: Motion): number => m.breath * 0.7 + Math.sin(m.step) * 1.8 * m.stride;
const BONE = nameLook(ELEMENTAL_LIGHT_HEX.void);
const MOUTH_OPEN = 0.4;

export interface NameLook {
  readonly name: EchoNameId | null;
}

type Hair = 'bob' | 'bun' | 'cap' | 'short' | 'curls' | 'braid';
const HAIR: Partial<Record<EchoNameId, Hair>> = {
  rosa_uran: 'bun',
  tomas_beltran: 'cap',
  nuria_paz: 'short',
  elias_moncada: 'curls',
  sami_orta: 'cap',
  vera_lund: 'braid',
  lia_estevez: 'bob',
};

/** Head of a Name: the same face for nobody, so the hair tells them apart from afar. */
function nameHead(pen: Pen, m: Motion, x: number, y: number, k: PersonLook, hair: Hair): void {
  if (hair === 'bun') pen.oval(k.hair, x - 6.6, y - 8, 4.6, 4.4);
  if (hair === 'braid') pen.limb(k.hair, [x - 6, y, x - 9, y + 9, x - 7 - sway(m), y + 19], 5, 3);
  if (hair === 'bob') pen.soft(k.hair, [x - 9.6, y - 5, x - 2, y - 11, x + 7, y - 8, x + 8, y + 3, x + 3, y + 7, x - 9, y + 9.4]);
  face(pen, x, y, 6.9, { skin: k.skin, line: k.line, pain: painOf(m), eyes: m.pose === 'rest' || m.fall > MOUTH_OPEN ? 'closed' : 'open' });
  if (hair === 'cap') {
    pen.soft(k.hair, [x - 8, y - 6, x - 3, y - 7, x - 5, y + 2, x - 8.4, y + 3]);
    pen.shape(k.trousers, [x - 9, y - 5, x - 8, y - 11, x + 1, y - 13.4, x + 8, y - 10, x + 8.6, y - 5.4], { round: 2.6 });
    pen.shape(k.metal, [x - 1, y - 6.6, x + 11.4, y - 5.4, x + 12, y - 3, x + 1, y - 4], { round: 1 });
    return;
  }
  if (hair === 'curls') {
    for (const [cx, cy, r] of [[-6.4, -2, 3.6], [-7, -7, 4], [-2, -10.4, 4.4], [4, -9.8, 4], [7, -6, 2.8]] as const) pen.oval(k.hair, x + cx, y + cy, r, r);
    return;
  }
  pen.soft(k.hair, [x - 8.4, y + 3, x - 9.4, y - 6, x - 3, y - 12, x + 5, y - 11, x + 9, y - 5, x + 6, y - 5.4, x - 1, y - 6.4, x - 5, y - 1]);
  pen.line(k.hair.light, 0.8, [x - 6, y - 6.6, x - 1, y - 9.6, x + 4, y - 8.8], 0.8);
}

/** Corporal Lía Estévez had the gate that night: guard coat to the shins and the wheel still in her hand. */
function paintLia(pen: Pen, m: Motion): void {
  const k = BONE;
  const s = sway(m);
  const kneel = m.pose === 'fall' ? m.fall : 0;
  const down = m.crouch * 0.8 - m.bob * 0.6 + kneel * 14;
  if (kneel < 0.4) {
    leg(pen, m, 1, k.trousers, k.leather, { hipX: -4, hipY: -18 + down, footX: -5, width: 7, reach: 6, bootSize: 0.95 });
    leg(pen, m, 0, k.trousers, k.leather, { hipX: 3, hipY: -18 + down, footX: 4, width: 7.4, reach: 6 });
  }
  pen.at(0, -26 + down, m.lean * 0.5 + kneel * 0.24, () => {
    // Far hand: empty, open. It is the one that knocks when she charges.
    arm(pen, farSide(k.coat), k.skin, 8, -17, 11 + m.wind * 10, 2 - m.wind * 27, -1, 6.4);
    const hem = 15 - kneel * 3;
    pen.shape(k.coat, [-8, -8, 8, -8, 10.4, 3, 12.6 + s, hem, 2 + s * 0.6, hem + 1.6, -13 + s, hem, -10.4, 3], { round: 1.6 });
    pen.line(k.line, 0.9, [0.8, 0, 1.6 + s * 0.6, hem], 0.55);
    pen.line(k.line, 0.8, [-6, 3, -8 + s, hem - 1], 0.35);
    pen.shape(k.coat, [-12, -18.6, -6.4, -23, 6.4, -23, 12, -18.6, 9.6, -4, 8.6, 1, -8.6, 1, -9.6, -4], { round: 3 });
    // Double row of buttons, collar up, corporal's stripes.
    pen.shape(k.second, [-6, -23.6, 0, -18, 6.4, -24, 7.6, -18, 1.6, -13.4, -5, -17], { round: 1.2 });
    for (const y of [-11, -6.4, -1.8]) {
      pen.dot(k.line, -1.6, y, 1);
      pen.dot(k.line, 4.6, y, 1);
    }
    pen.strap(k.leather.mid, 2.2, [-9, 0, 9, 0]);
    arm(pen, k.coat, k.skin, -9.4, -17, -12.4 - m.wind * 2, 3 - m.recoil * 4, 1, 7);
    pen.line(k.accent, 1.2, [-14, -9, -11.4, -7.6, -8.8, -9.2], 0.9);
    pen.line(k.accent, 1.2, [-14, -6.4, -11.4, -5, -8.8, -6.6], 0.9);
    // The wheel she went out to turn.
    pen.at(-13 - m.wind * 2, 9 - m.recoil * 4, s * 0.06, () => {
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785;
        pen.limb(k.metal, [Math.cos(a) * 7, Math.sin(a) * 7.4, Math.cos(a + 0.8) * 7, Math.sin(a + 0.8) * 7.4], 2.8, 2.8, 0.7);
      }
      pen.wire(k.metal.mid, 1.4, [-6, 0, 6, 0]);
      pen.wire(k.metal.mid, 1.4, [0, -6, 0, 6]);
    });
    pen.limb(k.skin, [0, -21, 1 + m.lean * 4, -28], 5.6, 5.4);
    nameHead(pen, m, 1.4 + m.lean * 6, -31.6 + kneel * 3 + m.recoil * 1.5, k, 'bob');
  });
  markName(pen, m, 66, -30, -22, 6);
}

/** Interrupted sentence: somebody whose chest opened like a loudspeaker to finish it. */
function paintRepetidor(pen: Pen, m: Motion, { name }: NameLook): void {
  const k = name ? BONE : null;
  const coat = k ? k.coat : NOISE.olive;
  const cloth = k ? k.trousers : NOISE.coat;
  const shoe = k ? k.leather : NOISE.dark;
  const metal = k ? k.metal : NOISE.steel;
  const hand = k ? k.skin : NOISE.brown;
  const line = k ? k.line : FIGURE_HEX.ink;
  const s = sway(m);
  const kneel = m.pose === 'fall' ? m.fall : 0;
  const down = m.crouch - m.bob * 0.7 + kneel * 15;
  // A voice pushes the chest out while it charges.
  const push = 1 + m.wind * 0.3 + m.strike * 0.4;
  if (kneel < 0.4) {
    leg(pen, m, 1, cloth, shoe, { hipX: -4, hipY: -20 + down, footX: -8, width: 7.6, reach: 6 });
    leg(pen, m, 0, cloth, shoe, { hipX: 4, hipY: -20 + down, footX: 6, width: 8, reach: 6 });
  }
  pen.at(0, -20 + down, m.lean * 0.6 + kneel * 0.4 + (k ? 0 : 0.14), () => {
    arm(pen, farSide(coat), hand, 11, -18, 15 + m.wind * 6, 3 - m.wind * 6, -1, 6.6);
    pen.shape(coat, [-10, -4, 10, -4, ...ragged(13 + s, -13 + s, 7, 4, 3, s * 0.6)], { round: 1.2 });
    pen.shape(coat, [-14, -20, -8, -26, 8, -26, 14, -20, 12, -4, 9, 1, -9, 1, -12, -4], { round: 4 });
    // Ribs opened outwards, and the cone behind them.
    for (const side of [-1, 1]) {
      for (const y of [-19, -13, -7]) {
        pen.shape(metal, [side * 5, y - 1.8, side * (11 + 5 * push), y - 4 * push, side * (13 + 5 * push), y - 1.4 * push, side * 6, y + 2.2], { round: 0.8, ink: 0.9 });
      }
    }
    pen.oval(metal, 0, -12, 9.6 * push, 10 * push);
    pen.dot(line, 0, -12, 7.6 * push, 8 * push);
    pen.dot(metal.dark, 0, -12, 6.4 * push, 6.8 * push);
    pen.dot(line, 0, -12, 4.2 * push, 4.6 * push);
    pen.dot(m.wind > 0 || m.strike > 0 ? PLAYER_THREAT_HEX : ELEMENTAL_LIGHT_HEX.void, 0, -12, 2.3 * push, 2.5 * push);
    pen.line(metal.light, 0.8, [-5.6 * push, -16, -2, -19.4, 3, -19], 0.8);
    arm(pen, coat, hand, -11, -18, -16 - m.wind * 6, 4 - m.wind * 6, 1, 7.2);
    if (k && name) {
      pen.limb(k.skin, [0, -23, 1, -30], 5.4, 5.2);
      nameHead(pen, m, 1.6 + m.lean * 5, -34 + m.recoil * 1.5 + kneel * 4 - m.wind * 1.6, k, HAIR[name] ?? 'short');
    } else {
      // Nobody left to say it: the head is one more horn.
      pen.at(1 + m.lean * 4, -28, -0.2 + m.wind * 0.3, () => {
        hollow(pen, [-5, -1, 5, -1, 4, 5, -4, 5]);
        pen.shape(NOISE.rust, [-7, 1, -8, -7, 4, -10, 6, 1], { round: 2 });
        pen.shape(NOISE.pale, [3, -9.6, 15, -15, 17, 3, 4, 0], { round: 1.4 });
        pen.oval(NOISE.dark, 16, -6, 2.8, 8.6);
        slit(pen, m, 16, -6, 5.4, 1.4, 1.57);
      });
      tape(pen, -10, -20, 20, 3 + s);
    }
  });
  if (k) markName(pen, m, 64, -19, -13, -6);
  else {
    stutter(pen, m, 58, 13);
    unspool(pen, kneel * 0.7, 54, 7, 10);
  }
}

export const LIA_FIGURE: Figure<null> = { id: 'lia', height: 63, radius: 19, pen: NAME_PEN, glow: [FIGURE_HEX.nameCut], body: paintLia };

const VOICE_GLOW = [PLAYER_THREAT_HEX, ELEMENTAL_LIGHT_HEX.void];
export const REPETIDOR_NAME: Figure<NameLook> = { id: 'repetidor_name', height: 64, radius: 17, pen: NAME_PEN, glow: VOICE_GLOW, body: paintRepetidor };
export const REPETIDOR_NOISE: Figure<NameLook> = { id: 'repetidor', height: 57, radius: 17, pen: NOISE_PEN, glow: [...VOICE_GLOW, ...NOISE_GLOW], body: paintRepetidor };

export interface PortavozLook {
  /** Luring with the mask shut, luring while the signal slips, or found out. */
  readonly mode: 'lure' | 'slip' | 'open';
}

const LURE_COAT = material(FIGURE_HEX.noiseCoatBlue, 'cloth', 1);
const MASK = material(FIGURE_HEX.noiseBone, null, 0.8);

/** Uses the last voice it heard. It copies a person asking for help, up to the mask. */
export const PORTAVOZ: Figure<PortavozLook> = {
  id: 'portavoz',
  height: 62,
  radius: 18,
  pen: NOISE_PEN,
  glow: [ELEMENTAL_LIGHT_HEX.frost, ...VOICE_GLOW],
  body(pen, m, { mode }) {
    const s = sway(m);
    const open = mode === 'open' ? 1 : 0;
    const kneel = m.fall;
    const down = m.crouch - m.bob * 0.7 + kneel * 13;
    const glow = open ? PLAYER_THREAT_HEX : mode === 'slip' ? ELEMENTAL_LIGHT_HEX.void : ELEMENTAL_LIGHT_HEX.frost;
    if (kneel < 0.4) {
      leg(pen, m, 1, NOISE.dark, NOISE.dark, { hipX: -4, hipY: -20 + down, footX: -6 - open * 4, width: 6.6 - open });
      leg(pen, m, 0, NOISE.dark, NOISE.dark, { hipX: 3, hipY: -20 + down, footX: 5 + open * 5, width: 7 - open });
    }
    pen.at(0, -21 + down, m.lean * 0.6 + kneel * 0.5, () => {
      if (open) {
        // Arms that were never arms: folded blades of sheet metal.
        for (const dir of [1, -1] as const) {
          const far = 22 + m.wind * 7 + m.strike * 10;
          const lift = -m.wind * 16;
          const steel = dir > 0 ? farSide(NOISE.pale) : NOISE.pale;
          pen.shape(steel, [dir * 7, -22, dir * 17, -27 + lift * 0.6, dir * far, -10 + lift, dir * (far + 2), 10 + lift, dir * (far - 5), -5 + lift, dir * 15, -17 + lift * 0.4, dir * 8, -12], { round: 0.6 });
          pen.line(FIGURE_HEX.ink, 0.8, [dir * 16, -23 + lift * 0.5, dir * (far - 2), -6 + lift], 0.6);
        }
      } else arm(pen, farSide(LURE_COAT), NOISE.bone, 8, -18, 17, -35 + s * 2, -1, 6.4);
      pen.shape(LURE_COAT, [-9, -8, 9, -8, ...ragged(13 + open * 3 + s, -13 - open * 3 + s, 10, open ? 9 : 3, open ? 4 : 2, s)], { round: 1.4 });
      pen.shape(LURE_COAT, [-12, -19, -6, -24, 7, -24, 12, -19, 9, -4, 8, 1, -8, 1, -9, -4], { round: 3 });
      if (open) {
        hollow(pen, [-3, -22, 5, -22, 3, -8, 5, 8, -3, 8, -1, -8]);
        for (const y of [-17, -11, -5]) pen.line(FIGURE_HEX.noiseBone, 1, [-4, y, 5, y + 1.4], 0.7);
      } else {
        pen.line(FIGURE_HEX.ink, 0.9, [2, -22, 1.4, 9], 0.6);
        pen.strap(FIGURE_HEX.noiseRust, 2.4, [-9, -4, 9, -4]);
        pouch(pen, NOISE.brown, -8, -3, 5, 5.6);
        arm(pen, LURE_COAT, NOISE.bone, -9, -18, -5, -3 + m.breath, 1, 7);
      }
      pen.occlude(0, -23, 9, 4, 0.7);
      // Hood, and the mask in two halves.
      const hx = 1.4 + m.lean * 5;
      const hy = -32 + kneel * 4;
      const gap = open ? 3.4 + m.wind * 2.6 + m.strike * 3 : mode === 'slip' ? 1.4 : 0;
      pen.soft(LURE_COAT, [hx - 11 - gap, hy + 6, hx - 11 - gap * 0.6, hy - 7, hx - 2, hy - 15 - open * 3, hx + 8 + gap * 0.5, hy - 10, hx + 9 + gap, hy + 5, hx, hy + 11]);
      if (gap > 0) {
        pen.shape(NOISE.hollow, [hx - gap - 2, hy - 9, hx + gap + 2, hy - 9, hx + gap + 1, hy + 9, hx - gap - 1, hy + 9], { round: 1, edge: false });
        pen.flat(glow, [hx - gap * 0.42, hy - 8, hx + gap * 0.42, hy - 8, hx + gap * 0.3, hy + 7, hx - gap * 0.3, hy + 7]);
      }
      const drop = mode === 'slip' ? 1.8 : open * 1.4;
      pen.shape(MASK, [hx - gap, hy - 9 + drop, hx - 6 - gap, hy - 7 + drop, hx - 7 - gap, hy + 1 + drop, hx - 4 - gap, hy + 8 + drop, hx - gap, hy + 9.4 + drop], { round: 1.4 });
      pen.shape(MASK, [hx + gap, hy - 9 - drop, hx + 6.4 + gap, hy - 7 - drop, hx + 7.4 + gap, hy + 1 - drop, hx + 4.4 + gap, hy + 8 - drop, hx + gap, hy + 9.4 - drop], { round: 1.4 });
      pen.flat(glow, [hx - 5.4 - gap, hy - 2 + drop, hx - 1.4 - gap, hy - 1.4 + drop, hx - 1.4 - gap, hy + 0.4 + drop, hx - 5.4 - gap, hy - 0.4 + drop]);
      pen.flat(glow, [hx + 1.6 + gap, hy - 1.4 - drop, hx + 6 + gap, hy - 2 - drop, hx + 6 + gap, hy - 0.4 - drop, hx + 1.6 + gap, hy + 0.4 - drop]);
      if (!open) pen.line(FIGURE_HEX.ink, 0.8, [hx - 2, hy + 4.6, hx + 2.6, hy + 4.4], 0.8);
    });
    stutter(pen, m, 60, mode === 'slip' ? 3 : 14);
    unspool(pen, kneel, 56, 8, 14);
  },
};

