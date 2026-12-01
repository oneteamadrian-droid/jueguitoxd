import { ENGINE_CONFIG } from './config';
import { shouldSpawnBonusSanctuary } from './RoomGenerator';
import { RunStateMachine } from './RunStateMachine';
import type { CharacterAppearance, GameEvents, HudSnapshot, RoomNpcKind, WeaponId } from './types';
import { World } from './World';
import { AudioEngine } from '../engine/AudioEngine';
import { Camera } from '../engine/Camera';
import { EventBus } from '../engine/EventBus';
import { GameLoop } from '../engine/GameLoop';
import { InputManager } from '../engine/InputManager';
import { generateSeedCode } from '../engine/SeededRng';
import { CanvasRenderer } from '../renderer/CanvasRenderer';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import { updateMovementSystem } from '../systems/MovementSystem';
import { updatePetSystem } from '../systems/PetSystem';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { updateWeaponSystem } from '../systems/WeaponSystem';

export type HudSubscriber = (snapshot: HudSnapshot) => void;

const BOSS_INTRO_DURATION = 1.9;

/**
 * Orchestrates the fixed-timestep GameLoop, World, Systems, Boss Intro presentation,
 * Multi-Aesthetic switcher, Sanctuary Gashapon/Challenge/Altar interactions,
 * EventBus, AudioEngine, Camera, InputManager, and CanvasRenderer.
 */
export class GameController {
  public readonly bus: EventBus<GameEvents>;
  public readonly fsm: RunStateMachine;
  public readonly world: World;
  public readonly camera: Camera;
  public readonly input: InputManager;
  public readonly audio: AudioEngine;
  public readonly loop: GameLoop;
  public readonly renderer: CanvasRenderer;

  private readonly canvas: HTMLCanvasElement;
  private readonly subscribers = new Set<HudSubscriber>();
  private hudThrottleTimer = 0;
  private lastHudKey = '';

  constructor(canvas: HTMLCanvasElement, initialSeed?: string) {
    this.canvas = canvas;
    this.bus = new EventBus<GameEvents>(3);
    this.fsm = new RunStateMachine(this.bus, 'title');
    this.world = new World(this.bus, initialSeed);
    this.camera = new Camera();
    this.input = new InputManager();
    this.audio = new AudioEngine();
    this.renderer = new CanvasRenderer(canvas);

    this.camera.snapTo(this.world.room.width * 0.5, this.world.room.height * 0.5);

    this.bindAudioAndJuiceEvents();

    this.loop = new GameLoop(
      {
        onFixedUpdate: (fixedDt) => this.fixedUpdate(fixedDt),
        onVisualUpdate: (realDt) => this.visualUpdate(realDt),
        onRender: (alpha, realDt) => this.render(alpha, realDt),
      },
      {
        fixedDt: ENGINE_CONFIG.fixedDt,
        maxFrameDt: ENGINE_CONFIG.maxFrameDt,
        maxSubSteps: ENGINE_CONFIG.maxSubSteps,
      },
    );

    this.input.attach(
      canvas,
      (code) => {
        this.audio.unlock();
        this.handleShortcut(code);
      },
      (dir) => {
        if (this.fsm.is('playing')) {
          this.cycleWeapon(dir);
        }
      },
    );
    canvas.addEventListener('pointerdown', this.handleFirstUserGesture, { passive: true });
    this.loop.start();
    this.emitHudNow();
  }

  private readonly handleFirstUserGesture = (): void => {
    this.audio.unlock();
  };

