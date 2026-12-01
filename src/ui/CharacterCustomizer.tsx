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
import { drawCharacterSprite } from '../renderer/CharacterSprite';

interface HeroPreviewCanvasProps {
  appearance: CharacterAppearance;
  size?: number;
  zoom?: number;
  weapon?: WeaponId;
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

    let rafId = 0;
    const start = performance.now();

    const frame = (now: number) => {
      const clock = (now - start) / 1000;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Halo CE dark steel tactical backdrop
      ctx.fillStyle = '#0b101b';
      ctx.fillRect(0, 0, size, size);

      // Subtle targeting crosshair grid
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.14)';
      ctx.lineWidth = 1;
      const mid = size * 0.5;
      ctx.beginPath();
      ctx.moveTo(mid, 8);
      ctx.lineTo(mid, size - 8);
      ctx.moveTo(8, mid);
      ctx.lineTo(size - 8, mid);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(139, 92, 246, 0.25)';
      ctx.beginPath();
      ctx.arc(mid, mid, size * 0.36, 0, Math.PI * 2);
      ctx.stroke();

      // Corner bracket accents (Halo CE HUD feel)
      ctx.strokeStyle = '#60a5fa';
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

      // Ground shadow + animated character
      ctx.translate(mid, mid + size * 0.06);
      ctx.scale(zoom, zoom);

      ctx.fillStyle = 'rgba(2, 6, 14, 0.65)';
      ctx.beginPath();
      ctx.ellipse(0, 17, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      const bob = Math.sin(clock * 3.2) * 1.4;
      ctx.translate(0, -bob);

      drawCharacterSprite(ctx, {
        appearance,
        aimAngle: Math.sin(clock * 1.3) * 0.35 - 0.15,
        activeWeapon: weapon,
        clock,
        showWeapon: true,
      });

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [appearance, size, zoom, weapon]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`block border border-slate-500/70 ${className}`}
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
 * Modal de Personalización del Personaje estilo Halo CE (Escala de grises + Azules y Morados).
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
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 select-none overflow-y-auto"
      style={{ backgroundColor: 'rgba(7, 10, 17, 0.92)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Personalizar Personaje"
    >
      <div className="w-full max-w-3xl bg-[#0e131f] border border-blue-400/60 shadow-2xl p-5 sm:p-6 my-auto">
        {/* Encabezado Halo CE */}
        <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-700/90">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-[0.24em] text-violet-300">
              Armería Táctica · Unidad de Combate
            </div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-100 tracking-tight">
              Personalizar Personaje
            </h2>
          </div>

          <button
            type="button"
            data-testid="randomize-character-button"
            onClick={() => onChange(randomizeCharacterAppearance())}
            className="min-h-[40px] px-3.5 py-1.5 bg-[#192235] hover:bg-violet-600/35 border border-violet-400/70 text-violet-200 font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Aleatorio
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-5 items-start">
          {/* Columna izquierda: Vista previa en vivo + Presets rápidos */}
          <div className="flex flex-col items-center gap-3">
            <HeroPreviewCanvas appearance={appearance} size={186} zoom={3.0} weapon="flick" />

            <div className="w-full">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                Perfiles Rápidos
              </div>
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
                      className={`min-h-[36px] px-3 py-1.5 text-left font-mono text-xs font-bold border transition-colors cursor-pointer ${
                        isMatch
                          ? 'bg-blue-600/30 border-sky-400 text-sky-100'
                          : 'bg-[#141b2a] border-slate-700 text-slate-300 hover:border-violet-400/70 hover:text-white'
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
            {/* Casco */}
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                Casco / Cabeza
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {HELMET_OPTIONS.map((opt) => {
                  const active = appearance.helmet === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`helmet-${opt.id}`}
                      onClick={() => update({ helmet: opt.id })}
                      className={`min-h-[38px] px-2.5 py-1.5 font-mono text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                          : 'bg-[#141b2a] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Accesorio Dorsal */}
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                Accesorio Dorsal
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {BACK_GEAR_OPTIONS.map((opt) => {
                  const active = appearance.backGear === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`back-${opt.id}`}
                      onClick={() => update({ backGear: opt.id })}
                      className={`min-h-[38px] px-2.5 py-1.5 font-mono text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-violet-500/30 border-violet-400 text-violet-100'
                          : 'bg-[#141b2a] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hombreras / Detalle */}
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                Hombreras y Cuello
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {SHOULDER_OPTIONS.map((opt) => {
                  const active = appearance.shoulderStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`shoulder-${opt.id}`}
                      onClick={() => update({ shoulderStyle: opt.id })}
                      className={`min-h-[38px] px-2.5 py-1.5 font-mono text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                          : 'bg-[#141b2a] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Colores de Armadura y Visor */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  Color de Armadura
                </div>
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
                          active ? 'border-sky-300 scale-105' : 'border-slate-700 hover:border-slate-400'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  Visor y Energía
                </div>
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
                          active ? 'border-white scale-105' : 'border-slate-700 hover:border-slate-400'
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

        {/* Confirmación */}
        <div className="mt-5 pt-4 border-t border-slate-700/90 flex justify-end">
          <button
            type="button"
            data-testid="close-customizer-button"
            onClick={onClose}
            className="min-h-[44px] px-7 py-2 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 border border-sky-300/80 text-white font-display font-bold uppercase tracking-wider text-sm transition-colors cursor-pointer"
          >
            Guardar y Volver
          </button>
        </div>
      </div>
    </div>
  );
};
