import React, { useState } from 'react';
import { buildChallengeShareText, buildChallengeUrl } from '../core/challenge';

interface ShareSeedButtonProps {
  seed: string;
  score?: number;
  room?: number;
  label?: string;
  fullWidth?: boolean;
}

export const ShareSeedButton: React.FC<ShareSeedButtonProps> = ({
  seed,
  score,
  room,
  label = 'Compartir con Amigos',
  fullWidth = false,
}) => {
  const [status, setStatus] = useState<'idle' | 'copied' | 'shared'>('idle');

  const handleShare = async () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = buildChallengeUrl(base, seed, score, room);
    const text = buildChallengeShareText(seed, score, room);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Solo un Roguelike Normal',
          text,
          url,
        });
        setStatus('shared');
        setTimeout(() => setStatus('idle'), 2200);
        return;
      } catch {
        // Fallback to clipboard when native share is dismissed or unavailable
      }
    }

    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setStatus('copied');
      setTimeout(() => setStatus('idle'), 2200);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setStatus('copied');
      setTimeout(() => setStatus('idle'), 2200);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleShare()}
      className={`${fullWidth ? 'w-full' : ''} inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#141b2a] hover:bg-[#1e2940] border border-slate-600/85 hover:border-sky-400/80 text-slate-100 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0`}
    >
      <svg viewBox="0 0 24 24" className="w-4 h-4 text-sky-300" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
        <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
      </svg>
      <span>
        {status === 'copied' ? 'Enlace Copiado' : status === 'shared' ? 'Reto Enviado' : label}
      </span>
    </button>
  );
};
