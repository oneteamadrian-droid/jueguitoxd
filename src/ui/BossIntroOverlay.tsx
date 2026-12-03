import React from 'react';
import type { BiomeId, BossHudInfo } from '../core/types';

interface BossIntroOverlayProps {
  boss: BossHudInfo;
  stageNumber: number;
  aestheticLabel: string;
  onSkip: () => void;
}

const BIOME_INTRO_PALETTE: Record<
  BiomeId,
  { primary: string; secondary: string; bgGlow: string }
> = {
  tech: { primary: '#f59e0b', secondary: '#ef4444', bgGlow: 'rgba(245, 158, 11, 0.22)' },
  lava: { primary: '#f97316', secondary: '#dc2626', bgGlow: 'rgba(239, 68, 68, 0.26)' },
  ice: { primary: '#38bdf8', secondary: '#e0f2fe', bgGlow: 'rgba(56, 189, 248, 0.22)' },
  toxic: { primary: '#a3e635', secondary: '#22d3ee', bgGlow: 'rgba(163, 230, 53, 0.2)' },
  void: { primary: '#f43f5e', secondary: '#a855f7', bgGlow: 'rgba(244, 63, 94, 0.26)' },
};

const BossPortraitSvg: React.FC<{ biomeId: BiomeId; primary: string; secondary: string }> = ({
  biomeId,
  primary,
  secondary,
}) => {
  return (
    <svg
      viewBox="0 0 180 180"
      className="w-28 h-28 sm:w-36 sm:h-36 shrink-0"
      aria-hidden="true"
    >
      {/* Marco geométrico angular */}
      <polygon
        points="16,6 164,6 174,16 174,164 164,174 16,174 6,164 6,16"
        fill="#0d0a12"
        stroke={primary}
        strokeWidth="3"
      />
      <polygon
        points="24,14 156,14 166,24 166,156 156,166 24,166 14,156 14,24"
        fill="none"
        stroke={secondary}
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />

      {biomeId === 'tech' && (
        <g transform="translate(90,90)">
          {/* Corona brutalista de acero */}
          <polygon points="-50,-28 -36,-54 -14,-34 0,-60 14,-34 36,-54 50,-28" fill="#1e293b" stroke={primary} strokeWidth="3" />
          <polygon points="-46,-26 46,-26 54,18 30,52 -30,52 -54,18" fill="#18181b" stroke="#e2e8f0" strokeWidth="2.5" />
          <polygon points="-32,-6 -8,-12 -12,8 -30,6" fill={secondary} />
          <polygon points="32,-6 8,-12 12,8 30,6" fill={secondary} />
          <path d="M-24,28 L24,28 M-16,28 L-16,42 M0,28 L0,44 M16,28 L16,42" stroke={primary} strokeWidth="3" />
        </g>
      )}

      {biomeId === 'lava' && (
        <g transform="translate(90,90)">
          {/* Cuernos de caldera steampunk volcánica */}
          <path d="M-54,-12 L-64,-52 L-28,-32 Z" fill={secondary} stroke="#140c0a" strokeWidth="2.5" />
          <path d="M54,-12 L64,-52 L28,-32 Z" fill={secondary} stroke="#140c0a" strokeWidth="2.5" />
          <polygon points="-48,-24 48,-24 52,22 24,54 -24,54 -52,22" fill="#291512" stroke={primary} strokeWidth="3" />
          <rect x="-32" y="-6" width="64" height="14" fill="#120908" stroke={primary} strokeWidth="2" />
          <rect x="-24" y="-2" width="18" height="6" fill="#fef08a" />
          <rect x="6" y="-2" width="18" height="6" fill="#fef08a" />
          <polygon points="-18,22 18,22 10,44 -10,44" fill={primary} />
        </g>
      )}

      {biomeId === 'ice' && (
        <g transform="translate(90,90)">
          {/* Espiras cristalinas Y2K */}
          <polygon points="0,-64 16,-24 58,-34 32,4 54,40 0,58 -54,40 -32,4 -58,-34 -16,-24" fill="#0f172a" stroke={primary} strokeWidth="2.8" />
          <polygon points="0,-38 26,0 0,38 -26,0" fill="#1e293b" stroke={secondary} strokeWidth="2" />
          <polygon points="-24,-4 -6,-10 -6,6 -22,6" fill="#38bdf8" />
          <polygon points="24,-4 6,-10 6,6 22,6" fill="#38bdf8" />
          <circle cx="0" cy="-2" r="5" fill="#ffffff" />
        </g>
      )}

      {biomeId === 'toxic' && (
        <g transform="translate(90,90)">
          {/* Núcleo Nanopunk corrosivo */}
          <polygon points="0,-58 50,-28 50,28 0,58 -50,28 -50,-28" fill="#131c12" stroke={primary} strokeWidth="3" />
          <polygon points="-34,-12 34,-12 24,14 -24,14" fill="#090d09" stroke={secondary} strokeWidth="2" />
          <circle cx="-14" cy="0" r="6" fill={primary} />
          <circle cx="14" cy="0" r="6" fill={primary} />
          <circle cx="0" cy="-28" r="5" fill={secondary} />
          <path d="M-24,30 L-10,22 L0,34 L10,22 L24,30" fill="none" stroke={primary} strokeWidth="3" />
        </g>
      )}

      {biomeId === 'void' && (
        <g transform="translate(90,90)">
          {/* Eclipse Gótico Cyberpunk */}
          <polygon points="0,-62 20,-22 62,0 20,22 0,62 -20,22 -62,0 -20,-22" fill="#190a1b" stroke={primary} strokeWidth="2.8" />
          <circle cx="0" cy="0" r="28" fill="#09040b" stroke={secondary} strokeWidth="2.5" />
          <polygon points="0,-20 9,0 0,20 -9,0" fill={primary} />
          <circle cx="0" cy="0" r="4" fill="#ffffff" />
        </g>
      )}
    </svg>
  );
};

