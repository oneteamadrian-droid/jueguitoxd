import React from 'react';
import type { RendererBackendId, RendererSelectionResult } from '../renderer/rendererContract';

interface RendererSettingsControlProps {
  diagnostics?: RendererSelectionResult;
  onSelectBackend: (backend: RendererBackendId) => void;
}

const BACKEND_OPTIONS: ReadonlyArray<{ readonly value: RendererBackendId; readonly label: string }> = [
  { value: 'hybrid', label: 'Hybrid (WebGL)' },
  { value: 'canvas', label: 'Canvas 2D' },
];

export const RendererSettingsControl: React.FC<RendererSettingsControlProps> = ({
  diagnostics,
  onSelectBackend,
}) => {
  const active = diagnostics?.active ?? 'hybrid';
  const fallbackReason = diagnostics?.fallbackReason ?? null;
  const fallbackDetail = diagnostics?.fallbackDetail ?? null;

  return (
    <div className="pt-1 border-t border-[#23262f]" data-testid="renderer-settings-control">
      <div className="flex items-center justify-between mb-1.5">
        <span className="y2k-label text-[9px] text-[#9b968a]">MOTOR GRÁFICO</span>
        <span data-testid="renderer-active-badge" className="text-[10px] font-mono font-bold text-[#c9973e] uppercase">
          {active === 'gpu' ? 'GPU (PRUEBA)' : active === 'hybrid' ? 'HYBRID' : 'CANVAS'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Motor Gráfico">
        {BACKEND_OPTIONS.map((opt) => {
          const selected = active === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              data-testid={`renderer-backend-${opt.value}`}
              aria-pressed={selected}
              onClick={() => onSelectBackend(opt.value)}
              className={`y2k-cut-sm min-h-[30px] font-mono text-[11px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                selected
                  ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
                  : 'bg-[#12141a] hover:bg-[#1b1e26] border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      {fallbackReason && (
        <div
          data-testid="renderer-fallback-reason"
          className="mt-1.5 px-2 py-1 bg-[#1b140d] border border-[#c9973e]/70 font-mono text-[10px] text-[#fbbf24] leading-snug"
        >
          Fallback automático: <span className="font-bold">{fallbackReason}</span>
          {fallbackDetail ? ` (${fallbackDetail})` : ''}
        </div>
      )}
    </div>
  );
};
