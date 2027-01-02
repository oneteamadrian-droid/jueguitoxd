import type { StrikeInfo } from './woundTypes';
import type { Earning } from './rpg/earnings';
import { ENGINE_CONFIG, getCoopScaling } from './config';
import { generateRoomLayout } from './RoomGenerator';
import { loadCharacterAppearance } from './character';
import type {
  AestheticStyle, AmbientMote, BeamFlash, BiomeTrapEntity, BossBeamTelegraph, ChainArcEffect,
  CharacterAppearance, ClassSkillZoneEntity, DashGhostEffect, EnemyEntity, FloatingTextCategory, FloatingTextEntity, FloatingTextFx, FloorDecal, FloorDecalKind,
  GameEvents, GamePhase, HazardEntity, HazardKind, HudSnapshot, MortarTelegraph, MultiplayerMode,
  MuzzleFlashEffect, ParticleEntity, PetEntity, PickupEntity, PlayerEntity, ProjectileEntity,
  RelicBannerNotice, ResolvedAesthetic, RoomEncounterRuntime, RoomLayout, RoomNpcKind,
  ShockwaveEffect, SlashEffect, SquadSeat, StatusZoneEntity, TurretPodEntity,
  UpgradeModalMode, UpgradeOption, WeaponId,
} from './types';
import { createEmptyProjectile, getProjectileRecyclePriority } from '../entities/Projectile';
import type { EventBus } from '../engine/EventBus';
import { ObjectPool } from '../engine/ObjectPool';
import { createRngStreams, type RngStreamRegistry } from '../engine/rngStreams';
import { generateSeedCode, SeededRng } from '../engine/SeededRng';
import { SpatialHashGrid } from '../engine/SpatialHashGrid';
import { createInitialEconomyState, ECONOMY_BALANCE, type RunEconomyState } from '../data/balance';
import { sanitizeDifficultyMode, type DifficultyModeId } from '../data/difficultyModes';
import type { HitstopScale, ShakeScale } from '../data/feel';
import type { BloomQuality } from '../data/visualPalette';
import type { RpgProfile } from '../data/rpgCore';
import { getCachedRpgProfile } from './rpg/rpgPersistence';
import { createInitialWorldRoute, type WorldRouteRuntime } from './world/runMap';
import type { DoorVoteState } from './world/runDoors';
import { createDefaultEncounterRuntime, createRunStateStore, type RunStateStore } from './world/runStateStore';
import * as combat from './world/worldCombat';
import { buildHudSnapshot as buildWorldHudSnapshot } from './world/worldHudSnapshot';
import * as interactions from './world/worldInteractions';
import {
  DEFAULT_AUDIO_VOLUMES,
  readAestheticStylePref,
  readBestScore,
  readDifficultyModePref,
  readGraphicsQualityPref,
  readHapticsPref,
  readHitstopScalePref,
  readLowQualityLightingPref,
  readMasterVolumePref,
  readMusicVolumePref,
  readSfxVolumePref,
  readShakeScalePref,
  resolveEffectiveBloomQuality,
  sanitizeBloomQuality,
  sanitizeGraphicsQuality,
  sanitizeHitstopScale,
  sanitizeShakeScale,
  sanitizeVolume,
  writeDifficultyModePref,
  writeGraphicsQualityPref,
  writeHitstopScalePref,
  writeLowQualityLightingPref,
  writeMasterVolumePref,
  writeMusicVolumePref,
  writeSfxVolumePref,
  writeShakeScalePref,
  type GraphicsQuality,
} from './world/worldPersistence';
import { syncMedkitCapsToDifficulty } from '../systems/medkitSystem';
import * as lifecycle from './world/worldRoomLifecycle';
import * as spawning from './world/worldSpawning';
import * as squad from './world/worldSquad';
import * as upgrades from './world/worldUpgrades';
import * as floating from './world/floatingTexts';
import * as vfx from './world/worldVfx';
import type { SpawnProjectileParams } from './world/worldVfx';

export { clampEntityToArena, resolveCircleVsCircle, resolveCircleVsRect } from './world/worldGeometry';
export { petKindForStage } from './world/worldPersistence';