  public subscribe(listener: HudSubscriber): () => void {
    this.subscribers.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.subscribers.delete(listener);
    };
  }

  public getSnapshot(): HudSnapshot {
    return this.world.buildHudSnapshot(
      this.fsm.phase,
      this.audio.isMuted,
      this.loop.tickCount,
      this.audio.isMusicMuted,
    );
  }

  public setCharacterAppearance(next: CharacterAppearance): void {
    this.world.setCharacterAppearance(next);
    this.emitHudNow();
  }

  public startNewRun(
    seed?: string,
    fromUserGesture = true,
    startingRoom = 1,
    startInBonusRoom = false,
    forcedNpc?: RoomNpcKind,
    startWithTwoWeapons = false,
  ): void {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.world.resetRun(seed ?? this.world.seed, false, startingRoom, startInBonusRoom, forcedNpc, startWithTwoWeapons);
    this.camera.snapTo(this.world.player.x, this.world.player.y);

    if (this.world.room.isBossRoom && this.world.getLivingBoss()) {
      this.enterBossIntro();
    } else {
      this.fsm.forceSet('playing');
      this.syncSoundtrack();
    }
    this.blurActiveElement();
    this.emitHudNow();
  }

  private enterBossIntro(): void {
    this.world.bossIntroTimer = BOSS_INTRO_DURATION;
    this.audio.setMusicState('paused', this.world.room.biomeId, false);
    this.audio.playBossIntroStinger();
    this.input.clearAll();
    this.fsm.forceSet('boss_intro');
    this.emitHudNow();
  }

  public skipBossIntro(): void {
    if (!this.fsm.is('boss_intro')) return;
    this.world.bossIntroTimer = 0;
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.fsm.transition('playing');
    this.syncSoundtrack();
    this.blurActiveElement();
    this.emitHudNow();
  }

  public switchWeapon(weapon: WeaponId): void {
    if (!this.fsm.is('playing')) return;
    if (this.world.switchWeapon(weapon)) {
      this.audio.playWeaponSwitch();
      this.emitHudNow();
    }
  }

  public cycleWeapon(dir: 1 | -1): void {
    if (!this.fsm.is('playing')) return;
    if (this.world.player.unlockedWeapons.length <= 1) return;
    this.world.cycleWeapon(dir);
    this.audio.playWeaponSwitch();
    this.emitHudNow();
  }

  public triggerMelee(): void {
    if (!this.fsm.is('playing')) return;
    this.audio.unlock();
    this.input.triggerVirtualMelee();
  }

  public triggerAbility(): void {
    if (!this.fsm.is('playing')) return;
    this.audio.unlock();
    this.input.triggerVirtualAbility();
  }

  public spinGashapon(): void {
    if (!this.fsm.is('playing')) return;
    if (!this.world.isNearGashapon()) return;
    this.audio.unlock();
    const res = this.world.spinGashapon();
    if (res.needsWeaponSwap) {
      this.input.clearAll();
      this.fsm.transition('upgrade');
    }
    this.blurActiveElement();
    this.emitHudNow();
  }

  public startChallengeWaves(): void {
    if (!this.fsm.is('playing')) return;
    if (!this.world.isNearChallengeObelisk()) return;
    this.audio.unlock();
    if (this.world.startChallengeWaves()) {
      this.audio.playBossIntroStinger();
      this.audio.setMusicState('combat', this.world.room.biomeId, false);
      this.camera.addTrauma(0.35);
      this.blurActiveElement();
      this.emitHudNow();
    }
  }

  public openBonusAltar(): void {
    if (!this.fsm.is('playing')) return;
    if (!this.world.isNearBonusAltar()) return;
    this.audio.unlock();
    this.audio.playPickup();
    this.world.rollCursedPacts();
    this.input.clearAll();
    this.fsm.transition('upgrade');
    this.emitHudNow();
  }

  public openRoomNpc(): void {
    if (!this.fsm.is('playing')) return;
    if (!this.world.isNearNpc()) return;
    this.audio.unlock();
    if (this.world.openNpcOffers()) {
      this.audio.playPickup();
      this.input.clearAll();
      this.fsm.transition('upgrade');
      this.blurActiveElement();
      this.emitHudNow();
    }
  }

  public interactWeaponDrop(): void {
    if (!this.fsm.is('playing')) return;
    if (!this.world.isNearWeaponDrop()) return;
    this.audio.unlock();
    const res = this.world.interactWithWeaponDrop();
    this.audio.playPickup();
    if (res.needsSwap) {
      this.input.clearAll();
      this.fsm.transition('upgrade');
    }
    this.blurActiveElement();
    this.emitHudNow();
  }

  public replaceWeaponSlot(slotIndex: 0 | 1): void {
    if (!this.fsm.is('upgrade') || this.world.upgradeMode !== 'weapon_swap') return;
    this.audio.unlock();
    if (!this.world.replaceWeaponSlot(slotIndex)) return;
    this.audio.playWeaponSwitch();
    this.finishWeaponSwapTransition();
  }

  public declineWeaponOffer(): void {
    if (!this.fsm.is('upgrade') || this.world.upgradeMode !== 'weapon_swap') return;
    this.audio.unlock();
    if (!this.world.declineWeaponOffer()) return;
    this.audio.playPickup();
    this.finishWeaponSwapTransition();
  }

  private finishWeaponSwapTransition(): void {
    const shouldAdvanceStage = this.world.pendingAdvanceAfterWeaponSwap;
    this.world.pendingAdvanceAfterWeaponSwap = false;
    if (shouldAdvanceStage) {
      this.advanceAfterStagePerk();
      return;
    }
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.fsm.transition('playing');
    this.blurActiveElement();
    this.emitHudNow();
  }

  public rerollUpgrades(): void {
    if (!this.fsm.is('upgrade')) return;
    if (
      this.world.upgradeMode === 'blacksmith' ||
      this.world.upgradeMode === 'healer' ||
      this.world.upgradeMode === 'weapon_swap'
    ) {
      return;
    }
    this.audio.unlock();
    if (this.world.rerollUpgradeChoices()) {
      this.audio.playReroll();
      this.emitHudNow();
    }
  }

  public skipCursedPact(): void {
    if (!this.fsm.is('upgrade')) return;
    if (this.world.upgradeMode === 'weapon_swap') {
      this.declineWeaponOffer();
      return;
    }
    if (
      this.world.upgradeMode !== 'cursed_pact' &&
      this.world.upgradeMode !== 'blacksmith' &&
      this.world.upgradeMode !== 'healer'
    ) {
      return;
    }
    this.world.upgradeChoices = [];
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.fsm.transition('playing');
    this.blurActiveElement();
    this.emitHudNow();
  }

  public rerollSeed(): string {
    const next = generateSeedCode();
    this.setSeed(next);
    return next;
  }

  public setSeed(seed: string): void {
    const clean = seed.trim().toUpperCase().slice(0, 12);
    if (!clean) return;
    this.world.seed = clean;
    if (this.fsm.is('title')) {
      this.world.resetRun(clean, true);
    }
    this.emitHudNow();
  }

  public pause(): void {
    if (this.fsm.is('playing') || this.fsm.is('upgrade') || this.fsm.is('boss_intro')) {
      this.audio.setMusicState('paused', this.world.room.biomeId, false);
      this.input.clearAll();
      this.fsm.transition('paused');
      this.emitHudNow();
    }
  }

  public resume(): void {
    if (this.fsm.is('paused')) {
      this.audio.unlock();
      this.input.clearAll();
      this.loop.resetAccumulator();
      this.fsm.transition('playing');
      this.syncSoundtrack();
      this.blurActiveElement();
      this.emitHudNow();
    }
  }

  public returnToTitle(): void {
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.world.resetRun(this.world.seed, true);
    this.camera.snapTo(this.world.room.width * 0.5, this.world.room.height * 0.5);
    this.fsm.forceSet('title');
    this.audio.setMusicState('title', this.world.room.biomeId, false);
    this.emitHudNow();
  }

  public selectUpgrade(upgradeId: string): void {
    if (!this.fsm.is('upgrade')) return;
    const mode = this.world.upgradeMode;
    if (!this.world.applyUpgradeById(upgradeId)) return;
    this.audio.playPickup();

    if (mode === 'blacksmith' || mode === 'healer') {
      if (this.world.upgradeChoices.length === 0) {
        this.input.clearAll();
        this.loop.resetAccumulator();
        this.fsm.transition('playing');
        this.blurActiveElement();
      }
      this.emitHudNow();
      return;
    }

    if (mode === 'cursed_pact') {
      this.input.clearAll();
      this.loop.resetAccumulator();
      this.fsm.transition('playing');
      this.blurActiveElement();
      this.emitHudNow();
      return;
    }

    // If Boss reward offered a weapon while player already carries 2 weapons -> open weapon_swap modal!
    if (this.world.pendingWeaponOffer && this.world.upgradeMode === 'weapon_swap') {
      this.emitHudNow();
      return;
    }

    this.advanceAfterStagePerk();
  }

  private advanceAfterStagePerk(): void {
    const spawnSanctuary = shouldSpawnBonusSanctuary(this.world.seed, this.world.room.floorNumber);
    if (spawnSanctuary) {
      this.world.loadBonusRoom();
    } else {
      this.world.loadNextCombatRoom();
    }
    this.camera.snapTo(this.world.player.x, this.world.player.y);
    this.input.clearAll();
    this.loop.resetAccumulator();
    if (!spawnSanctuary && this.world.room.isBossRoom && this.world.getLivingBoss()) {
      this.enterBossIntro();
    } else {
      this.fsm.transition('playing');
      this.syncSoundtrack();
      this.blurActiveElement();
      this.emitHudNow();
    }
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHudNow();
  }

  public toggleMusicMute(): void {
    this.audio.unlock();
    this.audio.toggleMusicMute();
    this.emitHudNow();
  }

  public setMusicDucking(ducked: boolean): void {
    this.audio.setMusicDucking(ducked);
  }

  public destroy(): void {
    this.audio.stopAllMusic();
    this.canvas.removeEventListener('pointerdown', this.handleFirstUserGesture);
    this.loop.stop();
    this.input.detach();
    this.renderer.destroy();
    this.bus.clear();
    this.subscribers.clear();
  }

  private syncSoundtrack(): void {
    const biome = this.world.room.biomeId;
    if (this.fsm.is('title')) {
      this.audio.setMusicState('title', biome, false);
      return;
    }
    if (this.fsm.is('paused') || this.fsm.is('boss_intro')) {
      this.audio.setMusicState('paused', biome, false);
      return;
    }
    if (this.fsm.is('upgrade')) {
      this.audio.setMusicState('explore', biome, false);
      return;
    }
    if (this.fsm.is('playing')) {
      const boss = this.world.getLivingBoss();
      if (this.world.room.isBossRoom && boss) {
        this.audio.setMusicState('boss', biome, boss.bossPhase === 2);
      } else if (this.world.livingEnemyCount() > 0) {
        this.audio.setMusicState('combat', biome, false);
      } else {
        this.audio.setMusicState('explore', biome, false);
      }
      return;
    }
    this.audio.setMusicState('explore', biome, false);
  }

  private bindAudioAndJuiceEvents(): void {
    this.bus.on('shotFired', ({ weapon }) => {
      if (weapon === 'sniper') {
        this.audio.playSniperShot();
        this.camera.addTrauma(0.28);
      } else if (weapon === 'rocket') {
        this.audio.playRocketLaunch();
        this.camera.addTrauma(0.22);
      } else if (weapon === 'shotgun') {
        this.audio.playShotgunBlast();
        this.camera.addTrauma(0.26);
      } else if (weapon === 'plasma') {
        this.audio.playPlasmaZap();
        this.camera.addTrauma(0.14);
      } else {
        this.audio.playFlickShot();
        this.camera.addTrauma(0.08);
      }
    });

    this.bus.on('meleeSwung', ({ hits, deflected }) => {
      this.audio.playMeleeSlash(hits, deflected);
      if (deflected > 0) {
        this.loop.triggerHitstop(0.036);
        this.camera.addTrauma(0.28);
      } else if (hits > 0) {
        this.camera.addTrauma(0.22);
      } else {
        this.camera.addTrauma(0.06);
      }
    });

    this.bus.on('abilityUsed', () => {
      this.audio.playAbilityPulse();
      this.loop.triggerHitstop(0.045);
      this.camera.addTrauma(0.45);
    });

    this.bus.on('elementalReaction', () => {
      this.audio.playElementalReaction();
      this.loop.triggerHitstop(0.04);
      this.camera.addTrauma(0.36);
    });

    this.bus.on('gashaponSpun', ({ outcome }) => {
      this.audio.playGashaponSpin(outcome);
      this.camera.addTrauma(outcome === 'explode' ? 0.55 : outcome === 'jackpot' ? 0.25 : 0.1);
    });

    this.bus.on('lowMana', () => {
      this.audio.playLowMana();
    });

    this.bus.on('explosion', ({ kind }) => {
      this.audio.playExplosion(kind);
      if (kind === 'crate') {
        this.camera.addTrauma(0.14);
        return;
      }
      this.loop.triggerHitstop(kind === 'rocket' || kind === 'explosive' ? 0.05 : 0.03);
      this.camera.addTrauma(kind === 'rocket' || kind === 'explosive' ? 0.52 : 0.3);
    });

    this.bus.on('shieldBroken', () => {
      this.audio.playShieldBreak();
      this.camera.addTrauma(0.18);
    });

    this.bus.on('enemyFeint', ({ archetype }) => {
      if (this.fsm.is('playing')) {
        this.audio.playFeint(archetype);
      }
    });

    this.bus.on('enemyTelegraph', ({ archetype }) => {
      if (this.fsm.is('playing')) {
        this.audio.playTelegraph(archetype);
      }
    });

    this.bus.on('enemyAttack', ({ archetype, variant }) => {
      if (this.fsm.is('playing')) {
        this.audio.playEnemyAttack(archetype, variant);
        if (archetype === 'boss' || variant === 'wall_slam') {
          this.camera.addTrauma(variant === 'slam' ? 0.42 : 0.24);
        }
      }
    });

    this.bus.on('bossPhaseChanged', () => {
      this.audio.playBossPhaseChange();
      this.audio.setBossMusicIntensity(true);
      this.loop.triggerHitstop(0.06);
      this.camera.addTrauma(0.58);
    });

    this.bus.on('enemyHit', ({ isReflexCrit }) => {
      this.audio.playHit(this.world.combo, isReflexCrit);
      if (isReflexCrit) {
        this.loop.triggerHitstop(0.048);
        this.camera.addTrauma(0.32);
      } else {
        this.camera.addTrauma(0.08);
      }
    });

    this.bus.on('enemyKilled', ({ isBoss, isElite, archetype }) => {
      this.audio.playKill(isBoss, archetype, isElite);
      this.loop.triggerHitstop(isBoss ? 0.085 : isElite ? 0.06 : 0.042);
      this.camera.addTrauma(isBoss ? 0.72 : isElite ? 0.42 : 0.28);
      if (isBoss) {
        this.syncSoundtrack();
      }
    });

    this.bus.on('playerDashed', () => {
      this.audio.playDash();
      this.camera.addTrauma(0.14);
    });

    this.bus.on('playerDamaged', () => {
      this.audio.playPlayerHurt();
      this.loop.triggerHitstop(0.065);
      this.camera.addTrauma(0.55);
    });

    this.bus.on('pickupCollected', ({ kind }) => {
      this.audio.playPickup(kind);
    });

    this.bus.on('roomCleared', () => {
      this.audio.playRoomClear();
      this.syncSoundtrack();
    });
  }

  private handleShortcut(code: string): void {
    const phase = this.fsm.phase;
    if (phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startNewRun(undefined, true);
      }
      return;
    }

    if (phase === 'boss_intro') {
      if (code === 'Space' || code === 'Enter' || code === 'Escape') {
        this.skipBossIntro();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (phase === 'playing') {
      if (code === 'Escape' || code === 'KeyP') {
        this.pause();
      } else if (code === 'KeyR') {
        this.startNewRun(undefined, true);
      } else if (code === 'KeyE') {
        if (this.world.isNearBonusAltar()) {
          this.openBonusAltar();
        } else if (this.world.isNearGashapon()) {
          this.spinGashapon();
        } else if (this.world.isNearChallengeObelisk()) {
          this.startChallengeWaves();
        } else if (this.world.isNearNpc()) {
          this.openRoomNpc();
        } else if (this.world.isNearWeaponDrop()) {
          this.interactWeaponDrop();
        }
      } else if (code === 'Digit1') {
        if (this.world.switchWeaponSlot(0)) {
          this.audio.playWeaponSwitch();
          this.emitHudNow();
        }
      } else if (code === 'Digit2') {
        if (this.world.switchWeaponSlot(1)) {
          this.audio.playWeaponSwitch();
          this.emitHudNow();
        }
      } else if (code === 'KeyQ') {
        this.cycleWeapon(1);
      }
      return;
    }

    if (phase === 'paused') {
      if (code === 'Escape' || code === 'KeyP') {
        this.resume();
      } else if (code === 'KeyR') {
        this.startNewRun(undefined, true);
      }
      return;
    }

    if (phase === 'upgrade') {
      if (this.world.upgradeMode === 'weapon_swap') {
        if (code === 'Digit1') {
          this.replaceWeaponSlot(0);
        } else if (code === 'Digit2') {
          this.replaceWeaponSlot(1);
        } else if (code === 'Escape') {
          this.declineWeaponOffer();
        }
        return;
      }

      if (code === 'Digit1' && this.world.upgradeChoices[0]) {
        this.selectUpgrade(this.world.upgradeChoices[0].id);
      } else if (code === 'Digit2' && this.world.upgradeChoices[1]) {
        this.selectUpgrade(this.world.upgradeChoices[1].id);
      } else if (code === 'Digit3' && this.world.upgradeChoices[2]) {
        this.selectUpgrade(this.world.upgradeChoices[2].id);
      } else if (code === 'KeyR') {
        this.rerollUpgrades();
      } else if (
        code === 'Escape' &&
        (this.world.upgradeMode === 'cursed_pact' ||
          this.world.upgradeMode === 'blacksmith' ||
          this.world.upgradeMode === 'healer')
      ) {
        this.skipCursedPact();
      }
      return;
    }

    if (phase === 'gameover') {
      if (code === 'Enter' || code === 'Space' || code === 'KeyR') {
        this.startNewRun(undefined, true);
      }
    }
  }

  private fixedUpdate(fixedDt: number): void {
    const phase = this.fsm.phase;
    this.input.updateWorldPointer(
      this.camera.x,
      this.camera.y,
      this.renderer.viewportWidth,
      this.renderer.viewportHeight,
    );

    if (phase === 'title') {
      updateEnemyAISystem(this.world, this.input.pointer, fixedDt, true);
      this.input.endFixedStep();
      return;
    }

    if (phase === 'boss_intro') {
      this.world.bossIntroTimer = Math.max(0, this.world.bossIntroTimer - fixedDt);
      if (this.world.bossIntroTimer <= 0) {
        this.skipBossIntro();
      }
      this.input.endFixedStep();
      return;
    }

    if (phase !== 'playing') {
      this.input.endFixedStep();
      return;
    }

    this.input.tickBuffers(fixedDt);
    updateMovementSystem(this.world, this.input, fixedDt);
    updateWeaponSystem(this.world, this.input, fixedDt, (combo) => this.audio.playTrackTick(combo));
    updatePetSystem(this.world, fixedDt);
    updateEnemyAISystem(this.world, this.input.pointer, fixedDt, false);
    updateCollisionSystem(this.world, fixedDt);

    const livingBoss = this.world.getLivingBoss();
    if (livingBoss) {
      this.audio.setBossMusicIntensity(livingBoss.bossPhase === 2);
    }

    const outcome = updateProgressionSystem(this.world, fixedDt);
    // If completing a Challenge Obelisk offered a 3rd weapon while player holds 2 -> open weapon_swap!
    if (this.world.pendingWeaponOffer && this.world.upgradeMode === 'weapon_swap' && this.fsm.is('playing')) {
      this.input.clearAll();
      this.fsm.transition('upgrade');
      this.emitHudNow();
      this.input.endFixedStep();
      return;
    }
    if (outcome.triggerGameOver) {
      this.audio.setMusicState('paused', this.world.room.biomeId, false);
      this.audio.playDefeat();
      this.input.clearAll();
      this.fsm.transition('gameover');
      this.emitHudNow();
    } else if (outcome.enterUpgradeDraft) {
      this.audio.setMusicState('explore', this.world.room.biomeId, false);
      this.input.clearAll();
      this.fsm.transition('upgrade');
      this.emitHudNow();
    } else if (outcome.advanceDirectRoom) {
      this.world.loadNextCombatRoom();
      this.camera.snapTo(this.world.player.x, this.world.player.y);
      this.input.clearAll();
      this.loop.resetAccumulator();
      if (this.world.room.isBossRoom && this.world.getLivingBoss()) {
        this.enterBossIntro();
      } else {
        this.syncSoundtrack();
        this.emitHudNow();
      }
    }

    this.input.endFixedStep();
  }

  private visualUpdate(realDt: number): void {
    const phase = this.fsm.phase;

    if (phase === 'title') {
      this.world.updateVisualPools(realDt);
      this.camera.updateAmbientPan(this.world.room.width, this.world.room.height, realDt);
      return;
    }

    if (phase === 'boss_intro') {
      this.world.updateVisualPools(realDt * 0.25);
      const boss = this.world.getLivingBoss();
      if (boss) {
        this.camera.updateFollow(
          boss.x,
          boss.y,
          0,
          0,
          this.world.room.width,
          this.world.room.height,
          this.renderer.viewportWidth,
          this.renderer.viewportHeight,
          realDt,
        );
      }
      return;
    }

    if (phase === 'playing') {
      this.world.updateVisualPools(realDt);
      const aimOffsetX = this.input.pointer.inside ? this.input.pointer.worldX - this.world.player.x : 0;
      const aimOffsetY = this.input.pointer.inside ? this.input.pointer.worldY - this.world.player.y : 0;
      this.camera.updateFollow(
        this.world.player.x,
        this.world.player.y,
        aimOffsetX,
        aimOffsetY,
        this.world.room.width,
        this.world.room.height,
        this.renderer.viewportWidth,
        this.renderer.viewportHeight,
        realDt,
      );

      this.hudThrottleTimer += realDt;
      if (this.hudThrottleTimer >= 0.08) {
        this.hudThrottleTimer = 0;
        const snap = this.getSnapshot();
        const key = this.buildHudKey(snap);
        if (key !== this.lastHudKey) {
          this.lastHudKey = key;
          for (const listener of this.subscribers) {
            listener(snap);
          }
        }
      }
    }
  }

  private buildHudKey(snap: HudSnapshot): string {
    const bossKey = snap.boss ? `${snap.boss.hp}:${snap.boss.shield}:${snap.boss.phase}` : 'none';
    const px = Math.round(snap.minimap.playerX / 16);
    const py = Math.round(snap.minimap.playerY / 16);
    const app = snap.appearance;
    const appKey = `${app.helmet}:${app.backGear}:${app.shoulderStyle}:${app.armorColor}:${app.visorColor}`;
    return `${snap.phase}|${snap.upgradeMode}|${snap.pendingWeaponOffer ?? 'none'}|${snap.aestheticMode}|${snap.activeAesthetic}|${appKey}|${snap.hp}|${Math.ceil(snap.trailHp)}|${snap.mana}|${snap.lowManaFlash}|${Math.round(snap.dashReadyPct * 20)}|${Math.round(snap.meleeReadyPct * 12)}|${Math.round(snap.abilityReadyPct * 12)}|${snap.hyperReflexActive}|${snap.activeWeapon}|${snap.unlockedWeapons.join(',')}|${Object.values(snap.weaponLevels).join(',')}|${Math.round(snap.weaponCooldownPct * 12)}|${snap.activeSynergies.length}|${snap.playerFrozen}|${snap.playerPoisoned}|${snap.nearBonusAltar}|${snap.nearGashapon}|${snap.gashaponUsesLeft}|${snap.nearChallengeObelisk}|${snap.challengeState}:${snap.challengeWave}|${snap.nearNpc ?? 'none'}:${snap.npcUsesLeft}|${snap.nearWeaponDrop ?? 'none'}|${snap.gashaponMessage}|${snap.pet?.kind ?? 'none'}|${snap.score}|${snap.gold}|${snap.curses}|${snap.rerollCost}|${snap.combo.toFixed(1)}|${snap.roomNumber}|${snap.isBonusRoom}|${snap.enemiesRemaining}|${snap.roomCleared}|${snap.trackingLocked}|${snap.avgReactionMs}|${snap.muted}|${snap.musicMuted}|${bossKey}|${px},${py}|${snap.minimap.hazards.length}`;
  }

  private render(alpha: number, realDt: number): void {
    this.renderer.render(this.world, this.camera, this.input.pointer, this.fsm.phase, alpha, realDt);
  }

  private emitHudNow(): void {
    this.hudThrottleTimer = 0;
    const snap = this.getSnapshot();
    this.lastHudKey = this.buildHudKey(snap);
    for (const listener of this.subscribers) {
      listener(snap);
    }
  }

  private blurActiveElement(): void {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }
}
