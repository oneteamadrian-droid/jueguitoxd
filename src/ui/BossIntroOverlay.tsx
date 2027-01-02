import React from 'react';
import type { BiomeId, BossHudInfo } from '../core/types';

interface BossIntroOverlayProps {
  boss: BossHudInfo;
  stageNumber: number;
  aestheticLabel: string;
  onSkip: () => void;
}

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
      {/* Outer ink frame */}
      <polygon
        points="16,6 164,6 174,16 174,164 164,174 16,174 6,164 6,16"
        fill="#0e0f11"
        stroke={primary}
        strokeWidth="3"
      />

      {biomeId === 'tech' && (
        <g transform="translate(90,90)">
          <polygon points="-50,-28 -36,-54 -14,-34 0,-60 14,-34 36,-54 50,-28" fill="#1d2027" stroke={primary} strokeWidth="3" />
          <polygon points="-46,-26 46,-26 54,18 30,52 -30,52 -54,18" fill="#14161b" stroke="#e5dfd2" strokeWidth="2.6" />
          <polygon points="-32,-6 -8,-12 -12,8 -30,6" fill={secondary} />
          <polygon points="32,-6 8,-12 12,8 30,6" fill={secondary} />
          <path d="M-24,28 L24,28 M-16,28 L-16,42 M0,28 L0,44 M16,28 L16,42" stroke={primary} strokeWidth="3" />
        </g>
      )}

      {biomeId === 'lava' && (
        <g transform="translate(90,90)">
          <path d="M-54,-12 L-64,-52 L-28,-32 Z" fill={secondary} stroke="#060609" strokeWidth="2.8" />
          <path d="M54,-12 L64,-52 L28,-32 Z" fill={secondary} stroke="#060609" strokeWidth="2.8" />
          <polygon points="-48,-24 48,-24 52,22 24,54 -24,54 -52,22" fill="#231615" stroke={primary} strokeWidth="3" />
          <rect x="-32" y="-6" width="64" height="14" fill="#060609" stroke={primary} strokeWidth="2" />
          <rect x="-24" y="-2" width="18" height="6" fill="#e5dfd2" />
          <rect x="6" y="-2" width="18" height="6" fill="#e5dfd2" />
          <polygon points="-18,22 18,22 10,44 -10,44" fill={primary} />
        </g>
      )}

      {biomeId === 'ice' && (
        <g transform="translate(90,90)">
          <polygon points="0,-64 16,-24 58,-34 32,4 54,40 0,58 -54,40 -32,4 -58,-34 -16,-24" fill="#11181f" stroke={primary} strokeWidth="2.8" />
          <polygon points="0,-38 26,0 0,38 -26,0" fill="#1d2730" stroke={secondary} strokeWidth="2" />
          <polygon points="-24,-4 -6,-10 -6,6 -22,6" fill={primary} />
          <polygon points="24,-4 6,-10 6,6 22,6" fill={primary} />
          <circle cx="0" cy="-2" r="5" fill="#e5dfd2" />
        </g>
      )}

      {biomeId === 'toxic' && (
        <g transform="translate(90,90)">
          <polygon points="0,-58 50,-28 50,28 0,58 -50,28 -50,-28" fill="#151912" stroke={primary} strokeWidth="3" />
          <polygon points="-34,-12 34,-12 24,14 -24,14" fill="#060609" stroke={secondary} strokeWidth="2" />
          <circle cx="-14" cy="0" r="6" fill={primary} />
          <circle cx="14" cy="0" r="6" fill={primary} />
          <circle cx="0" cy="-28" r="5" fill={secondary} />
          <path d="M-24,30 L-10,22 L0,34 L10,22 L24,30" fill="none" stroke={primary} strokeWidth="3" />
        </g>
      )}

      {biomeId === 'void' && (
        <g transform="translate(90,90)">
          <polygon points="0,-62 20,-22 62,0 20,22 0,62 -20,22 -62,0 -20,-22" fill="#160f1a" stroke={primary} strokeWidth="2.8" />
          <circle cx="0" cy="0" r="28" fill="#060609" stroke={secondary} strokeWidth="2.5" />
          <polygon points="0,-20 9,0 0,20 -9,0" fill={primary} />
          <circle cx="0" cy="0" r="4" fill="#e5dfd2" />
        </g>
      )}
    </svg>
  );
};

/**
 * Pantalla brutalista de presentación de Jefe (tarot / dossier táctico Y2K-Oculto).
 */
export const BossIntroOverlay: React.FC<BossIntroOverlayProps> = ({
  boss,
  stageNumber,
  aestheticLabel,
  onSkip,
}) => {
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
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer bg-[#060609]/95"
    >
      {/* Top and bottom letterbox bars */}
      <div className="fixed inset-x-0 top-0 min-h-[40px] sm:min-h-[52px] bg-[#0e0f11] border-b border-[#2f2d29] flex flex-wrap items-center justify-between gap-2 px-5 py-2 text-[13px] sm:text-sm text-[#a39e93]" style={{ paddingTop: 'max(8px, var(--safe-top))' }}>
        <span>Etapa {stageNumber} · Jefe</span>
        <span style={{ color: boss.accentColor }}>{aestheticLabel}</span>
      </div>

      {/* Central boss plate */}
      <div
        className="w-full py-5 sm:py-9 px-4 sm:px-10 border-y bg-[#0e0f11] flex items-center justify-center relative"
        style={{
          borderColor: boss.accentColor,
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
              className="text-[13px] font-semibold mb-1.5"
              style={{ color: boss.sigilColor }}
            >
              Jefe de etapa
            </div>

            <h1 className="font-display font-semibold text-3xl sm:text-5xl text-[#ece3cf] leading-tight mb-2">
              {boss.name}
            </h1>

            <p className="text-sm text-[#c7bfae] m-0">
              {boss.subtitle}
            </p>

            {boss.taunt && (
              <p className="mt-2.5 text-[13px] italic text-[#a39e93] border-l-2 pl-2.5 m-0" style={{ borderColor: boss.sigilColor }}>
                “{boss.taunt}”
              </p>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-center sm:justify-start gap-2.5 text-[13px] tabular-nums text-[#a39e93]">
              <span className="text-[#ece3cf]">Vida {boss.maxHp}</span>
              {boss.maxShield > 0 && (
                <>
                  <span>·</span>
                  <span className="text-[#c7bfae]">Escudo {boss.maxShield}</span>
                </>
              )}
              <span>·</span>
              <span style={{ color: boss.sigilColor }}>3 fases</span>
            </div>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 min-h-[44px] sm:min-h-[52px] bg-[#0e0f11] border-t border-[#2f2d29] flex items-center justify-center px-5 py-2">
        <span className="text-[13px] text-[#a39e93]">
          Clic o [Espacio] para entrar al combate
        </span>
      </div>
    </div>
  );
};