export class World {
  public seed: string;
  public rng: SeededRng;
  public rngs: RngStreamRegistry;
  /** Centralized JSON-serializable live runtime state (replaces module-scoped WeakMaps). */
  public runtime: RunStateStore = createRunStateStore();
  /** Unified blueprint aesthetic ('plano'); legacy saved styles migrate cleanly. */
  public readonly aestheticMode: AestheticStyle = readAestheticStylePref();
  public appearance: CharacterAppearance = loadCharacterAppearance();
  public room: RoomLayout;
  /**
   * The ACTING player. Every single-player system reads `world.player`; in co-op the controller
   * temporarily points it at each squad member in turn (see withPlayer) and restores it to the local player.
   */
  public player!: PlayerEntity;
  /** All squad members (index order == join order). Always contains at least the local player. */
  public players: PlayerEntity[] = [];
  /** Seats to create on the next resetRun (empty = classic solo run). */
  public squadRoster: SquadSeat[] = [];
  /** Host: whoever lost the connection and may still come back. They are not in the place, and nobody waits for them. */
  public awayPlayers: PlayerEntity[] = [];
  /** Slot controlled by this machine (host = 0). */
  public localSlot = 0;
  public netRole: 'solo' | 'host' | 'client' = 'solo';
  public multiplayerMode: MultiplayerMode = 'solo';
  public roomCode: string | null = null;
  /** Slot that owns the currently open modal (upgrade draft / NPC / weapon swap). */
  public modalOwnerSlot = 0;
  public pet: PetEntity | null = null;
  public enemies: EnemyEntity[] = [];
  public pickups: PickupEntity[] = [];
  public hazards: HazardEntity[] = [];
  public biomeTraps: BiomeTrapEntity[] = [];
  public floorDecals: FloorDecal[] = [];
  public ambientMotes: AmbientMote[] = [];
  public statusZones: StatusZoneEntity[] = [];
  public mortarTelegraphs: MortarTelegraph[] = [];
  public bossBeams: BossBeamTelegraph[] = [];
  public classSkillZones: ClassSkillZoneEntity[] = [];
  public classRoomGoldTransmuted = 0;
  public turrets: TurretPodEntity[] = [];
  public beamFlashes: BeamFlash[] = [];
  public chainArcs: ChainArcEffect[] = [];
  public slashes: SlashEffect[] = [];
  public shockwaves: ShockwaveEffect[] = [];
  public muzzleFlashes: MuzzleFlashEffect[] = [];
  public dashGhosts: DashGhostEffect[] = [];
  public relicBanner: RelicBannerNotice | null = null;
  public encounter: RoomEncounterRuntime = createDefaultEncounterRuntime();
  public economy: RunEconomyState = createInitialEconomyState();
  public route: WorldRouteRuntime = createInitialWorldRoute();
  public rpgProfile: RpgProfile = getCachedRpgProfile();
  public rpgLevelUpBanner: { level: number; pointsGained: number; timer: number } | null = null;
  public doorVote: DoorVoteState | null = null;
  public selectedRouteDoorId: string | null = null;

  public readonly projectiles: ObjectPool<ProjectileEntity>;
  public readonly particles: ObjectPool<ParticleEntity>;
  public readonly floatingTexts: ObjectPool<FloatingTextEntity>;
  /** Set by the co-op FX collector: forwards the host's floating texts to its guests. */
  public floatingTextRelay: ((fx: FloatingTextFx) => void) | null = null;
  /** Host: what a guest has earned, on its way to their own save (`core/rpg/earnings.ts`). */
  public guestEarnings: ((slot: number, earning: Earning) => void) | null = null;
  public readonly enemyGrid: SpatialHashGrid<EnemyEntity>;
  public readonly bus: EventBus<GameEvents>;

