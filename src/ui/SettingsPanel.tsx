import React, { useState, useSyncExternalStore } from 'react';
import type { GameController } from '../core/GameController';
import type { HudSnapshot } from '../core/types';
import { DIFFICULTY_MODE_LIST, getDifficultyModeDef } from '../data/difficultyModes';
import { HITSTOP_SCALE_OPTIONS, SHAKE_SCALE_OPTIONS } from '../data/feel';
import { GRAPHICS_QUALITY_OPTIONS } from '../data/visualPalette';
import { getReduceMotionPreference, setReduceMotionPreference } from '../systems/atmosphereAndCamera';
import {
  getDamageNumbersPreference,
  getReducedViolencePreference,
  type HudMode,
  setDamageNumbersPreference,
  setHudMode,
  setReducedViolencePreference,
  subscribeScreenClarity,
} from '../systems/screenClarity';
import { useHudMode } from './hud/useScreenClarity';
import { RendererSettingsControl } from './RendererSettingsControl';

const HUD_MODE_OPTIONS: ReadonlyArray<{ value: HudMode; label: string }> = [
  { value: 'clean', label: 'Limpio' },
  { value: 'full', label: 'Completo' },
];

interface OptionButtonProps {
  testId: string;
  label: string;
  active: boolean;
  onClick: () => void;
}

const OptionButton: React.FC<OptionButtonProps> = ({ testId, label, active, onClick }) => (
  <button
    type="button"
    data-testid={testId}
    aria-pressed={active}
    onClick={onClick}
    className={`y2k-cut-sm min-h-[36px] px-3 text-xs font-bold border transition-colors cursor-pointer ${
      active
        ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
        : 'bg-[#12141a] hover:bg-[#1b1e26] border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2]'
    }`}
  >
    {label}
  </button>
);

const SettingRow: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#23262f]">
    <span className="text-xs text-[#c7c2b6]">
      {label}
      {hint && <span className="block text-[11px] text-[#9b968a]">{hint}</span>}
    </span>
    {children}
  </div>
);

interface PercentSliderProps {
  testId: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
}

const PercentSlider: React.FC<PercentSliderProps> = ({ testId, label, value, onChange }) => {
  const percent = Math.round(value * 100);
  return (
    <label className="block text-xs text-[#c7c2b6]">
      <span className="flex justify-between">
        <span>{label}</span>
        <span className="font-mono-tabular text-[#e5dfd2]">{percent}%</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        data-testid={testId}
        value={percent}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="w-full accent-[#c9973e] cursor-pointer"
      />
    </label>
  );
};

