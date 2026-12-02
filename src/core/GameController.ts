import { ENGINE_CONFIG } from './config';
import { shouldSpawnBonusSanctuary } from './RoomGenerator';
import { RunStateMachine } from './RunStateMachine';
import type {
  CharacterAppearance,
  GameEvents,
  HudSnapshot,
  NetFxEvent,
  NetPrivateState,
  NetWorldSnapshot,
  PlayerEntity,
  PlayerInputCommand,
  RoomLayout,
  RoomNpcKind,
  SquadSeat,
  WeaponId,
} from './types';
import {
  applyNetFx,
  applyNetSnapshot,
  applyPrivateState,
  bindHostFxCollector,
  buildNetSnapshot,
  buildPrivateState,
  capFxEvents,
  ClientMirrorState,
  stepClientInterpolation,
} from './netSnapshot';
import { World } from './World';
import { AudioEngine } from '../engine/AudioEngine';
import { Camera } from '../engine/Camera';
import { EventBus } from '../engine/EventBus';
import { GameLoop } from '../engine/GameLoop';
import { InputManager } from '../engine/InputManager';
import { MultiplayerClient } from '../engine/MultiplayerClient';
import type { MultiplayerLobbyState, RemoteClientAction } from '../engine/MultiplayerClient';
import { GamepadAdapter } from '../engine/GamepadAdapter';
import { RemoteInput } from '../engine/RemoteInput';
import { applyRun, dailyKey, dailySeed, loadProfile, saveProfile, type Profile } from './profile';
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
/** Seconds a squad member has to choose in an upgrade/NPC window before the game auto-resolves it. */
const MODAL_TIMEOUT_SECONDS = 20;
/** Host sends a world snapshot every N fixed ticks (60 Hz / 3 = 20 Hz). */
const SNAPSHOT_EVERY_TICKS = 3;
/** Clients send their input every N fixed ticks (60 Hz / 2 = 30 Hz). */
const CLIENT_INPUT_EVERY_TICKS = 2;