  public score = 0;
  public bestScore = readBestScore();
  /** Phone vibration feedback (on by default; set localStorage 'jueguitoxd.haptics' to '0' to disable). */
  public localHaptics = readHapticsPref();
  /** Screen-shake accessibility multiplier persisted in localStorage (0..1 slider). */
  public shakeScale: ShakeScale = readShakeScalePref();
  /** Hit-stop intensity persisted in localStorage (1 = 100%, 0.5 = 50%, 0 = 0%). */
  public hitstopScale: HitstopScale = readHitstopScalePref();
  /** Low-quality lighting toggle persisted in localStorage (disables additive 2D lights). */
  public lowQualityLighting: boolean = readLowQualityLightingPref();
  /** Persisted graphics quality preference ('auto' | 'high' | 'low' | 'off'). */
  private graphicsQualityPref: GraphicsQuality = readGraphicsQualityPref();
  /** Effective selective emissive bloom quality ('high' | 'low' | 'off'). */
  public bloomQuality: BloomQuality = resolveEffectiveBloomQuality(this.graphicsQualityPref);
  /** Persisted audio volumes (`0..1`) applied to CommercialAudioMixBus without mutating mute flags. */
  public masterVolume: number = readMasterVolumePref();
  public musicVolume: number = readMusicVolumePref();
  public sfxVolume: number = readSfxVolumePref();
  /** Persisted canonical difficulty mode (`relevo` | `asedio` | `sin_relevo`). */
  public difficultyMode: DifficultyModeId = readDifficultyModePref();
  /** Gold / Oro currency (mirrored as shards for backwards compatibility) */
  public shards: number = ECONOMY_BALANCE.startingGold;
  public curses = 0;
  public rerollCountInModal = 0;
  /** Remote clients display the reroll price computed by the host. */
  public rerollCostOverride: number | null = null;
  public combo = 1.0;
  public comboDecayTimer = 0;
  public shotsFired = 0;
  public shotsHit = 0;
  public reflexCrits = 0;
  public reactionSamples: number[] = [];
  public appliedUpgrades: string[] = [];
  public upgradeChoices: UpgradeOption[] = [];
  public upgradeMode: UpgradeModalMode = 'stage_perk';
  public bossWeaponOffer: WeaponId | null = null;
  public pendingWeaponOffer: WeaponId | null = null;
  public pendingAdvanceAfterWeaponSwap = false;
  public pendingNextRoomNumber = 2;
  public room1RelicDraftOffered = false;
  public pendingRelicDraft = false;
  public activeAttackTokens = 0;
  public roomElapsedTime = 0;
  public roomClearAnnounced = false;
  public defeatBeatTimer = 0;
  public defeatReason = '';
  public bossIntroTimer = 0;
  public gashaponMessage = '';
  public gashaponMessageTimer = 0;
  /** Internal cooldown for low-mana floating text spam prevention. */
  public lowManaTextCooldown = 0;

  constructor(bus: EventBus<GameEvents>, initialSeed?: string) {
    this.bus = bus;
    this.seed = (initialSeed || generateSeedCode()).toUpperCase();
    this.rng = new SeededRng(this.seed);
    this.rngs = createRngStreams(this.rng);

    this.projectiles = new ObjectPool(ENGINE_CONFIG.projectilePoolCapacity, createEmptyProjectile, {
      overflowPolicy: 'grow',
      maxCapacity: ENGINE_CONFIG.projectilePoolMaxCapacity,
      exhaustedFallback: 'recycle-oldest',
      recyclePriority: getProjectileRecyclePriority,
    });
    this.particles = new ObjectPool(ENGINE_CONFIG.particlePoolCapacity, vfx.createEmptyParticle, {
      overflowPolicy: 'drop',
    });
    this.floatingTexts = new ObjectPool(ENGINE_CONFIG.floatingTextPoolCapacity, floating.createEmptyFloatingText, {
      overflowPolicy: 'recycle-oldest',
      recyclePriority: floating.getFloatingTextRecyclePriority,
    });
    this.enemyGrid = new SpatialHashGrid<EnemyEntity>(ENGINE_CONFIG.spatialCellSize);

    this.room = generateRoomLayout(this.seed, 1, 'south');
    this.initPlayers();
    this.spawnRoomHazards();
    this.spawnRoomTraps();
    lifecycle.initAmbientMotes(this);
    this.spawnRoomEnemies(1, true);
  }

  public get gold(): number { return this.shards; }
  public set gold(val: number) { this.shards = Math.max(0, Math.round(val)); }
  /** How many came. A pulled cable does not make the fight any smaller. */
  public get playerCount(): number { return Math.max(1, this.players.length + this.awayPlayers.length); }
  public getCoop() { return getCoopScaling(this.playerCount); }

  public setShakeScale(scale: ShakeScale): void {
    this.shakeScale = sanitizeShakeScale(scale);
    writeShakeScalePref(this.shakeScale);
  }

