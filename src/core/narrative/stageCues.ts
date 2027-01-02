/**
 * What is heard in a staged scene: the sound of each shot, the breath of whoever is about to speak and the music that
 * goes away. It listens to the picture, so the host and a guest hear the same. Presentation only.
 */
import type { SceneAudioCue } from '../../data/scenes';
import { STAGES } from '../../data/stages';
import type { StageSound } from '../../data/stages/stageTypes';
import type { RadioSpeakerId } from '../../data/radioCommsCatalog';
import type { World } from '../World';
import { getSceneSnapshot, getStageNow } from './sceneDirector';

export interface StageAudioTarget {
  playRadioComm?(speaker: RadioSpeakerId): void;
  playRadioBreath?(speaker: RadioSpeakerId): void;
  playSahriBreath?(worldX: number, note: 0 | 1, voice: number): void;
  playForgeWhisper?(worldX: number): void;
  playEchoRest?(): void;
  playCorpseKnock?(worldX: number): void;
  playLampLever?(worldX: number): void;
  playLampsDie?(): void;
  playPageTurn?(): void;
  playSluiceDrop?(worldX: number): void;
}

/** Nobody new has a voice recorded: it is the breath of the one who sounds most like them. */
const BREATHS: Readonly<Record<string, RadioSpeakerId>> = { mara: 'mara', kael: 'kael', ilsa: 'ilsa', teo: 'teo', orin: 'orin', nadir: 'ilsa', korvus: 'kael', goran_leal: 'kael', anhel: 'orin' };

const SOUNDS: Readonly<Record<StageSound, (audio: StageAudioTarget, x: number) => void>> = {
  hatch: (a, x) => a.playSluiceDrop?.(x),
  sluice: (a, x) => a.playSluiceDrop?.(x),
  lamp_on: (a, x) => a.playLampLever?.(x),
  lamp_off: (a, x) => a.playLampLever?.(x),
  knock: (a, x) => a.playCorpseKnock?.(x),
  metal: (a, x) => a.playCorpseKnock?.(x),
  exhale: (a) => a.playEchoRest?.(),
  whisper: (a, x) => a.playForgeWhisper?.(x),
  page: (a) => a.playPageTurn?.(),
  lamps_die: (a) => a.playLampsDie?.(),
};

interface Heard {
  readonly key: string;
  readonly shot: string;
  readonly lineId: string;
}
const heard = new WeakMap<World, Heard>();

/** `setMusic` receives null when the music of the place comes back. */
export function syncStageAudioFrame(world: World, audio: StageAudioTarget, setMusic: (cue: SceneAudioCue | null) => void): void {
  const now = getStageNow(world);
  const old = heard.get(world);
  if (!now || now.leaving !== null) {
    if (old) setMusic(null);
    heard.delete(world);
    return;
  }
  const line = getSceneSnapshot(world).currentLine;
  const shot = STAGES[now.key].shots[now.to];
  if (!old || old.key !== now.key || old.shot !== now.to) {
    if (shot.sound) SOUNDS[shot.sound](audio, now.x);
    if (shot.audio) setMusic(shot.audio);
  }
  if (line && line.id !== old?.lineId) {
    const breath = line.who ? BREATHS[line.who] : undefined;
    if (line.speaker) audio.playRadioComm?.(line.speaker);
    else if (line.who === 'veyra') audio.playSahriBreath?.(now.x, 0, 0);
    else if (breath) audio.playRadioBreath?.(breath);
  }
  heard.set(world, { key: now.key, shot: now.to, lineId: line?.id ?? '' });
}