export type MpNotice = { kind: 'toast'; text: string } | { kind: 'menu' };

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

  // ---- profile / polish ----
  private profile: Profile = loadProfile();
  private readonly profileListeners = new Set<(p: Profile) => void>();
  private runKills = 0;
  private runSeconds = 0;
  private readonly gamepad = new GamepadAdapter();

  // ---- co-op (LAN / online) ----
  public readonly net: MultiplayerClient;
  private readonly lobbyListeners = new Set<(s: MultiplayerLobbyState) => void>();
  private readonly noticeListeners = new Set<(n: MpNotice) => void>();
  private readonly remoteInputs = new Map<number, RemoteInput>();
  private readonly fxBuffer: NetFxEvent[] = [];
  private lastInProgress = false;
  private netTick = 0;
  private roomSerial = 0;
  private netRoomRef: RoomLayout | null = null;
  private lastSentPhase = '';
  private readonly lastPrivateSent = new Map<number, string>();
  private draftQueue: number[] = [];
  private draftActive = false;
  private draftIsBoss = false;
  private modalSecondsLeft = 0;
  private mirror = new ClientMirrorState();
  private pendingSnap: NetWorldSnapshot | null = null;
  private pendingFx: NetFxEvent[] = [];
  private clientClock = 0;
  private clientTick = 0;
  private cameraSnapPending = false;
  private pendingWeaponSwitch: 0 | 1 | null = null;
  private pendingWeaponCycle: 1 | -1 | null = null;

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
    bindHostFxCollector(this.world, this.fxBuffer, () => this.world.netRole === 'host');

    this.net = new MultiplayerClient({
      onLobbyChange: (state) => this.handleLobbyChange(state),
      onGameStarted: (payload) => this.handleGameStarted(payload),
      onRemoteInput: (slot, command) => this.remoteInputs.get(slot)?.ingest(command),
      onRemoteAction: (slot, action) => this.handleRemoteAction(slot, action),
      onSnapshot: (snapshot) => this.handleNetSnapshot(snapshot),
      onRoomEvent: (event) => this.handleRoomEvent(event),
      onDirect: (payload) => this.handleDirect(payload),
      onPlayerLeft: (slot) => this.handlePlayerLeft(slot),
      onRoomClosed: (reason) =>
        this.leaveCoop(reason === 'host_left' ? 'El anfitrión salió: la partida terminó.' : 'La sala se cerró.'),
      onDisconnected: () => this.leaveCoop('Se perdió la conexión con el servidor.'),
    });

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
    const w = this.world;
    const local = w.getLocalPlayer();
    // The HUD always describes the LOCAL player, even while the host is acting as another squad member.
    const hud = w.withPlayer(local, () =>
      w.buildHudSnapshot(this.fsm.phase, this.audio.isMuted, this.loop.tickCount, this.audio.isMusicMuted),
    );
    hud.modalSecondsLeft = w.players.length > 1 ? Math.max(0, Math.ceil(this.modalSecondsLeft)) : 0;
    if (w.players.length > 1 && w.modalOwnerSlot !== local.slot) {
      // Someone else is choosing: never leak their offers into this player's window.
      hud.upgradeChoices = [];
      hud.bossWeaponOffer = null;
      hud.pendingWeaponOffer = null;
    }
    return hud;
  }

  public getProfile(): Profile {
    return this.profile;
  }

  public subscribeProfile(listener: (p: Profile) => void): () => void {
    this.profileListeners.add(listener);
    listener(this.profile);
    return () => {
      this.profileListeners.delete(listener);
    };
  }

  public getDailySeed(): string {
    return dailySeed();
  }

  /** Starts today's shared challenge: everybody who plays it today gets the exact same dungeon. */
  public startDailyChallenge(): void {
    this.startNewRun(dailySeed());
  }

  /** Records a finished run in the persistent profile and announces new personal records. */
  private recordFinishedRun(): void {
    const w = this.world;
    const key = !this.isMultiplayerRun() && w.seed === dailySeed() ? dailyKey() : null;
    const { profile, records } = applyRun(this.profile, {
      stage: w.room.floorNumber,
      roomInStage: w.room.roomInStage,
      kills: this.runKills,
      seconds: this.runSeconds,
      coop: this.isMultiplayerRun(),
      score: w.score,
      dailyKey: key,
    });
    this.profile = profile;
    saveProfile(profile);
    for (const l of this.profileListeners) l(profile);
    if (records.length > 0) this.notify(`🏆 ${records.join(' · ')}`);
    this.runKills = 0;
    this.runSeconds = 0;
  }

  /** True while a squad run is in progress on this machine (host or remote client). */
  public isMultiplayerRun(): boolean {
    return this.world.netRole !== 'solo';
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
    // Only the host can (re)start a squad run; remote clients just follow.
    if (this.world.netRole === 'client') return;
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.draftQueue = [];
    this.draftActive = false;
    this.runKills = 0;
    this.runSeconds = 0;
    this.world.resetRun(seed ?? this.world.seed, false, startingRoom, startInBonusRoom, forcedNpc, startWithTwoWeapons);
    this.world.modalOwnerSlot = this.world.localSlot;
    this.snapCameraToLocal();
    if (this.world.netRole === 'host') this.coopAfterRunStart();

    if (this.world.room.isBossRoom && this.world.getLivingBoss()) {
      this.enterBossIntro();
    } else {
      this.fsm.forceSet('playing');
      this.syncSoundtrack();
    }
    this.blurActiveElement();
    this.emitHudNow();
  }

  private snapCameraToLocal(): void {
    const me = this.world.getLocalPlayer();
    this.camera.snapTo(me.x, me.y);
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
    if (this.world.netRole === 'client') {
      const idx = this.world.getLocalPlayer().unlockedWeapons.indexOf(weapon);
      if (idx === 0 || idx === 1) this.pendingWeaponSwitch = idx;
      return;
    }
    if (this.world.switchWeapon(weapon)) {
      this.audio.playWeaponSwitch();
      this.emitHudNow();
    }
  }

  public cycleWeapon(dir: 1 | -1): void {
    if (!this.fsm.is('playing')) return;
    if (this.world.netRole === 'client') {
      this.pendingWeaponCycle = dir;
      return;
    }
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
    if (this.forwardInteractIfClient()) return;
    if (!this.world.isNearGashapon()) return;
    this.audio.unlock();
    const res = this.world.spinGashapon();
    if (res.needsWeaponSwap) {
      this.input.clearAll();
      this.enterUpgradePhase();
    }
    this.blurActiveElement();
    this.emitHudNow();
  }

  public startChallengeWaves(): void {
    if (!this.fsm.is('playing')) return;
    if (this.forwardInteractIfClient()) return;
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
    if (this.forwardInteractIfClient()) return;
    if (!this.world.isNearBonusAltar()) return;
    this.audio.unlock();
    this.audio.playPickup();
    this.world.rollCursedPacts();
    this.input.clearAll();
    this.enterUpgradePhase();
    this.emitHudNow();
  }

  public openRoomNpc(): void {
    if (!this.fsm.is('playing')) return;
    if (this.forwardInteractIfClient()) return;
    if (!this.world.isNearNpc()) return;
    this.audio.unlock();
    if (this.world.openNpcOffers()) {
      this.audio.playPickup();
      this.input.clearAll();
      this.enterUpgradePhase();
      this.blurActiveElement();
      this.emitHudNow();
    }
  }

  public interactWeaponDrop(): void {
    if (!this.fsm.is('playing')) return;
    if (this.forwardInteractIfClient()) return;
    if (!this.world.isNearWeaponDrop()) return;
    this.audio.unlock();
    const res = this.world.interactWithWeaponDrop();
    this.audio.playPickup();
    if (res.needsSwap) {
      this.input.clearAll();
      this.enterUpgradePhase();
    }
    this.blurActiveElement();
    this.emitHudNow();
  }

  private replaceWeaponSlotCore(slotIndex: 0 | 1): void {
    if (!this.fsm.is('upgrade') || this.world.upgradeMode !== 'weapon_swap') return;
    this.audio.unlock();
    if (!this.world.replaceWeaponSlot(slotIndex)) return;
    this.audio.playWeaponSwitch();
    this.finishWeaponSwapTransition();
  }

  private declineWeaponOfferCore(): void {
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
      this.afterStageDraftPick();
      return;
    }
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.fsm.transition('playing');
    this.blurActiveElement();
    this.emitHudNow();
  }

  private rerollUpgradesCore(): void {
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

  private skipCursedPactCore(): void {
    if (!this.fsm.is('upgrade')) return;
    if (this.world.upgradeMode === 'weapon_swap') {
      this.declineWeaponOfferCore();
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
    // A squad run never freezes for everybody: pause just opens the personal menu (leave / resume).
    if (this.world.netRole !== 'solo' || this.world.players.length > 1) {
      this.emitNotice({ kind: 'menu' });
      return;
    }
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

  private selectUpgradeCore(upgradeId: string): void {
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

    this.afterStageDraftPick();
  }

  private advanceAfterStagePerk(): void {
    this.draftActive = false;
    const spawnSanctuary = shouldSpawnBonusSanctuary(this.world.seed, this.world.room.floorNumber);
    if (spawnSanctuary) {
      this.world.loadBonusRoom();
    } else {
      this.world.loadNextCombatRoom();
    }
    this.snapCameraToLocal();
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

  /** Hit-stop freezes the simulation, so it is disabled in squad runs (it would stall everyone). */
  private hitstop(seconds: number): void {
    if (this.world.netRole !== 'solo') return;
    this.loop.triggerHitstop(seconds);
  }

  /** With several players shooting at once, screen shake is damped so it stays readable. */
  private trauma(amount: number): void {
    this.camera.addTrauma(this.world.netRole === 'solo' ? amount : amount * 0.5);
  }

  private pollGamepad(): void {
    this.gamepad.poll(this.input, {
      interact: () => this.handleShortcut('KeyE'),
      cycleWeapon: (dir) => this.cycleWeapon(dir),
      togglePause: () => this.pause(),
    });
  }

  /** Short vibration on phones that support it (damage, dash, big kills). Never throws. */
  private haptic(ms: number): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && this.world.localHaptics) {
        navigator.vibrate(ms);
      }
    } catch {
      /* unsupported browser: ignore */
    }
  }

  private bindAudioAndJuiceEvents(): void {
    this.bus.on('enemyKilled', ({ isBoss }) => {
      this.runKills += 1;
      if (isBoss) this.haptic(60);
    });
    this.bus.on('playerDashed', () => this.haptic(8));
    this.bus.on('shotFired', ({ weapon }) => {
      if (weapon === 'sniper') {
        this.audio.playSniperShot();
        this.trauma(0.28);
      } else if (weapon === 'rocket') {
        this.audio.playRocketLaunch();
        this.trauma(0.22);
      } else if (weapon === 'shotgun') {
        this.audio.playShotgunBlast();
        this.trauma(0.26);
      } else if (weapon === 'plasma') {
        this.audio.playPlasmaZap();
        this.trauma(0.14);
      } else {
        this.audio.playFlickShot();
        this.trauma(0.08);
      }
    });

    this.bus.on('meleeSwung', ({ hits, deflected }) => {
      this.audio.playMeleeSlash(hits, deflected);
      if (deflected > 0) {
        this.hitstop(0.036);
        this.trauma(0.28);
      } else if (hits > 0) {
        this.trauma(0.22);
      } else {
        this.trauma(0.06);
      }
    });

    this.bus.on('abilityUsed', () => {
      this.audio.playAbilityPulse();
      this.hitstop(0.045);
      this.trauma(0.45);
    });

    this.bus.on('elementalReaction', () => {
      this.audio.playElementalReaction();
      this.hitstop(0.04);
      this.trauma(0.36);
    });

    this.bus.on('gashaponSpun', ({ outcome }) => {
      this.audio.playGashaponSpin(outcome);
      this.trauma(outcome === 'explode' ? 0.55 : outcome === 'jackpot' ? 0.25 : 0.1);
    });

    this.bus.on('lowMana', () => {
      this.audio.playLowMana();
    });

    this.bus.on('explosion', ({ kind }) => {
      this.audio.playExplosion(kind);
      if (kind === 'crate') {
        this.trauma(0.14);
        return;
      }
      this.hitstop(kind === 'rocket' || kind === 'explosive' ? 0.05 : 0.03);
      this.trauma(kind === 'rocket' || kind === 'explosive' ? 0.52 : 0.3);
    });

    this.bus.on('shieldBroken', () => {
      this.audio.playShieldBreak();
      this.trauma(0.18);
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
          this.trauma(variant === 'slam' ? 0.42 : 0.24);
        }
      }
    });

    this.bus.on('bossPhaseChanged', () => {
      this.audio.playBossPhaseChange();
      this.audio.setBossMusicIntensity(true);
      this.hitstop(0.06);
      this.trauma(0.58);
    });

    this.bus.on('enemyHit', ({ isReflexCrit }) => {
      this.audio.playHit(this.world.combo, isReflexCrit);
      if (isReflexCrit) {
        this.hitstop(0.048);
        this.trauma(0.32);
      } else {
        this.trauma(0.08);
      }
    });

    this.bus.on('enemyKilled', ({ isBoss, isElite, archetype }) => {
      this.audio.playKill(isBoss, archetype, isElite);
      this.hitstop(isBoss ? 0.085 : isElite ? 0.06 : 0.042);
      this.trauma(isBoss ? 0.72 : isElite ? 0.42 : 0.28);
      if (isBoss) {
        this.syncSoundtrack();
      }
    });

    this.bus.on('playerDashed', () => {
      this.audio.playDash();
      this.trauma(0.14);
    });

    this.bus.on('playerDamaged', ({ slot }) => {
      this.audio.playPlayerHurt();
      if (slot === undefined || slot === this.world.localSlot) {
        this.haptic(35);
        this.hitstop(0.065);
        this.trauma(0.55);
      } else {
        this.trauma(0.12);
      }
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
        if (this.world.netRole === 'client') {
          this.net.sendAction({ type: 'interact' });
        } else if (this.world.isNearBonusAltar()) {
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
        this.switchWeaponSlotShortcut(0);
      } else if (code === 'Digit2') {
        this.switchWeaponSlotShortcut(1);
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
    if (this.world.netRole === 'client') {
      this.clientFixedUpdate(fixedDt);
      return;
    }
    this.hostFixedUpdate(fixedDt);
    if (this.world.netRole === 'host') this.coopHostAfterTick();
  }

  private hostFixedUpdate(fixedDt: number): void {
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
      if (phase === 'upgrade' && this.world.players.length > 1) {
        // Squad windows time out so one slow (or disconnected) player can never freeze the whole room.
        this.modalSecondsLeft -= fixedDt;
        if (this.modalSecondsLeft <= 0) this.autoResolveModal();
      }
      this.input.endFixedStep();
      return;
    }

    this.pollGamepad();
    this.runSeconds += fixedDt;
    this.input.tickBuffers(fixedDt);
    this.runSquadSystems(fixedDt);

    const livingBoss = this.world.getLivingBoss();
    if (livingBoss) {
      this.audio.setBossMusicIntensity(livingBoss.bossPhase === 2);
    }

    const outcome = updateProgressionSystem(this.world, fixedDt);
    // If completing a Challenge Obelisk offered a 3rd weapon while player holds 2 -> open weapon_swap!
    if (this.world.pendingWeaponOffer && this.world.upgradeMode === 'weapon_swap' && this.fsm.is('playing')) {
      this.input.clearAll();
      this.enterUpgradePhase();
      this.emitHudNow();
      this.input.endFixedStep();
      return;
    }
    if (outcome.triggerGameOver) {
      this.audio.setMusicState('paused', this.world.room.biomeId, false);
      this.audio.playDefeat();
      this.input.clearAll();
      this.fsm.transition('gameover');
      this.recordFinishedRun();
      this.emitHudNow();
    } else if (outcome.enterUpgradeDraft) {
      this.audio.setMusicState('explore', this.world.room.biomeId, false);
      this.input.clearAll();
      if (this.world.players.length > 1) {
        // Everyone drafts a relic, one after another (each with a time limit).
        this.draftActive = true;
        this.draftIsBoss = this.world.room.isBossRoom;
        this.draftQueue = this.world.players.map((p) => p.slot);
        const first = this.draftQueue.shift() ?? this.world.localSlot;
        this.beginDraftFor(first);
      } else {
        this.enterUpgradePhase();
        this.emitHudNow();
      }
    } else if (outcome.advanceDirectRoom) {
      this.world.loadNextCombatRoom();
      this.snapCameraToLocal();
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
      const me = this.world.getLocalPlayer();
      // A fallen player spectates the nearest living teammate instead of staring at their own body.
      const camTarget = me.hp > 0 ? me : (this.world.nearestLivingPlayer(me.x, me.y) ?? me);
      const aimOffsetX = me.hp > 0 && this.input.pointer.inside ? this.input.pointer.worldX - me.x : 0;
      const aimOffsetY = me.hp > 0 && this.input.pointer.inside ? this.input.pointer.worldY - me.y : 0;
      this.camera.updateFollow(
        camTarget.x,
        camTarget.y,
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
    return `${snap.phase}|${snap.upgradeMode}|${snap.pendingWeaponOffer ?? 'none'}|${snap.aestheticMode}|${snap.activeAesthetic}|${appKey}|${snap.hp}|${Math.ceil(snap.trailHp)}|${snap.mana}|${snap.lowManaFlash}|${Math.round(snap.dashReadyPct * 20)}|${Math.round(snap.meleeReadyPct * 12)}|${Math.round(snap.abilityReadyPct * 12)}|${snap.hyperReflexActive}|${snap.activeWeapon}|${snap.unlockedWeapons.join(',')}|${Object.values(snap.weaponLevels).join(',')}|${Math.round(snap.weaponCooldownPct * 12)}|${snap.activeSynergies.length}|${snap.playerFrozen}|${snap.playerPoisoned}|${snap.nearBonusAltar}|${snap.nearGashapon}|${snap.gashaponUsesLeft}|${snap.nearChallengeObelisk}|${snap.challengeState}:${snap.challengeWave}|${snap.nearNpc ?? 'none'}:${snap.npcUsesLeft}|${snap.nearWeaponDrop ?? 'none'}|${snap.gashaponMessage}|${snap.pet?.kind ?? 'none'}|${snap.score}|${snap.gold}|${snap.curses}|${snap.rerollCost}|${snap.combo.toFixed(1)}|${snap.roomNumber}|${snap.isBonusRoom}|${snap.enemiesRemaining}|${snap.roomCleared}|${snap.trackingLocked}|${snap.avgReactionMs}|${snap.muted}|${snap.musicMuted}|${bossKey}|${px},${py}|${snap.minimap.hazards.length}|${snap.modalOwnerSlot}:${snap.modalSecondsLeft}|${snap.squad.map((m) => `${m.hp}${m.downed ? 'd' : ''}${Math.round(m.reviveProgress * 8)}`).join(',')}`;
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

  // ===============================================================================================
  // CO-OP (LAN / online): lobby, run start, host simulation helpers and the remote-client mirror.
  // The host runs the real simulation for every squad member; clients send input and draw snapshots.
  // ===============================================================================================

  private suppressAnnounce = false;

  public subscribeLobby(listener: (s: MultiplayerLobbyState) => void): () => void {
    this.lobbyListeners.add(listener);
    listener(this.net.getState());
    return () => {
      this.lobbyListeners.delete(listener);
    };
  }

  public subscribeNotice(listener: (n: MpNotice) => void): () => void {
    this.noticeListeners.add(listener);
    return () => {
      this.noticeListeners.delete(listener);
    };
  }

  private emitNotice(n: MpNotice): void {
    for (const l of this.noticeListeners) l(n);
  }

  private notify(text: string): void {
    this.emitNotice({ kind: 'toast', text });
  }

  private handleLobbyChange(state: MultiplayerLobbyState): void {
    for (const l of this.lobbyListeners) l(state);
    const wasInProgress = this.lastInProgress;
    this.lastInProgress = state.inProgress;
    // The host ended the run (or it ended for everyone): back to the lobby, still in the same room.
    if (wasInProgress && !state.inProgress && state.roomCode && this.world.netRole !== 'solo') {
      this.resetToSoloState();
      this.returnToTitle();
    }
  }

  private resetToSoloState(): void {
    const w = this.world;
    w.netRole = 'solo';
    w.squadRoster = [];
    w.localSlot = 0;
    w.multiplayerMode = 'solo';
    w.roomCode = null;
    w.rerollCostOverride = null;
    w.modalOwnerSlot = 0;
    this.remoteInputs.clear();
    this.lastPrivateSent.clear();
    this.draftQueue = [];
    this.draftActive = false;
    this.mirror = new ClientMirrorState();
    this.pendingSnap = null;
    this.pendingFx = [];
    this.fxBuffer.length = 0;
    this.netRoomRef = null;
    this.modalSecondsLeft = 0;
    this.lastInProgress = false;
  }

  /** Leaves the squad run and the room, returning to the title screen as a solo player. */
  public leaveCoop(notice?: string): void {
    this.net.leaveRoom();
    this.resetToSoloState();
    if (this.fsm.phase !== 'title') {
      this.returnToTitle();
    } else {
      this.emitHudNow();
    }
    if (notice) this.notify(notice);
  }

  /** Host only: finish the current run and bring the whole squad back to the lobby. */
  public endCoopRunToLobby(): void {
    if (this.world.netRole === 'host') this.net.endGame();
  }

  private handleGameStarted(p: {
    seed: string;
    players: Array<{ slot: number; name: string; appearance: CharacterAppearance }>;
    mySlot: number;
    isHost: boolean;
    roomCode: string;
    mode: 'lan' | 'online';
  }): void {
    const roster: SquadSeat[] = [...p.players]
      .sort((a, b) => a.slot - b.slot)
      .map((pl) => ({
        slot: pl.slot,
        name: (pl.name || `J${pl.slot + 1}`).slice(0, 16),
        appearance: pl.appearance,
      }));
    const w = this.world;
    w.squadRoster = roster;
    w.localSlot = p.mySlot;
    w.multiplayerMode = p.mode;
    w.roomCode = p.roomCode;
    this.remoteInputs.clear();
    this.lastPrivateSent.clear();
    this.netRoomRef = null;
    this.roomSerial = 0;
    this.lastInProgress = true;
    if (p.isHost) {
      w.netRole = 'host';
      for (const seat of roster) {
        if (seat.slot !== p.mySlot) this.remoteInputs.set(seat.slot, new RemoteInput());
      }
      this.suppressAnnounce = true;
      try {
        this.startNewRun(p.seed, true);
      } finally {
        this.suppressAnnounce = false;
      }
    } else {
      w.netRole = 'client';
      this.startClientRun(p.seed);
    }
  }

  private coopAfterRunStart(): void {
    this.netRoomRef = null;
    this.lastSentPhase = '';
    this.lastPrivateSent.clear();
    this.fxBuffer.length = 0;
    for (const ri of this.remoteInputs.values()) ri.clear();
    if (!this.suppressAnnounce) {
      this.net.sendRoomEvent({ kind: 'run_start', seed: this.world.seed });
    }
  }

  private startClientRun(seed: string): void {
    const w = this.world;
    this.audio.unlock();
    this.input.clearAll();
    this.loop.resetAccumulator();
    w.netRole = 'client';
    this.runKills = 0;
    this.runSeconds = 0;
    w.resetRun(seed, false, 1, false, undefined, false);
    w.enterClientMirror();
    w.modalOwnerSlot = w.localSlot;
    this.mirror = new ClientMirrorState();
    this.pendingSnap = null;
    this.pendingFx = [];
    this.clientClock = 0;
    this.clientTick = 0;
    this.cameraSnapPending = true;
    this.snapCameraToLocal();
    this.fsm.forceSet('playing');
    this.syncSoundtrack();
    this.blurActiveElement();
    this.emitHudNow();
  }

  // ---------------------------------------------------------------- host: simulate every squad member

  private runSquadSystems(dt: number): void {
    const w = this.world;
    const local = w.getLocalPlayer();
    w.withPlayer(local, () => {
      updateMovementSystem(w, this.input, dt);
      updateWeaponSystem(w, this.input, dt, (combo) => this.audio.playTrackTick(combo));
    });

    if (w.players.length > 1) {
      for (const p of w.players) {
        if (p === local) continue;
        const ri = this.remoteInputs.get(p.slot);
        if (!ri) continue;
        ri.tickBuffers(dt);
        w.withPlayer(p, () => {
          updateMovementSystem(w, ri, dt);
          updateWeaponSystem(w, ri, dt, () => undefined);
        });
        this.drainRemoteOneShots(p, ri);
      }
    }

    // The companion pet follows (and heals) the first squad member still standing.
    const lead = w.livingPlayers()[0];
    if (lead) w.withPlayer(lead, () => updatePetSystem(w, dt));
    updateEnemyAISystem(w, this.input.pointer, dt, false);
    updateCollisionSystem(w, dt);
    w.updateRevive(dt);
  }

  private drainRemoteOneShots(p: PlayerEntity, ri: RemoteInput): void {
    const w = this.world;
    const sw = ri.takeWeaponSwitch();
    if (sw !== null) w.withPlayer(p, () => w.switchWeaponSlot(sw));
    const cy = ri.takeCycleDelta();
    if (cy !== null && p.unlockedWeapons.length > 1) w.withPlayer(p, () => w.cycleWeapon(cy));
    if (ri.takeInteract()) this.hostInteract(p.slot);
  }

  /** Same priority order as the E key, but evaluated for a remote squad member. */
  private hostInteract(slot: number): void {
    const w = this.world;
    const p = w.getPlayerBySlot(slot);
    if (!p || p.hp <= 0 || !this.fsm.is('playing')) return;
    w.withPlayer(p, () => {
      if (w.isNearBonusAltar()) this.openBonusAltar();
      else if (w.isNearGashapon()) this.spinGashapon();
      else if (w.isNearChallengeObelisk()) this.startChallengeWaves();
      else if (w.isNearNpc()) this.openRoomNpc();
      else if (w.isNearWeaponDrop()) this.interactWeaponDrop();
    });
  }

  private handleRemoteAction(slot: number, a: RemoteClientAction): void {
    if (this.world.netRole !== 'host' || !a || typeof a.type !== 'string') return;
    switch (a.type) {
      case 'interact':
        this.hostInteract(slot);
        break;
      case 'select_upgrade':
        if (typeof a.upgradeId === 'string') {
          const id = a.upgradeId;
          this.runAsModalOwner(slot, () => this.selectUpgradeCore(id));
        }
        break;
      case 'reroll_upgrades':
        this.runAsModalOwner(slot, () => this.rerollUpgradesCore());
        break;
      case 'skip_pact':
        this.runAsModalOwner(slot, () => this.skipCursedPactCore());
        break;
      case 'replace_weapon':
        if (a.slotIndex === 0 || a.slotIndex === 1) {
          const idx = a.slotIndex;
          this.runAsModalOwner(slot, () => this.replaceWeaponSlotCore(idx));
        }
        break;
      case 'decline_weapon':
        this.runAsModalOwner(slot, () => this.declineWeaponOfferCore());
        break;
      default:
        break;
    }
    this.lastPrivateSent.delete(slot);
  }

  private handlePlayerLeft(slot: number): void {
    const w = this.world;
    if (w.netRole !== 'host') return;
    const idx = w.players.findIndex((p) => p.slot === slot);
    if (idx <= 0) return; // the host (index 0) can never "leave" this way
    const gone = w.players[idx];
    w.players.splice(idx, 1);
    this.remoteInputs.delete(slot);
    this.lastPrivateSent.delete(slot);
    this.draftQueue = this.draftQueue.filter((s) => s !== slot);
    w.spawnFloatingText(gone.x, gone.y - 30, `${gone.name} se desconectó`, '#94a3b8', 1.0);
    if (this.fsm.is('upgrade') && w.modalOwnerSlot === slot) this.abandonModal();
    this.emitHudNow();
  }

  // ---------------------------------------------------------------- upgrade windows (one owner at a time)

  private enterUpgradePhase(): void {
    this.world.modalOwnerSlot = this.world.player.slot;
    this.modalSecondsLeft = MODAL_TIMEOUT_SECONDS;
    this.fsm.transition('upgrade');
  }

  /** Runs a modal action as the window's owner, ignoring anybody else's clicks. */
  private runAsModalOwner(fromSlot: number, fn: () => void): void {
    const w = this.world;
    const owner = w.getPlayerBySlot(w.modalOwnerSlot) ?? w.player;
    if (w.players.length > 1 && fromSlot !== owner.slot) return;
    w.withPlayer(owner, fn);
  }

  private beginDraftFor(slot: number): void {
    const w = this.world;
    const p = w.getPlayerBySlot(slot);
    if (!p) {
      this.afterStageDraftPick();
      return;
    }
    w.withPlayer(p, () => w.rollStagePerks(this.draftIsBoss));
    w.modalOwnerSlot = slot;
    this.modalSecondsLeft = MODAL_TIMEOUT_SECONDS;
    if (!this.fsm.is('upgrade')) this.fsm.transition('upgrade');
    this.input.clearAll();
    this.emitHudNow();
  }

  private afterStageDraftPick(): void {
    if (this.draftActive && this.draftQueue.length > 0) {
      const next = this.draftQueue.shift() as number;
      this.beginDraftFor(next);
      return;
    }
    this.advanceAfterStagePerk();
  }

  private autoResolveModal(): void {
    const w = this.world;
    const ownerSlot = w.modalOwnerSlot;
    const owner = w.getPlayerBySlot(ownerSlot);
    if (!owner) {
      this.abandonModal();
      return;
    }
    w.withPlayer(owner, () => {
      const mode = w.upgradeMode;
      if (mode === 'weapon_swap') {
        this.declineWeaponOfferCore();
      } else if (mode === 'cursed_pact' || mode === 'blacksmith' || mode === 'healer') {
        this.skipCursedPactCore();
      } else if (w.upgradeChoices[0]) {
        this.selectUpgradeCore(w.upgradeChoices[0].id);
      }
    });
    // Safety net: if the window is still open for the same player, force it shut.
    if (this.fsm.is('upgrade') && w.modalOwnerSlot === ownerSlot && this.modalSecondsLeft <= 0) {
      this.abandonModal();
    }
  }

  private abandonModal(): void {
    const w = this.world;
    w.upgradeChoices = [];
    w.pendingWeaponOffer = null;
    w.bossWeaponOffer = null;
    if (this.draftActive || w.pendingAdvanceAfterWeaponSwap) {
      w.pendingAdvanceAfterWeaponSwap = false;
      this.afterStageDraftPick();
      return;
    }
    this.input.clearAll();
    this.loop.resetAccumulator();
    this.fsm.transition('playing');
    this.emitHudNow();
  }

  // ---- public modal API (UI + keyboard). Remote clients forward the click to the host.

  private isLocalModalOwner(): boolean {
    return this.world.modalOwnerSlot === this.world.localSlot;
  }

  public selectUpgrade(upgradeId: string): void {
    if (this.world.netRole === 'client') {
      if (this.isLocalModalOwner()) this.net.sendAction({ type: 'select_upgrade', upgradeId });
      return;
    }
    this.runAsModalOwner(this.world.localSlot, () => this.selectUpgradeCore(upgradeId));
  }

  public rerollUpgrades(): void {
    if (this.world.netRole === 'client') {
      if (this.isLocalModalOwner()) this.net.sendAction({ type: 'reroll_upgrades' });
      return;
    }
    this.runAsModalOwner(this.world.localSlot, () => this.rerollUpgradesCore());
  }

  public skipCursedPact(): void {
    if (this.world.netRole === 'client') {
      if (this.isLocalModalOwner()) this.net.sendAction({ type: 'skip_pact' });
      return;
    }
    this.runAsModalOwner(this.world.localSlot, () => this.skipCursedPactCore());
  }

  public replaceWeaponSlot(slotIndex: 0 | 1): void {
    if (this.world.netRole === 'client') {
      if (this.isLocalModalOwner()) this.net.sendAction({ type: 'replace_weapon', slotIndex });
      return;
    }
    this.runAsModalOwner(this.world.localSlot, () => this.replaceWeaponSlotCore(slotIndex));
  }

  public declineWeaponOffer(): void {
    if (this.world.netRole === 'client') {
      if (this.isLocalModalOwner()) this.net.sendAction({ type: 'decline_weapon' });
      return;
    }
    this.runAsModalOwner(this.world.localSlot, () => this.declineWeaponOfferCore());
  }

  private forwardInteractIfClient(): boolean {
    if (this.world.netRole !== 'client') return false;
    this.net.sendAction({ type: 'interact' });
    return true;
  }

  private switchWeaponSlotShortcut(slot: 0 | 1): void {
    if (this.world.netRole === 'client') {
      this.pendingWeaponSwitch = slot;
      return;
    }
    if (this.world.switchWeaponSlot(slot)) {
      this.audio.playWeaponSwitch();
      this.emitHudNow();
    }
  }

  // ---------------------------------------------------------------- host: network output

  private coopHostAfterTick(): void {
    const w = this.world;
    if (!this.net.isConnected()) return;
    this.netTick += 1;

    if (w.room !== this.netRoomRef) {
      this.netRoomRef = w.room;
      this.roomSerial += 1;
      this.net.sendRoomEvent({ kind: 'room', serial: this.roomSerial, layout: w.room });
      this.lastSentPhase = '';
    }

    const phase = this.fsm.phase;
    const phaseChanged = phase !== this.lastSentPhase;
    if (phaseChanged || this.netTick % SNAPSHOT_EVERY_TICKS === 0) {
      const fx = capFxEvents(this.fxBuffer.splice(0));
      this.net.sendSnapshot(
        buildNetSnapshot(w, {
          tick: this.netTick,
          phase,
          roomSerial: this.roomSerial,
          modalSecondsLeft: this.modalSecondsLeft,
          fx,
        }),
      );
      this.lastSentPhase = phase;
    }
    if (phaseChanged || this.netTick % 6 === 0) this.sendPrivateStates();
  }

  private sendPrivateStates(): void {
    for (const slot of this.remoteInputs.keys()) {
      const st = buildPrivateState(this.world, slot, Math.ceil(Math.max(0, this.modalSecondsLeft)));
      if (!st) continue;
      const key = JSON.stringify(st);
      if (this.lastPrivateSent.get(slot) === key) continue;
      this.lastPrivateSent.set(slot, key);
      this.net.sendDirect(slot, { kind: 'private', state: st });
    }
  }

  // ---------------------------------------------------------------- client: receive + mirror

  private handleNetSnapshot(snap: NetWorldSnapshot): void {
    if (this.world.netRole !== 'client' || !snap || typeof snap.tick !== 'number') return;
    this.pendingSnap = snap;
    if (Array.isArray(snap.fxEvents) && snap.fxEvents.length > 0) {
      for (const ev of snap.fxEvents) this.pendingFx.push(ev);
      if (this.pendingFx.length > 150) this.pendingFx.splice(0, this.pendingFx.length - 150);
    }
  }

  private handleRoomEvent(ev: Record<string, unknown>): void {
    if (this.world.netRole !== 'client') return;
    if (ev.kind === 'run_start') {
      this.startClientRun(typeof ev.seed === 'string' && ev.seed ? ev.seed : this.world.seed);
      return;
    }
    if (ev.kind === 'room') {
      const layout = ev.layout as RoomLayout | undefined;
      const valid =
        layout &&
        typeof layout.width === 'number' &&
        typeof layout.height === 'number' &&
        Array.isArray(layout.wallBlocks) &&
        Array.isArray(layout.obstacles) &&
        layout.exitGate &&
        layout.playerSpawn;
      if (!valid) return;
      this.world.applyRemoteRoom(layout);
      this.mirror = new ClientMirrorState();
      this.mirror.lastRoomSerial = Number(ev.serial) || 0;
      this.pendingSnap = null;
      this.pendingFx = [];
      this.cameraSnapPending = true;
    }
  }

  private handleDirect(payload: Record<string, unknown>): void {
    if (this.world.netRole !== 'client' || payload.kind !== 'private') return;
    const st = payload.state as NetPrivateState | undefined;
    if (!st || typeof st !== 'object' || !st.stats) return;
    applyPrivateState(this.world, st, this.mirror);
    this.modalSecondsLeft = st.modalSecondsLeft;
    this.emitHudNow();
  }

  private clientSetPhase(next: HudSnapshot['phase']): void {
    const prev = this.fsm.phase;
    if (prev === next || next === 'title') return;
    this.fsm.forceSet(next);
    this.input.clearAll();
    if (next === 'boss_intro') {
      this.audio.setMusicState('paused', this.world.room.biomeId, false);
      this.audio.playBossIntroStinger();
    } else if (next === 'gameover') {
      this.audio.setMusicState('paused', this.world.room.biomeId, false);
      this.audio.playDefeat();
      this.recordFinishedRun();
    } else if (next === 'playing') {
      this.syncSoundtrack();
    } else if (next === 'upgrade') {
      this.audio.setMusicState('explore', this.world.room.biomeId, false);
    }
    this.emitHudNow();
  }

  private clientFixedUpdate(dt: number): void {
    const w = this.world;
    this.input.updateWorldPointer(
      this.camera.x,
      this.camera.y,
      this.renderer.viewportWidth,
      this.renderer.viewportHeight,
    );
    this.clientClock += dt;
    this.clientTick += 1;

    if (this.pendingSnap) {
      const snap = this.pendingSnap;
      const fx = this.pendingFx;
      this.pendingSnap = null;
      this.pendingFx = [];
      if (snap.roomSerial === this.mirror.lastRoomSerial) {
        try {
          applyNetSnapshot(w, snap, this.mirror, this.clientClock);
          this.modalSecondsLeft = snap.modalSecondsLeft;
          this.clientSetPhase(snap.phase);
          for (const ev of fx) applyNetFx(w, ev);
          if (this.cameraSnapPending) {
            this.cameraSnapPending = false;
            this.snapCameraToLocal();
          }
        } catch (err) {
          // A malformed packet must never take the game down: drop it and keep going.
          console.warn('[coop] snapshot ignored', err);
        }
      }
    }

    stepClientInterpolation(this.mirror, this.clientClock);

    // Biome traps are cosmetic on clients (the host applies the damage): keep their animation phase running.
    for (const trap of w.biomeTraps) {
      trap.cycleTimer += dt;
      if (trap.kind === 'spikes' || trap.kind === 'lava_vent' || trap.kind === 'void_rift') {
        const cycle = trap.cycleTimer % 3.6;
        trap.active = cycle >= 2.2 && cycle < 3.2;
      }
    }

    const phase = this.fsm.phase;
    if (phase === 'playing') {
      this.pollGamepad();
      this.runSeconds += dt;
    }
    if (phase === 'playing' && this.clientTick % CLIENT_INPUT_EVERY_TICKS === 0) {
      this.sendClientInput();
    }
    this.input.tickBuffers(dt);
    this.input.endFixedStep();
  }

  private sendClientInput(): void {
    const me = this.world.getLocalPlayer();
    const snap = this.input.getSnapshot();
    let aim = me.aimAngle;
    let hasAim = false;
    if (snap.virtualAimActive) {
      aim = snap.virtualAimAngle;
      hasAim = true;
    } else if (snap.pointer.inside) {
      aim = Math.atan2(snap.pointer.worldY - me.y, snap.pointer.worldX - me.x);
      hasAim = true;
    }
    if (hasAim && me.hp > 0) me.aimAngle = aim; // keep the local sprite snappy instead of waiting for the host
    const cmd: PlayerInputCommand = {
      moveX: snap.moveX,
      moveY: snap.moveY,
      aimAngle: aim,
      hasExplicitAim: hasAim,
      primaryHeld: snap.primaryHeld,
      primaryJustPressed: this.input.consumeFlickBuffer(),
      secondaryHeld: snap.secondaryHeld,
      dashPressed: this.input.consumeDashBuffer(),
      meleePressed: this.input.consumeMeleeBuffer(),
      abilityPressed: this.input.consumeAbilityBuffer(),
      interactPressed: false,
    };
    if (this.pendingWeaponSwitch !== null) {
      cmd.weaponSwitchSlot = this.pendingWeaponSwitch;
      this.pendingWeaponSwitch = null;
    }
    if (this.pendingWeaponCycle !== null) {
      cmd.cycleWeaponDelta = this.pendingWeaponCycle;
      this.pendingWeaponCycle = null;
    }
    this.net.sendInput(cmd);
  }

  private blurActiveElement(): void {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }
}