  public setHitstopScale(scale: HitstopScale): void {
    this.hitstopScale = sanitizeHitstopScale(scale);
    writeHitstopScalePref(this.hitstopScale);
  }

  public setLowQualityLighting(enabled: boolean): void {
    this.lowQualityLighting = Boolean(enabled);
    writeLowQualityLightingPref(this.lowQualityLighting);
  }

  public setBloomQuality(quality: BloomQuality): void {
    this.bloomQuality = sanitizeBloomQuality(quality);
    this.graphicsQualityPref = this.bloomQuality;
    writeGraphicsQualityPref(this.graphicsQualityPref);
  }

  public get graphicsQuality(): GraphicsQuality {
    return this.graphicsQualityPref;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQualityPref = sanitizeGraphicsQuality(quality);
    this.bloomQuality = resolveEffectiveBloomQuality(this.graphicsQualityPref);
    writeGraphicsQualityPref(this.graphicsQualityPref);
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = sanitizeVolume(volume, DEFAULT_AUDIO_VOLUMES.masterVolume);
    writeMasterVolumePref(this.masterVolume);
  }

  public setMusicVolume(volume: number): void {
    this.musicVolume = sanitizeVolume(volume, DEFAULT_AUDIO_VOLUMES.musicVolume);
    writeMusicVolumePref(this.musicVolume);
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = sanitizeVolume(volume, DEFAULT_AUDIO_VOLUMES.sfxVolume);
    writeSfxVolumePref(this.sfxVolume);
  }

  public getDifficultyMode(): DifficultyModeId {
    return this.difficultyMode;
  }

  public setDifficultyMode(mode: DifficultyModeId): void {
    this.difficultyMode = sanitizeDifficultyMode(mode);
    writeDifficultyModePref(this.difficultyMode);
    syncMedkitCapsToDifficulty(this);
  }

  public allocId(): number {
    const id = this.runtime.nextEntityId;
    this.runtime.nextEntityId += 1;
    return id;
  }

  // Squad & remote mirror delegation
  public getSpawnOffset(index: number, count: number): { x: number; y: number } { return squad.getSpawnOffset(index, count); }
  public initPlayers(): void { squad.initPlayers(this); }
  public getLocalPlayer(): PlayerEntity { return squad.getLocalPlayer(this); }
  public getPlayerBySlot(slot: number): PlayerEntity | null { return squad.getPlayerBySlot(this, slot); }
  public withPlayer<T>(p: PlayerEntity, fn: () => T): T { return squad.withPlayer(this, p, fn); }
  public livingPlayers(): PlayerEntity[] { return squad.livingPlayers(this); }
  public allPlayersDown(): boolean { return squad.allPlayersDown(this); }
  public nearestLivingPlayer(x: number, y: number): PlayerEntity | null { return squad.nearestLivingPlayer(this, x, y); }
  public playersInCircle(x: number, y: number, radius: number): PlayerEntity[] { return squad.playersInCircle(this, x, y, radius); }
  public updateRevive(dt: number): void { squad.updateRevive(this, dt); }
  public revivePlayer(p: PlayerEntity, hp: number): void { squad.revivePlayer(this, p, hp); }
  public applyRemoteRoom(layout: RoomLayout): void { squad.applyRemoteRoom(this, layout); }
  public enterClientMirror(): void { squad.enterClientMirror(this); }

  // Room lifecycle & spawning delegation
  public setCharacterAppearance(next: CharacterAppearance): void { lifecycle.setCharacterAppearance(this, next); }
  public resolveAesthetic(): ResolvedAesthetic { return lifecycle.resolveAesthetic(this); }
  public resetRun(
    newSeed?: string,
    ambientOnly = false,
    startingRoom = 1,
    startInBonusRoom = false,
    forcedNpc?: RoomNpcKind,
    startWithTwoWeapons = false,
  ): void {
    lifecycle.resetRun(this, newSeed, ambientOnly, startingRoom, startInBonusRoom, forcedNpc, startWithTwoWeapons);
  }
  public syncStagePet(stageNumber: number): void { lifecycle.syncStagePet(this, stageNumber); }
  public addFloorDecal(x: number, y: number, kind: FloorDecalKind, color: string, radius = 18, alpha = 0.42): void {
    lifecycle.addFloorDecal(this, x, y, kind, color, radius, alpha);
  }
  public getSanctuaryStationLabels(): string[] { return lifecycle.getSanctuaryStationLabels(this); }
  public loadBonusRoom(): void { lifecycle.loadBonusRoom(this); }
  public loadNextCombatRoom(chosenDoorId?: string): void { lifecycle.loadNextCombatRoom(this, chosenDoorId); }
  public spawnRoomHazards(): void { spawning.spawnRoomHazards(this); }
  public spawnRoomTraps(): void { spawning.spawnRoomTraps(this); }
  public spawnRoomEnemies(roomNumber: number, ambientTitleMode: boolean): void { spawning.spawnRoomEnemies(this, roomNumber, ambientTitleMode); }

