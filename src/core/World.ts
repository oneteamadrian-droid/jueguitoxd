import {
  AESTHETIC_THEMES,
  ARENA_CONFIG,
  BIOME_PALETTES,
  ENGINE_CONFIG,
  getCoopScaling,
  MAX_EQUIPPED_WEAPONS,
  MAX_PLAYERS,
  PET_CONFIGS,
  WEAPON_META_MAP,
} from './config';
import {
  describeRoomProgress,
  generateBonusRoomLayout,
  generateRoomLayout,
  oppositeDirection,
} from './RoomGenerator';
import {
  loadCharacterAppearance,
  sanitizeAppearance,
  saveCharacterAppearance,
} from './character';
import {
  buildBlacksmithUpgrades,
  buildHealerServices,
  CURSED_PACT_POOL,
  STAGE_PERK_POOL,
} from './upgrades';
import type {
  AestheticStyle,
  AmbientMote,
  BeamFlash,
  BiomeTrapEntity,
  BossHudInfo,
  CharacterAppearance,
  DashGhostEffect,
  EnemyArchetype,
  EnemyEntity,
  ExitDirection,
  FloatingTextEntity,
  FloorDecal,
  FloorDecalKind,
  GameEvents,
  GamePhase,
  HazardEntity,
  HazardKind,
  HudSnapshot,
  MortarTelegraph,
  MultiplayerMode,
  MuzzleFlashEffect,
  ParticleEntity,
  PetEntity,
  PetKind,
  PickupEntity,
  PlayerEntity,
  ProjectileEntity,
  ProjectileKind,
  ResolvedAesthetic,
  RoomLayout,
  RoomNpcKind,
  ShockwaveEffect,
  SlashEffect,
  SquadMemberHud,
  SquadSeat,
  StatusZoneEntity,
  UpgradeModalMode,
  UpgradeOption,
  WeaponId,
} from './types';
import { createEnemy, ENEMY_CONFIGS } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import { createPlayer } from '../entities/Player';
import { createEmptyProjectile, initProjectile } from '../entities/Projectile';
import type { EventBus } from '../engine/EventBus';
import { ObjectPool } from '../engine/ObjectPool';
import { generateSeedCode, SeededRng } from '../engine/SeededRng';
import { SpatialHashGrid } from '../engine/SpatialHashGrid';

const BEST_SCORE_KEY = 'solo_roguelike_normal_best_v1';
const MAX_FLOOR_DECALS = 64;

