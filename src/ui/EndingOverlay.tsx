import React, { useEffect, useRef, useState } from 'react';
import type { GameController } from '../core/GameController';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import { PLATE_SCENES, PLATES, type PlateId } from '../data/epilogue';
import { mixHex } from '../renderer/figures/figureColor';
import { FIGURE_HEX, TILE_HEX, UI_ROLE_HEX } from '../data/visualPalette';
import { paintLivePlate, paintStillPlate } from '../renderer/epilogue/paintPlate';
import { ensureAtmosphereRuntime } from '../systems/atmosphereAndCamera';
import { currentPlate, listWallNames } from '../systems/endings/epilogue';
import { SILENCE_STEP } from '../systems/endings/silenceEnding';
import { buildStoryVoiceHud } from '../systems/story/storyLinePlayer';
import { SubtitleLine } from './hud/Subtitle';

const STONE = mixHex(TILE_HEX.ashlar, FIGURE_HEX.ink, 0.62);

const POLL_MS = 80;
const PLATE_PX = 1280;
const BREATH_MS = 1700;

interface EndingView {
  readonly plate: PlateId | null;
  readonly target: number;
  readonly word: string;
  readonly dark: number;
  /** Only a small circle is left around the hero. */
  readonly alone: boolean;
  readonly voice: string;
  readonly voiceName: string;
  readonly voiceColor: string;
}

const NOTHING: EndingView = { plate: null, target: -1, word: '', dark: 0, alone: false, voice: '', voiceName: '', voiceColor: '' };

function readView(controller: GameController): EndingView {
  const st = controller.world.runtime.ending;
  if (!st) return NOTHING;
  const plate = currentPlate(st);
  const voice = plate ? buildStoryVoiceHud(controller.world, null) : null;
  return {
    plate, target: st.target, word: st.word, dark: Math.round(st.dark * 50) / 50, alone: st.id === 'silence' && st.step === SILENCE_STEP.walk,
    voice: voice?.text ?? '', voiceName: voice?.name ?? '', voiceColor: voice?.color ?? UI_ROLE_HEX,
  };
}

const isSame = (a: EndingView, b: EndingView): boolean => (Object.keys(a) as (keyof EndingView)[]).every((k) => a[k] === b[k]);

const Plate: React.FC<{ controller: GameController; id: PlateId; reduceMotion: boolean }> = ({ controller, id, reduceMotion }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    const still = document.createElement('canvas');
    still.width = canvas.width;
    still.height = canvas.height;
    paintStillPlate(still, id);
    const start = performance.now();
    let frame = 0;
    const draw = (now: number): void => {
      const st = controller.world.runtime.ending;
      paintLivePlate(ctx, still, id, { clock: reduceMotion ? 0 : (now - start) / 1000, reach: st?.target === 1 ? Math.min(1, st.clock / 1.6) : st?.hold ?? 0, found: st?.target === 1 });
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [controller, id, reduceMotion]);
  return <canvas ref={ref} width={PLATE_PX} height={(PLATE_PX * 9) / 16} className="block w-full h-auto" />;
};

