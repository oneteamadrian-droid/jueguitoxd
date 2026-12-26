/** Ilsa and Teo as figures: size, parts and glow. The echoes reuse the living outline with the Name treatment. */
import { ELEMENTAL_LIGHT_HEX, FIGURE_HEX } from '../../data/visualPalette';
import type { SquadAllyId } from '../../data/squadAllies';
import type { Figure } from '../atlas/figureBodies';
import { LIVING_PEN, markName, NAME_PEN, paintIlsa, paintIlsaShield, paintTeo, type PersonLook } from './allyFigures';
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
