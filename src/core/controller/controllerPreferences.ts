import type { GameController } from '../GameController';
import type { DifficultyModeId } from '../../data/difficultyModes';
import type { HitstopScale, ShakeScale } from '../../data/feel';
import type { BloomQuality, GraphicsQualitySetting } from '../../data/visualPalette';
import { emitHudNow, type ControllerState } from './controllerState';

export function toggleMute(ctrl: GameController, state: ControllerState): void {
  ctrl.audio.unlock();
  ctrl.audio.toggleMute();
  emitHudNow(ctrl, state);
}

export function toggleMusicMute(ctrl: GameController, state: ControllerState): void {
  ctrl.audio.unlock();
  ctrl.audio.toggleMusicMute();
  emitHudNow(ctrl, state);
}

export function setShakeScale(ctrl: GameController, state: ControllerState, scale: ShakeScale): void {
  ctrl.world.setShakeScale(scale);
  ctrl.camera.setShakeScale(ctrl.world.shakeScale);
  emitHudNow(ctrl, state);
}

export function setHitstopScale(ctrl: GameController, state: ControllerState, scale: HitstopScale): void {
  ctrl.world.setHitstopScale(scale);
  ctrl.loop.setHitstopScale(ctrl.world.hitstopScale);
  emitHudNow(ctrl, state);
}

export function setLowQualityLighting(ctrl: GameController, state: ControllerState, enabled: boolean): void {
  ctrl.world.setLowQualityLighting(enabled);
  ctrl.renderer.setLowQualityLighting?.(ctrl.world.lowQualityLighting);
  emitHudNow(ctrl, state);
}

export function setBloomQuality(ctrl: GameController, state: ControllerState, quality: BloomQuality): void {
  ctrl.world.setBloomQuality(quality);
  ctrl.renderer.setBloomQuality?.(ctrl.world.bloomQuality);
  emitHudNow(ctrl, state);
}

export function setGraphicsQuality(ctrl: GameController, state: ControllerState, quality: GraphicsQualitySetting): void {
  ctrl.world.setGraphicsQuality(quality);
  ctrl.world.setLowQualityLighting(quality === 'off');
  if (ctrl.renderer.setGraphicsQuality) {
    ctrl.renderer.setGraphicsQuality(ctrl.world.graphicsQuality);
  } else {
    ctrl.renderer.setBloomQuality?.(ctrl.world.bloomQuality);
    ctrl.renderer.setLowQualityLighting?.(ctrl.world.lowQualityLighting);
  }
  emitHudNow(ctrl, state);
}

export function setMasterVolume(ctrl: GameController, state: ControllerState, volume: number): void {
  ctrl.world.setMasterVolume(volume);
  ctrl.audio.setMasterVolume(ctrl.world.masterVolume);
  emitHudNow(ctrl, state);
}

export function setMusicVolume(ctrl: GameController, state: ControllerState, volume: number): void {
  ctrl.world.setMusicVolume(volume);
  ctrl.audio.setMusicVolume(ctrl.world.musicVolume);
  emitHudNow(ctrl, state);
}

export function setSfxVolume(ctrl: GameController, state: ControllerState, volume: number): void {
  ctrl.world.setSfxVolume(volume);
  ctrl.audio.setSfxVolume(ctrl.world.sfxVolume);
  emitHudNow(ctrl, state);
}

export function getDifficultyMode(ctrl: GameController): DifficultyModeId {
  return ctrl.world.getDifficultyMode();
}

export function setDifficultyMode(ctrl: GameController, state: ControllerState, mode: DifficultyModeId): void {
  ctrl.world.setDifficultyMode(mode);
  emitHudNow(ctrl, state);
}
