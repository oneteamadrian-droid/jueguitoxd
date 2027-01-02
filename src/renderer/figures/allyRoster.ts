/** Ilsa and Teo as figures: size, parts and glow. The echoes reuse the living outline with the Name treatment. */
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, ELEMENTAL_LIGHT_HEX, FIGURE_HEX } from '../../data/visualPalette';
import type { SquadAllyId } from '../../data/squadAllies';
import type { Figure } from '../atlas/figureBodies';
import { NADIR_FIGURE, type NadirLook } from './act2CastBodies';
import { ANHEL_FIGURE, type AnhelLook } from './act3CastBodies';
import { LIVING_PEN, markName, NAME_PEN, paintIlsa, paintIlsaShield, paintTeo, type PersonLook } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Material } from './figureKit';
import { orbitOf } from './figureParts';

const NAME_GLOW = [FIGURE_HEX.nameCut];

function ilsaFigure(id: string, radius: number, echo: boolean): Figure<PersonLook> {
  return {
    id,
    kind: echo ? undefined : 'friendly',
    height: 64,
    size: 0.9,
    radius,
    pen: echo ? NAME_PEN : LIVING_PEN,
    glow: echo ? NAME_GLOW : [ELEMENTAL_LIGHT_HEX.frost],
    body(pen, m, look) {
      paintIlsa(pen, m, look);
      if (m.pose === 'fall') pen.at(12 + m.fall * 5, 0, m.fall * 0.34, () => paintIlsaShield(pen, m, look, 0.5));
      if (echo) markName(pen, m, 66, -33, -25, 5);
    },
    parts: [{
      id: 'shield',
      facings: 8,
      at: (m, facing) => {
        const o = orbitOf(facing, 21, 5);
        return [Math.abs(o.x) + m.strike * 4 + m.wind * 2 - m.recoil * 3, o.y - 1 + m.crouch * 0.3];
      },
      behind: (facing) => Math.sin(facing) < -0.3,
      paint: paintIlsaShield,
    }],
  };
}

function teoFigure(id: string, radius: number, echo: boolean): Figure<PersonLook> {
  return {
    id,
    kind: echo ? undefined : 'friendly',
    height: 60,
    size: 0.9,
    radius,
    pen: echo ? NAME_PEN : LIVING_PEN,
    glow: echo ? NAME_GLOW : [],
    body(pen, m, look) {
      paintTeo(pen, m, look);
      if (echo) markName(pen, m, 62, -32, -25, -5);
    },
  };
}

/** Hit radius of both allies in `squadAllySystem.ts`, and of the enemies that carry their echoes. */
const ALLY_RADIUS = 14;
const ECHO_RADIUS = 19;

export const ALLY_FIGURES: Readonly<Record<SquadAllyId, Figure<PersonLook>>> = {
  ilsa: ilsaFigure('ilsa', ALLY_RADIUS, false),
  teo: teoFigure('teo', ALLY_RADIUS, false),
};

export const ECHO_FIGURES: Readonly<Record<SquadAllyId, Figure<PersonLook>>> = {
  ilsa: ilsaFigure('eco_ilsa', ECHO_RADIUS, true),
  teo: teoFigure('eco_teo', ECHO_RADIUS, true),
};

/** Pale like Ilsa and Teo, with a trace of the colour that was theirs. Ink stays ink, and the lantern goes on being a lantern. */
const pale = (hex: string): string => mixHex(hex, FIGURE_HEX.nameCloth, 0.68);
const KEEPS_COLOR: readonly string[] = [ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, FIGURE_HEX.ink, FIGURE_HEX.personLine];
const RECORDED_PEN = {
  ...NAME_PEN,
  recast: {
    material: (m: Material): Material => (KEEPS_COLOR.includes(m.mid) ? m : material(pale(m.mid), 'tape', 0.42, 0.55)),
    color: (hex: string): string => (KEEPS_COLOR.includes(hex) ? hex : pale(hex)),
  },
};

/** The same body, as the Rift recorded it: who has no look of their own as an echo is repainted by the pen. */
function recorded<K>(figure: Figure<K>, radius: number, shift: number): Figure<K> {
  return {
    ...figure,
    id: `eco_${figure.id}`,
    kind: undefined,
    radius,
    pen: RECORDED_PEN,
    glow: NAME_GLOW,
    body(pen, m, look, back) {
      figure.body(pen, m, look, back);
      markName(pen, m, figure.height + 2, -33, -25, shift);
    },
  };
}

export const NADIR_ECHO_FIGURE: Figure<NadirLook> = recorded(NADIR_FIGURE, 17, 5);
export const ANHEL_ECHO_FIGURE: Figure<AnhelLook> = recorded(ANHEL_FIGURE, 20, -5);
