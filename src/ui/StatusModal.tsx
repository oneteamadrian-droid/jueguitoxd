import React, { useEffect, useRef, useState } from 'react';
import { loadPlayerName } from '../core/outfits';
import type { HudSnapshot } from '../core/types';
import { registerModalNav } from '../engine/input/gamepadNavigation';
import { getReduceMotionPreference } from '../systems/atmosphereAndCamera';
import { ShareSeedButton } from './ShareSeedButton';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onSaveAndExit?: () => void;
  onRestart: () => void;
  onReturnToHub?: () => void;
  onReturnToTitle: () => void;
  onOpenCodex: () => void;
  /** Two on this machine: the second one leaves and the game goes on. */
  onContinueSolo?: () => void;
  /** The shared settings panel. In the pause it has a page of its own. */
  settings: React.ReactNode;
}

interface EntryProps {
  label: string;
  detail?: string;
  testId?: string;
  first?: boolean;
  onClick: () => void;
}

/** One line of the menu, written like the ones of the title. */
const Entry: React.FC<EntryProps> = ({ label, detail, testId, first, onClick }) => (
  <button type="button" data-testid={testId} autoFocus={first} onClick={onClick} className={`menu-line ${first ? 'menu-line-first' : ''}`}>
    <span className="block">{label}</span>
    {detail && <span className="menu-line-detail">{detail}</span>}
  </button>
);

/** What they will find on him: the plate he wrote his name on, and where. */
const FallenPlate: React.FC<{ hud: HudSnapshot }> = ({ hud }) => (
  <div data-testid="fallen-plate" className="dog-tag" aria-label="Tu placa">
    <span className="dog-tag-hole" aria-hidden="true" />
    <p className="dog-tag-name">{loadPlayerName().trim() || 'Tres'}</p>
    <p>{hud.biomeName}</p>
    <p>Sala {hud.roomInStage || 1}</p>
  </div>
);

