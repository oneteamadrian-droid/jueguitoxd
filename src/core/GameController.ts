import { ENGINE_CONFIG } from './config';
import { RunStateMachine } from './RunStateMachine';
import type { GameEvents, HudSnapshot, WeaponId } from './types';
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
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { updateWeaponSystem } from '../systems/WeaponSystem';

export type HudSubscriber = (snapshot: HudSnapshot) => void;

/**
 * Orchestrates the fixed-timestep GameLoop, World, Systems, EventBus,
 * AudioEngine (including exclusive Boss Soundtrack), Camera, InputManager, and CanvasRenderer.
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
    return this.world.buildHudSnapshot(this.fsm.phase, this.audio.isMuted, this.loop.tickCount);
  }

  public startNewRun(seed?: string, fromUserGesture = true, startingRoom = 1): void {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.audio.stopBossMusic();
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.world.resetRun(seed ?? this.world.seed, false, startingRoom);
    this.camera.snapTo(this.world.player.x, this.world.player.y);
    this.fsm.forceSet('playing');
    this.syncBossSoundtrack();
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
    this.world.cycleWeapon(dir);
    this.audio.playWeaponSwitch();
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
    if (this.fsm.is('playing') || this.fsm.is('upgrade')) {
      this.audio.stopBossMusic();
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
      this.syncBossSoundtrack();
      this.blurActiveElement();
      this.emitHudNow();
    }
  }

  public returnToTitle(): void {
    this.audio.stopBossMusic();
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.world.resetRun(this.world.seed, true);
    this.camera.snapTo(this.world.room.width * 0.5, this.world.room.height * 0.5);
    this.fsm.forceSet('title');
    this.emitHudNow();
  }

  public selectUpgrade(upgradeId: string): void {
    if (!this.fsm.is('upgrade')) return;
    if (!this.world.applyUpgradeById(upgradeId)) return;
    this.audio.playPickup();
    this.world.loadNextRoom();
    this.camera.snapTo(this.world.player.x, this.world.player.y);
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.fsm.transition('playing');
    this.syncBossSoundtrack();
    this.blurActiveElement();
    this.emitHudNow();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHudNow();
  }

  public destroy(): void {
    this.audio.stopBossMusic();
    this.canvas.removeEventListener('pointerdown', this.handleFirstUserGesture);
    this.loop.stop();
    this.input.detach();
    this.renderer.destroy();
    this.bus.clear();
    this.subscribers.clear();
  }

  private syncBossSoundtrack(): void {
    if (this.fsm.is('playing') && this.world.room.isBossRoom && this.world.getLivingBoss()) {
      const boss = this.world.getLivingBoss();
      this.audio.startBossMusic(this.world.room.biomeId, boss?.bossPhase === 2);
    } else {
      this.audio.stopBossMusic();
    }
  }

  private bindAudioAndJuiceEvents(): void {
    this.bus.on('shotFired', ({ weapon }) => {
      if (weapon === 'sniper') {
        this.audio.playSniperShot();
        this.camera.addTrauma(0.28);
      } else if (weapon === 'rocket') {
        this.audio.playRocketLaunch();
        this.camera.addTrauma(0.22);
      } else {
        this.audio.playFlickShot();
        this.camera.addTrauma(0.08);
      }
    });

    this.bus.on('explosion', ({ kind }) => {
      this.audio.playExplosion(kind);
      this.loop.triggerHitstop(kind === 'rocket' || kind === 'explosive' ? 0.05 : 0.03);
      this.camera.addTrauma(kind === 'rocket' || kind === 'explosive' ? 0.52 : 0.3);
    });

    this.bus.on('shieldBroken', () => {
      this.audio.playShieldBreak();
      this.camera.addTrauma(0.18);
    });

    this.bus.on('enemyFeint', () => {
      if (this.fsm.is('playing')) {
        this.audio.playFeint();
      }
    });

    this.bus.on('enemyTelegraph', () => {
      if (this.fsm.is('playing')) {
        this.audio.playTelegraph();
      }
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

    this.bus.on('enemyKilled', ({ isBoss, isElite }) => {
      this.audio.playKill(isBoss);
      this.loop.triggerHitstop(isBoss ? 0.085 : isElite ? 0.06 : 0.042);
      this.camera.addTrauma(isBoss ? 0.72 : isElite ? 0.42 : 0.28);
      if (isBoss) {
        this.audio.stopBossMusic();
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

    this.bus.on('pickupCollected', () => {
      this.audio.playPickup();
    });

    this.bus.on('roomCleared', () => {
      this.audio.stopBossMusic();
      this.audio.playRoomClear();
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

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (phase === 'playing') {
      if (code === 'Escape' || code === 'KeyP') {
        this.pause();
      } else if (code === 'KeyR') {
        this.startNewRun(undefined, true);
      } else if (code === 'Digit1') {
        this.switchWeapon('flick');
      } else if (code === 'Digit2') {
        this.switchWeapon('sniper');
      } else if (code === 'Digit3') {
        this.switchWeapon('rocket');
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
      if (code === 'Digit1' && this.world.upgradeChoices[0]) {
        this.selectUpgrade(this.world.upgradeChoices[0].id);
      } else if (code === 'Digit2' && this.world.upgradeChoices[1]) {
        this.selectUpgrade(this.world.upgradeChoices[1].id);
      } else if (code === 'Digit3' && this.world.upgradeChoices[2]) {
        this.selectUpgrade(this.world.upgradeChoices[2].id);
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

    if (phase !== 'playing') {
      this.input.endFixedStep();
      return;
    }

    this.input.tickBuffers(fixedDt);
    updateMovementSystem(this.world, this.input, fixedDt);
    updateWeaponSystem(this.world, this.input, fixedDt, (combo) => this.audio.playTrackTick(combo));
    updateEnemyAISystem(this.world, this.input.pointer, fixedDt, false);
    updateCollisionSystem(this.world, fixedDt);

    // Update Boss soundtrack Phase 2 intensity seamlessly
    const livingBoss = this.world.getLivingBoss();
    if (livingBoss) {
      this.audio.setBossMusicIntensity(livingBoss.bossPhase === 2);
    }

    const outcome = updateProgressionSystem(this.world, fixedDt);
    if (outcome.triggerGameOver) {
      this.audio.stopBossMusic();
      this.audio.playDefeat();
      this.input.clearAll();
      this.fsm.transition('gameover');
      this.emitHudNow();
    } else if (outcome.enterUpgradeDraft) {
      this.audio.stopBossMusic();
      this.input.clearAll();
      this.fsm.transition('upgrade');
      this.emitHudNow();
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
    return `${snap.phase}|${snap.hp}|${Math.ceil(snap.trailHp)}|${Math.round(snap.dashReadyPct * 20)}|${snap.activeWeapon}|${Math.round(snap.weaponCooldownPct * 12)}|${snap.playerFrozen}|${snap.playerPoisoned}|${snap.score}|${snap.shards}|${snap.combo.toFixed(1)}|${snap.roomNumber}|${snap.enemiesRemaining}|${snap.roomCleared}|${snap.trackingLocked}|${snap.avgReactionMs}|${snap.muted}|${bossKey}|${px},${py}|${snap.minimap.hazards.length}`;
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
