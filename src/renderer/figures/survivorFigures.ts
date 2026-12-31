/**
 * The ten people who call on the radio (`src/data/radioVoices.ts`), painted: sitting where they were caught, on their feet
 * when somebody gets there, and with a headset at the listening table of Amarra. One body, and what each one wears.
 */
import type { VoiceId } from '../../data/radioVoices';
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, PROP_HEX } from '../../data/visualPalette';
import { drawFigure, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { LIVING_PEN } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type Pts } from './figureKit';
import { arm, boot, face, farSide, leg } from './figureParts';
import type { Motion } from './figurePose';

export type SurvivorId = Extract<VoiceId, 'lorenzo' | 'sabina' | 'adela' | 'nicanor' | 'efrain' | 'rita' | 'nahil' | 'pilar' | 'anselmo' | 'olalla'>;

const cloth = (hex: string, contrast = 0.85): Material => material(hex, 'cloth', contrast);
const plain = (hex: string, contrast = 0.85): Material => material(hex, null, contrast);

const LEATHER = cloth(FIGURE_HEX.leather, 0.9);
const LINEN = cloth(FIGURE_HEX.bandage, 0.7);
const STEEL = material(FIGURE_HEX.gunmetal, 'metal', 1);
const PAPER = plain(FIGURE_HEX.noisePaper, 0.6);
const WARM = plain(FIGURE_HEX.skinWarm, 0.8);
const PALE = plain(FIGURE_HEX.skinPale, 0.8);
const TAN = plain(mixHex(FIGURE_HEX.skinWarm, FIGURE_HEX.leather, 0.42), 0.8);
const SAHRI = plain(FIGURE_HEX.sahriSkin, 0.72);
const GREY = plain(FIGURE_HEX.hairGrey, 0.95);
const ASH = plain(FIGURE_HEX.hairAsh, 0.95);
const CHESTNUT = plain(FIGURE_HEX.hairChestnut, 0.95);
const DARK_HAIR = plain(FIGURE_HEX.sahriHair, 0.95);

interface Dress {
  /** Half of the shoulders, and how much the belly comes out. */
  readonly build: number;
  readonly belly: number;
  readonly tall: number;
  readonly coat: Material;
  readonly trousers: Material;
  readonly hands: Material;
  readonly skin: Material;
  readonly hair: Material | null;
  readonly headR: number;
  /** Over the coat, with the chest at (0, -14). */
  readonly over: (pen: Pen, build: number) => void;
  /** Hair, hat or glasses, with the head at the origin. */
  readonly top: (pen: Pen, r: number) => void;
  /** The leg that is hurt. */
  readonly bandagedLeg?: boolean;
  readonly skirt?: boolean;
}

const hair = (pen: Pen, m: Material, r: number, low = 0.2): void =>
  pen.soft(m, [-r * 1.2, r * low, -r * 1.26, -r * 1.2, -r * 0.1, -r * 1.8, r * 1.12, -r * 1.42, r * 1.18, -r * 0.7, r * 0.1, -r * 0.9, -r * 0.7, -r * 0.3]);
const bun = (pen: Pen, m: Material, r: number): void => { pen.oval(m, -r * 1.28, r * 0.1, r * 0.62, r * 0.56); hair(pen, m, r); };
const apron = (pen: Pen, m: Material, b: number, low = 10): void => {
  pen.shape(m, [-b * 0.62, -20, b * 0.66, -20, b * 0.78, -3, b * 0.74, low, -b * 0.74, low, -b * 0.76, -3], { round: 1.8 });
  for (const s of [-1, 1]) pen.strap(FIGURE_HEX.leather, 1.5, [s * b * 0.5, -20, s * b * 0.42, -25]);
};