export const StatusModal: React.FC<StatusModalProps> = ({
  hud, onResume, onSaveAndExit, onRestart, onReturnToHub, onReturnToTitle, onOpenCodex, onContinueSolo, settings,
}) => {
  const isGameOver = hud.phase === 'gameover';
  const [inSettings, setInSettings] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<() => void>(() => undefined);
  closeRef.current = () => {
    if (isGameOver) return;
    if (inSettings) setInSettings(false);
    else onResume();
  };
  useEffect(() => registerModalNav({
    id: isGameOver ? 'gameover-modal' : inSettings ? 'pause-settings' : 'pause-modal',
    getContainer: () => cardRef.current,
    onClose: () => closeRef.current(),
  }), [isGameOver, inSettings]);
  // Escape leaves the page of settings before it leaves the pause.
  useEffect(() => {
    if (!inSettings) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.code !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setInSettings(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [inSettings]);
  // The screen lets the hero hit the floor first (`HERO_FALL_SEC`). It already works while it is not visible.
  useEffect(() => {
    if (!isGameOver || getReduceMotionPreference()) return;
    backdropRef.current?.animate?.([{ opacity: 0 }, { opacity: 0, offset: 0.75 }, { opacity: 1 }], { duration: 1200 });
  }, [isGameOver]);
  const canSaveAndExit = !isGameOver && hud.multiplayerMode === 'solo' && Boolean(hud.stageMinimap) && Boolean(onSaveAndExit);
  const inAmarra = Boolean(hud.hub);
  const padLost = isGameOver ? null : hud.padLost ?? null;
  const roomHasLivingEnemies = hud.enemiesRemaining > 0 && !hud.roomCleared;

  return (
    <div
      ref={backdropRef}
      data-testid={isGameOver ? 'gameover-modal' : 'pause-modal'}
      className={`fixed inset-0 z-30 select-none overflow-y-auto safe-overlay-scroll ${isGameOver ? 'fallen-backdrop' : 'pause-backdrop'}`}
    >
      <div
        ref={cardRef}
        data-gamepad-nav-root="true"
        className="min-h-full flex flex-col justify-center gap-6 py-8 box-border"
        style={{ paddingLeft: 'max(7.5vw, calc(var(--safe-left) + 20px))', paddingRight: 'max(24px, var(--safe-right))' }}
      >
        {isGameOver ? (
          <header className="flex flex-col items-start gap-5">
            <FallenPlate hud={hud} />
            {hud.defeatReason && <p className="m-0 max-w-md text-[17px] text-[#c7bfae]">{hud.defeatReason}</p>}
          </header>
        ) : (
          <header>
            <h2 className="m-0 font-display text-[clamp(28px,6vh,46px)] tracking-[0.12em] leading-none text-[#ece3cf]">{inSettings ? 'Ajustes' : 'Pausa'}</h2>
            {!inSettings && !padLost && <p className="m-0 mt-2 text-[15px] text-[#a58a5c]">{inAmarra ? 'Amarra' : hud.biomeName}</p>}
            {!inSettings && padLost && (
              <p data-testid="pad-lost-notice" role="alert" className="m-0 mt-2 text-[17px] text-[#f6e7a8]">{`Mando ${padLost} desconectado`}</p>
            )}
          </header>
        )}

        {inSettings ? (
          <div className="w-full max-w-md flex flex-col gap-3">
            {settings}
            <Entry label="Volver" testId="close-pause-settings" onClick={() => setInSettings(false)} />
          </div>
        ) : (
          <div className="flex flex-wrap items-start gap-x-20 gap-y-8">
            <nav aria-label={isGameOver ? 'Has caído' : 'Pausa'} className="flex flex-col items-start">
              {isGameOver ? (
                <>
                  {onReturnToHub && <Entry first label="Volver a Amarra" testId="return-to-hub-button" onClick={onReturnToHub} />}
                  <Entry first={!onReturnToHub} label="Salir otra vez" detail="La misma salida, desde el principio" onClick={onRestart} />
                </>
              ) : (
                <>
                  {padLost !== 'J2' && <Entry first label="Seguir" detail={padLost ? 'J1 sigue con teclado y ratón' : undefined} onClick={onResume} />}
                  {hud.multiplayerMode === 'local' && onContinueSolo && (
                    <Entry first={padLost === 'J2'} label="Continuar en solitario" detail="J2 se va y la partida sigue" testId="continue-solo-button" onClick={onContinueSolo} />
                  )}
                  <Entry label="Ajustes" testId="open-pause-settings" onClick={() => setInSettings(true)} />
                  {canSaveAndExit && (
                    <Entry
                      label="Guardar y salir"
                      detail={roomHasLivingEnemies ? 'Volverás al principio de esta sala' : undefined}
                      testId="save-and-exit-button"
                      onClick={() => onSaveAndExit?.()}
                    />
                  )}
                  {!inAmarra && onReturnToHub && <Entry label="Volver a Amarra" testId="return-to-hub-button" onClick={onReturnToHub} />}
                  {!inAmarra && <Entry label="Empezar la salida de nuevo" onClick={onRestart} />}
                </>
              )}
              <Entry label="Códice" onClick={onOpenCodex} />
              <Entry label="Menú principal" onClick={onReturnToTitle} />
              <div className="mt-4">
                <ShareSeedButton
                  seed={hud.seed}
                  score={isGameOver ? hud.score : undefined}
                  room={isGameOver ? hud.roomNumber : undefined}
                  label={isGameOver ? 'Retar a alguien' : 'Compartir esta salida'}
                />
              </div>
            </nav>

            <section aria-label="Lo que llevas" className="max-w-sm text-[15px] text-[#b5afa2]">
              <h3 className="m-0 mb-2 text-[15px] font-normal text-[#a58a5c]">{isGameOver ? 'Lo que llevabas' : 'Lo que llevas'}</h3>
              <p className="m-0">{hud.gold} de oro{hud.curses > 0 ? `, ${hud.curses === 1 ? 'una maldición' : `${hud.curses} maldiciones`}` : ''}</p>
              {hud.appliedUpgrades.length > 0 && (
                <ul className="m-0 mt-2 p-0 list-none columns-1 sm:columns-2 gap-x-8">
                  {hud.appliedUpgrades.map((name, i) => <li key={`${name}-${i}`} className="py-0.5">{name}</li>)}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
