import React, { useEffect, useState } from 'react';
import type { HudSnapshot, WeaponId } from '../core/types';
import {
  attachGlobalInputDeviceListeners,
  deviceKindToGlyphMode,
  globalInputDeviceTracker,
  type InputDeviceKind,
} from '../engine/input/inputDeviceTracker';
import { BUILD_CHIPS_MAX, HUD_TOP_STRIP } from '../data/hudLayout';
import { Minimap } from './Minimap';
import { StageMinimap } from './StageMinimap';
import { CleanHud, isHudInCombat } from './hud/CleanHud';
import { CoopDoorVoteBar } from './hud/CoopDoorVoteBar';
import { type InteractionPromptActions, InteractionPrompts } from './hud/InteractionPrompts';
import { MobileCompactHud } from './hud/MobileCompactHud';
import { PlayerVitalsPanel } from './hud/PlayerVitalsPanel';
import { RelicBuildBar } from './hud/RelicBuildBar';
import { RelicPickupBanner } from './hud/RelicPickupBanner';
import { BuildChipRow } from './hud/BuildChipRow';
import { DecisionHudAndModal } from './hud/DecisionHudAndModal';
import type { DecisionActionPayload } from '../core/controller/controllerDecisions';
import { StageHeaderBar } from './hud/StageHeaderBar';
import { VoiceSubtitle } from './hud/VoiceSubtitle';
import { TelemetryAndControls } from './hud/TelemetryAndControls';
import { WeaponSlotsBar } from './hud/WeaponSlotsBar';
import { useHudMode } from './hud/useScreenClarity';
import { DiegeticCueOverlay } from './DiegeticCueOverlay';
import { computeHudChromeOpacity } from '../systems/crucibleHudLogic';
import type { MobileLayoutState } from './mobile/viewportLayout';

interface GameHudProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  mobileLayout: MobileLayoutState;
  buildDrawerOpen: boolean;
  onToggleBuildDrawer: () => void;
  onToggleRouteMap: () => void;
  onVoteDoor: (doorId: string) => void;
  onSelectWeapon: (weapon: WeaponId) => void;
  onMelee: () => void;
  onAbility: () => void;
  onClassSkill: () => void;
  promptActions: InteractionPromptActions;
  onToggleMute: () => void;
  onToggleMusicMute: () => void;
  onPause: () => void;
  onDecisionAction?: (action: DecisionActionPayload) => void;
}

const TOP_STRIP_STYLE = { maxHeight: `min(${HUD_TOP_STRIP.maxPx}px, ${HUD_TOP_STRIP.maxViewportRatio * 100}vh)` };

/**
 * Por defecto, `CleanHud`: casi nada en pantalla. El HUD completo es un ajuste para quien quiera todos los datos:
 * - Móvil/táctil: franja superior ultracompacta de una sola fila (MobileCompactHud).
 * - Escritorio: HP //, MP //, DSH //, Mascota, [TAB]/[M], Barra de Jefe/Sector, Telemetría, Minimapa y Ranuras de Arma.
 */