function readBestScore(): number {
  if (typeof window === 'undefined') return 0;
  try {
    return Number(window.localStorage.getItem(BEST_SCORE_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function writeBestScore(score: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BEST_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function petKindForStage(stageNumber: number): PetKind | null {
  if (stageNumber < 2 || stageNumber % 3 === 1) return null;
  const petCycle: PetKind[] = ['hound', 'owl', 'frost_slime'];
  const slot = Math.floor(stageNumber - 2 - Math.floor((stageNumber - 2) / 3));
  return petCycle[slot % petCycle.length];
}

function readHapticsPref(): boolean {
  try {
    return window.localStorage.getItem('jueguitoxd.haptics') !== '0';
  } catch {
    return true;
  }
}

export class World {
  public seed: string;
  public rng: SeededRng;
  /** Always dynamic ('auto') — driven strictly by biome + procedural map generation */
  public readonly aestheticMode: AestheticStyle = 'auto';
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
  public beamFlashes: BeamFlash[] = [];
  public slashes: SlashEffect[] = [];
  public shockwaves: ShockwaveEffect[] = [];
  public muzzleFlashes: MuzzleFlashEffect[] = [];
  public dashGhosts: DashGhostEffect[] = [];

  public readonly projectiles: ObjectPool<ProjectileEntity>;
  public readonly particles: ObjectPool<ParticleEntity>;
  public readonly floatingTexts: ObjectPool<FloatingTextEntity>;
  public readonly enemyGrid: SpatialHashGrid<EnemyEntity>;
  public readonly bus: EventBus<GameEvents>;

  public score = 0;
  public bestScore = readBestScore();
  /** Phone vibration feedback (on by default; set localStorage 'jueguitoxd.haptics' to '0' to disable). */
  public localHaptics = readHapticsPref();
  /** Gold / Oro currency (mirrored as shards for backwards compatibility) */
  public shards = 35;
  public curses = 0;
  public rerollCountInModal = 0;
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
  public activeAttackTokens = 0;
  public roomElapsedTime = 0;
  public roomClearAnnounced = false;
  public defeatBeatTimer = 0;
  public defeatReason = '';
  public bossIntroTimer = 0;
  public gashaponMessage = '';
  public gashaponMessageTimer = 0;

  private nextEntityId = 1;
  private lowManaTextCooldown = 0;

  constructor(bus: EventBus<GameEvents>, initialSeed?: string) {
    this.bus = bus;
    this.seed = (initialSeed || generateSeedCode()).toUpperCase();
    this.rng = new SeededRng(this.seed);

    this.projectiles = new ObjectPool(ENGINE_CONFIG.projectilePoolCapacity, createEmptyProjectile);
    this.particles = new ObjectPool(ENGINE_CONFIG.particlePoolCapacity, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 3,
      color: '#38bdf8',
      drag: 0.92,
    }));
    this.floatingTexts = new ObjectPool(ENGINE_CONFIG.floatingTextPoolCapacity, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -52,
      text: '',
      color: '#ffffff',
      life: 0,
      maxLife: 0.75,
      scale: 1,
    }));
    this.enemyGrid = new SpatialHashGrid<EnemyEntity>(ENGINE_CONFIG.spatialCellSize);

    this.room = generateRoomLayout(this.seed, 1, 'south');
    this.initPlayers();
    this.spawnRoomHazards();
    this.spawnRoomTraps();
    this.initAmbientMotes();
    this.spawnRoomEnemies(1, true);
  }

  public get gold(): number {
    return this.shards;
  }

  public set gold(val: number) {
    this.shards = Math.max(0, Math.round(val));
  }

  // ---------------------------------------------------------------------------------------------
  // Co-op squad support (up to MAX_PLAYERS). The classic systems keep reading `world.player`.
  // ---------------------------------------------------------------------------------------------

  public get playerCount(): number {
    return Math.max(1, this.players.length);
  }

  public getSpawnOffset(index: number, count: number): { x: number; y: number } {
    if (count <= 1) return { x: 0, y: 0 };
    const ang = (index / count) * Math.PI * 2 - Math.PI * 0.5;
    return { x: Math.cos(ang) * 38, y: Math.sin(ang) * 38 };
  }

  /** (Re)creates every squad member from `squadRoster` and points `player` at the local one. */
  public initPlayers(): void {
    const seats: SquadSeat[] =
      this.squadRoster.length > 0
        ? this.squadRoster.slice(0, MAX_PLAYERS)
        : [{ slot: 0, name: 'J1', appearance: this.appearance }];
    const spawn = this.room.playerSpawn;
    const list: PlayerEntity[] = seats.map((seat, i) => {
      const off = this.getSpawnOffset(i, seats.length);
      return createPlayer(
        { x: spawn.x + off.x, y: spawn.y + off.y },
        { slot: seat.slot, name: seat.name, appearance: seat.appearance },
      );
    });
    this.players = list;
    this.player = list.find((p) => p.slot === this.localSlot) ?? list[0];
  }

  public getLocalPlayer(): PlayerEntity {
    return this.players.find((p) => p.slot === this.localSlot) ?? this.players[0] ?? this.player;
  }

  public getPlayerBySlot(slot: number): PlayerEntity | null {
    return this.players.find((p) => p.slot === slot) ?? null;
  }

  /** Runs `fn` with `world.player` pointing at `p`, always restoring the previous acting player. */
  public withPlayer<T>(p: PlayerEntity, fn: () => T): T {
    const prev = this.player;
    this.player = p;
    try {
      return fn();
    } finally {
      this.player = prev;
    }
  }

  public livingPlayers(): PlayerEntity[] {
    return this.players.filter((p) => p.hp > 0);
  }

  public allPlayersDown(): boolean {
    for (let i = 0; i < this.players.length; i++) {
      if (this.players[i].hp > 0) return false;
    }
    return true;
  }

  public nearestLivingPlayer(x: number, y: number): PlayerEntity | null {
    let best: PlayerEntity | null = null;
    let bestD = Infinity;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.hp <= 0) continue;
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** Living players whose body overlaps the given circle. */
  public playersInCircle(x: number, y: number, radius: number): PlayerEntity[] {
    const out: PlayerEntity[] = [];
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p.hp > 0 && Math.hypot(p.x - x, p.y - y) <= radius) out.push(p);
    }
    return out;
  }

  /**
   * Teammates revive a downed ally by standing next to them. More helpers = faster revive.
   */
  public updateRevive(dt: number): void {
    if (this.players.length <= 1) return;
    const REVIVE_SECONDS = 2.6;
    const REVIVE_RANGE = 74;
    for (let i = 0; i < this.players.length; i++) {
      const d = this.players[i];
      if (d.hp > 0) continue;
      d.downed = true;
      let helpers = 0;
      for (let j = 0; j < this.players.length; j++) {
        const h = this.players[j];
        if (h.hp > 0 && Math.hypot(h.x - d.x, h.y - d.y) <= REVIVE_RANGE) helpers += 1;
      }
      if (helpers > 0) {
        d.reviveProgress = Math.min(1, d.reviveProgress + (dt / REVIVE_SECONDS) * (1 + 0.5 * (helpers - 1)));
      } else {
        d.reviveProgress = Math.max(0, d.reviveProgress - dt * 0.45);
      }
      if (d.reviveProgress >= 1) {
        this.revivePlayer(d, Math.max(1, Math.ceil(d.maxHp * 0.5)));
      }
    }
  }

  public revivePlayer(p: PlayerEntity, hp: number): void {
    p.hp = Math.min(p.maxHp, Math.max(1, hp));
    p.trailHp = p.hp;
    p.downed = false;
    p.reviveProgress = 0;
    p.invulnTimer = 1.6;
    p.vx = 0;
    p.vy = 0;
    this.spawnParticles(p.x, p.y, '#34d399', 22, 230, [2.4, 4.8]);
    this.spawnShockwave(p.x, p.y, 70, '#34d399', 0.4);
    this.spawnFloatingText(p.x, p.y - 30, '¡REANIMADO!', '#34d399', 1.15);
    this.bus.emit('playerRevived', { slot: p.slot, x: p.x, y: p.y });
  }

  /**
   * Remote client: adopt the room the host just loaded. Entities (enemies, hazards, pickups, shots)
   * are NOT created here; they arrive in snapshots.
   */
  public applyRemoteRoom(layout: RoomLayout): void {
    this.clearTransientRoomState();
    this.room = layout;
    this.enemies = [];
    this.hazards = [];
    this.biomeTraps = [];
    this.spawnRoomTraps();
    this.initAmbientMotes();
    this.roomClearAnnounced = layout.exitGate.unlocked;
  }

  /** Remote client: after resetRun(), throw away the locally generated entities (the host is the authority). */
  public enterClientMirror(): void {
    this.netRole = 'client';
    this.enemies = [];
    this.hazards = [];
    this.pickups = [];
    this.projectiles.clear();
    this.statusZones = [];
    this.mortarTelegraphs = [];
  }

  public getCoop() {
    return getCoopScaling(this.playerCount);
  }

  public setCharacterAppearance(next: CharacterAppearance): void {
    this.appearance = sanitizeAppearance(next);
    saveCharacterAppearance(this.appearance);
  }

  public resolveAesthetic(): ResolvedAesthetic {
    return this.room.resolvedAesthetic;
  }

  public allocId(): number {
    const id = this.nextEntityId;
    this.nextEntityId += 1;
    return id;
  }

  /** Remote clients display the reroll price computed by the host. */
  public rerollCostOverride: number | null = null;

  public getRerollCost(): number {
    if (this.netRole === 'client' && this.rerollCostOverride !== null) return this.rerollCostOverride;
    return 25 + this.rerollCountInModal * 15;
  }

  public resetRun(
    newSeed?: string,
    ambientOnly = false,
    startingRoom = 1,
    startInBonusRoom = false,
    forcedNpc?: RoomNpcKind,
    startWithTwoWeapons = false,
  ): void {
    if (newSeed && newSeed.trim().length > 0) {
      this.seed = newSeed.trim().toUpperCase().slice(0, 12);
    }
    this.rng = new SeededRng(this.seed);
    this.score = 0;
    this.shards = startInBonusRoom || forcedNpc ? 95 : 35;
    this.curses = 0;
    this.rerollCountInModal = 0;
    this.combo = 1.0;
    this.comboDecayTimer = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.reflexCrits = 0;
    this.reactionSamples = [];
    this.appliedUpgrades = [];
    this.upgradeChoices = [];
    this.upgradeMode = 'stage_perk';
    this.bossWeaponOffer = null;
    this.pendingWeaponOffer = null;
    this.pendingAdvanceAfterWeaponSwap = false;
    this.activeAttackTokens = 0;
    this.defeatBeatTimer = 0;
    this.defeatReason = '';
    this.bossIntroTimer = 0;
    this.gashaponMessage = '';
    this.gashaponMessageTimer = 0;
    this.lowManaTextCooldown = 0;

    this.projectiles.clear();
    this.particles.clear();
    this.floatingTexts.clear();
    this.pickups = [];
    this.floorDecals = [];
    this.statusZones = [];
    this.mortarTelegraphs = [];
    this.beamFlashes = [];
    this.slashes = [];
    this.shockwaves = [];

    const safeRoom = Math.max(1, Math.floor(startingRoom));
    if (startInBonusRoom) {
      const nextStage = Math.max(2, describeRoomProgress(safeRoom).stageNumber + 1);
      this.pendingNextRoomNumber = safeRoom + 1;
      this.room = generateBonusRoomLayout(this.seed, safeRoom, nextStage, 'south');
      this.initPlayers();
      if (startWithTwoWeapons) {
        for (const p of this.players) p.unlockedWeapons = ['flick', 'shotgun'];
      }
      this.spawnRoomHazards();
      this.spawnRoomTraps();
      this.initAmbientMotes();
      this.enemies = [];
      this.roomElapsedTime = 0;
      this.roomClearAnnounced = true;
      this.syncStagePet(nextStage);
      return;
    }

    this.room = generateRoomLayout(this.seed, safeRoom, 'south', forcedNpc);
    this.pendingNextRoomNumber = safeRoom + 1;
    this.initPlayers();
    if (startWithTwoWeapons) {
      for (const p of this.players) p.unlockedWeapons = ['flick', 'shotgun'];
    }
    this.remapDuplicateWeaponDrop();
    this.spawnRoomHazards();
    this.spawnRoomTraps();
    this.initAmbientMotes();
    this.spawnRoomEnemies(safeRoom, ambientOnly);
    this.syncStagePet(ambientOnly ? 1 : this.room.floorNumber);
  }

  private remapDuplicateWeaponDrop(): void {
    const drop = this.room.weaponDrop;
    if (!drop) return;
    if (this.player.unlockedWeapons.includes(drop.weaponId)) {
      const candidates: WeaponId[] = (['shotgun', 'sniper', 'plasma', 'rocket', 'flick'] as WeaponId[]).filter(
        (w) => !this.player.unlockedWeapons.includes(w),
      );
      if (candidates.length > 0) {
        drop.weaponId = this.rng.pick(candidates);
      }
    }
  }

  public syncStagePet(stageNumber: number): void {
    const kind = petKindForStage(stageNumber);
    if (!kind) {
      this.pet = null;
      return;
    }
    const meta = PET_CONFIGS[kind];
    const spawnX = this.room.playerSpawn.x - 42;
    const spawnY = this.room.playerSpawn.y + 12;
    if (this.pet && this.pet.kind === kind) {
      this.pet.x = spawnX;
      this.pet.y = spawnY;
      this.pet.prevX = spawnX;
      this.pet.prevY = spawnY;
      this.pet.vx = 0;
      this.pet.vy = 0;
      return;
    }
    this.pet = {
      kind,
      name: meta.name,
      abilityLabel: meta.abilityLabel,
      x: spawnX,
      y: spawnY,
      prevX: spawnX,
      prevY: spawnY,
      vx: 0,
      vy: 0,
      radius: 13,
      facing: 0,
      actionCooldown: 0.4,
      manaTickTimer: 0,
      healUsedThisStage: false,
      bobPhase: 0,
    };
  }

  private clearTransientRoomState(): void {
    this.projectiles.clear();
    this.pickups = [];
    this.floorDecals = [];
    this.statusZones = [];
    this.mortarTelegraphs = [];
    this.beamFlashes = [];
    this.slashes = [];
    this.shockwaves = [];
    this.muzzleFlashes = [];
    this.dashGhosts = [];
    this.activeAttackTokens = 0;
    this.roomElapsedTime = 0;
    this.gashaponMessage = '';
    this.gashaponMessageTimer = 0;
  }

  private initAmbientMotes(): void {
    this.ambientMotes = [];
    const wall = ARENA_CONFIG.wallThickness;
    const count = 24; // lightweight for mobile 60fps
    for (let i = 0; i < count; i++) {
      this.ambientMotes.push({
        x: wall + Math.random() * (this.room.width - wall * 2),
        y: wall + Math.random() * (this.room.height - wall * 2),
        vx: (Math.random() - 0.5) * 16,
        vy: -8 - Math.random() * 14,
        size: 1.4 + Math.random() * 2.2,
        alpha: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public addFloorDecal(
    x: number,
    y: number,
    kind: FloorDecalKind,
    color: string,
    radius = 18,
    alpha = 0.42,
  ): void {
    if (this.floorDecals.length >= MAX_FLOOR_DECALS) {
      this.floorDecals.shift();
    }
    this.floorDecals.push({
      x,
      y,
      radius,
      rotation: Math.random() * Math.PI * 2,
      kind,
      color,
      alpha,
    });
  }

  private placePlayerAtSpawn(): void {
    const n = this.players.length;
    for (let i = 0; i < n; i++) {
      const p = this.players[i];
      const off = this.getSpawnOffset(i, n);
      p.x = this.room.playerSpawn.x + off.x;
      p.y = this.room.playerSpawn.y + off.y;
      p.prevX = p.x;
      p.prevY = p.y;
      p.vx = 0;
      p.vy = 0;
      p.invulnTimer = 0.85;
      p.freezeTimer = 0;
      p.poisonTimer = 0;
      p.poisonExposure = 0;
      p.trackingActive = false;
      p.trackingLockedEnemyId = null;
      // Fallen squad members get back on their feet (at half health) when the team reaches a new room.
      if (p.hp <= 0 && n > 1) {
        p.hp = Math.max(1, Math.ceil(p.maxHp * 0.5));
        p.trailHp = p.hp;
        p.downed = false;
        p.reviveProgress = 0;
      }
    }

    if (this.pet) {
      const lead = this.players[0] ?? this.player;
      this.pet.x = lead.x - 42;
      this.pet.y = lead.y + 12;
      this.pet.prevX = this.pet.x;
      this.pet.prevY = this.pet.y;
      this.pet.vx = 0;
      this.pet.vy = 0;
    }
  }

  public getSanctuaryStationLabels(): string[] {
    const labels: string[] = [];
    if (this.room.gashapon) labels.push('Gashapon');
    if (this.room.bonusAltar) labels.push('Altar');
    if (this.room.challengeObelisk) labels.push('Obelisco');
    return labels;
  }

  public loadBonusRoom(): void {
    const entryDir = oppositeDirection(this.room.exitGate.direction);
    const completedRoom = this.room.roomNumber;
    const nextRoomNumber = completedRoom + 1;
    const nextProgress = describeRoomProgress(nextRoomNumber);

    this.pendingNextRoomNumber = nextRoomNumber;
    this.clearTransientRoomState();
    this.roomClearAnnounced = true;
    this.room = generateBonusRoomLayout(this.seed, completedRoom, nextProgress.stageNumber, entryDir);
    this.spawnRoomHazards();
    this.spawnRoomTraps();
    this.initAmbientMotes();
    this.enemies = [];
    this.syncStagePet(nextProgress.stageNumber);
    if (this.pet) this.pet.healUsedThisStage = false;
    this.placePlayerAtSpawn();
    for (const sp of this.players) {
      this.withPlayer(sp, () => this.restoreMana(Math.round(sp.maxMana * 0.45)));
    }
    const stations = this.getSanctuaryStationLabels().join(' · ').toUpperCase();
    this.spawnFloatingText(
      this.room.width * 0.5,
      this.room.height * 0.5 - 82,
      `SANTUARIO BONUS · ${stations}`,
      '#fbbf24',
      1.05,
    );
  }

  public loadNextCombatRoom(): void {
    const entryDir: ExitDirection = oppositeDirection(this.room.exitGate.direction);
    const prevStage = this.room.floorNumber;
    const nextRoomNumber = this.room.isBonusRoom ? this.pendingNextRoomNumber : this.room.roomNumber + 1;

    this.clearTransientRoomState();
    this.roomClearAnnounced = false;
    this.room = generateRoomLayout(this.seed, nextRoomNumber, entryDir);
    this.pendingNextRoomNumber = nextRoomNumber + 1;
    this.remapDuplicateWeaponDrop();

    if (this.room.floorNumber !== prevStage || !this.pet) {
      this.syncStagePet(this.room.floorNumber);
      if (this.pet && this.room.floorNumber !== prevStage) {
        this.pet.healUsedThisStage = false;
      }
    }

    this.placePlayerAtSpawn();
    this.spawnRoomHazards();
    this.spawnRoomTraps();
    this.initAmbientMotes();
    this.spawnRoomEnemies(nextRoomNumber, false);
  }

  public loadNextRoom(): void {
    this.loadNextCombatRoom();
  }

  public spawnRoomHazards(): void {
    this.hazards = this.room.hazardSpawns.map((h) => ({
      id: this.allocId(),
      kind: h.kind,
      x: h.x,
      y: h.y,
      radius: h.kind === 'crate' ? 20 : 19,
      hp: h.kind === 'crate' ? 22 : 18,
      maxHp: h.kind === 'crate' ? 22 : 18,
      hitFlashTimer: 0,
      detonated: false,
    }));
  }

  public spawnRoomTraps(): void {
    this.biomeTraps = this.room.biomeTrapSpawns.map((t, idx) => ({
      id: this.allocId(),
      kind: t.kind,
      x: t.x,
      y: t.y,
      radius: t.radius,
      cycleTimer: (idx * 1.4) % 3.6,
      active: t.kind === 'ice_patch' || t.kind === 'acid_pool',
    }));
  }

  public spawnRoomEnemies(roomNumber: number, ambientTitleMode: boolean): void {
    this.enemies = [];
    this.activeAttackTokens = 0;
    this.roomElapsedTime = 0;
    this.roomClearAnnounced = false;

    const spawnRng = new SeededRng(`${this.seed}:spawns:${roomNumber}`);

    if (ambientTitleMode) {
      const count = Math.min(4, this.room.enemySpawns.length);
      for (let i = 0; i < count; i++) {
        const arch: EnemyArchetype = i % 2 === 0 ? 'feinter' : 'zigzag';
        this.enemies.push(createEnemy(this.allocId(), arch, this.room.enemySpawns[i], 1, spawnRng));
      }
      return;
    }

    if (this.room.isBossRoom) {
      const palette = BIOME_PALETTES[this.room.biomeIndex % BIOME_PALETTES.length];
      const bossPos = this.room.enemySpawns[0] ?? { x: this.room.width * 0.5, y: 240 };
      this.enemies.push(
        createEnemy(this.allocId(), 'boss', bossPos, roomNumber, spawnRng, {
          bossName: palette.bossName,
          hasShield: true,
          playerCount: this.playerCount,
        }),
      );
      if (this.room.floorNumber >= 6) {
        const escort1 = this.room.enemySpawns[1] ?? { x: 340, y: 200 };
        const escort2 = this.room.enemySpawns[2] ?? { x: this.room.width - 340, y: 200 };
        this.enemies.push(createEnemy(this.allocId(), 'zigzag', escort1, roomNumber, spawnRng, { hasShield: true, playerCount: this.playerCount }));
        this.enemies.push(createEnemy(this.allocId(), 'sniper', escort2, roomNumber, spawnRng, { hasShield: true, playerCount: this.playerCount }));
      }
      return;
    }

    const coop = getCoopScaling(this.playerCount);
    const baseCount = Math.min(this.room.enemySpawns.length, 3 + Math.floor(roomNumber * 0.95));
    const desiredCount = Math.min(22, baseCount + coop.enemyCountBonus);
    const pool: EnemyArchetype[] =
      roomNumber === 1
        ? ['feinter', 'zigzag', 'swarmer', 'sniper']
        : roomNumber === 2
          ? ['feinter', 'zigzag', 'sniper', 'swarmer', 'blinker']
          : ['feinter', 'zigzag', 'sniper', 'blinker', 'mortar', 'bulwark', 'swarmer'];

    const shieldChance = roomNumber <= 1 ? 0 : Math.min(0.65, 0.18 + (roomNumber - 2) * 0.065);

    for (let i = 0; i < desiredCount; i++) {
      const isElite = this.room.isEliteRoom && i === 0;
      const archetype: EnemyArchetype = isElite
        ? spawnRng.pick(['feinter', 'zigzag', 'sniper', 'blinker', 'bulwark', 'mortar'])
        : i === 0
          ? 'feinter'
          : i === 1 && roomNumber === 1
            ? 'zigzag'
            : spawnRng.pick(pool);

      const hasShield = isElite ? spawnRng.chance(0.75) : shieldChance > 0 && spawnRng.chance(shieldChance);
      const spawnPts = this.room.enemySpawns;
      const basePos = spawnPts[i % spawnPts.length];
      const edge = ARENA_CONFIG.wallThickness + 36;
      const pos =
        i < spawnPts.length
          ? basePos
          : {
              x: Math.max(edge, Math.min(this.room.width - edge, basePos.x + spawnRng.range(-52, 52))),
              y: Math.max(edge, Math.min(this.room.height - edge, basePos.y + spawnRng.range(-52, 52))),
            };
      this.enemies.push(
        createEnemy(this.allocId(), archetype, pos, roomNumber, spawnRng, {
          isElite,
          hasShield,
          playerCount: this.playerCount,
        }),
      );
    }
  }

  /**
   * Equips a weapon if the player has a free slot (< 2 weapons).
   * If already holding 2 weapons, queues `pendingWeaponOffer` and flags `needsSwap = true`.
   */
  public offerWeapon(weapon: WeaponId): { equipped: boolean; needsSwap: boolean; duplicateGold: number } {
    if (this.player.unlockedWeapons.includes(weapon)) {
      this.gold += 25;
      this.spawnFloatingText(this.player.x, this.player.y - 38, 'ARMA DUPLICADA · +25 ORO', '#fbbf24', 0.96);
      return { equipped: false, needsSwap: false, duplicateGold: 25 };
    }
    if (this.player.unlockedWeapons.length < MAX_EQUIPPED_WEAPONS) {
      this.player.unlockedWeapons.push(weapon);
      this.player.activeWeapon = weapon;
      const meta = WEAPON_META_MAP[weapon];
      this.appliedUpgrades.push(`Arma: ${meta.label}`);
      this.spawnFloatingText(this.player.x, this.player.y - 42, `EQUIPADA: ${meta.label.toUpperCase()}`, meta.color, 1.1);
      return { equipped: true, needsSwap: false, duplicateGold: 0 };
    }
    this.pendingWeaponOffer = weapon;
    this.upgradeMode = 'weapon_swap';
    this.upgradeChoices = [];
    return { equipped: false, needsSwap: true, duplicateGold: 0 };
  }

  public unlockWeapon(weapon: WeaponId): boolean {
    const res = this.offerWeapon(weapon);
    return res.equipped;
  }

  public replaceWeaponSlot(slotIndex: 0 | 1): boolean {
    const incoming = this.pendingWeaponOffer;
    if (!incoming || slotIndex < 0 || slotIndex >= this.player.unlockedWeapons.length) return false;
    const prev = this.player.unlockedWeapons[slotIndex];
    this.player.unlockedWeapons[slotIndex] = incoming;
    this.player.activeWeapon = incoming;
    this.pendingWeaponOffer = null;
    const meta = WEAPON_META_MAP[incoming];
    const prevMeta = WEAPON_META_MAP[prev];
    this.appliedUpgrades.push(`Cambio: ${meta.shortLabel} (por ${prevMeta.shortLabel})`);
    this.gashaponMessage = `Equipaste ${meta.label} en Ranura ${slotIndex + 1}`;
    this.gashaponMessageTimer = 2.8;
    this.spawnFloatingText(this.player.x, this.player.y - 42, `NUEVA: ${meta.label.toUpperCase()}`, meta.color, 1.12);
    return true;
  }

  public declineWeaponOffer(): boolean {
    if (!this.pendingWeaponOffer) return false;
    this.pendingWeaponOffer = null;
    this.gold += 20;
    this.gashaponMessage = 'Conservaste tus armas · +20 Oro de chatarra';
    this.gashaponMessageTimer = 2.5;
    this.spawnFloatingText(this.player.x, this.player.y - 38, '+20 ORO CHATARRA', '#fbbf24', 0.96);
    return true;
  }

  public switchWeaponSlot(slotIndex: 0 | 1): boolean {
    const target = this.player.unlockedWeapons[slotIndex];
    if (!target) return false;
    return this.switchWeapon(target);
  }

  public switchWeapon(weapon: WeaponId): boolean {
    if (!this.player.unlockedWeapons.includes(weapon)) return false;
    if (this.player.activeWeapon === weapon) return false;
    this.player.activeWeapon = weapon;
    return true;
  }

  public cycleWeapon(delta: 1 | -1): WeaponId {
    const list = this.player.unlockedWeapons;
    if (list.length <= 1) return this.player.activeWeapon;
    const idx = list.indexOf(this.player.activeWeapon);
    const nextIdx = (idx + delta + list.length) % list.length;
    this.player.activeWeapon = list[nextIdx];
    return this.player.activeWeapon;
  }

  public restoreMana(amount: number, showText = false): number {
    if (amount <= 0) return 0;
    const before = this.player.mana;
    this.player.mana = Math.min(this.player.maxMana, this.player.mana + amount);
    const gained = this.player.mana - before;
    if (showText && gained >= 4) {
      this.spawnFloatingText(this.player.x, this.player.y - 26, `+${Math.round(gained)} Maná`, '#38bdf8', 0.88);
    }
    return gained;
  }

  public spendMana(cost: number): boolean {
    const effective = Math.max(1, Math.round(cost * this.player.stats.manaCostMultiplier));
    if (this.player.mana < effective) {
      this.player.lowManaFlashTimer = 0.45;
      if (this.lowManaTextCooldown <= 0) {
        this.lowManaTextCooldown = 0.9;
        this.spawnFloatingText(this.player.x, this.player.y - 30, 'SIN MANÁ · USA ESPADA', '#38bdf8', 0.95);
        this.bus.emit('lowMana', { x: this.player.x, y: this.player.y });
      }
      return false;
    }
    this.player.mana = Math.max(0, this.player.mana - effective);
    return true;
  }

  public isNearBonusAltar(): boolean {
    const altar = this.room.bonusAltar;
    if (!altar || altar.used) return false;
    if (this.room.challengeObelisk?.state === 'active') return false;
    return Math.hypot(this.player.x - altar.x, this.player.y - altar.y) <= altar.radius + this.player.radius + 50;
  }

  public isNearGashapon(): boolean {
    const g = this.room.gashapon;
    if (!g || g.exploded || g.usesLeft <= 0) return false;
    if (this.room.challengeObelisk?.state === 'active') return false;
    return Math.hypot(this.player.x - g.x, this.player.y - g.y) <= g.radius + this.player.radius + 52;
  }

  public isNearChallengeObelisk(): boolean {
    const c = this.room.challengeObelisk;
    if (!c || c.state !== 'idle') return false;
    return Math.hypot(this.player.x - c.x, this.player.y - c.y) <= c.radius + this.player.radius + 52;
  }

  public isNearNpc(): boolean {
    const npc = this.room.npc;
    if (!npc || npc.usesLeft <= 0) return false;
    if (this.livingEnemyCount() > 0) return false;
    return Math.hypot(this.player.x - npc.x, this.player.y - npc.y) <= npc.radius + this.player.radius + 54;
  }

  public isNearWeaponDrop(): boolean {
    const drop = this.room.weaponDrop;
    if (!drop || drop.collected) return false;
    if (this.livingEnemyCount() > 0) return false;
    return Math.hypot(this.player.x - drop.x, this.player.y - drop.y) <= drop.radius + this.player.radius + 48;
  }

  public openNpcOffers(): boolean {
    const npc = this.room.npc;
    if (!npc || npc.usesLeft <= 0 || this.livingEnemyCount() > 0) return false;
    this.rerollCountInModal = 0;
    this.bossWeaponOffer = null;
    if (npc.kind === 'blacksmith') {
      this.upgradeMode = 'blacksmith';
      this.upgradeChoices = buildBlacksmithUpgrades(this.player);
    } else {
      this.upgradeMode = 'healer';
      this.upgradeChoices = buildHealerServices(this.player, this.curses);
    }
    return true;
  }

  public interactWithWeaponDrop(): { needsSwap: boolean; equippedWeapon: WeaponId | null } {
    const drop = this.room.weaponDrop;
    if (!drop || drop.collected || this.livingEnemyCount() > 0) {
      return { needsSwap: false, equippedWeapon: null };
    }
    drop.collected = true;
    const res = this.offerWeapon(drop.weaponId);
    this.spawnParticles(drop.x, drop.y, WEAPON_META_MAP[drop.weaponId].color, 18, 220);
    return { needsSwap: res.needsSwap, equippedWeapon: res.equipped ? drop.weaponId : null };
  }

  /**
   * Soul Knight / Isaac-inspired Gashapon Gambling Machine:
   * Spends Gold (30 Oro) for a volatile capsule pull:
   * - 22% JACKPOT: Unlocks a new weapon or grants a random mechanical Synergy Relic!
   * - 35% CONSUMABLES: Spawns Vitality Heart + Mana Orb + Gold rebate!
   * - 25% JUNK: Chatarra oxidada (tiny score/scrap).
   * - 18% OVERLOAD: Machine overheats and EXPLODES!
   */
  public spinGashapon(): {
    ok: boolean;
    outcome?: 'jackpot' | 'consumable' | 'junk' | 'explode';
    label: string;
    needsWeaponSwap?: boolean;
  } {
    const g = this.room.gashapon;
    if (!g || g.exploded || g.usesLeft <= 0) {
      return { ok: false, label: 'Máquina fuera de servicio' };
    }
    if (this.gold < g.cost) {
      this.gashaponMessage = `Necesitas ${g.cost} Oro para girar`;
      this.gashaponMessageTimer = 2.2;
      this.spawnFloatingText(g.x, g.y - 44, `FALTA ORO (${g.cost})`, '#f43f5e', 1.0);
      return { ok: false, label: this.gashaponMessage };
    }

    this.gold -= g.cost;
    g.usesLeft -= 1;
    g.shakeTimer = 0.35;

    const roll = this.rng.next();
    if (roll < 0.24) {
      g.lastOutcome = 'jackpot';
      const unequippedWeapons: WeaponId[] = (['shotgun', 'sniper', 'plasma', 'rocket', 'flick'] as WeaponId[]).filter(
        (w) => !this.player.unlockedWeapons.includes(w),
      );

      let label: string;
      let needsWeaponSwap = false;
      if (unequippedWeapons.length > 0 && this.rng.chance(0.55)) {
        const w = this.rng.pick(unequippedWeapons);
        const res = this.offerWeapon(w);
        needsWeaponSwap = res.needsSwap;
        const meta = WEAPON_META_MAP[w];
        label = `¡PREMIO GORDO! ${meta.label}`;
      } else {
        const relic = this.rng.pick([...STAGE_PERK_POOL]);
        relic.apply(this.player);
        this.appliedUpgrades.push(`Gashapon: ${relic.title}`);
        label = `¡RELIQUIA ROTA! ${relic.title}`;
      }
      this.gashaponMessage = label;
      this.gashaponMessageTimer = 3.2;
      this.spawnShockwave(g.x, g.y, 125, '#fbbf24', 0.42);
      this.spawnParticles(g.x, g.y, '#fbbf24', 28, 280, [2.4, 5.2]);
      this.spawnFloatingText(g.x, g.y - 48, label, '#fde047', 1.18);
      this.bus.emit('gashaponSpun', { outcome: 'jackpot', label });
      return { ok: true, outcome: 'jackpot', label, needsWeaponSwap };
    }

    if (roll < 0.59) {
      g.lastOutcome = 'consumable';
      const label = 'CÁPSULA DE SUMINISTROS (+VIDA · +MANÁ · +ORO)';
      this.gashaponMessage = label;
      this.gashaponMessageTimer = 2.6;
      this.pickups.push(createPickup(this.allocId(), 'vitality', g.x - 18, g.y + 24, -75, 95, 1));
      this.pickups.push(createPickup(this.allocId(), 'mana', g.x + 18, g.y + 24, 75, 95, 35));
      this.pickups.push(createPickup(this.allocId(), 'shard', g.x, g.y + 30, 0, 120, 22));
      this.spawnParticles(g.x, g.y, '#38bdf8', 18, 210);
      this.spawnFloatingText(g.x, g.y - 46, '¡SUMINISTROS!', '#34d399', 1.08);
      this.bus.emit('gashaponSpun', { outcome: 'consumable', label });
      return { ok: true, outcome: 'consumable', label };
    }

    if (roll < 0.82) {
      g.lastOutcome = 'junk';
      const junkNames = ['Tuerca Oxidada', 'Cápsula Vacía', 'Tornillo Maldito', 'Chatarra Estática'];
      const junk = this.rng.pick(junkNames);
      const label = `BASURA: ${junk} (+50 pts)`;
      this.addScore(50);
      this.gashaponMessage = label;
      this.gashaponMessageTimer = 2.4;
      this.spawnParticles(g.x, g.y, '#94a3b8', 12, 160);
      this.spawnFloatingText(g.x, g.y - 46, junk.toUpperCase(), '#94a3b8', 0.96);
      this.bus.emit('gashaponSpun', { outcome: 'junk', label });
      return { ok: true, outcome: 'junk', label };
    }

    // 18% OVERLOAD EXPLOSION!
    g.lastOutcome = 'explode';
    g.exploded = true;
    g.usesLeft = 0;
    const label = '¡SOBRECARGA! LA MÁQUINA EXPLOTÓ';
    this.gashaponMessage = label;
    this.gashaponMessageTimer = 3.0;
    this.addFloorDecal(g.x, g.y, 'scorch', '#09090b', 56, 0.72);
    this.detonateExplosion(g.x, g.y, 138, 90, 1, 'explosive', true);
    this.spawnFloatingText(g.x, g.y - 48, '¡MÁQUINA EXPLOTADA!', '#f43f5e', 1.2);
    this.bus.emit('gashaponSpun', { outcome: 'explode', label });
    return { ok: true, outcome: 'explode', label };
  }

  /**
   * Optional 3-Wave Challenge Gauntlet inside the Sanctuary Room.
   * Locks the exit door until all 3 waves are cleared, then pays out Gold + guaranteed Relic/Weapon!
   */
  public startChallengeWaves(): boolean {
    const obelisk = this.room.challengeObelisk;
    if (!obelisk || obelisk.state !== 'idle') return false;
    obelisk.state = 'active';
    obelisk.currentWave = 1;
    obelisk.waveDelayTimer = 0;
    this.room.exitGate.unlocked = false;
    this.spawnChallengeWave(1);
    this.spawnShockwave(obelisk.x, obelisk.y, 160, '#f43f5e', 0.4);
    this.spawnFloatingText(obelisk.x, obelisk.y - 54, 'DESAFÍO · OLEADA 1/3', '#f43f5e', 1.22);
    return true;
  }

  public spawnChallengeWave(wave: number): void {
    const waveRng = new SeededRng(`${this.seed}:challenge:${this.room.floorNumber}:${wave}`);
    const count = 3 + wave + Math.floor(getCoopScaling(this.playerCount).enemyCountBonus * 0.6);
    const pool: EnemyArchetype[] = ['feinter', 'zigzag', 'sniper', 'blinker', 'bulwark', 'swarmer'];
    const spawns = this.room.enemySpawns;
    for (let i = 0; i < count; i++) {
      const pt = spawns[i % spawns.length];
      const arch = waveRng.pick(pool);
      const isElite = wave === 3 && i === 0;
      const enemy = createEnemy(
        this.allocId(),
        arch,
        { x: pt.x + waveRng.range(-24, 24), y: pt.y + waveRng.range(-24, 24) },
        Math.max(2, this.room.roomNumber + wave - 1),
        waveRng,
        { isElite, hasShield: wave >= 2 && i % 2 === 0, playerCount: this.playerCount },
      );
      this.enemies.push(enemy);
      this.spawnShockwave(enemy.x, enemy.y, 44, '#f43f5e', 0.28);
    }
  }

  public completeChallengeReward(): { needsWeaponSwap: boolean } {
    const obelisk = this.room.challengeObelisk;
    if (!obelisk) return { needsWeaponSwap: false };
    obelisk.state = 'completed';
    this.room.exitGate.unlocked = true;

    const bonusGold = Math.round((65 + this.room.floorNumber * 18) * (1 + this.curses * 0.35));
    this.gold += bonusGold;
    this.addScore(800 * this.room.floorNumber);

    const unequippedWeapons: WeaponId[] = (['shotgun', 'sniper', 'plasma', 'rocket', 'flick'] as WeaponId[]).filter(
      (w) => !this.player.unlockedWeapons.includes(w),
    );

    let rewardTitle: string;
    let needsWeaponSwap = false;
    if (unequippedWeapons.length > 0) {
      const w = this.rng.pick(unequippedWeapons);
      const res = this.offerWeapon(w);
      needsWeaponSwap = res.needsSwap;
      rewardTitle = `¡DESAFÍO SUPERADO! +${bonusGold} ORO · ${WEAPON_META_MAP[w].label.toUpperCase()}`;
    } else {
      const relic = this.rng.pick([...STAGE_PERK_POOL]);
      relic.apply(this.player);
      rewardTitle = `¡DESAFÍO SUPERADO! +${bonusGold} ORO · ${relic.title.toUpperCase()}`;
      this.appliedUpgrades.push(`Desafío: ${relic.title}`);
    }

    this.gashaponMessage = rewardTitle;
    this.gashaponMessageTimer = 3.8;
    this.spawnShockwave(obelisk.x, obelisk.y, 200, '#fbbf24', 0.5);
    this.spawnParticles(obelisk.x, obelisk.y, '#fbbf24', 36, 320, [2.5, 5.5]);
    this.spawnFloatingText(obelisk.x, obelisk.y - 54, rewardTitle, '#fde047', 1.18);
    this.pickups.push(createPickup(this.allocId(), 'vitality', obelisk.x - 24, obelisk.y + 24, -60, 80, 1));
    this.pickups.push(createPickup(this.allocId(), 'mana', obelisk.x + 24, obelisk.y + 24, 60, 80, 40));
    return { needsWeaponSwap };
  }

  public rollStagePerks(isBossReward: boolean): UpgradeOption[] {
    this.rerollCountInModal = 0;
    const draftRng = new SeededRng(
      `${this.seed}:stage:${this.room.floorNumber}:${this.room.roomNumber}${this.player.slot > 0 ? `:p${this.player.slot}` : ''}`,
    );
    const pool = [...STAGE_PERK_POOL];
    draftRng.shuffle(pool);
    this.upgradeChoices = pool.slice(0, 3);
    this.upgradeMode = isBossReward ? 'boss_reward' : 'stage_perk';

    if (isBossReward) {
      const lockedOrder: WeaponId[] = ['shotgun', 'sniper', 'plasma', 'rocket'];
      const locked = lockedOrder.filter((w) => !this.player.unlockedWeapons.includes(w));
      this.bossWeaponOffer = locked.length > 0 ? draftRng.pick(locked) : null;
    } else {
      this.bossWeaponOffer = null;
    }
    return this.upgradeChoices;
  }

  public rollCursedPacts(): UpgradeOption[] {
    this.rerollCountInModal = 0;
    const pactRng = new SeededRng(`${this.seed}:pact:${this.room.floorNumber}`);
    const pool = [...CURSED_PACT_POOL];
    pactRng.shuffle(pool);
    this.upgradeChoices = pool.slice(0, 3);
    this.upgradeMode = 'cursed_pact';
    this.bossWeaponOffer = null;
    return this.upgradeChoices;
  }

  /**
   * Re-rolls currently offered perks/pacts inside the Upgrade Modal by spending Gold (Oro).
   */
  public rerollUpgradeChoices(): boolean {
    const cost = this.getRerollCost();
    if (this.gold < cost) return false;
    this.gold -= cost;
    this.rerollCountInModal += 1;

    const sourcePool = this.upgradeMode === 'cursed_pact' ? CURSED_PACT_POOL : STAGE_PERK_POOL;
    const prevIds = new Set(this.upgradeChoices.map((u) => u.id));
    const rerollRng = new SeededRng(
      `${this.seed}:reroll:${this.room.floorNumber}:${this.room.roomNumber}:${this.rerollCountInModal}`,
    );

    const fresh = sourcePool.filter((u) => !prevIds.has(u.id));
    const fallback = [...sourcePool];
    rerollRng.shuffle(fresh);
    rerollRng.shuffle(fallback);

    const nextChoices: UpgradeOption[] = [...fresh.slice(0, 3)];
    for (const opt of fallback) {
      if (nextChoices.length >= 3) break;
      if (!nextChoices.some((c) => c.id === opt.id)) {
        nextChoices.push(opt);
      }
    }
    this.upgradeChoices = nextChoices;
    this.bus.emit('rerollUsed', { cost });
    return true;
  }

  public rollUpgradeChoices(): UpgradeOption[] {
    return this.rollStagePerks(this.room.isBossRoom);
  }

  public applyUpgradeById(upgradeId: string): boolean {
    const found = this.upgradeChoices.find((u) => u.id === upgradeId);
    if (!found) return false;

    // Gold-priced NPC services (Blacksmith / Healer)
    if (found.goldCost && found.goldCost > 0) {
      if (this.gold < found.goldCost) return false;
      this.gold -= found.goldCost;
    }

    found.apply(this.player);
    this.appliedUpgrades.push(found.title);

    if (found.serviceKey === 'purify_curse' && this.curses > 0) {
      this.curses = Math.max(0, this.curses - 1);
    }

    if (found.curseCost && found.curseCost > 0) {
      this.curses += found.curseCost;
    }

    if (this.upgradeMode === 'blacksmith' || this.upgradeMode === 'healer') {
      if (this.room.npc) {
        this.room.npc.usesLeft = Math.max(0, this.room.npc.usesLeft - 1);
        this.spawnParticles(
          this.room.npc.x,
          this.room.npc.y,
          this.upgradeMode === 'blacksmith' ? '#fb923c' : '#34d399',
          20,
          220,
        );
      }
      this.gashaponMessage = `${found.title} aplicada`;
      this.gashaponMessageTimer = 2.6;
      if (this.room.npc && this.room.npc.usesLeft > 0) {
        this.upgradeChoices =
          this.upgradeMode === 'blacksmith'
            ? buildBlacksmithUpgrades(this.player)
            : buildHealerServices(this.player, this.curses);
      } else {
        this.upgradeChoices = [];
      }
      return true;
    }

    if (this.upgradeMode === 'boss_reward') {
      const offered = this.bossWeaponOffer;
      this.bossWeaponOffer = null;
      this.upgradeChoices = [];
      this.rerollCountInModal = 0;

      if (offered) {
        const res = this.offerWeapon(offered);
        if (res.needsSwap) {
          this.pendingAdvanceAfterWeaponSwap = true;
        }
      } else {
        this.player.stats.flickDamage = Math.round(this.player.stats.flickDamage * 1.15);
        this.player.stats.shotgunDamage = Math.round(this.player.stats.shotgunDamage * 1.15);
        this.player.stats.sniperDamage = Math.round(this.player.stats.sniperDamage * 1.15);
        this.player.stats.plasmaDamage = Math.round(this.player.stats.plasmaDamage * 1.15);
        this.player.stats.rocketDamage = Math.round(this.player.stats.rocketDamage * 1.15);
        this.appliedUpgrades.push('Maestría de Arsenal (+15%)');
      }
      return true;
    }

    if (this.upgradeMode === 'cursed_pact' && this.room.bonusAltar) {
      this.room.bonusAltar.used = true;
    }

    this.upgradeChoices = [];
    this.rerollCountInModal = 0;
    return true;
  }

  public triggerElementalReaction(enemy: EnemyEntity, kind: 'thermal_shock' | 'acid_burst'): void {
    const color = kind === 'thermal_shock' ? '#38bdf8' : '#a3e635';
    const label = kind === 'thermal_shock' ? '¡CHOQUE TÉRMICO!' : '¡EXPLOSIÓN ÁCIDA!';
    const radius = 132;
    const bonusDmg = kind === 'thermal_shock' ? 46 : 42;

    this.spawnShockwave(enemy.x, enemy.y, radius, color, 0.34);
    this.spawnParticles(enemy.x, enemy.y, color, 22, 290, [2.4, 5.2]);
    this.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 22, label, color, 1.18);
    this.addFloorDecal(enemy.x, enemy.y, 'scorch', color, 34, 0.32);
    this.bus.emit('elementalReaction', { x: enemy.x, y: enemy.y, kind });

    for (let i = 0; i < this.enemies.length; i++) {
      const other = this.enemies[i];
      if (other.dying) continue;
      if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= radius + other.radius) {
        this.damageEnemy(other, bonusDmg, 0, 0, false);
        if (kind === 'acid_burst') {
          other.poisonTimer = Math.max(other.poisonTimer, 3.0);
        }
      }
    }
  }

  public spawnProjectile(params: {
    owner: 'player' | 'enemy';
    kind?: ProjectileKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    damage: number;
    manaRefund?: number;
    splashRadius?: number;
    selfDamage?: number;
    maxLife: number;
    pierceLeft: number;
    bouncesLeft?: number;
    isSplitChild?: boolean;
    chainLeft?: number;
    color: string;
  }): ProjectileEntity {
    const slot = this.projectiles.acquire();
    return initProjectile(slot, {
      ...params,
      // Shots belong to whoever is acting when they are fired (needed for per-player synergies and kill credit).
      ownerSlot: params.owner === 'player' ? this.player.slot : 0,
      id: this.allocId(),
    });
  }

  public spawnBeamFlash(x1: number, y1: number, x2: number, y2: number, color: string, width = 5, maxLife = 0.16): void {
    this.beamFlashes.push({ x1, y1, x2, y2, life: maxLife, maxLife, color, width });
  }

  public spawnSlashEffect(x: number, y: number, angle: number, radius: number, arc: number, color = '#f8fafc'): void {
    this.slashes.push({ x, y, angle, radius, arc, life: 0.18, maxLife: 0.18, color });
  }

  public spawnShockwave(x: number, y: number, maxRadius: number, color: string, maxLife = 0.34): void {
    this.shockwaves.push({ x, y, radius: 10, maxRadius, life: maxLife, maxLife, color });
  }

  public spawnMuzzleFlash(
    x: number,
    y: number,
    angle: number,
    color: string,
    radius = 22,
    maxLife = 0.085,
  ): void {
    this.muzzleFlashes.push({ x, y, angle, radius, life: maxLife, maxLife, color });
  }

  public spawnDashGhost(x: number, y: number, aimAngle: number, color: string): void {
    this.dashGhosts.push({ x, y, aimAngle, life: 0.22, maxLife: 0.22, color });
    if (this.dashGhosts.length > 10) {
      this.dashGhosts.shift();
    }
  }

  public spawnMortarTelegraph(x: number, y: number, radius: number, duration: number, damage = 1, color = '#f97316'): void {
    this.mortarTelegraphs.push({
      id: this.allocId(),
      x,
      y,
      radius,
      timer: duration,
      maxTimer: duration,
      damage,
      color,
    });
  }

  public spawnParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    speed: number,
    sizeRange: [number, number] = [2.2, 4.8],
  ): void {
    for (let i = 0; i < count; i++) {
      const pt = this.particles.acquire();
      const angle = Math.random() * Math.PI * 2;
      const mag = speed * (0.28 + Math.random() * 0.72);
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(angle) * mag;
      pt.vy = Math.sin(angle) * mag;
      pt.maxLife = 0.22 + Math.random() * 0.32;
      pt.life = pt.maxLife;
      pt.size = sizeRange[0] + Math.random() * (sizeRange[1] - sizeRange[0]);
      pt.color = color;
      pt.drag = 0.9;
    }
  }

  public spawnDirectionalParticles(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    color: string,
    count: number,
    speed: number,
    spreadRad = 0.65,
  ): void {
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < count; i++) {
      const pt = this.particles.acquire();
      const angle = baseAngle + (Math.random() - 0.5) * spreadRad * 2;
      const mag = speed * (0.45 + Math.random() * 0.65);
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(angle) * mag;
      pt.vy = Math.sin(angle) * mag;
      pt.maxLife = 0.18 + Math.random() * 0.24;
      pt.life = pt.maxLife;
      pt.size = 2.0 + Math.random() * 2.8;
      pt.color = color;
      pt.drag = 0.88;
    }
  }

  public spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    const ft = this.floatingTexts.acquire();
    ft.x = x;
    ft.y = y;
    ft.vy = -56;
    ft.text = text;
    ft.color = color;
    ft.maxLife = 0.82;
    ft.life = ft.maxLife;
    ft.scale = scale;
  }

  public damageHazard(hazard: HazardEntity, amount: number): boolean {
    if (hazard.detonated) return false;
    hazard.hp -= amount;
    hazard.hitFlashTimer = 0.08;
    if (hazard.hp <= 0) {
      this.triggerHazard(hazard);
      return true;
    }
    return false;
  }

  public triggerHazard(hazard: HazardEntity): void {
    if (hazard.detonated) return;
    hazard.detonated = true;

    if (hazard.kind === 'crate') {
      this.bus.emit('explosion', { x: hazard.x, y: hazard.y, radius: 38, kind: 'crate' });
      this.spawnParticles(hazard.x, hazard.y, '#d97706', 14, 210, [2.4, 5.0]);
      this.spawnParticles(hazard.x, hazard.y, '#78350f', 8, 160, [2.0, 4.2]);
      this.addFloorDecal(hazard.x, hazard.y, 'crack', '#57534e', 22, 0.45);
      const goldMult = 1 + this.curses * 0.35;
      const goldVal = Math.round(this.rng.int(10, 18) * goldMult);
      this.pickups.push(createPickup(this.allocId(), 'shard', hazard.x, hazard.y, this.rng.range(-70, 70), this.rng.range(-70, 70), goldVal));
      if (this.rng.chance(0.4)) {
        this.pickups.push(createPickup(this.allocId(), 'mana', hazard.x, hazard.y, this.rng.range(-85, 85), this.rng.range(-85, 85), 22));
      } else if (this.player.hp < this.player.maxHp && this.rng.chance(0.28)) {
        this.pickups.push(createPickup(this.allocId(), 'vitality', hazard.x, hazard.y, 0, 75, 1));
      }
      return;
    }

    if (hazard.kind === 'explosive') {
      this.detonateExplosion(hazard.x, hazard.y, 145, 86, 1, 'explosive', true);
      return;
    }

    if (hazard.kind === 'cryo') {
      this.bus.emit('explosion', { x: hazard.x, y: hazard.y, radius: 148, kind: 'cryo' });
      this.spawnShockwave(hazard.x, hazard.y, 150, '#38bdf8', 0.38);
      this.spawnParticles(hazard.x, hazard.y, '#7dd3fc', 26, 280, [2.5, 5.5]);
      this.spawnFloatingText(hazard.x, hazard.y - 16, 'NOVA GÉLIDA', '#38bdf8', 1.08);
      this.addFloorDecal(hazard.x, hazard.y, 'splatter', '#0284c7', 42, 0.3);

      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dying) continue;
        if (Math.hypot(e.x - hazard.x, e.y - hazard.y) <= 150 + e.radius) {
          e.freezeTimer = Math.max(e.freezeTimer, 4.0);
          this.damageEnemy(e, 26, 0, 0, false);
        }
      }
      if (Math.hypot(this.player.x - hazard.x, this.player.y - hazard.y) <= 140) {
        this.player.freezeTimer = Math.max(this.player.freezeTimer, 2.4);
      }

      this.statusZones.push({
        id: this.allocId(),
        kind: 'cryo',
        x: hazard.x,
        y: hazard.y,
        radius: 142,
        life: 5.2,
        maxLife: 5.2,
      });
      return;
    }

    this.bus.emit('explosion', { x: hazard.x, y: hazard.y, radius: 140, kind: 'poison' });
    this.spawnShockwave(hazard.x, hazard.y, 142, '#84cc16', 0.38);
    this.spawnParticles(hazard.x, hazard.y, '#a3e635', 24, 240, [2.5, 5.2]);
    this.spawnFloatingText(hazard.x, hazard.y - 16, 'NUBE TÓXICA', '#a3e635', 1.08);
    this.addFloorDecal(hazard.x, hazard.y, 'splatter', '#4d7c0f', 42, 0.34);

    this.statusZones.push({
      id: this.allocId(),
      kind: 'poison',
      x: hazard.x,
      y: hazard.y,
      radius: 138,
      life: 6.2,
      maxLife: 6.2,
    });
  }

  public detonateExplosion(
    x: number,
    y: number,
    radius: number,
    enemyDamage: number,
    playerSelfDamage: number,
    kind: HazardKind | 'rocket',
    canChainHazards: boolean,
  ): void {
    const color = kind === 'rocket' ? '#fb7185' : '#f97316';
    this.bus.emit('explosion', { x, y, radius, kind });
    this.spawnShockwave(x, y, radius, color, 0.34);
    this.spawnParticles(x, y, color, 28, 340, [2.8, 6.2]);
    this.spawnParticles(x, y, '#fef08a', 14, 220, [2, 4.2]);
    this.addFloorDecal(x, y, 'scorch', '#09090b', Math.min(54, radius * 0.42), 0.56);

    let enemiesHit = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dying) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius + e.radius) {
        enemiesHit += 1;
        const falloff = Math.max(0.6, 1 - (dist / (radius + e.radius)) * 0.4);
        const dmg = Math.round(enemyDamage * falloff);
        const nx = dist > 0.1 ? dx / dist : 0;
        const ny = dist > 0.1 ? dy / dist : -1;
        this.damageEnemy(e, dmg, nx * 240, ny * 240, false);
      }
    }

    if (kind === 'rocket' && enemiesHit > 0) {
      this.restoreMana(enemiesHit * WEAPON_META_MAP.rocket.manaRefund, true);
    }

    if (playerSelfDamage > 0 && this.player.hp > 0) {
      const pdx = this.player.x - x;
      const pdy = this.player.y - y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist <= radius + this.player.radius * 0.55) {
        const label = kind === 'rocket' ? 'tu propio Cohete' : 'Explosión';
        if (this.damagePlayer(playerSelfDamage, label)) {
          const nx = pdist > 0.1 ? pdx / pdist : 0;
          const ny = pdist > 0.1 ? pdy / pdist : 1;
          this.player.vx += nx * 320;
          this.player.vy += ny * 320;
        }
      }
    }

    if (canChainHazards) {
      for (let i = 0; i < this.hazards.length; i++) {
        const h = this.hazards[i];
        if (h.detonated) continue;
        if (Math.hypot(h.x - x, h.y - y) <= radius + h.radius) {
          this.triggerHazard(h);
        }
      }
    }
  }

  public damageEnemy(
    enemy: EnemyEntity,
    rawDamage: number,
    knockX: number,
    knockY: number,
    allowReflexCrit: boolean,
  ): { killed: boolean; isReflexCrit: boolean; finalDamage: number; reactionMs?: number } {
    if (enemy.dying) {
      return { killed: false, isReflexCrit: false, finalDamage: 0 };
    }

    let isReflexCrit = false;
    let reactionMs: number | undefined;
    let finalDamage = rawDamage;

    if (allowReflexCrit && (enemy.reflexWindowTimer > 0 || this.player.hyperReflexTimer > 0)) {
      isReflexCrit = true;
      finalDamage = Math.round(rawDamage * this.player.stats.reflexCritMultiplier);
      if (enemy.reflexWindowTimer > 0) {
        enemy.reflexWindowTimer = 0;
        const elapsed = Math.round(performance.now() - enemy.feintTimestampMs);
        if (elapsed >= 70 && elapsed <= 1200) {
          reactionMs = elapsed;
          this.reactionSamples.push(elapsed);
          if (this.reactionSamples.length > 32) this.reactionSamples.shift();
        }
      }
      this.reflexCrits += 1;
    }

    let remainingToHp = finalDamage;
    if (enemy.shield > 0) {
      const absorbed = Math.min(enemy.shield, remainingToHp);
      enemy.shield -= absorbed;
      remainingToHp -= absorbed;
      enemy.shieldFlashTimer = 0.095;
      this.spawnDirectionalParticles(enemy.x, enemy.y, knockX || 1, knockY || 0, '#38bdf8', 7, 230);

      if (enemy.shield <= 0) {
        enemy.shield = 0;
        this.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 16, '¡ESCUDO ROTO!', '#38bdf8', 1.12);
        this.spawnShockwave(enemy.x, enemy.y, enemy.radius + 38, '#38bdf8', 0.25);
        this.spawnParticles(enemy.x, enemy.y, '#7dd3fc', 16, 260, [2.2, 4.6]);
        this.bus.emit('shieldBroken', { enemyId: enemy.id, x: enemy.x, y: enemy.y });
      }
    }

    if (remainingToHp > 0) {
      enemy.hp -= remainingToHp;
      enemy.hitFlashTimer = 0.085; // crisp white flash
    }

    const knockResist = enemy.isBoss ? 0.14 : enemy.isElite ? 0.45 : 1.0;
    enemy.vx += knockX * knockResist;
    enemy.vy += knockY * knockResist;

    this.combo = Math.min(8.0, +(this.combo + (isReflexCrit ? 0.35 : 0.08)).toFixed(2));
    this.comboDecayTimer = 3.2;

    this.bus.emit('enemyHit', {
      enemyId: enemy.id,
      damage: finalDamage,
      x: enemy.x,
      y: enemy.y,
      isReflexCrit,
      reactionMs,
    });

    const hitDirX = Math.abs(knockX) + Math.abs(knockY) > 0.1 ? knockX : 1;
    const hitDirY = Math.abs(knockX) + Math.abs(knockY) > 0.1 ? knockY : 0;

    if (isReflexCrit) {
      const label = reactionMs ? `CRÍT ${finalDamage} · ${reactionMs}ms` : `CRÍT ${finalDamage}!`;
      this.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 10, label, '#f59e0b', 1.2);
      this.spawnDirectionalParticles(enemy.x, enemy.y, hitDirX, hitDirY, '#f59e0b', 14, 310);
    } else if (finalDamage >= 8) {
      const dmgColor = enemy.shield > 0 ? '#7dd3fc' : '#ffffff';
      this.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 8, `${Math.round(finalDamage)}`, dmgColor, 0.96);
      this.spawnDirectionalParticles(enemy.x, enemy.y, hitDirX, hitDirY, enemy.shield > 0 ? '#38bdf8' : '#f43f5e', 6, 220);
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.dying = true;
      enemy.deathTimer = enemy.maxDeathTimer;
      if (enemy.hasAttackToken) {
        enemy.hasAttackToken = false;
        this.activeAttackTokens = Math.max(0, this.activeAttackTokens - 1);
      }
      const cfg = ENEMY_CONFIGS[enemy.archetype];
      const eliteMult = enemy.isElite ? 2.2 : 1.0;
      const awarded = Math.round(cfg.scoreValue * eliteMult * this.combo);
      this.addScore(awarded);

      // Persistent combat scar on the arena floor
      this.addFloorDecal(enemy.x, enemy.y, 'splatter', cfg.color, enemy.isBoss ? 48 : enemy.radius * 1.15, 0.34);

      this.spawnParticles(enemy.x, enemy.y, cfg.color, enemy.isBoss ? 48 : 22, enemy.isBoss ? 400 : 320, [2.5, 6.0]);
      if (enemy.isBoss) {
        this.spawnShockwave(enemy.x, enemy.y, 230, '#fde047', 0.55);
      }
      this.spawnFloatingText(
        enemy.x,
        enemy.y - enemy.radius - 16,
        enemy.isBoss ? `¡JEFE CAÍDO! +${awarded}` : `+${awarded}`,
        enemy.isBoss ? '#fde047' : '#fbbf24',
        enemy.isBoss ? 1.35 : 1.08,
      );

      // Synergy: Blood Siphon (heal 1 Heart every 5 kills)
      if (this.player.synergies.bloodSiphon) {
        this.player.synergies.killCounter += 1;
        if (this.player.synergies.killCounter >= 5) {
          this.player.synergies.killCounter = 0;
          if (this.player.hp < this.player.maxHp) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
            this.player.trailHp = Math.max(this.player.trailHp, this.player.hp);
            this.spawnFloatingText(this.player.x, this.player.y - 30, '+1 VIDA (SIFÓN)', '#f43f5e', 1.04);
          }
        }
      }

      // Synergy: Volatile Kills (dead enemy explodes into shrapnel!)
      if (this.player.synergies.volatileKills) {
        this.detonateExplosion(enemy.x, enemy.y, 96, 38, 0, 'explosive', true);
      }

      const dropAngle = this.rng.range(0, Math.PI * 2);
      const curseGoldMult = 1 + this.curses * 0.35;
      const shardCount = enemy.isBoss ? 6 : enemy.isElite ? 3 : 1;
      for (let s = 0; s < shardCount; s++) {
        const a = dropAngle + (s * Math.PI * 2) / shardCount;
        this.pickups.push(
          createPickup(
            this.allocId(),
            'shard',
            enemy.x,
            enemy.y,
            Math.cos(a) * 125,
            Math.sin(a) * 125,
            Math.round((12 + this.room.roomNumber * 2) * curseGoldMult),
          ),
        );
      }

      if (enemy.isBoss || enemy.isElite || (this.player.hp < this.player.maxHp && this.rng.chance(0.24))) {
        this.pickups.push(
          createPickup(
            this.allocId(),
            'vitality',
            enemy.x,
            enemy.y,
            -Math.cos(dropAngle) * 95,
            -Math.sin(dropAngle) * 95,
            enemy.isBoss ? 2 : 1,
          ),
        );
      }

      if (enemy.isBoss || enemy.isElite || (this.player.mana < this.player.maxMana * 0.75 && this.rng.chance(0.32))) {
        this.pickups.push(
          createPickup(
            this.allocId(),
            'mana',
            enemy.x,
            enemy.y,
            Math.cos(dropAngle + 1.4) * 105,
            Math.sin(dropAngle + 1.4) * 105,
            25,
          ),
        );
      }

      this.bus.emit('enemyKilled', {
        enemyId: enemy.id,
        archetype: enemy.archetype,
        x: enemy.x,
        y: enemy.y,
        scoreAwarded: awarded,
        isBoss: enemy.isBoss,
        isElite: enemy.isElite,
      });

      return { killed: true, isReflexCrit, finalDamage, reactionMs };
    }

    return { killed: false, isReflexCrit, finalDamage, reactionMs };
  }

  public damagePlayer(amount: number, sourceLabel: string): boolean {
    if (this.player.invulnTimer > 0 || this.player.dashTimer > 0 || this.player.hp <= 0) {
      return false;
    }

    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invulnTimer = 0.85;
    this.player.hitFlashTimer = 0.16;
    if (this.players.length <= 1) {
      this.combo = 1.0;
      this.comboDecayTimer = 0;
    } else {
      // Shared team combo: any hit hurts it, but it does not collapse with 6 players on screen.
      this.combo = Math.max(1.0, +(this.combo * 0.8).toFixed(2));
    }

    this.spawnParticles(this.player.x, this.player.y, '#f43f5e', 18, 270);
    this.spawnFloatingText(this.player.x, this.player.y - 26, `-${amount}`, '#f43f5e', 1.18);

    if (this.player.hp <= 0) {
      this.player.downed = true;
      this.player.reviveProgress = 0;
      this.defeatReason = `Derrotado por ${sourceLabel} en Etapa ${this.room.floorNumber} · Sala ${this.room.roomInStage}`;
      if (this.allPlayersDown()) {
        this.defeatBeatTimer = 0.5;
      } else {
        this.spawnFloatingText(this.player.x, this.player.y - 44, `${this.player.name} CAÍDO · ¡REANÍMALO!`, '#fbbf24', 1.05);
        this.bus.emit('playerDowned', { slot: this.player.slot, x: this.player.x, y: this.player.y });
      }
    }

    this.bus.emit('playerDamaged', { amount, remainingHp: this.player.hp, slot: this.player.slot });
    return true;
  }

  public addScore(points: number): void {
    this.score += Math.round(points);
    // Squad runs have inflated shared scores: they never overwrite the personal solo record.
    if (this.players.length <= 1 && this.netRole === 'solo' && this.score > this.bestScore) {
      this.bestScore = this.score;
      writeBestScore(this.bestScore);
    }
  }

  public livingEnemyCount(): number {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (!this.enemies[i].dying) count += 1;
    }
    return count;
  }

  public getLivingBoss(): EnemyEntity | null {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.isBoss && !e.dying) return e;
    }
    return null;
  }

  public getActiveSynergyLabels(): string[] {
    const s = this.player.synergies;
    const out: string[] = [];
    if (s.ricochet > 0) out.push(`Rebote x${s.ricochet}`);
    if (s.splitOnHit) out.push('Divisor');
    if (s.cryoRounds) out.push('Hielo');
    if (s.venomRounds) out.push('Veneno');
    if (s.chainLightning) out.push('Voltaico');
    if (s.phantomSlash) out.push('Filo Espectral');
    if (s.volatileKills) out.push('Volátil');
    if (s.bloodSiphon) out.push('Sifón');
    return out;
  }

  public updateVisualPools(dt: number): void {
    if (this.lowManaTextCooldown > 0) {
      this.lowManaTextCooldown = Math.max(0, this.lowManaTextCooldown - dt);
    }
    if (this.gashaponMessageTimer > 0) {
      this.gashaponMessageTimer = Math.max(0, this.gashaponMessageTimer - dt);
      if (this.gashaponMessageTimer <= 0) this.gashaponMessage = '';
    }
    if (this.room.gashapon && this.room.gashapon.shakeTimer > 0) {
      this.room.gashapon.shakeTimer = Math.max(0, this.room.gashapon.shakeTimer - dt);
    }

    // Drift lightweight ambient motes across the room
    const wall = ARENA_CONFIG.wallThickness;
    for (let i = 0; i < this.ambientMotes.length; i++) {
      const m = this.ambientMotes[i];
      m.phase += dt * 1.6;
      m.x += (m.vx + Math.sin(m.phase) * 8) * dt;
      m.y += m.vy * dt;
      if (m.y < wall) {
        m.y = this.room.height - wall;
        m.x = wall + Math.random() * (this.room.width - wall * 2);
      }
      if (m.x < wall) m.x = this.room.width - wall;
      if (m.x > this.room.width - wall) m.x = wall;
    }

    this.particles.forEachActive((pt) => {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const damp = Math.pow(pt.drag, dt * 60);
      pt.vx *= damp;
      pt.vy *= damp;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.release(pt);
      }
    });

    this.floatingTexts.forEachActive((ft) => {
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.release(ft);
      }
    });

    for (let i = this.beamFlashes.length - 1; i >= 0; i--) {
      this.beamFlashes[i].life -= dt;
      if (this.beamFlashes[i].life <= 0) {
        this.beamFlashes.splice(i, 1);
      }
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) {
        this.slashes.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const progress = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = 10 + (sw.maxRadius - 10) * Math.sqrt(progress);
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.muzzleFlashes.length - 1; i >= 0; i--) {
      this.muzzleFlashes[i].life -= dt;
      if (this.muzzleFlashes[i].life <= 0) {
        this.muzzleFlashes.splice(i, 1);
      }
    }

    for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
      this.dashGhosts[i].life -= dt;
      if (this.dashGhosts[i].life <= 0) {
        this.dashGhosts.splice(i, 1);
      }
    }

    if (this.player.hitFlashTimer > 0) {
      this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - dt);
    }
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].hitFlashTimer > 0) {
        this.enemies[i].hitFlashTimer = Math.max(0, this.enemies[i].hitFlashTimer - dt);
      }
      if (this.enemies[i].shieldFlashTimer > 0) {
        this.enemies[i].shieldFlashTimer = Math.max(0, this.enemies[i].shieldFlashTimer - dt);
      }
    }
    for (let i = 0; i < this.hazards.length; i++) {
      if (this.hazards[i].hitFlashTimer > 0) {
        this.hazards[i].hitFlashTimer = Math.max(0, this.hazards[i].hitFlashTimer - dt);
      }
    }
  }

  public buildHudSnapshot(
    phase: GamePhase,
    muted: boolean,
    tickCount: number,
    musicMuted = false,
  ): HudSnapshot {
    const accuracyPct =
      this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 100;
    const avgReactionMs =
      this.reactionSamples.length > 0
        ? Math.round(this.reactionSamples.reduce((a, b) => a + b, 0) / this.reactionSamples.length)
        : null;
    const dashReadyPct =
      this.player.stats.dashCooldown > 0
        ? Math.max(0, Math.min(1, 1 - this.player.dashCooldownTimer / this.player.stats.dashCooldown))
        : 1;
    const meleeReadyPct =
      this.player.stats.meleeCooldown > 0
        ? Math.max(0, Math.min(1, 1 - this.player.meleeCooldownTimer / this.player.stats.meleeCooldown))
        : 1;
    const abilityReadyPct =
      this.player.stats.abilityCooldown > 0
        ? Math.max(0, Math.min(1, 1 - this.player.abilityCooldownTimer / this.player.stats.abilityCooldown))
        : 1;

    let weaponCooldownPct = 1;
    if (this.player.activeWeapon === 'flick') {
      weaponCooldownPct = Math.max(0, Math.min(1, 1 - this.player.flickCooldownTimer / this.player.stats.flickCooldown));
    } else if (this.player.activeWeapon === 'shotgun') {
      weaponCooldownPct = Math.max(0, Math.min(1, 1 - this.player.shotgunCooldownTimer / this.player.stats.shotgunCooldown));
    } else if (this.player.activeWeapon === 'sniper') {
      weaponCooldownPct = Math.max(0, Math.min(1, 1 - this.player.sniperCooldownTimer / this.player.stats.sniperCooldown));
    } else if (this.player.activeWeapon === 'plasma') {
      weaponCooldownPct = Math.max(0, Math.min(1, 1 - this.player.plasmaCooldownTimer / this.player.stats.plasmaCooldown));
    } else {
      weaponCooldownPct = Math.max(0, Math.min(1, 1 - this.player.rocketCooldownTimer / this.player.stats.rocketCooldown));
    }

    const palette = BIOME_PALETTES[this.room.biomeIndex % BIOME_PALETTES.length];
    const activeAesthetic = this.resolveAesthetic();
    const aestheticTheme = AESTHETIC_THEMES[activeAesthetic];
    const livingBoss = this.getLivingBoss();
    const boss: BossHudInfo | null = livingBoss
      ? {
          name: livingBoss.bossName ?? palette.bossName,
          subtitle: palette.bossSubtitle,
          biomeId: this.room.biomeId,
          hp: Math.round(livingBoss.hp),
          maxHp: Math.round(livingBoss.maxHp),
          shield: Math.round(livingBoss.shield),
          maxShield: Math.round(livingBoss.maxShield),
          phase: livingBoss.bossPhase,
        }
      : null;

    const obelisk = this.room.challengeObelisk;

    return {
      phase,
      upgradeMode: this.upgradeMode,
      bossWeaponOffer: this.bossWeaponOffer,
      pendingWeaponOffer: this.pendingWeaponOffer,
      seed: this.seed,
      aestheticMode: this.aestheticMode,
      activeAesthetic,
      activeAestheticLabel: aestheticTheme.label,
      appearance: { ...this.appearance },
      hp: Math.round(this.player.hp),
      maxHp: Math.round(this.player.maxHp),
      trailHp: this.player.trailHp,
      mana: Math.round(this.player.mana),
      maxMana: Math.round(this.player.maxMana),
      lowManaFlash: this.player.lowManaFlashTimer > 0,
      dashReadyPct,
      meleeReadyPct,
      abilityReadyPct,
      hyperReflexActive: this.player.hyperReflexTimer > 0,
      unlockedWeapons: [...this.player.unlockedWeapons],
      activeWeapon: this.player.activeWeapon,
      weaponLevels: { ...this.player.weaponLevels },
      weaponCooldownPct,
      activeSynergies: this.getActiveSynergyLabels(),
      playerFrozen: this.player.freezeTimer > 0,
      playerPoisoned: this.player.poisonTimer > 0,
      pet: this.pet
        ? {
            kind: this.pet.kind,
            name: this.pet.name,
            abilityLabel: this.pet.abilityLabel,
          }
        : null,
      nearBonusAltar: this.isNearBonusAltar(),
      nearGashapon: this.isNearGashapon(),
      gashaponCost: this.room.gashapon?.cost ?? 30,
      gashaponUsesLeft: this.room.gashapon?.usesLeft ?? 0,
      nearChallengeObelisk: this.isNearChallengeObelisk(),
      challengeState: obelisk ? obelisk.state : 'none',
      challengeWave: obelisk ? obelisk.currentWave : 0,
      challengeTotalWaves: obelisk ? obelisk.totalWaves : 3,
      sanctuaryStations: this.getSanctuaryStationLabels(),
      nearNpc: this.isNearNpc() && this.room.npc ? this.room.npc.kind : null,
      npcUsesLeft: this.room.npc?.usesLeft ?? 0,
      nearWeaponDrop: this.isNearWeaponDrop() && this.room.weaponDrop ? this.room.weaponDrop.weaponId : null,
      gashaponMessage: this.gashaponMessage,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      shards: Math.round(this.shards),
      gold: Math.round(this.shards),
      curses: this.curses,
      rerollCost: this.getRerollCost(),
      combo: this.combo,
      roomNumber: this.room.roomNumber,
      floorNumber: this.room.floorNumber,
      roomInStage: this.room.roomInStage,
      roomsInCurrentStage: this.room.roomsInCurrentStage,
      biomeId: this.room.biomeId,
      biomeName: palette.name,
      biomeFusionLabel: palette.fusionLabel,
      roomShape: this.room.shape,
      exitDirection: this.room.exitGate.direction,
      isBossRoom: this.room.isBossRoom,
      isEliteRoom: this.room.isEliteRoom,
      isBonusRoom: this.room.isBonusRoom,
      boss,
      bossIntroTimer: this.bossIntroTimer,
      enemiesRemaining: this.livingEnemyCount(),
      roomCleared: this.room.exitGate.unlocked,
      accuracyPct,
      avgReactionMs,
      reflexCrits: this.reflexCrits,
      trackingLocked: this.player.trackingLockedEnemyId !== null,
      muted,
      musicMuted,
      fixedHz: ENGINE_CONFIG.fixedHz,
      tickCount,
      appliedUpgrades: [...this.appliedUpgrades],
      upgradeChoices: [...this.upgradeChoices],
      defeatReason: this.defeatReason,
      multiplayerMode: this.multiplayerMode,
      localPlayerSlot: this.localSlot,
      playerCount: this.playerCount,
      difficultyLabel: getCoopScaling(this.playerCount).label,
      difficultyHpPct: Math.round(getCoopScaling(this.playerCount).enemyHpMult * 100),
      roomCode: this.roomCode,
      isRemoteClient: this.netRole === 'client',
      modalOwnerSlot: this.modalOwnerSlot,
      modalOwnerName: this.getPlayerBySlot(this.modalOwnerSlot)?.name ?? '',
      modalSecondsLeft: 0,
      squad: this.players.map(
        (p): SquadMemberHud => ({
          slot: p.slot,
          name: p.name,
          hp: p.hp,
          maxHp: p.maxHp,
          mana: Math.round(p.mana),
          maxMana: p.maxMana,
          downed: p.hp <= 0,
          reviveProgress: p.reviveProgress,
          activeWeapon: p.activeWeapon,
          accentColor: p.appearance.visorColor,
          isLocal: p.slot === this.localSlot,
        }),
      ),
      minimap: {
        roomWidth: this.room.width,
        roomHeight: this.room.height,
        wallBlocks: this.room.wallBlocks,
        obstacles: this.room.obstacles,
        exitUnlocked: this.room.exitGate.unlocked,
        exitDirection: this.room.exitGate.direction,
        exitX: this.room.exitGate.x,
        exitY: this.room.exitGate.y,
        exitWidth: this.room.exitGate.width,
        exitHeight: this.room.exitGate.height,
        playerX: Math.round(this.player.x),
        playerY: Math.round(this.player.y),
        players: this.players.map((p) => ({
          slot: p.slot,
          x: Math.round(p.x),
          y: Math.round(p.y),
          color: p.appearance.visorColor,
          downed: p.hp <= 0,
        })),
        enemies: this.enemies
          .filter((e) => !e.dying)
          .map((e) => ({
            x: Math.round(e.x),
            y: Math.round(e.y),
            isBoss: e.isBoss,
            isElite: e.isElite,
          })),
        hazards: this.hazards
          .filter((h) => !h.detonated)
          .map((h) => ({ x: Math.round(h.x), y: Math.round(h.y), kind: h.kind })),
        bonusAltarPos:
          this.room.bonusAltar && !this.room.bonusAltar.used
            ? { x: this.room.bonusAltar.x, y: this.room.bonusAltar.y }
            : null,
        gashaponPos:
          this.room.gashapon && !this.room.gashapon.exploded && this.room.gashapon.usesLeft > 0
            ? { x: this.room.gashapon.x, y: this.room.gashapon.y }
            : null,
        challengeObeliskPos:
          this.room.challengeObelisk && this.room.challengeObelisk.state === 'idle'
            ? { x: this.room.challengeObelisk.x, y: this.room.challengeObelisk.y }
            : null,
        npc:
          this.room.npc && this.room.npc.usesLeft > 0
            ? { x: this.room.npc.x, y: this.room.npc.y, kind: this.room.npc.kind }
            : null,
        weaponDrop:
          this.room.weaponDrop && !this.room.weaponDrop.collected
            ? { x: this.room.weaponDrop.x, y: this.room.weaponDrop.y }
            : null,
      },
    };
  }
}