  // Weapons, mana & room interactions delegation
  public offerWeapon(weapon: WeaponId): { equipped: boolean; needsSwap: boolean; duplicateGold: number } { return interactions.offerWeapon(this, weapon); }
  public replaceWeaponSlot(slotIndex: 0 | 1): boolean { return interactions.replaceWeaponSlot(this, slotIndex); }
  public declineWeaponOffer(): boolean { return interactions.declineWeaponOffer(this); }
  public switchWeaponSlot(slotIndex: 0 | 1): boolean { return interactions.switchWeaponSlot(this, slotIndex); }
  public switchWeapon(weapon: WeaponId): boolean { return interactions.switchWeapon(this, weapon); }
  public cycleWeapon(delta: 1 | -1): WeaponId { return interactions.cycleWeapon(this, delta); }
  public restoreMana(amount: number, showText = false): number { return interactions.restoreMana(this, amount, showText); }
  public spendMana(cost: number): boolean { return interactions.spendMana(this, cost); }
  public isNearBonusAltar(): boolean { return interactions.isNearBonusAltar(this); }
  public isNearGashapon(): boolean { return interactions.isNearGashapon(this); }
  public isNearChallengeObelisk(): boolean { return interactions.isNearChallengeObelisk(this); }
  public isNearNpc(): boolean { return interactions.isNearNpc(this); }
  public isNearWeaponDrop(): boolean { return interactions.isNearWeaponDrop(this); }
  public openNpcOffers(): boolean { return interactions.openNpcOffers(this); }
  public interactWithWeaponDrop(): { needsSwap: boolean; equippedWeapon: WeaponId | null } { return interactions.interactWithWeaponDrop(this); }
  public spinGashapon(): ReturnType<typeof interactions.spinGashapon> {
    return interactions.spinGashapon(this);
  }
  public startChallengeWaves(): boolean { return interactions.startChallengeWaves(this); }
  public spawnChallengeWave(wave: number): void { interactions.spawnChallengeWave(this, wave); }
  public completeChallengeReward(): { needsWeaponSwap: boolean } { return interactions.completeChallengeReward(this); }

  // Upgrades, synergies & elemental reactions delegation
  public getRerollCost(): number { return upgrades.getRerollCost(this); }
  public rollRelicDraft(contextKey = 'room1'): UpgradeOption[] { return upgrades.rollRelicDraft(this, contextKey); }
  public rollStagePerks(isBossReward: boolean): UpgradeOption[] { return upgrades.rollStagePerks(this, isBossReward); }
  public rollCursedPacts(): UpgradeOption[] { return upgrades.rollCursedPacts(this); }
  public rerollUpgradeChoices(): boolean { return upgrades.rerollUpgradeChoices(this); }
  public skipUpgradeForGold(): number { return upgrades.skipUpgradeForGold(this); }
  public applyUpgradeById(upgradeId: string): boolean { return upgrades.applyUpgradeById(this, upgradeId); }
  public triggerElementalReaction(enemy: EnemyEntity, kind: 'thermal_shock' | 'acid_burst'): void {
    upgrades.triggerElementalReaction(this, enemy, kind);
  }
  public getActiveSynergyLabels(): string[] { return upgrades.getActiveSynergyLabels(this); }

