import React from 'react';
import type { HudSnapshot, WeaponId } from '../core/types';
import { Minimap } from './Minimap';
import { InteractionPrompts } from './hud/InteractionPrompts';
import { PlayerVitalsPanel } from './hud/PlayerVitalsPanel';
import { RelicBuildBar } from './hud/RelicBuildBar';
import { RelicPickupBanner } from './hud/RelicPickupBanner';
import { StageHeaderBar } from './hud/StageHeaderBar';
import { TelemetryAndControls } from './hud/TelemetryAndControls';
import { WeaponSlotsBar } from './hud/WeaponSlotsBar';

interface GameHudProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  onSelectWeapon: (weapon: WeaponId) => void;
  onMelee: () => void;
  onAbility: () => void;
  onOpenAltar: () => void;
  onSpinGashapon: () => void;
  onStartChallenge: () => void;
  onOpenNpc: () => void;
  onInteractWeaponDrop: () => void;
  onToggleMute: () => void;
  onToggleMusicMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

/**
 * HUD táctico estilo Halo CE (Escala de grises + Azules tácticos + Morados/Púrpuras):
 * - Arriba-Izquierda: Vida, Maná (azul eléctrico), Dash (plata-azul), Pulso [C] (violeta), Reliquias/Sinergias y Mascota.
 * - Arriba-Centro: Barra de Jefe o estado de etapa/bioma + banner de reliquia/sinergia + acciones contextuales.
 * - Arriba-Derecha: Oro, Maldiciones, Puntos, Controles y Minimapa.
 * - Abajo (escritorio): 2 Ranuras de Arma [1]/[2] con nivel de forja, Espada y Pulso.
 */
export const GameHud: React.FC<GameHudProps> = ({
  hud,
  showTouchControls,
  onSelectWeapon,
  onMelee,
  onAbility,
  onOpenAltar,
  onSpinGashapon,
  onStartChallenge,
  onOpenNpc,
  onInteractWeaponDrop,
  onToggleMute,
  onToggleMusicMute,
  onPause,
}) => (
  <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-3.5 select-none">
    {/* Barra superior */}
    <div className="flex items-start justify-between gap-1.5 sm:gap-3">
      {/* Arriba-Izquierda: Vida, Maná, Dash, Pulso, Reliquias/Sinergias y Mascota */}
      <div className="flex flex-col gap-1.5 shrink-0">
        <PlayerVitalsPanel
          hp={hud.hp}
          maxHp={hud.maxHp}
          trailHp={hud.trailHp}
          mana={hud.mana}
          maxMana={hud.maxMana}
          lowManaFlash={hud.lowManaFlash}
          dashReadyPct={hud.dashReadyPct}
          abilityReadyPct={hud.abilityReadyPct}
          hyperReflexActive={hud.hyperReflexActive}
          playerFrozen={hud.playerFrozen}
          playerPoisoned={hud.playerPoisoned}
          activeSynergies={hud.activeSynergies}
          pet={hud.pet}
        />
        <RelicBuildBar relics={hud.relics} tagSynergies={hud.tagSynergies} />
      </div>

      {/* Arriba-Centro: Jefe o Encabezado + Banner de Reliquia/Sinergia + Acciones Contextuales */}
      <div className="flex flex-col items-center gap-1.5 max-w-[138px] sm:max-w-[420px] flex-1 min-w-0">
        <StageHeaderBar
          boss={hud.boss}
          roomMutator={hud.roomMutator}
          isBonusRoom={hud.isBonusRoom}
          challengeState={hud.challengeState}
          challengeWave={hud.challengeWave}
          challengeTotalWaves={hud.challengeTotalWaves}
          floorNumber={hud.floorNumber}
          roomInStage={hud.roomInStage}
          roomsInCurrentStage={hud.roomsInCurrentStage}
          isEliteRoom={hud.isEliteRoom}
          sanctuaryStations={hud.sanctuaryStations}
          roomCleared={hud.roomCleared}
          exitDirection={hud.exitDirection}
          enemiesRemaining={hud.enemiesRemaining}
          biomeName={hud.biomeName}
          activeAestheticLabel={hud.activeAestheticLabel}
        />

        <RelicPickupBanner banner={hud.relicBanner} />

        <InteractionPrompts
          phase={hud.phase}
          gold={hud.gold}
          nearGashapon={hud.nearGashapon}
          gashaponUsesLeft={hud.gashaponUsesLeft}
          gashaponCost={hud.gashaponCost}
          nearBonusAltar={hud.nearBonusAltar}
          nearChallengeObelisk={hud.nearChallengeObelisk}
          nearNpc={hud.nearNpc}
          npcUsesLeft={hud.npcUsesLeft}
          nearWeaponDrop={hud.nearWeaponDrop}
          unlockedWeaponsCount={hud.unlockedWeapons.length}
          gashaponMessage={hud.gashaponMessage}
          onSpinGashapon={onSpinGashapon}
          onOpenAltar={onOpenAltar}
          onStartChallenge={onStartChallenge}
          onOpenNpc={onOpenNpc}
          onInteractWeaponDrop={onInteractWeaponDrop}
        />
      </div>

      {/* Arriba-Derecha: Oro, Maldiciones, Puntos, Controles y Minimapa */}
      <div className="flex flex-col items-end gap-2 shrink-0">
        <TelemetryAndControls
          gold={hud.gold}
          curses={hud.curses}
          score={hud.score}
          combo={hud.combo}
          muted={hud.muted}
          musicMuted={hud.musicMuted}
          onToggleMute={onToggleMute}
          onToggleMusicMute={onToggleMusicMute}
          onPause={onPause}
        />

        <div className="hidden sm:block">
          <Minimap hud={hud} />
        </div>
      </div>
    </div>

    {/* Barra inferior de escritorio: 2 Ranuras de Arma + Espada + Pulso */}
    {!showTouchControls && (
      <WeaponSlotsBar
        unlockedWeapons={hud.unlockedWeapons}
        activeWeapon={hud.activeWeapon}
        weaponLevels={hud.weaponLevels}
        meleeReadyPct={hud.meleeReadyPct}
        abilityReadyPct={hud.abilityReadyPct}
        hyperReflexActive={hud.hyperReflexActive}
        onSelectWeapon={onSelectWeapon}
        onMelee={onMelee}
        onAbility={onAbility}
      />
    )}
  </div>
);