/**
 * Pantalla dramática de presentación de Jefe (1.5-2s, estilo The Binding of Isaac)
 * con pausa táctica, retrato angular del jefe, nombre, subtítulo y transición directa al combate.
 */
export const BossIntroOverlay: React.FC<BossIntroOverlayProps> = ({
  boss,
  stageNumber,
  aestheticLabel,
  onSkip,
}) => {
  const palette = BIOME_INTRO_PALETTE[boss.biomeId];

  return (
    <div
      data-testid="boss-intro-overlay"
      role="button"
      tabIndex={0}
      onClick={onSkip}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          onSkip();
        }
      }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer"
      style={{
        background: `radial-gradient(circle at 50% 50%, ${palette.bgGlow} 0%, rgba(8, 6, 12, 0.94) 70%)`,
      }}
    >
      {/* Barras cinematográficas superior e inferior */}
      <div className="fixed inset-x-0 top-0 h-10 sm:h-14 bg-[#070a12] border-b border-slate-700 flex items-center justify-between px-5 text-[10px] sm:text-xs font-mono uppercase tracking-[0.26em] text-slate-400">
        <span>Etapa {stageNumber} · Encuentro de Jefe</span>
        <span className="text-sky-300">{aestheticLabel}</span>
      </div>

      {/* Banda diagonal central estilo presentación de jefe */}
      <div
        className="w-full py-7 sm:py-9 px-5 sm:px-10 border-y-2 flex items-center justify-center"
        style={{
          backgroundColor: 'rgba(11, 15, 26, 0.96)',
          borderColor: '#8b5cf6',
          boxShadow: '0 0 60px rgba(79, 142, 247, 0.28)',
        }}
      >
        <div className="w-full max-w-3xl flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-8 text-center sm:text-left">
          <BossPortraitSvg
            biomeId={boss.biomeId}
            primary={boss.accentColor}
            secondary={boss.sigilColor}
          />

          <div className="flex flex-col items-center sm:items-start">
            <div
              className="text-xs font-mono font-bold uppercase tracking-[0.3em] mb-1.5"
              style={{ color: boss.sigilColor }}
            >
              Amenaza de Clase Omega
            </div>

            <h1 className="font-display font-bold text-3xl sm:text-5xl uppercase tracking-tight text-slate-100 leading-none mb-2">
              {boss.name}
            </h1>

            <div
              className="h-[2px] w-28 mb-2.5"
              style={{ background: `linear-gradient(90deg, ${boss.accentColor}, ${boss.sigilColor})` }}
            />

            <p className="font-mono text-xs sm:text-sm uppercase tracking-[0.18em] text-slate-300">
              {boss.subtitle}
            </p>

            {boss.taunt && (
              <p className="mt-1.5 font-mono text-xs italic text-slate-400">
                “{boss.taunt}”
              </p>
            )}

            <div className="mt-3 flex items-center gap-4 text-[11px] font-mono text-slate-400 tabular-nums">
              <span>HP {boss.maxHp}</span>
              {boss.maxShield > 0 && (
                <>
                  <span>·</span>
                  <span className="text-sky-300">ESCUDO {boss.maxShield}</span>
                </>
              )}
              <span>·</span>
              <span style={{ color: boss.sigilColor }}>3 FASES · 66% / 33%</span>
            </div>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 h-10 sm:h-14 bg-[#070a12] border-t border-slate-700 flex items-center justify-center px-5">
        <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-400">
          Clic o Espacio para entrar al combate
        </span>
      </div>
    </div>
  );
};