/** Every preference in one place, shared by the title and the pause menu. */
export const SettingsPanel: React.FC<{ hud: HudSnapshot; controller: GameController }> = ({ hud, controller }) => {
  const hudMode = useHudMode();
  const damageNumbers = useSyncExternalStore(subscribeScreenClarity, getDamageNumbersPreference, getDamageNumbersPreference);
  const reducedViolence = useSyncExternalStore(subscribeScreenClarity, getReducedViolencePreference, getReducedViolencePreference);
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => getReduceMotionPreference());
  const [guidesReset, setGuidesReset] = useState(false);
  const activeDifficulty = getDifficultyModeDef(hud.difficultyMode ?? controller.getDifficultyMode());

  return (
    <div data-testid="settings-panel" className="bg-[#08090c] border border-[#3a3e47] p-3 space-y-2.5 text-left">
      <div className="space-y-1.5">
        <span className="text-xs text-[#c7c2b6]">
          Dificultad
          <span className="block text-[11px] text-[#9b968a]">{activeDifficulty.shortDesc}</span>
        </span>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Dificultad">
          {DIFFICULTY_MODE_LIST.map((opt) => (
            <OptionButton
              key={opt.id}
              testId={`difficulty-mode-${opt.id}`}
              label={opt.label}
              active={activeDifficulty.id === opt.id}
              onClick={() => controller.setDifficultyMode(opt.id)}
            />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#23262f]">
        <span className="text-xs text-[#c7c2b6]">
          Pantalla de combate
          <span className="block text-[11px] text-[#9b968a]">Tecla O: ver qué queda por hacer</span>
        </span>
        <div className="flex gap-1.5" role="group" aria-label="Pantalla de combate">
          {HUD_MODE_OPTIONS.map((opt) => (
            <OptionButton key={opt.value} testId={`hud-mode-${opt.value}`} label={opt.label} active={hudMode === opt.value} onClick={() => setHudMode(opt.value)} />
          ))}
        </div>
      </div>

      {hudMode === 'clean' && (
        <SettingRow label="Números de daño">
          <OptionButton testId="damage-numbers-toggle" label={damageNumbers ? 'Sí' : 'No'} active={damageNumbers} onClick={() => setDamageNumbersPreference(!damageNumbers)} />
        </SettingRow>
      )}

      <div className="space-y-1.5 pt-2 border-t border-[#23262f]">
        <PercentSlider testId="master-volume-slider" label="Volumen general" value={hud.masterVolume ?? 0.85} onChange={(v) => controller.setMasterVolume(v)} />
        <PercentSlider testId="music-volume-slider" label="Música" value={hud.musicVolume ?? 0.75} onChange={(v) => controller.setMusicVolume(v)} />
        <PercentSlider testId="sfx-volume-slider" label="Efectos" value={hud.sfxVolume ?? 0.9} onChange={(v) => controller.setSfxVolume(v)} />
      </div>

      <div className="space-y-1.5 pt-2 border-t border-[#23262f]">
        <PercentSlider testId="shake-scale-slider" label="Sacudida de cámara y vibración" value={hud.shakeScale} onChange={(v) => controller.setShakeScale(v)} />
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Sacudida de cámara">
          {SHAKE_SCALE_OPTIONS.map((opt) => (
            <OptionButton
              key={opt.label}
              testId={`shake-scale-${opt.label.toLowerCase()}`}
              label={opt.label}
              active={Math.abs(hud.shakeScale - opt.value) < 0.001}
              onClick={() => controller.setShakeScale(opt.value)}
            />
          ))}
        </div>
      </div>

      <SettingRow label="Pausa en cada golpe">
        <div className="flex gap-1.5" role="group" aria-label="Pausa en cada golpe">
          {HITSTOP_SCALE_OPTIONS.map((opt) => (
            <OptionButton
              key={opt.label}
              testId={`hitstop-scale-${opt.label.replace('%', '')}`}
              label={opt.label}
              active={hud.hitstopScale === opt.value}
              onClick={() => controller.setHitstopScale(opt.value)}
            />
          ))}
        </div>
      </SettingRow>

      <SettingRow label="Reducir movimiento">
        <OptionButton testId="reduce-motion-toggle" label={reduceMotion ? 'Sí' : 'No'} active={reduceMotion} onClick={() => setReduceMotion(setReduceMotionPreference(!reduceMotion))} />
      </SettingRow>

      <SettingRow label="Reducir sangre" hint="Sustituye sangre y restos por polvo y chispas">
        <OptionButton
          testId="reduced-violence-toggle"
          label={reducedViolence ? 'Sí' : 'No'}
          active={reducedViolence}
          onClick={() => setReducedViolencePreference(!reducedViolence)}
        />
      </SettingRow>

      <div className="pt-2 border-t border-[#23262f] space-y-1.5">
        <span className="text-xs text-[#c7c2b6]">Calidad gráfica</span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-label="Calidad gráfica">
          {GRAPHICS_QUALITY_OPTIONS.map((opt) => (
            <OptionButton
              key={opt.value}
              testId={`graphics-quality-${opt.value}`}
              label={opt.label}
              active={hud.graphicsQuality === opt.value}
              onClick={() => controller.setGraphicsQuality(opt.value)}
            />
          ))}
        </div>
      </div>

      <SettingRow label="Luces y sombras">
        <OptionButton
          testId="low-quality-lighting-toggle"
          label={hud.lowQualityLighting ? 'Bajas' : 'Altas'}
          active={!hud.lowQualityLighting}
          onClick={() => controller.setLowQualityLighting(!hud.lowQualityLighting)}
        />
      </SettingRow>

      <RendererSettingsControl diagnostics={hud.rendererDiagnostics} onSelectBackend={(backend) => { void controller.setRendererBackend(backend); }} />

      <SettingRow label="Guías de las primeras partidas">
        <OptionButton
          testId="reset-onboarding-button"
          label={guidesReset ? 'Volverán a salir' : 'Repetir'}
          active={guidesReset}
          onClick={() => {
            controller.handleDecisionAction({ kind: 'reset_onboarding' });
            setGuidesReset(true);
          }}
        />
      </SettingRow>
    </div>
  );
};
