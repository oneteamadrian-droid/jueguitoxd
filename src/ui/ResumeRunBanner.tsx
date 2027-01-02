import React from 'react';
import { getCampaignActById } from '../data/campaignActs';
import { CLASS_MAP } from '../data/classes';
import type { RunSavePreview } from '../core/save/runSaveTypes';

export interface ResumeRunBannerProps {
  preview: RunSavePreview;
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
      className="y2k-cut-sm w-full border border-[#a47c43] bg-[#0e0f11]/95 text-left px-3 py-2.5"
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[13px] font-medium text-[#c9973e]">
          Salida guardada · Nivel {preview.level}
          {preview.roomHostile ? ' · Inicio de sala' : ''}
        </span>
        {onDiscard && (
          <button
            type="button"
            data-testid="discard-save-button"
            onClick={onDiscard}
            title="Descartar guardado y comenzar una salida nueva"
            className="min-h-[44px] px-2 text-[13px] font-medium text-[#a39e93] hover:text-[#d9776c] transition-colors cursor-pointer shrink-0"
          >
            Descartar
          </button>
        )}
      </div>

      <div className="text-[13px] font-medium text-[#ece3cf] leading-snug mb-2">
        {summary}
      </div>

      <button
        type="button"
        data-testid="resume-run-button"
        onClick={onResume}
        className="y2k-btn-primary w-full font-display font-semibold cursor-pointer min-h-[44px] text-sm px-3"
      >
        Reanudar salida
      </button>
    </div>
  );
};
