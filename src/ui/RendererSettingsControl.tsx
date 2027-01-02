import React from 'react';
import type { RendererBackendId, RendererSelectionResult } from '../renderer/rendererContract';

interface RendererSettingsControlProps {
  diagnostics?: RendererSelectionResult;
  onSelectBackend: (backend: RendererBackendId) => void;
}

const BACKEND_OPTIONS: ReadonlyArray<{ readonly value: RendererBackendId; readonly label: string }> = [
  { value: 'hybrid', label: 'Híbrido (WebGL)' },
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
    <div className="pt-2.5 border-t border-[#2f2d29]" data-testid="renderer-settings-control">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-sm text-[#c7bfae]">Motor gráfico</span>
        <span data-testid="renderer-active-badge" className="text-[13px] font-medium text-[#c9973e]">
          {active === 'gpu' ? 'GPU (prueba)' : active === 'hybrid' ? 'Híbrido' : 'Canvas 2D'}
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
              className={`y2k-cut-sm min-h-[44px] px-3 text-[13px] font-medium border transition-colors cursor-pointer ${
                selected
                  ? 'bg-[#211b10] border-[#a47c43] text-[#ece3cf]'
                  : 'bg-[#131416] hover:bg-[#1a1a1b] border-[#2f2d29] text-[#a39e93] hover:text-[#ece3cf]'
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
          className="mt-2 px-2.5 py-1.5 bg-[#131416] border border-[#a47c43] text-[13px] text-[#c7bfae] leading-snug"
        >
          Cambio automático: <span className="font-semibold text-[#ece3cf]">{fallbackReason}</span>
          {fallbackDetail ? ` (${fallbackDetail})` : ''}
        </div>
      )}
    </div>
  );
};
