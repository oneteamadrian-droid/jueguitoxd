import React from 'react';
import { getCampaignActById } from '../data/campaignActs';
import { CLASS_MAP } from '../data/classes';
import type { RunSavePreview } from '../core/save/runSaveTypes';

export interface ResumeRunBannerProps {
  preview: RunSavePreview;
  compact?: boolean;
  onResume: () => void;
  onDiscard?: () => void;
}

function formatRunDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const ResumeRunBanner: React.FC<ResumeRunBannerProps> = ({
  preview,
  compact = false,
  onResume,
  onDiscard,
}) => {
  const act = getCampaignActById(preview.actId);
  const className = preview.classId ? CLASS_MAP[preview.classId].shortName : 'Expedición';
  const duration = formatRunDuration(preview.runSeconds);
  const summary = `Acto ${act.roman} · Etapa ${act.order}-${preview.stageIndex} · ${className} · ${duration}`;

  return (
    <div
      data-testid="resume-run-banner"
      className={`y2k-cut-sm w-full border border-[#2ea893] bg-[#0b1917]/95 text-left ${
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="y2k-label text-[9px] font-bold text-[#34d399]">
          EXPEDICIÓN GUARDADA // NVL {preview.level}
          {preview.roomHostile ? ' · INICIO DE SALA' : ''}
        </span>
        {onDiscard && (
          <button
            type="button"
            data-testid="discard-save-button"
            onClick={onDiscard}
            title="Descartar guardado y comenzar nueva expedición"
            className="px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase text-[#9b968a] hover:text-[#d92638] border border-transparent hover:border-[#d92638]/60 transition-colors cursor-pointer shrink-0"
          >
            Descartar
          </button>
        )}
      </div>

      <div className="font-mono text-[11px] font-bold text-[#e5dfd2] truncate mb-2">
        {summary}
      </div>

      <button
        type="button"
        data-testid="resume-run-button"
        onClick={onResume}
        className={`y2k-btn-primary w-full font-display font-bold uppercase tracking-[0.14em] cursor-pointer ${
          compact ? 'min-h-[38px] text-xs px-2.5' : 'min-h-[46px] text-base px-3'
        }`}
      >
        ▶ Reanudar Expedición
      </button>
    </div>
  );
};
