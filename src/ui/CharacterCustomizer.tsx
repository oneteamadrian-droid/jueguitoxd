import React, { useEffect, useRef } from 'react';
import {
  ARMOR_SWATCHES,
  BACK_GEAR_OPTIONS,
  CHARACTER_PRESETS,
  HELMET_OPTIONS,
  randomizeCharacterAppearance,
  SHOULDER_OPTIONS,
  VISOR_SWATCHES,
} from '../core/character';
import type { CharacterAppearance, WeaponId } from '../core/types';
import type { RpgClassId } from '../data/classes';
import { composeHero } from '../renderer/atlas/heroBody';

/** The figure stands taller than its hit circle: share of the requested zoom that fits it in the frame. */
const HERO_PREVIEW_ZOOM = 0.7;

interface HeroPreviewCanvasProps {
  appearance: CharacterAppearance;
  size?: number;
  zoom?: number;
  weapon?: WeaponId;
  classId?: RpgClassId;
  className?: string;
}

/**
 * Live animated Canvas preview rendering the exact customizable in-game character sprite.
 */
export const HeroPreviewCanvas: React.FC<HeroPreviewCanvasProps> = ({
  appearance,
  size = 148,
  zoom = 2.6,
  weapon = 'flick',
  classId,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    const sheet = document.createElement('canvas');
    const look = { appearance, weapon, classId: classId ?? 'iron_vanguard', dashing: false } as const;
    let rafId = 0;
    const start = performance.now();

    const frame = (now: number) => {
      const clock = (now - start) / 1000;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Raw brutalist concrete terminal backdrop
      ctx.fillStyle = '#090a0e';
      ctx.fillRect(0, 0, size, size);

      // Subtle Y2K targeting crosshair grid + sigil ring
      ctx.strokeStyle = 'rgba(229, 223, 210, 0.08)';
      ctx.lineWidth = 1;
      const mid = size * 0.5;
      ctx.beginPath();
      ctx.moveTo(mid, 8);
      ctx.lineTo(mid, size - 8);
      ctx.moveTo(8, mid);
      ctx.lineTo(size - 8, mid);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(201, 151, 62, 0.24)';
      ctx.beginPath();
      ctx.arc(mid, mid, size * 0.36, 0, Math.PI * 2);
      ctx.stroke();

      // Corner bracket accents (Y2K industrial)
      ctx.strokeStyle = '#c9973e';
      ctx.lineWidth = 1.6;
      const b = 10;
      const pad = 5;
      ctx.beginPath();
      ctx.moveTo(pad, pad + b);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + b, pad);
      ctx.moveTo(size - pad - b, pad);
      ctx.lineTo(size - pad, pad);
      ctx.lineTo(size - pad, pad + b);
      ctx.moveTo(pad, size - pad - b);
      ctx.lineTo(pad, size - pad);
      ctx.lineTo(pad + b, size - pad);
      ctx.moveTo(size - pad - b, size - pad);
      ctx.lineTo(size - pad, size - pad);
      ctx.lineTo(size - pad, size - pad - b);
      ctx.stroke();

      // The figure stands on its shadow, a little under the middle of the ring.
      const scale = zoom * HERO_PREVIEW_ZOOM;
      ctx.translate(mid, mid + 16 * scale);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(6, 6, 9, 0.78)';
      ctx.beginPath();
      ctx.ellipse(0, 15, 21, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      composeHero(ctx, sheet, look, Math.sin(clock * 1.3) * 0.35 - 0.05, clock, scale * dpr);

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [appearance, size, zoom, weapon, classId]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`block border border-[#4a4e59] ${className}`}
      aria-label="Vista previa del personaje"
    />
  );
};

interface CharacterCustomizerProps {
  appearance: CharacterAppearance;
  onChange: (next: CharacterAppearance) => void;
  onClose: () => void;
}

/**
 * Modal de Personalización del Personaje estilo Y2K Industrial / Cyber-Oculto.
 */