/** The names that somebody etched. One is said aloud, and it is the only word of Tres. */
const WallNames: React.FC<{ controller: GameController; word: string; reduceMotion: boolean }> = ({ controller, word, reduceMotion }) => {
  const names = listWallNames(getNarrativeMemory());
  const isGuest = controller.world.netRole === 'client';
  const [said, setSaid] = useState(false);
  useEffect(() => {
    if (!word) {
      setSaid(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setSaid(true), BREATH_MS);
    return () => window.clearTimeout(timer);
  }, [word]);
  if (word) {
    const memory = names.find((n) => n.name === word)?.memory;
    return (
      <div data-testid="ending-word" className="absolute inset-0 flex flex-col items-center justify-center gap-5 text-center px-6" style={{ background: `${FIGURE_HEX.hollow}d9` }}>
        <p className="m-0 font-serif text-[34px] sm:text-[52px]" style={{ color: UI_ROLE_HEX, opacity: said ? 1 : 0, transition: reduceMotion ? 'none' : 'opacity 900ms' }}>{word}.</p>
        {memory && <p className="m-0 font-serif italic text-[17px] sm:text-[22px] max-w-[560px]" style={{ color: UI_ROLE_HEX, opacity: said ? 0.8 : 0, transition: reduceMotion ? 'none' : 'opacity 1600ms 1500ms' }}>{memory}</p>}
      </div>
    );
  }
  if (isGuest) return null;
  return (
    <div data-testid="ending-wall-names" className="absolute inset-x-[9%] top-[15%] bottom-[26%] overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1 content-start">
      {names.map((n) => (
        <button
          key={n.name}
          type="button"
          onClick={() => controller.handleDecisionAction({ kind: 'say_name', name: n.name })}
          className="min-h-[44px] px-2 bg-transparent border-0 border-b border-transparent hover:border-current focus-visible:border-current font-serif text-[15px] sm:text-[17px] cursor-pointer"
          // The scratches of the wall stop where somebody is written.
          style={{ color: UI_ROLE_HEX, background: `linear-gradient(90deg, transparent, ${STONE} 16%, ${STONE} 84%, transparent)` }}
        >
          {n.name}
        </button>
      ))}
    </div>
  );
};

/** What an ending puts over the room: the dark that comes in and, after it, the plates of the epilogue. */
export const EndingOverlay: React.FC<{ controller: GameController }> = ({ controller }) => {
  const [view, setView] = useState<EndingView>(NOTHING);
  useEffect(() => {
    const timer = window.setInterval(() => setView((old) => {
      const next = readView(controller);
      return isSame(old, next) ? old : next;
    }), POLL_MS);
    return () => window.clearInterval(timer);
  }, [controller]);

  const { plate } = view;
  const { reduceMotion } = ensureAtmosphereRuntime(controller.world);
  const isGuest = controller.world.netRole === 'client';
  const turns = plate !== null && plate !== 'count_wall' && plate !== 'relief_sugar' && !isGuest;
  useEffect(() => {
    if (!turns) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat || !['Space', 'Enter', 'KeyE'].includes(e.code)) return;
      controller.handleDecisionAction({ kind: 'turn_plate' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turns, controller]);

  if (!plate) {
    if (view.dark <= 0.01) return null;
    const hole = Math.round(150 - view.dark * 95);
    const background = view.alone
      ? `radial-gradient(circle at 50% 50%, transparent ${hole}px, ${FIGURE_HEX.hollow} ${hole * 2.6}px)`
      : FIGURE_HEX.hollow;
    return <div data-testid="ending-dark" aria-hidden="true" className="pointer-events-none fixed inset-0 z-[5]" style={{ background, opacity: view.alone ? Math.min(1, view.dark * 1.1) : view.dark, transition: 'opacity 160ms linear' }} />;
  }

  const def = PLATES[plate];
  const askSugar = plate === 'relief_sugar' && view.target === 0 && !view.voice && !isGuest;
  return (
    <div
      data-testid="ending-epilogue"
      data-plate={plate}
      className="fixed inset-0 z-50 select-none flex flex-col items-center justify-center gap-4 px-4"
      style={{ background: FIGURE_HEX.hollow, cursor: turns ? 'pointer' : 'default' }}
      onClick={turns ? () => controller.handleDecisionAction({ kind: 'turn_plate' }) : undefined}
    >
      <div key={plate} className={`relative w-full overflow-hidden ${reduceMotion ? '' : 'ending-plate-in'}`} style={{ maxWidth: 'min(1100px, calc((100vh - 150px) * 1.777))' }}>
        <Plate controller={controller} id={plate} reduceMotion={reduceMotion} />
        {plate === 'count_wall' && <WallNames controller={controller} word={view.word} reduceMotion={reduceMotion} />}
      </div>
      <div className="min-h-[76px] w-full max-w-[720px] flex flex-col items-center gap-2 text-center">
        {def.who && <p data-testid="ending-plate-who" className="m-0 font-serif text-[17px] sm:text-[20px]" style={{ color: UI_ROLE_HEX }}>{def.who}</p>}
        {def.text && <p className="m-0 font-serif italic text-[15px] sm:text-[18px]" style={{ color: UI_ROLE_HEX, opacity: 0.8 }}>«{def.text}»</p>}
        {view.voice && !view.word && <SubtitleLine name={view.voiceName} color={view.voiceColor} text={view.voice} />}
        {askSugar && (
          <button
            type="button"
            data-testid="ending-sugar"
            onPointerDown={() => controller.input.setVirtualInteract(true)}
            onPointerUp={() => controller.input.setVirtualInteract(false)}
            onPointerLeave={() => controller.input.setVirtualInteract(false)}
            className="min-h-[44px] px-4 bg-transparent border border-current text-[15px] cursor-pointer"
            style={{ color: UI_ROLE_HEX }}
          >
            [E] mantén · {PLATE_SCENES.sugar.prompt}
          </button>
        )}
      </div>
    </div>
  );
};