const DRESS: Readonly<Record<SurvivorId, Dress>> = {
  // First shift alone: shirt sleeves, waistcoat, and the tie with its seam to the front.
  lorenzo: {
    build: 8.6, belly: 0, tall: 1, coat: cloth(mixHex(FIGURE_HEX.bandage, FIGURE_HEX.teoCloth, 0.3)), trousers: cloth(FIGURE_HEX.noiseCoatBlue), hands: PALE, skin: PALE, hair: CHESTNUT, headR: 5.9,
    over: (pen, b) => {
      pen.shape(cloth(FIGURE_HEX.reyesCoat), [-b * 0.96, -22, -3.4, -23, 0.4, -12, 4, -23, b * 0.98, -22, b, -3, -b, -3], { round: 1.6 });
      pen.shape(cloth(FIGURE_HEX.reyesPencil, 0.9), [-0.8, -23, 2.2, -23, 3.4, -8.6, 1, -5.4, -1.6, -8.6], { round: 0.8 });
      pen.line(FIGURE_HEX.bandage, 0.8, [0.8, -21, 1, -7.6], 0.7);
      for (const y of [-14, -9]) pen.dot(FIGURE_HEX.brass, 5.6, y, 0.8);
    },
    top: (pen, r) => { hair(pen, CHESTNUT, r); pen.soft(CHESTNUT, [r * 0.2, -r * 1.4, r * 1.3, -r * 1.7, r * 1.36, -r, r * 0.7, -r * 0.8]); },
  },
  // Ambulance driver: short jacket, armband, cap, and half a seat belt that she never took off.
  sabina: {
    build: 9.4, belly: 0, tall: 0.95, coat: cloth(FIGURE_HEX.leather), trousers: cloth(FIGURE_HEX.noiseCoatOlive), hands: WARM, skin: WARM, hair: DARK_HAIR, headR: 5.8,
    over: (pen, b) => {
      pen.shape(cloth(mixHex(FIGURE_HEX.leather, FIGURE_HEX.bandage, 0.5)), [-6, -25.6, 6, -25.6, 7.4, -21, 1.2, -18.4, -6.6, -20.6], { round: 1.6 });
      pen.strap(FIGURE_HEX.gunmetal, 3, [-b * 0.8, -22, b * 0.78, -2.4]);
      pen.rivets(FIGURE_HEX.brass, [b * 0.7, -3.4], 1.3);
    },
    top: (pen, r) => {
      pen.oval(DARK_HAIR, -r * 1.12, r * 0.5, r * 0.5, r * 0.62);
      pen.shape(cloth(FIGURE_HEX.noiseCoatOlive), [-r * 1.3, -r * 0.7, -r * 1.2, -r * 1.7, r * 0.3, -r * 1.95, r * 1.24, -r * 1.4, r * 1.2, -r * 0.7], { round: 1.6 });
      pen.line(FIGURE_HEX.bandage, 1.7, [-r * 1.2, -r * 0.92, r * 1.16, -r * 0.92]);
      pen.shape(LEATHER, [r * 0.3, -r * 0.8, r * 1.8, -r * 0.66, r * 1.7, -r * 0.4, r * 0.3, -r * 0.5], { round: 0.8 });
    },
  },
  // Welder: wide, sleeves rolled up, the mask on her forehead.
  adela: {
    build: 11.4, belly: 1, tall: 1, coat: cloth(FIGURE_HEX.noiseCoatBlue), trousers: cloth(FIGURE_HEX.noiseCoat), hands: LEATHER, skin: TAN, hair: ASH, headR: 6.2,
    over: (pen, b) => { apron(pen, cloth(FIGURE_HEX.noiseRust, 0.9), b, 11); pen.line(PROP_HEX.shell, 1.1, [-4, -12, 0, -9, 4, -12.6], 0.7); },
    top: (pen, r) => {
      hair(pen, ASH, r, 0.1);
      pen.shape(STEEL, [-r * 1.16, -r * 1.24, -r * 0.6, -r * 2.24, r * 0.9, -r * 2.2, r * 1.3, -r * 1.1, r * 0.2, -r * 0.94], { round: 1.8 });
      pen.shape(plain(FIGURE_HEX.hollow, 0.4), [-r * 0.3, -r * 1.76, r * 0.8, -r * 1.72, r * 0.92, -r * 1.36, -r * 0.3, -r * 1.36], { round: 0.6 });
    },
  },
  // Foundry man: bald, white beard, the sleeve burnt short and the leg wrapped.
  nicanor: {
    build: 10.8, belly: 2.4, tall: 0.98, coat: cloth(FIGURE_HEX.noiseCoatBrown), trousers: cloth(FIGURE_HEX.noiseCoat), hands: LEATHER, skin: WARM, hair: GREY, headR: 6.4, bandagedLeg: true,
    over: (pen, b) => { apron(pen, cloth(FIGURE_HEX.oddSlagCrust, 0.9), b, 9); for (const [x, y] of [[-3, -8], [2, 1], [4, -13]] as const) pen.dot(FIGURE_HEX.noiseRustDark, x, y, 1.8, 1.2, 0.7); },
    top: (pen, r) => {
      pen.soft(GREY, [-r * 1.16, -r * 0.5, -r * 1.24, r * 0.3, -r * 0.8, r * 0.7, -r * 0.7, -r * 0.4]);
      pen.soft(GREY, [-r * 0.5, r * 0.5, r * 0.4, r * 0.72, r * 1.1, r * 0.44, r * 1.12, r * 1.5, r * 0.3, r * 2.1, -r * 0.7, r * 1.4]);
      pen.line(FIGURE_HEX.leather, 1.6, [-r * 1.1, -r * 1.02, r * 1.1, -r * 1.06], 0.9);
    },
  },
  // Surveyor: long coat, glasses, and the plans on his back.
  efrain: {
    build: 8.4, belly: 0, tall: 1.1, coat: cloth(mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.ilsaShield, 0.3)), trousers: cloth(FIGURE_HEX.ilsaTrousers), hands: PALE, skin: PALE, hair: GREY, headR: 5.8, skirt: true,
    over: (pen, b) => {
      pen.line(FIGURE_HEX.ink, 1, [1.4, -22, 1.8, 10], 0.6);
      pen.strap(FIGURE_HEX.leather, 1.8, [-b * 0.8, -23, b * 0.8, -5]);
      pen.shape(PAPER, [b * 0.4, -8, b * 1.25, -9.4, b * 1.3, -3.6, b * 0.46, -2.4], { round: 0.6 });
      pen.line(FIGURE_HEX.sahriCord, 0.7, [b * 0.56, -6.4, b * 1.1, -7.2], 0.8);
    },
    top: (pen, r) => {
      hair(pen, GREY, r, -0.1);
      for (const x of [0.2, 0.86]) { pen.oval(STEEL, r * x, 0, r * 0.32, r * 0.32, 0.6); pen.dot(FIGURE_HEX.allyRim, r * x, 0, r * 0.2, r * 0.2, 0.6); }
      pen.line(FIGURE_HEX.gunmetal, 0.8, [-r * 0.9, -r * 0.1, -r * 0.1, 0]);
    },
  },
  // Night nurse: white coat, cap with its band, a watch hanging from the pocket.
  rita: {
    build: 9, belly: 0.4, tall: 0.96, coat: cloth(mixHex(FIGURE_HEX.bandage, FIGURE_HEX.allyRim, 0.4), 0.7), trousers: cloth(FIGURE_HEX.ilsaTrousers), hands: PALE, skin: PALE, hair: CHESTNUT, headR: 5.8, skirt: true,
    over: (pen, b) => {
      pen.strap(FIGURE_HEX.ilsaShield, 2.4, [-b * 0.95, -4, b * 0.95, -4]);
      pen.line(FIGURE_HEX.brass, 0.8, [4.6, -17, 4.8, -12]);
      pen.dot(FIGURE_HEX.brass, 4.9, -11, 1.5);
      pen.shape(LINEN, [-b * 1.2, -13, -b * 0.6, -13.6, -b * 0.6, -8.6, -b * 1.2, -8], { round: 1 });
    },
    top: (pen, r) => {
      bun(pen, CHESTNUT, r);
      pen.shape(cloth(FIGURE_HEX.allyRim, 0.6), [-r * 0.9, -r * 1.1, -r * 0.7, -r * 2, r * 0.8, -r * 2.06, r * 1.1, -r * 1.14], { round: 1 });
      pen.line(FIGURE_HEX.ilsaShield, 1.2, [-r * 0.84, -r * 1.36, r * 1, -r * 1.4]);
    },
  },
  // From the Shore: grey skin, short cape, and the blue cord cut at the wrist.
  nahil: {
    build: 8.8, belly: 0, tall: 1.06, coat: cloth(FIGURE_HEX.sahriCloth, 0.82), trousers: cloth(mixHex(FIGURE_HEX.sahriCloth, FIGURE_HEX.ink, 0.25)), hands: SAHRI, skin: SAHRI, hair: DARK_HAIR, headR: 5.4,
    over: (pen, b) => {
      pen.shape(cloth(FIGURE_HEX.sahriCape, 0.8), [-b * 1.16, -20, -b * 0.5, -25.4, b * 0.5, -25.4, b * 1.1, -20, b * 0.7, -10, -b * 0.2, -7, -b * 1.1, -9], { round: 3 });
      pen.line(FIGURE_HEX.sahriCord, 1.7, [-b, -12, -2, -9, b * 0.8, -13]);
      pen.shape(LINEN, [-b * 0.6, -5, b * 0.7, -5.4, b * 0.72, -0.6, -b * 0.6, -0.4], { round: 1 });
      pen.dot(FIGURE_HEX.bloodOld, 2, -3, 2, 1.4, 0.8);
    },
    top: (pen, r) => {
      pen.soft(DARK_HAIR, [-r * 1.2, r * 1.2, -r * 1.34, -r * 1.1, 0, -r * 1.94, r * 1.1, -r * 1.5, r * 1, -r * 0.94, -r * 0.4, -r * 0.8, -r * 0.8, r * 1.1]);
      for (const [x, y] of [[-0.1, 0.5], [0.3, 0.36], [0.7, 0.5]] as const) pen.dot(FIGURE_HEX.sahriFreckle, r * x, r * y, 0.5);
    },
  },
  // From the silos: a headscarf, an apron with grain in the pocket.
  pilar: {
    build: 10.2, belly: 1.6, tall: 0.94, coat: cloth(mixHex(FIGURE_HEX.reyesPencil, FIGURE_HEX.leather, 0.45)), trousers: cloth(FIGURE_HEX.noiseCoatBrown), hands: WARM, skin: WARM, hair: null, headR: 6, skirt: true,
    over: (pen, b) => {
      apron(pen, cloth(FIGURE_HEX.ilsaApron, 0.75), b, 9);
      pen.shape(cloth(FIGURE_HEX.ilsaApron, 0.9), [-4, -3, 5, -3, 4.6, 4.6, -3.6, 4.6], { round: 1 });
      for (const [x, y] of [[-1, -3.6], [1.4, -4], [3.4, -3.4]] as const) pen.dot(FIGURE_HEX.teoJacket, x, y, 1.3, 1.1);
    },
    top: (pen, r) => {
      pen.soft(cloth(FIGURE_HEX.teoJacket, 0.8), [-r * 1.3, r * 0.5, -r * 1.4, -r * 1, -r * 0.1, -r * 1.76, r * 1.14, -r * 1.3, r * 1.1, -r * 0.62, -r * 0.2, -r * 0.7, -r * 0.8, r * 0.8]);
      pen.soft(cloth(FIGURE_HEX.teoJacket, 0.8), [-r * 1.2, r * 0.2, -r * 2, r * 0.9, -r * 1.5, r * 1.3, -r * 0.9, r * 0.7]);
    },
  },
  // Sat down at the table in his good braces: moustache, and the napkin still tucked in.
  anselmo: {
    build: 10.2, belly: 3, tall: 0.98, coat: cloth(mixHex(FIGURE_HEX.bandage, FIGURE_HEX.ilsaApron, 0.5), 0.7), trousers: cloth(FIGURE_HEX.oddFormalWool), hands: WARM, skin: WARM, hair: GREY, headR: 6.3,
    over: (pen, b) => {
      for (const s of [-1, 1]) pen.strap(FIGURE_HEX.leather, 1.9, [s * b * 0.54, -24, s * b * 0.6, -3]);
      pen.soft(cloth(FIGURE_HEX.allyRim, 0.6), [-4, -23.4, 4.6, -23.4, 6, -11, 0.6, -6.6, -5, -11]);
    },
    top: (pen, r) => {
      pen.soft(GREY, [-r * 1.18, r * 0.3, -r * 1.24, -r * 0.8, -r * 0.7, -r * 1.2, -r * 0.6, -r * 0.2]);
      pen.soft(GREY, [-r * 0.5, -r * 1.24, r * 0.3, -r * 1.42, r * 0.9, -r * 1.1, r * 0.2, -r * 1.12]);
      pen.soft(GREY, [r * 0.02, r * 0.4, r * 0.6, r * 0.32, r * 1.2, r * 0.5, r * 0.6, r * 0.78, -r * 0.1, r * 0.72]);
    },
  },
  // Does not speak: a scarf round her throat and the notebook on a string.
  olalla: {
    build: 8, belly: 0, tall: 0.93, coat: cloth(mixHex(FIGURE_HEX.noiseCoatOlive, FIGURE_HEX.reyesCoat, 0.6)), trousers: cloth(FIGURE_HEX.noiseCoatBrown), hands: TAN, skin: TAN, hair: DARK_HAIR, headR: 5.8,
    over: (pen, b) => {
      pen.line(FIGURE_HEX.leather, 0.9, [-4, -22, 1.6, -11, 6, -22], 0.9);
      pen.at(1.8, -11.4, 0.08, () => { pen.shape(PAPER, [-4, 0, 4, 0, 4, 8.4, -4, 8.4], { round: 0.7 }); for (const y of [2.4, 4.4, 6.2]) pen.line(FIGURE_HEX.ink, 0.6, [-2.8, y, 2.4, y], 0.7); });
      pen.soft(cloth(FIGURE_HEX.sahriCord, 0.8), [-b * 0.8, -24, 0, -27.6, b * 0.84, -24.4, b * 0.5, -20, -b * 0.5, -19.6]);
      pen.soft(cloth(FIGURE_HEX.sahriCord, 0.8), [-b * 0.76, -21, -b * 0.3, -20.6, -b * 0.6, -9.6, -b * 1.12, -10]);
    },
    top: (pen, r) => { pen.soft(DARK_HAIR, [-r * 1.24, r * 0.9, -r * 1.36, -r * 0.9, -r * 0.1, -r * 1.76, r * 1.1, -r * 1.4, r * 1.24, -r * 0.5, r * 0.2, -r * 0.84, -r * 0.6, -r * 0.2, -r * 0.62, r * 0.9]); },
  },
};

