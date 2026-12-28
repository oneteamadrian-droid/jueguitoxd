import React from 'react';
import { TITLE_TABLE_HEX as C, type TitleActView, type TitleWeather } from '../../data/titleTable';

export interface TableTraces {
  /** Plates by the notebook: people whose name the player has brought back. */
  plates: number;
  /** Red marks in the notebook: one for each Act that was finished. */
  corrections: number;
  /** An expedition is waiting, so the coffee is still hot. */
  hotCoffee: boolean;
}

const PARTICLES = Array.from({ length: 26 }, (_, i) => ({
  x: 694 + ((i * 71) % 222),
  y: 118 + ((i * 113) % 262),
  delay: -((i * 0.37) % 4),
}));

const PARTICLE_SHAPE: Readonly<Record<TitleWeather, { dx: number; dy: number; width: number; opacity: number } | null>> = {
  rain: { dx: -4, dy: 20, width: 1.3, opacity: 0.55 },
  embers: { dx: 1, dy: 2, width: 2.6, opacity: 0.8 },
  ash: { dx: 2, dy: 1, width: 2.4, opacity: 0.5 },
  mist: null,
  still: null,
};

const LIT_WINDOWS = [[742, 332], [812, 290], [888, 322]] as const;
const CORRECTIONS = [
  'M936 757 q26 12 50 -2', 'M834 781 l40 -6', 'M1034 772 l12 10 l22 -26', 'M960 798 q22 10 38 -4', 'M842 813 l52 -9',
] as const;
const PLATES = [[1122, 700, 14], [1112, 724, -8], [1150, 742, 6]] as const;

const WindowView: React.FC<{ view: TitleActView; moving: boolean }> = ({ view, moving }) => {
  const shape = PARTICLE_SHAPE[view.weather];
  return (
    <g>
      <rect x="676" y="106" width="258" height="288" fill={C.frame} />
      <g clipPath="url(#mara-window)">
        <rect x="690" y="120" width="230" height="260" fill="url(#mara-sky)" />
        <path d="M690 326 L728 306 L758 318 L800 274 L800 380 L690 380 Z M800 272 h28 v34 l40 -12 l52 22 v64 h-120 Z" fill={C.skyline} />
        {LIT_WINDOWS.slice(0, view.litWindows).map(([x, y]) => <rect key={x} x={x} y={y} width="6" height="8" fill={C.litWindow} />)}
        {shape && (
          <g className={moving ? `title-weather title-weather-${view.weather}` : undefined} stroke={view.particle} strokeWidth={shape.width} strokeLinecap="round" opacity={shape.opacity}>
            {/* Drawn twice, one pane above the other, so the loop has no seam */}
            {[0, -262].map((offset) => PARTICLES.map((p) => (
              <line key={`${offset}-${p.x}-${p.y}`} x1={p.x} y1={p.y + offset} x2={p.x + shape.dx} y2={p.y + offset + shape.dy} />
            )))}
          </g>
        )}
        {view.weather === 'mist' && <rect x="640" y="250" width="330" height="130" fill="url(#mara-mist)" className={moving ? 'title-mist' : undefined} />}
      </g>
      <path d="M799 120 h12 v260 h-12 Z M690 244 h230 v11 h-230 Z" fill={C.frame} />
    </g>
  );
};