export const CharacterCustomizer: React.FC<CharacterCustomizerProps> = ({
  appearance,
  onChange,
  onClose,
}) => {
  const update = (patch: Partial<CharacterAppearance>) => {
    onChange({ ...appearance, ...patch });
  };

  return (
    <div
      data-testid="character-customizer-modal"
      className="fixed inset-0 z-40 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#060609]/92 y2k-scanlines"
      role="dialog"
      aria-modal="true"
      aria-label="Personalizar Personaje"
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
      <div className="y2k-frame y2k-frame-reticle w-full max-w-3xl border-[#5a5f6b] p-5 sm:p-6 my-auto shrink-0 modal-card-compact modal-pad-tight flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-[#3a3e47] shrink-0">
          <div>
            <div className="y2k-label text-[10px] font-bold text-[#c9973e]">
              ARMERÍA TÁCTICA // UNIDAD DE COMBATE
            </div>
            <h2 className="font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.06em] text-[#e5dfd2]">
              Personalizar Personaje
            </h2>
          </div>

          <button
            type="button"
            data-testid="randomize-character-button"
            onClick={() => onChange(randomizeCharacterAppearance())}
            className="y2k-btn-ghost min-h-[40px] px-3.5 py-1.5 border-[#c9973e]/80 text-[#c9973e] font-mono text-xs font-bold uppercase tracking-[0.14em] cursor-pointer whitespace-nowrap shrink-0"
          >
            Aleatorio
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-5 items-start flex-1 min-h-0 overflow-y-auto safe-overlay-scroll pr-1">
          {/* Columna izquierda: Vista previa + Presets */}
          <div className="flex flex-col items-center gap-3">
            <HeroPreviewCanvas appearance={appearance} size={186} zoom={3.0} weapon="flick" />

            <div className="w-full">
              <div className="y2k-label text-[9px] text-[#9b968a] mb-1.5">PERFILES RÁPIDOS //</div>
              <div className="grid grid-cols-2 md:grid-cols-1 gap-1.5">
                {CHARACTER_PRESETS.map((preset) => {
                  const isMatch =
                    preset.appearance.helmet === appearance.helmet &&
                    preset.appearance.backGear === appearance.backGear &&
                    preset.appearance.shoulderStyle === appearance.shoulderStyle &&
                    preset.appearance.armorColor === appearance.armorColor &&
                    preset.appearance.visorColor === appearance.visorColor;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`preset-${preset.id}`}
                      onClick={() => onChange({ ...preset.appearance })}
                      className={`y2k-cut-sm min-h-[36px] px-3 py-1.5 text-left font-mono text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                        isMatch
                          ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
                          : 'bg-[#101218] border-[#3a3e47] text-[#9b968a] hover:border-[#7d818d] hover:text-[#e5dfd2]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Columna derecha: Selector de piezas y colores */}
          <div className="flex flex-col gap-3.5">
            <div>
              <div className="y2k-label text-[10px] text-[#9b968a] mb-1.5">CASCO / CABEZA //</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {HELMET_OPTIONS.map((opt) => {
                  const active = appearance.helmet === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`helmet-${opt.id}`}
                      onClick={() => update({ helmet: opt.id })}
                      className={`y2k-cut-sm min-h-[38px] px-2.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#231015] border-[#d92638] text-[#e5dfd2]'
                          : 'bg-[#101218] border-[#3a3e47] text-[#9b968a] hover:border-[#7d818d] hover:text-[#e5dfd2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="y2k-label text-[10px] text-[#9b968a] mb-1.5">ACCESORIO DORSAL //</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {BACK_GEAR_OPTIONS.map((opt) => {
                  const active = appearance.backGear === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`back-${opt.id}`}
                      onClick={() => update({ backGear: opt.id })}
                      className={`y2k-cut-sm min-h-[38px] px-2.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
                          : 'bg-[#101218] border-[#3a3e47] text-[#9b968a] hover:border-[#7d818d] hover:text-[#e5dfd2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="y2k-label text-[10px] text-[#9b968a] mb-1.5">HOMBRERAS Y CUELLO //</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {SHOULDER_OPTIONS.map((opt) => {
                  const active = appearance.shoulderStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`shoulder-${opt.id}`}
                      onClick={() => update({ shoulderStyle: opt.id })}
                      className={`y2k-cut-sm min-h-[38px] px-2.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1c1f26] border-[#e5dfd2] text-[#e5dfd2]'
                          : 'bg-[#101218] border-[#3a3e47] text-[#9b968a] hover:border-[#7d818d] hover:text-[#e5dfd2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div>
                <div className="y2k-label text-[10px] text-[#9b968a] mb-1.5">COLOR DE ARMADURA //</div>
                <div className="grid grid-cols-6 gap-1.5">
                  {ARMOR_SWATCHES.map((swatch) => {
                    const active = appearance.armorColor === swatch.hex;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        title={swatch.label}
                        aria-label={`Armadura ${swatch.label}`}
                        onClick={() => update({ armorColor: swatch.hex })}
                        className={`h-9 border-2 transition-transform cursor-pointer ${
                          active ? 'border-[#e5dfd2] scale-105' : 'border-[#3a3e47] hover:border-[#9b968a]'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="y2k-label text-[10px] text-[#9b968a] mb-1.5">VISOR Y ENERGÍA //</div>
                <div className="grid grid-cols-6 gap-1.5">
                  {VISOR_SWATCHES.map((swatch) => {
                    const active = appearance.visorColor === swatch.hex;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        title={swatch.label}
                        aria-label={`Visor ${swatch.label}`}
                        onClick={() => update({ visorColor: swatch.hex })}
                        className={`h-9 border-2 transition-transform cursor-pointer ${
                          active ? 'border-[#e5dfd2] scale-105' : 'border-[#3a3e47] hover:border-[#9b968a]'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#3a3e47] flex justify-end shrink-0">
          <button
            type="button"
            data-testid="close-customizer-button"
            onClick={onClose}
            className="y2k-btn-primary min-h-[44px] px-7 py-2 font-display font-bold uppercase tracking-[0.14em] text-sm cursor-pointer"
          >
            Guardar y Volver
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