export interface SurvivorLook {
  readonly id: SurvivorId;
  readonly seated: boolean;
  /** With the headset of the listening table on. */
  readonly phones: boolean;
}

function sittingLegs(pen: Pen, d: Dress): void {
  const far = farSide(d.trousers);
  pen.limb(far, [-1, -7, 9, -11, 16, -2], 7, 5.4);
  boot(pen, farSide(LEATHER), 15, 0.6, 0.9);
  pen.limb(d.trousers, [-3, -5, 9, -4.6, 20, 1.4], 7.8, 6);
  if (d.bandagedLeg) {
    pen.limb(LINEN, [8, -4.6, 16, -0.6], 7.4, 6.8);
    pen.line(FIGURE_HEX.bloodOld, 1.2, [10, -5, 13, -1.6], 0.7);
  }
  boot(pen, LEATHER, 21, 3.4, 0.95);
}

function paintSurvivor(pen: Pen, m: Motion, { id, seated, phones }: SurvivorLook): void {
  const d = DRESS[id];
  const { build: b, skin, tall } = d;
  const hip = seated ? -4 : -22 * tall;
  const down = seated ? 0 : m.crouch - m.bob;
  if (seated) sittingLegs(pen, d);
  else {
    leg(pen, m, 1, d.trousers, LEATHER, { hipX: -2.8, hipY: hip + down, footX: -5, width: 7, reach: 5 });
    leg(pen, m, 0, d.trousers, LEATHER, { hipX: 2.8, hipY: hip + down, footX: 5, width: 7.4, reach: 5 });
    if (d.bandagedLeg) pen.limb(LINEN, [4.4, -13 + down, 4.6, -7], 7.2, 6.8);
  }
  pen.at(0, hip + 2 + down, (seated ? -0.12 : 0) + m.lean * 0.4, () => {
    const chest = 1 + m.breath * 0.026;
    const sway = m.breath * 0.6;
    const low = seated ? 2 : d.skirt ? 13 : 3;
    arm(pen, farSide(d.coat), farSide(d.hands), b * 0.74, -20, seated ? b + 7 : b * 1.3, seated ? -9 : -6 + sway, -1, 6);
    pen.shape(d.coat, [
      -b * chest, -21, -b * 0.5, -25.4, b * 0.56, -25.4, b * chest, -21, b + d.belly, -7, b + d.belly * 0.6 + (d.skirt ? 2 + sway : 0), low, -b - (d.skirt ? 2 - sway : 0), low, -b * 0.96, -7,
    ], { round: 2.4 });
    d.over(pen, b);
    // The hand on the set, or on whatever hurts.
    arm(pen, d.coat, d.hands, -b * 0.76, -20, seated ? b * 0.9 : phones ? 4 : -b * 0.5, seated ? -4 : -9 + sway, 1, 6.4);
    const hx = seated ? 0.4 : 1.4;
    const hy = -33 + m.breath * 0.35;
    pen.limb(skin, [0, -24, hx, hy + d.headR * 0.78], d.headR * 0.88, d.headR * 0.82);
    pen.at(hx, hy, seated ? 0.06 : 0, () => {
      face(pen, 0, 0, d.headR, { skin, line: FIGURE_HEX.personLine, pain: seated ? 0.35 : 0 });
      d.top(pen, d.headR);
      if (phones) {
        const r = d.headR;
        const band: Pts = [-r * 0.9, -r * 0.2, -r * 0.8, -r * 1.7, r * 0.2, -r * 2.1, r * 0.8, -r * 1.5];
        pen.wire(FIGURE_HEX.gunmetal, 1.7, band);
        pen.oval(STEEL, -r * 0.86, r * 0.08, r * 0.46, r * 0.56);
        pen.dot(ACT1_LAMP_AMBER_HEX, -r * 0.86, r * 0.08, r * 0.14, r * 0.14, 0.9);
      }
    });
  });
}