/** The room is empty and the lamp is on. Nothing here is a button: the scene only says who was sitting at the table. */
export const MaraTableScene: React.FC<{ view: TitleActView; traces: TableTraces; moving: boolean }> = ({ view, traces, moving }) => (
  <svg viewBox="0 0 1600 900" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 w-full h-full" aria-hidden="true">
    <defs>
      <clipPath id="mara-window"><rect x="690" y="120" width="230" height="260" /></clipPath>
      <linearGradient id="mara-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={view.skyTop} /><stop offset="1" stopColor={view.skyBottom} /></linearGradient>
      <linearGradient id="mara-mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={view.particle} stopOpacity="0" /><stop offset="1" stopColor={view.particle} stopOpacity="0.55" /></linearGradient>
      <linearGradient id="mara-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.lamp} stopOpacity="0.5" /><stop offset="1" stopColor={C.lamp} stopOpacity="0.05" /></linearGradient>
      <linearGradient id="mara-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.tableFar} /><stop offset="1" stopColor={C.tableNear} /></linearGradient>
      <radialGradient id="mara-glow"><stop offset="0" stopColor={C.lamp} stopOpacity="0.6" /><stop offset="1" stopColor={C.lamp} stopOpacity="0" /></radialGradient>
      <radialGradient id="mara-led"><stop offset="0" stopColor={C.radioLed} stopOpacity="0.7" /><stop offset="1" stopColor={C.radioLed} stopOpacity="0" /></radialGradient>
    </defs>

    <rect width="1600" height="900" fill={C.wall} />
    <path d="M0 180 H1600 M0 400 H1600 M620 0 V600 M1000 0 V600 M1400 0 V600" stroke={C.wallSeam} strokeWidth="3" />
    <WindowView view={view} moving={moving} />

    {/* Empty chair, with the jacket still on it */}
    <g stroke={C.chair} strokeWidth="3" fill="none">
      <path d="M1018 600 V430 M1178 600 V430 M1033 600 V500 H1163 V600 M1033 520 H1163" />
      <path d="M1040 380 H1158 Q1188 382 1194 402 L1202 458 Q1190 470 1178 466 L1174 442 V492 Q1098 512 1022 492 V442 L1014 466 Q1002 470 992 458 L1002 402 Q1010 382 1040 380 Z" fill={C.jacket} />
      <path d="M1060 382 L1098 416 L1136 382 M1098 416 V498" />
    </g>

    {/* Hanging lamp and its light */}
    <g className={moving ? 'title-lamp' : undefined}>
      <ellipse cx="1070" cy="215" rx="150" ry="80" fill="url(#mara-glow)" />
      <path d="M1012 212 H1128 L1400 600 H730 Z" fill="url(#mara-cone)" />
    </g>
    <path d="M1070 0 V148" stroke={C.wallSeam} strokeWidth="4" />
    <path d="M1054 148 H1086 L1130 210 H1010 Z" fill={C.frame} stroke={C.lampLine} strokeWidth="2" />
    <ellipse cx="1070" cy="211" rx="58" ry="9" fill={C.lamp} />

    {/* The table */}
    <path d="M560 600 H1530 L1760 900 H430 Z" fill="url(#mara-wood)" />
    <path d="M560 600 H1530" stroke={C.tableEdge} strokeWidth="3" />
    <ellipse cx="1070" cy="715" rx="370" ry="125" fill="url(#mara-glow)" />

    {/* Mug */}
    <ellipse cx="712" cy="744" rx="54" ry="9" fill={C.wallSeam} />
    <path d="M680 692 Q654 688 656 708 Q658 726 684 722" fill="none" stroke={C.mug} strokeWidth="9" />
    <path d="M676 672 L683 740 Q711 752 739 740 L746 672 Z" fill={C.mug} stroke={C.mugRim} strokeWidth="1.6" />
    <ellipse cx="711" cy="672" rx="35" ry="9" fill={C.coffee} stroke={C.mugRim} strokeWidth="2" />
    {traces.hotCoffee && (
      <path d="M704 658 Q690 630 708 610 Q724 590 708 566" fill="none" stroke={C.plate} strokeWidth="7" strokeLinecap="round" opacity="0.3" className={moving ? 'title-steam' : undefined} />
    )}

    {/* Notebook, corrected in red */}
    <path d="M790 748 L915 730 L960 834 L822 856 Z" fill={C.paperShade} />
    <path d="M915 730 L1046 726 L1106 818 L960 834 Z" fill={C.paper} />
    <path d="M812 758 l88 -13 M820 772 l92 -14 M828 786 l70 -11 M836 800 l92 -15 M842 815 l84 -14 M850 830 l60 -10 M936 746 l98 -4 M944 760 l82 -4 M950 774 l104 -6 M956 788 l70 -5 M964 803 l108 -8" stroke={C.ink} strokeWidth="1.8" fill="none" />
    <path d={CORRECTIONS.slice(0, traces.corrections).join(' ')} stroke={C.redPencil} strokeWidth="2.6" fill="none" />
    <path d="M1000 846 L1112 794" stroke={C.redPencil} strokeWidth="8" strokeLinecap="round" />
    <path d="M1112 794 L1124 788" stroke={C.paper} strokeWidth="6" />

    {/* Name plates */}
    {traces.plates > 0 && <path d="M1006 705 Q1040 720 1064 698 Q1092 680 1124 702" fill="none" stroke={C.plate} strokeWidth="2.4" strokeDasharray="1 5" strokeLinecap="round" />}
    {PLATES.slice(0, traces.plates).map(([x, y, turn], i) => (
      <g key={y} transform={`translate(${x} ${y}) rotate(${turn})`}>
        <rect width="50" height="24" rx="10" fill={i % 2 === 0 ? C.plate : C.plateShade} />
        <path d="M14 9 h26 M14 15 h18" stroke={C.ink} strokeWidth="1.6" />
      </g>
    ))}

    {/* The radio, on */}
    <ellipse cx="1342" cy="752" rx="160" ry="16" fill={C.wallSeam} />
    <path d="M1392 552 L1470 330" stroke={C.antenna} strokeWidth="4" />
    <circle cx="1470" cy="330" r="5" fill={C.antenna} />
    <rect x="1212" y="556" width="258" height="192" rx="8" fill={C.radio} stroke={C.radioDark} strokeWidth="4" />
    <rect x="1232" y="580" width="122" height="112" rx="4" fill={C.radioDark} />
    <path d="M1242 594 h102 M1242 609 h102 M1242 624 h102 M1242 639 h102 M1242 654 h102 M1242 669 h102" stroke={C.radioGrille} strokeWidth="4" />
    <rect x="1370" y="580" width="84" height="42" rx="3" fill={C.radioDial} />
    <path d="M1378 610 h68 M1388 610 v-7 M1400 610 v-12 M1412 610 v-7 M1424 610 v-12 M1436 610 v-7" stroke={C.radioDark} strokeWidth="2" />
    <path d="M1418 584 V618" stroke={C.redPencil} strokeWidth="2.5" className={moving ? 'title-needle' : undefined} />
    <g fill={C.radioDark} stroke={C.antenna} strokeWidth="2">
      <circle cx="1390" cy="662" r="17" /><circle cx="1434" cy="662" r="17" />
      <path d="M1390 662 l8 -12 M1434 662 l-12 -6" />
    </g>
    <circle cx="1244" cy="716" r="20" fill="url(#mara-led)" />
    <circle cx="1244" cy="716" r="5" fill={C.radioLed} />
  </svg>
);