export const GameHud: React.FC<GameHudProps> = ({
  hud,
  showTouchControls,
  mobileLayout,
  buildDrawerOpen,
  onToggleBuildDrawer,
  onToggleRouteMap,
  onVoteDoor,
  onSelectWeapon,
  onMelee,
  onAbility,
  onClassSkill,
  promptActions,
  onToggleMute,
  onToggleMusicMute,
  onPause,
  onDecisionAction,
}) => {
  const [trackedDevice, setTrackedDevice] = useState<InputDeviceKind>(() => globalInputDeviceTracker.getDevice());
  useEffect(() => {
    const detach = attachGlobalInputDeviceListeners();
    const unsub = globalInputDeviceTracker.subscribe(setTrackedDevice);
    return () => {
      unsub();
      detach();
    };
  }, []);
  const inputMode = showTouchControls ? 'touch' : deviceKindToGlyphMode(trackedDevice);

  const hudMode = useHudMode();

  if (hudMode === 'clean') {
    return (
      <>
        <CleanHud hud={hud} mobileLayout={mobileLayout} inputMode={inputMode} actions={promptActions} onVoteDoor={onVoteDoor} />
        {hud.decisions?.activeModal && (
          <DecisionHudAndModal decisions={hud.decisions} activeWeapon={hud.activeWeapon} onDecisionAction={onDecisionAction} />
        )}
      </>
    );
  }

  if (mobileLayout.isMobileCompactHud) {
    return (
      <>
        <MobileCompactHud
          hud={hud}
          mobileLayout={mobileLayout}
          showTouchControls={showTouchControls}
          onToggleBuildDrawer={onToggleBuildDrawer}
          onVoteDoor={onVoteDoor}
          actions={promptActions}
          onToggleMute={onToggleMute}
          onPause={onPause}
        />
        <DiegeticCueOverlay cue={hud.decisions?.onboardingCue} inputMode={inputMode} />
        <VoiceSubtitle hud={hud} mobileLayout={mobileLayout} hudMode="full" />
        {hud.decisions?.activeModal && (
          <DecisionHudAndModal
            decisions={hud.decisions}
            activeWeapon={hud.activeWeapon}
            onDecisionAction={onDecisionAction}
          />
        )}
      </>
    );
  }

  const bossActive = Boolean(hud.boss);
  const inCombat = isHudInCombat(hud);
  const chromeOpacity = computeHudChromeOpacity(inCombat, bossActive);
  const backbone = hud.decisions?.worldBackbone;
  const crucible = backbone?.crucibleEndgame;

  return (
  <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-3.5 crucible-hud-safe-frame select-none">
    <VoiceSubtitle hud={hud} mobileLayout={mobileLayout} hudMode="full" />
    {/* Barra superior */}
    <div className="flex items-start justify-between gap-1.5 sm:gap-3">
      {/* Arriba-Izquierda: Vida, Maná, Calor y una sola fila con el estado de la build */}
      <div className="flex flex-col gap-1.5 shrink-0">
        <PlayerVitalsPanel
          hp={hud.hp}
          maxHp={hud.maxHp}
          trailHp={hud.trailHp}
          mana={hud.mana}
          maxMana={hud.maxMana}
          lowManaFlash={hud.lowManaFlash}
          dashReadyPct={hud.dashReadyPct}
          triggerHeatRatio={hud.decisions?.triggerHeatRatio ?? 0}
          playerFrozen={hud.playerFrozen}
          playerPoisoned={hud.playerPoisoned}
          pet={hud.pet}
        />
        <div className="crucible-chrome-dim" style={{ opacity: chromeOpacity }}>
          <RelicBuildBar
            relics={hud.relics}
            tagSynergies={hud.tagSynergies}
            activeSynergiesCount={hud.activeSynergies.length}
            rpgLevel={hud.rpg?.level ?? 1}
            unspentPoints={hud.rpg?.unspentPoints ?? 0}
            skillPointsAvailable={hud.rpg?.skillPointsAvailable ?? 0}
            drawerOpen={buildDrawerOpen}
            onToggleDrawer={onToggleBuildDrawer}
            onToggleRouteMap={onToggleRouteMap}
            onTacticalPing={onDecisionAction ? () => onDecisionAction({ kind: 'tactical_ping' }) : undefined}
          />
        </div>
        <BuildChipRow
          synergies={hud.runSynergies}
          decisions={hud.decisions}
          hp={hud.hp}
          max={BUILD_CHIPS_MAX.desktop}
          onOpenInspector={onToggleBuildDrawer}
        />
        <DecisionHudAndModal
          decisions={hud.decisions}
          activeWeapon={hud.activeWeapon}
          onDecisionAction={onDecisionAction}
        />
      </div>

      {/* Arriba-Centro: Teatro (Jefe con muescas de fase o Sector + Presión Grieta) */}
      <div className="flex flex-col items-center gap-1.5 max-w-[138px] sm:max-w-[440px] flex-1 min-w-0">
        {/* Los avisos viven en la franja superior: nunca llegan al héroe, que está en el centro */}
        <div data-testid="hud-top-strip" className="w-full flex flex-col items-center gap-1.5 overflow-hidden" style={TOP_STRIP_STYLE}>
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
            riskSkulls={hud.riskSkulls}
            secretWallFound={hud.secretWallFound}
            stageMinimap={hud.stageMinimap}
            bossStatus={hud.decisions?.bossStatus}
            riftPressure={crucible?.riftPressure ?? 0}
            corruptedSectorActive={Boolean(crucible?.activeSectorCorruption && !crucible.activeSectorCorruption.purified)}
          />

          {/* Aviso compacto no bloqueante de subida de nivel RPG */}
          {hud.rpg?.levelUpBanner && (
            <button
              type="button"
              data-testid="rpg-levelup-banner"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleBuildDrawer();
              }}
              className="pointer-events-auto y2k-cut-sm px-3 py-1 bg-[#1b170b]/95 border border-[#fde047] font-mono text-[11px] font-extrabold uppercase tracking-wider text-[#fde047] shadow-lg cursor-pointer"
            >
              ▲ NIVEL {hud.rpg.levelUpBanner.level} · +{hud.rpg.levelUpBanner.pointsGained} ATR · +1 HAB [TAB]
            </button>
          )}

          <RelicPickupBanner banner={hud.relicBanner} />
        </div>

        <CoopDoorVoteBar hud={hud} onVoteDoor={onVoteDoor} />
        <InteractionPrompts hud={hud} actions={promptActions} variant="boxed" />
      </div>

      {/* Arriba-Derecha: Economía, Eco, Controles y Minimapa */}
      <div className="flex flex-col items-end gap-2 shrink-0">
        <TelemetryAndControls
          gold={hud.gold}
          shards={hud.shards}
          securedShards={backbone?.securedShards ?? 0}
          recoveryEchoActive={Boolean(backbone?.recoveryEcho)}
          chromeOpacity={chromeOpacity}
          curses={hud.curses}
          score={hud.score}
          combo={hud.combo}
          muted={hud.muted}
          musicMuted={hud.musicMuted}
          onToggleMute={onToggleMute}
          onToggleMusicMute={onToggleMusicMute}
          onPause={onPause}
        />

        <div
          className="hidden sm:flex flex-col items-end gap-1.5 crucible-chrome-dim"
          style={{ opacity: chromeOpacity }}
        >
          {hud.stageMinimap && <StageMinimap stage={hud.stageMinimap} />}
          <Minimap hud={hud} />
        </div>
      </div>
    </div>

    {/* Barra inferior de escritorio: Dock de Acción (Armas + Tags + Parry/Dash/Q/C + Mapa/Ping) */}
    {!showTouchControls && (
      <WeaponSlotsBar
        unlockedWeapons={hud.unlockedWeapons}
        activeWeapon={hud.activeWeapon}
        weaponLevels={hud.weaponLevels}
        weaponAmmo={hud.weaponAmmo}
        weaponChargePct={hud.weaponChargePct ?? 0}
        dashReadyPct={hud.dashReadyPct}
        meleeReadyPct={hud.meleeReadyPct}
        abilityReadyPct={hud.abilityReadyPct}
        hyperReflexActive={hud.hyperReflexActive}
        inputMode={inputMode}
        activeWeaponFantasyTags={hud.decisions?.activeWeaponFantasyTags}
        activeModulatorLabel={hud.decisions?.activeModulatorLabel}
        classSkillName={hud.rpg?.classActiveSkillName}
        classSkillGlyph={hud.rpg?.classGlyph}
        classSkillColor={hud.rpg?.classAccentColor}
        classSkillReadyPct={hud.rpg?.classSkillReadyPct ?? 1}
        classSkillManaCost={hud.rpg?.classActiveSkillManaCost ?? 22}
        classBuffReadyLabel={hud.rpg?.classBuffReadyLabel}
        classShieldCharges={hud.rpg?.classShieldCharges ?? 0}
        onSelectWeapon={onSelectWeapon}
        onMelee={onMelee}
        onAbility={onAbility}
        onClassSkill={onClassSkill}
        onToggleMap={onToggleRouteMap}
        onTacticalPing={onDecisionAction ? () => onDecisionAction({ kind: 'tactical_ping' }) : undefined}
      />
    )}
    <DiegeticCueOverlay cue={hud.decisions?.onboardingCue} inputMode={inputMode} />
  </div>
  );
};