const RADIUS = 14;
const FOOT_Y = 12.6;

const figureOf = (id: SurvivorId): Figure<SurvivorLook> => ({
  id: `survivor_${id}`, kind: 'friendly', height: Math.round(61 * DRESS[id].tall), size: 0.9, radius: RADIUS, pen: LIVING_PEN, glow: [], body: paintSurvivor,
});

export const SURVIVOR_IDS = Object.keys(DRESS) as readonly SurvivorId[];
export const SURVIVOR_FIGURES = Object.fromEntries(SURVIVOR_IDS.map((id) => [id, figureOf(id)])) as Readonly<Record<SurvivorId, Figure<SurvivorLook>>>;
const ACTORS = Object.fromEntries(SURVIVOR_IDS.map((id) => [id, { id }])) as Readonly<Record<SurvivorId, object>>;

export interface SurvivorDraw {
  readonly seated?: boolean;
  readonly phones?: boolean;
  /** Looking left. */
  readonly mirrored?: boolean;
  readonly scale?: number;
}

/** Feet at (x, footY). */
export function drawSurvivor(ctx: CanvasRenderingContext2D, id: SurvivorId, x: number, footY: number, clock: number, o: SurvivorDraw = {}): void {
  const { seated = false, phones = false, scale = 1 } = o;
  const y = footY - FOOT_Y * scale;
  drawAnchoredShadow(ctx, x + (seated ? (o.mirrored ? -7 : 7) : 0), footY, (seated ? 23 : 15) * scale, (seated ? 7 : 5.6) * scale, 0, 0.72);
  ctx.save();
  ctx.translate(x, y);
  drawFigure(ctx, {
    figure: SURVIVOR_FIGURES[id], look: { id, seated, phones }, lookKey: `${seated ? 's' : 'u'}${phones ? 'p' : ''}`, actor: ACTORS[id],
    state: { pose: 'idle', clock }, facing: 0, radius: RADIUS, x, y, scaleX: o.mirrored ? -scale : scale, scaleY: scale, flash: 0,
  });
  ctx.restore();
}
