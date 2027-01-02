import React, { useEffect, useState } from 'react';
import type { GameController } from '../core/GameController';
import type { PadPairing } from '../core/controller/localCoop';
import { useModalNav } from './useGamepadUi';

const PAD_POLL_MS = 500;

const samePads = (a: PadPairing, b: PadPairing): boolean => a.p1 === b.p1 && a.p2 === b.p2;
const nameOf = (pad: number | null): string => (pad === null ? 'Teclado y ratón' : `Mando ${pad + 1}`);

/** Browsers hide a pad until a button is pressed on it, so the list is asked for while the panel is open. */
function usePadPairings(controller: GameController): PadPairing[] {
  const [pairings, setPairings] = useState(() => controller.listPadPairings());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = controller.listPadPairings();
      setPairings((last) => (last.length === next.length && last.every((p, i) => samePads(p, next[i])) ? last : next));
    }, PAD_POLL_MS);
    return () => window.clearInterval(timer);
  }, [controller]);
  return pairings;
}

interface LocalCoopPanelProps {
  controller: GameController;
  /** Both are already in: the panel changes pads or says goodbye. */
  playing: boolean;
  onClose: () => void;
  /** From the title: the other way of playing with somebody. */
  onOpenOnline?: () => void;
}

/** Who holds what, for two people on this machine. The title and Amarra open the same one. */
export const LocalCoopPanel: React.FC<LocalCoopPanelProps> = ({ controller, playing, onClose, onOpenOnline }) => {
  const navRef = useModalNav('local-coop-panel', onClose);
  const pairings = usePadPairings(controller);
  const [chosen, setChosen] = useState<PadPairing | null>(() => controller.getPadPairing());
  const at = chosen ? pairings.findIndex((p) => samePads(p, chosen)) : 0;
  const pads = pairings[Math.max(0, at)] ?? null;

  const swap = (): void => {
    const next = pairings[(Math.max(0, at) + 1) % pairings.length];
    if (playing && !controller.setPadPairing(next)) return;
    setChosen(next);
  };
  const start = (): void => {
    controller.audio.unlock();
    if (pads && controller.startLocalCoop(pads)) onClose();
  };
  const leave = (): void => {
    controller.continueSolo();
    onClose();
  };

  return (
    <div data-testid="local-coop-panel" className="fixed inset-0 z-[40] flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#05060b]/84">
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
        <div ref={navRef} data-gamepad-nav-root="true" className="crucible-modal-shell w-full max-w-sm p-5 my-auto shrink-0 text-[#ece3cf]">
          <h2 className="m-0 font-display font-semibold text-2xl">Mismo PC (2 jugadores)</h2>
          {pads ? (
            <dl className="my-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
              <dt className="text-[#c9973e]">J1</dt>
              <dd data-testid="local-coop-p1" className="m-0">{nameOf(pads.p1)}</dd>
              <dt className="text-[#c9973e]">J2</dt>
              <dd data-testid="local-coop-p2" className="m-0">{nameOf(pads.p2)}</dd>
            </dl>
          ) : (
            <p className="my-4 text-[15px] text-[#c7bfae]">Conecta un mando y pulsa cualquier botón. Hace falta uno para el segundo jugador.</p>
          )}
          <p className="m-0 mb-4 text-[13px] text-[#a39e93]">J1 elige las mejoras, las puertas y la historia. Lo que elige es para los dos.</p>
          <div className="flex flex-col gap-2">
            {!playing && (
              <button type="button" data-testid="local-coop-start" autoFocus disabled={!pads} onClick={start} className="y2k-btn-primary min-h-[46px] px-4 font-display font-semibold text-sm cursor-pointer disabled:opacity-50 disabled:cursor-default">
                Jugar juntos
              </button>
            )}
            {pairings.length > 1 && (
              <button type="button" data-testid="local-coop-swap" onClick={swap} className="y2k-btn-ghost min-h-[44px] px-4 text-sm font-semibold cursor-pointer">
                Cambiar mandos
              </button>
            )}
            {playing && (
              <button type="button" data-testid="local-coop-leave" onClick={leave} className="y2k-btn-ghost min-h-[44px] px-4 text-sm font-semibold cursor-pointer">
                Continuar en solitario
              </button>
            )}
            {onOpenOnline && (
              <button type="button" data-testid="open-online-coop" onClick={onOpenOnline} className="y2k-btn-ghost min-h-[44px] px-4 text-sm font-semibold cursor-pointer">
                Cada uno en su equipo (hasta cuatro)
              </button>
            )}
            <button type="button" data-testid="close-local-coop" onClick={onClose} className="y2k-btn-ghost min-h-[44px] px-4 text-sm font-semibold cursor-pointer">
              Volver
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