  // Projectiles, VFX & visual pool delegation
  public spawnProjectile(params: SpawnProjectileParams): ProjectileEntity { return vfx.spawnProjectile(this, params); }
  public spawnBeamFlash(x1: number, y1: number, x2: number, y2: number, color: string, width = 5, maxLife = 0.16): void {
    vfx.spawnBeamFlash(this, x1, y1, x2, y2, color, width, maxLife);
  }
  public spawnSlashEffect(x: number, y: number, angle: number, radius: number, arc: number, color = '#f8fafc', hostile = false): void {
    vfx.spawnSlashEffect(this, x, y, angle, radius, arc, color, hostile);
  }
  public spawnShockwave(x: number, y: number, maxRadius: number, color: string, maxLife = 0.34): void {
    vfx.spawnShockwave(this, x, y, maxRadius, color, maxLife);
  }
  public spawnMuzzleFlash(x: number, y: number, angle: number, color: string, radius = 22, maxLife = 0.085, weaponId?: WeaponId): void {
    vfx.spawnMuzzleFlash(this, x, y, angle, color, radius, maxLife, weaponId);
  }
  public spawnDashGhost(x: number, y: number, aimAngle: number, color: string): void { vfx.spawnDashGhost(this, x, y, aimAngle, color); }
  public spawnMortarTelegraph(x: number, y: number, radius: number, duration: number, damage = 1, color = '#f97316', spawnZoneKind?: 'cryo' | 'poison' | 'fire', isHeavyTelegraph?: boolean, fromBoss?: boolean): void {
    vfx.spawnMortarTelegraph(this, x, y, radius, duration, damage, color, spawnZoneKind, isHeavyTelegraph, fromBoss);
  }
  public spawnParticles(x: number, y: number, color: string, count: number, speed: number, sizeRange: [number, number] = [2.2, 4.8]): void {
    vfx.spawnParticles(this, x, y, color, count, speed, sizeRange);
  }
  public spawnDirectionalParticles(x: number, y: number, dirX: number, dirY: number, color: string, count: number, speed: number, spreadRad = 0.65): void {
    vfx.spawnDirectionalParticles(this, x, y, dirX, dirY, color, count, speed, spreadRad);
  }
  /** Shows a floating text here and on every guest. `mergeAmount` is the value of a mergeable non-crit hit. */
  public spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    category: FloatingTextCategory,
    scale = 1,
    mergeAmount = 0,
    lifeSec?: number,
  ): void {
    floating.spawnFloatingText(this, x, y, text, color, category, scale, mergeAmount, lifeSec);
    this.floatingTextRelay?.({ x, y, text, color, category, scale, amount: mergeAmount });
  }
  /** Same, never sent to guests: for cues that already travel as their own FX, and for this machine's own profile progress. */
  public spawnLocalFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    category: FloatingTextCategory,
    scale = 1,
    mergeAmount = 0,
    lifeSec?: number,
  ): void {
    floating.spawnFloatingText(this, x, y, text, color, category, scale, mergeAmount, lifeSec);
  }
  public updateVisualPools(dt: number): void { vfx.updateVisualPools(this, dt); }

  // Combat, hazards & scoring delegation
  public damageHazard(hazard: HazardEntity, amount: number): boolean { return combat.damageHazard(this, hazard, amount); }
  public triggerHazard(hazard: HazardEntity): void { combat.triggerHazard(this, hazard); }
  public detonateExplosion(x: number, y: number, radius: number, enemyDamage: number, playerSelfDamage: number, kind: HazardKind | 'rocket', canChainHazards: boolean): void {
    combat.detonateExplosion(this, x, y, radius, enemyDamage, playerSelfDamage, kind, canChainHazards);
  }
  public damageEnemy(enemy: EnemyEntity, rawDamage: number, knockX: number, knockY: number, allowReflexCrit: boolean, strike?: StrikeInfo): { killed: boolean; isReflexCrit: boolean; finalDamage: number; reactionMs?: number } {
    return combat.damageEnemy(this, enemy, rawDamage, knockX, knockY, allowReflexCrit, strike);
  }
  public damagePlayer(amount: number, sourceLabel: string): boolean { return combat.damagePlayer(this, amount, sourceLabel); }
  public addScore(points: number): void { combat.addScore(this, points); }
  public livingEnemyCount(): number { return combat.livingEnemyCount(this); }
  public getLivingBoss(): EnemyEntity | null { return combat.getLivingBoss(this); }
  public buildHudSnapshot(phase: GamePhase, muted: boolean, tickCount: number, musicMuted = false): HudSnapshot {
    return buildWorldHudSnapshot(this, phase, muted, tickCount, musicMuted);
  }
}
