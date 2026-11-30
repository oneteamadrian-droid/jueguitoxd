import React, { useState } from 'react';
import type { FriendChallenge } from '../core/challenge';
import { PWAInstallButton } from './PWAInstallButton';
import { ShareSeedButton } from './ShareSeedButton';

interface TitleOverlayProps {
  seed: string;
  bestScore: number;
  challenge: FriendChallenge | null;
  isTouchDevice: boolean;
  onStart: (seed: string) => void;
  onRerollSeed: () => string;
  onSeedChange: (seed: string) => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  seed,
  bestScore,
  challenge,
  isTouchDevice,
  onStart,
  onRerollSeed,
  onSeedChange,
}) => {
  const [seedInput, setSeedInput] = useState(seed);

  const handleReroll = () => {
    const next = onRerollSeed();
    setSeedInput(next);
  };

  const handleSeedEdit = (val: string) => {
    const cleaned = val.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
    setSeedInput(cleaned);
    if (cleaned.length >= 2) {
      onSeedChange(cleaned);
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Left directional scrim creating 35-40% calm negative space over live arena */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(7, 11, 19, 0.94) 0%, rgba(7, 11, 19, 0.8) 46%, rgba(7, 11, 19, 0.2) 78%, rgba(7, 11, 19, 0.08) 100%)',
        }}
      />

      {/* Top safe spacer */}
      <div className="relative z-10 h-6 md:h-10" />

      {/* Left-third Title Emblem & Primary Start CTA */}
      <div className="relative z-10 px-6 sm:px-10 md:px-16 max-w-xl pointer-events-auto">
        <div className="mb-5 md:mb-7">
          {/* Bespoke inline SVG reticle crest + geometric title lockup */}
          <svg
            viewBox="0 0 460 118"
            className="w-full max-w-[360px] sm:max-w-[440px] h-auto"
            role="img"
            aria-label="NEURO-DRIFT"
          >
            {/* Geometric reticle emblem */}
            <g transform="translate(46, 56)">
              <circle cx="0" cy="0" r="34" fill="none" stroke="#1e293b" strokeWidth="3" />
              <circle
                cx="0"
                cy="0"
                r="26"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="2.5"
                strokeDasharray="24 10"
              />
              <polygon points="0,-16 14,10 0,4 -14,10" fill="#f8fafc" stroke="#070b13" strokeWidth="2" />
              <circle cx="0" cy="-1" r="3.5" fill="#f43f5e" />
              <line x1="-42" y1="0" x2="-22" y2="0" stroke="#22d3ee" strokeWidth="2.5" />
              <line x1="22" y1="0" x2="42" y2="0" stroke="#22d3ee" strokeWidth="2.5" />
              <line x1="0" y1="-42" x2="0" y2="-22" stroke="#22d3ee" strokeWidth="2.5" />
              <line x1="0" y1="22" x2="0" y2="42" stroke="#22d3ee" strokeWidth="2.5" />
            </g>

            {/* Primary Wordmark */}
            <text
              x="104"
              y="62"
              fill="#f8fafc"
              fontFamily="'Outfit', system-ui, sans-serif"
              fontWeight="800"
              fontSize="46"
              letterSpacing="2"
            >
              NEURO
            </text>
            <rect x="275" y="45" width="14" height="4.5" rx="1" fill="#f43f5e" />
            <text
              x="298"
              y="62"
              fill="#22d3ee"
              fontFamily="'Outfit', system-ui, sans-serif"
              fontWeight="800"
              fontSize="46"
              letterSpacing="2"
            >
              DRIFT
            </text>
            <line x1="106" y1="74" x2="444" y2="74" stroke="#334155" strokeWidth="1.5" />
            <text
              x="106"
              y="96"
              fill="#94a3b8"
              fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
              fontWeight="600"
              fontSize="14"
              letterSpacing="1.4"
            >
              PRECISION ARENA ROGUELIKE
            </text>
          </svg>
        </div>

        {challenge && challenge.targetScore !== null && (
          <div
            data-testid="friend-challenge-banner"
            className="mb-5 text-sm text-amber-300 font-medium"
          >
            Friend Challenge · Beat{' '}
            <span className="font-mono-tabular font-bold text-amber-200">
              {challenge.targetScore.toLocaleString()} pts
            </span>
            {challenge.targetRoom ? ` (Room ${challenge.targetRoom})` : ''} on Seed{' '}
            <span className="font-mono-tabular font-bold text-slate-100">{challenge.seed}</span>
          </div>
        )}

        <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-md mb-6 md:mb-8">
          Conquer infinite 5-room biome stages against shielded elites, elemental hazards, and stage
          bosses. Switch between Flick Pulse, hitscan Rail Sniper, and Blast Rockets on the fly.
        </p>

        {/* Primary CTA + World Seed Control */}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <button
            type="button"
            data-start="true"
            onClick={() => onStart(seedInput || seed)}
            className="min-h-[48px] px-8 py-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 active:translate-y-px text-[#070b13] font-display font-bold text-lg tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            Play
          </button>

          <div className="flex items-center min-h-[48px] rounded-lg bg-[#101827] border border-slate-700/90 px-3 py-1.5 gap-2">
            <label htmlFor="run-seed-input" className="text-xs font-medium text-slate-400 whitespace-nowrap">
              Seed
            </label>
            <input
              id="run-seed-input"
              type="text"
              value={seedInput}
              onChange={(e) => handleSeedEdit(e.target.value)}
              aria-label="World generation seed"
              className="w-24 bg-transparent text-slate-100 font-mono-tabular text-sm font-bold tracking-wider focus:outline-none"
            />
            <button
              type="button"
              onClick={handleReroll}
              className="min-h-[34px] px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Reroll
            </button>
          </div>
        </div>

        {/* Share with Friends & Install App Actions */}
        <div className="flex flex-wrap items-center gap-3 mb-5">
          <ShareSeedButton seed={seedInput || seed} label="Share Seed with Friends" />
          <PWAInstallButton />
        </div>

        {bestScore > 0 && (
          <div className="text-sm text-slate-400 font-mono-tabular">
            Best Score · <span className="text-slate-100 font-bold">{bestScore.toLocaleString()}</span>
          </div>
        )}
      </div>

      {/* Single flat, borderless control-hint line in bottom safe margin */}
      <div className="relative z-10 px-6 sm:px-10 md:px-16 pb-6 md:pb-7 text-xs md:text-sm text-slate-400 tracking-wide">
        {isTouchDevice
          ? 'Left Stick Move · Right Stick Aim & Fire · Switch Weapon · Dash · Track'
          : 'WASD Move · Mouse Aim & Fire · 1-3 / Q Weapons · RMB Track · Space Dash · Esc Pause'}
      </div>
    </div>
  );
};
