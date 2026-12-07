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
      {/* Marco octogonal brutalista con tinta negra */}
      <polygon
        points="16,6 164,6 174,16 174,164 164,174 16,174 6,164 6,16"
        fill="#08090c"
        stroke={primary}
        strokeWidth="3"
      />
      <polygon
        points="24,14 156,14 166,24 166,156 156,166 24,166 14,156 14,24"
        fill="none"
        stroke={secondary}
        strokeOpacity="0.55"
        strokeWidth="1.2"
      />
      {/* Subtle cross-hair registration lines */}
      <line x1="90" y1="14" x2="90" y2="166" stroke="#e5dfd2" strokeOpacity="0.1" strokeWidth="1" />
      <line x1="14" y1="90" x2="166" y2="90" stroke="#e5dfd2" strokeOpacity="0.1" strokeWidth="1" />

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
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer bg-[#060609]/95 y2k-scanlines"
    >
      {/* Barras cinematográficas brutalistas */}
      <div className="fixed inset-x-0 top-0 h-9 sm:h-14 bg-[#060609] border-b border-[#4a4e59] flex items-center justify-between px-5 text-[10px] sm:text-xs font-mono uppercase tracking-[0.26em] text-[#9b968a]" style={{ paddingTop: 'var(--safe-top)' }}>
        <span>SEC E{stageNumber} // ENCUENTRO DE JEFE</span>
        <span style={{ color: boss.accentColor }}>{aestheticLabel}</span>
      </div>

      {/* Placa central de dossier táctico */}
      <div
        className="w-full py-4 sm:py-9 px-4 sm:px-10 border-y-2 bg-[#0e1015] flex items-center justify-center relative"
        style={{
          borderColor: boss.accentColor,
          boxShadow: '0 12px 0 #060609',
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
              AMENAZA CLASE OMEGA //
            </div>

            <h1 className="font-display font-bold text-3xl sm:text-5xl uppercase tracking-[0.04em] text-[#e5dfd2] leading-none mb-2.5">
              {boss.name}
            </h1>

            <div
              className="h-[3px] w-32 mb-2.5"
              style={{ backgroundColor: boss.accentColor }}
            />

            <p className="font-mono text-xs sm:text-sm uppercase tracking-[0.18em] text-[#dad5c7]">
              {boss.subtitle}
            </p>

            {boss.taunt && (
              <p className="mt-2 font-mono text-xs italic text-[#9b968a] border-l-2 pl-2.5" style={{ borderColor: boss.sigilColor }}>
                “{boss.taunt}”
              </p>
            )}

            <div className="mt-3.5 flex items-center gap-3 text-[11px] font-mono-tabular uppercase tracking-wider text-[#9b968a]">
              <span className="text-[#e5dfd2]">HP {boss.maxHp}</span>
              {boss.maxShield > 0 && (
                <>
                  <span>//</span>
                  <span className="text-[#dad5c7]">ESC {boss.maxShield}</span>
                </>
              )}
              <span>//</span>
              <span style={{ color: boss.sigilColor }}>3 FASES · 66% / 33%</span>
            </div>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 h-10 sm:h-14 bg-[#060609] border-t border-[#4a4e59] flex items-center justify-center px-5">
        <span className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#9b968a]">
          CLIC O [ESPACIO] PARA ENTRAR AL COMBATE
        </span>
      </div>
    </div>
  );
};