export function resolveCircleVsRect(
  entity: { x: number; y: number; radius: number },
  rect: { x: number; y: number; w: number; h: number },
): boolean {
  const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.h));
  const dx = entity.x - closestX;
  const dy = entity.y - closestY;
  const distSq = dx * dx + dy * dy;
  const r = entity.radius;

  if (distSq >= r * r) return false;

  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    const overlap = r - dist;
    entity.x += (dx / dist) * overlap;
    entity.y += (dy / dist) * overlap;
  } else {
    const left = entity.x - rect.x;
    const right = rect.x + rect.w - entity.x;
    const top = entity.y - rect.y;
    const bottom = rect.y + rect.h - entity.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) entity.x = rect.x - r;
    else if (m === right) entity.x = rect.x + rect.w + r;
    else if (m === top) entity.y = rect.y - r;
    else entity.y = rect.y + rect.h + r;
  }
  return true;
}

export function resolveCircleVsCircle(
  entity: { x: number; y: number; radius: number },
  other: { x: number; y: number; radius: number },
): boolean {
  const dx = entity.x - other.x;
  const dy = entity.y - other.y;
  const minDist = entity.radius + other.radius;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return false;
  const dist = Math.sqrt(distSq) || 0.01;
  const overlap = minDist - dist;
  entity.x += (dx / dist) * overlap;
  entity.y += (dy / dist) * overlap;
  return true;
}

export function clampEntityToArena(
  entity: { x: number; y: number; radius: number },
  room: RoomLayout,
): boolean {
  const minX = ARENA_CONFIG.wallThickness + entity.radius;
  const maxX = room.width - ARENA_CONFIG.wallThickness - entity.radius;
  const minY = ARENA_CONFIG.wallThickness + entity.radius;
  const maxY = room.height - ARENA_CONFIG.wallThickness - entity.radius;

  const gate = room.exitGate;
  const inNorthDoor =
    gate.unlocked &&
    gate.direction === 'north' &&
    entity.x > gate.x + entity.radius * 0.4 &&
    entity.x < gate.x + gate.width - entity.radius * 0.4;
  const inSouthDoor =
    gate.unlocked &&
    gate.direction === 'south' &&
    entity.x > gate.x + entity.radius * 0.4 &&
    entity.x < gate.x + gate.width - entity.radius * 0.4;
  const inEastDoor =
    gate.unlocked &&
    gate.direction === 'east' &&
    entity.y > gate.y + entity.radius * 0.4 &&
    entity.y < gate.y + gate.height - entity.radius * 0.4;
  const inWestDoor =
    gate.unlocked &&
    gate.direction === 'west' &&
    entity.y > gate.y + entity.radius * 0.4 &&
    entity.y < gate.y + gate.height - entity.radius * 0.4;

  let hit = false;
  if (!inWestDoor && entity.x < minX) {
    entity.x = minX;
    hit = true;
  } else if (inWestDoor && entity.x < entity.radius) {
    entity.x = entity.radius;
  }

  if (!inEastDoor && entity.x > maxX) {
    entity.x = maxX;
    hit = true;
  } else if (inEastDoor && entity.x > room.width - entity.radius) {
    entity.x = room.width - entity.radius;
  }

  if (!inNorthDoor && entity.y < minY) {
    entity.y = minY;
    hit = true;
  } else if (inNorthDoor && entity.y < entity.radius) {
    entity.y = entity.radius;
  }

  if (!inSouthDoor && entity.y > maxY) {
    entity.y = maxY;
    hit = true;
  } else if (inSouthDoor && entity.y > room.height - entity.radius) {
    entity.y = room.height - entity.radius;
  }

  return hit;
}
