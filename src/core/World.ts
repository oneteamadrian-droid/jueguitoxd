import { ARENA_CONFIG, BIOME_PALETTES, ENGINE_CONFIG, WEAPON_LIST } from './config';
import { generateRoomLayout } from './RoomGenerator';
import { UPGRADE_POOL } from './upgrades';
import type {
  BeamFlash,
  BossHudInfo,
  EnemyArchetype,
  EnemyEntity,
  FloatingTextEntity,
  GameEvents,
  GamePhase,
  HazardEntity,
  HazardKind,
  HudSnapshot,
  MortarTelegraph,
  ParticleEntity,
  PickupEntity,
  PlayerEntity,
  ProjectileEntity,
  ProjectileKind,
  RoomLayout,
  ShockwaveEffect,
  StatusZoneEntity,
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

const BEST_SCORE_KEY = 'neuro_drift_best_score_v1';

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

export class World {
  public seed: string;
  public rng: SeededRng;
  public room: RoomLayout;
  public player: PlayerEntity;
  public enemies: EnemyEntity[] = [];
  public pickups: PickupEntity[] = [];
  public hazards: HazardEntity[] = [];
  public statusZones: StatusZoneEntity[] = [];
  public mortarTelegraphs: MortarTelegraph[] = [];
  public beamFlashes: BeamFlash[] = [];
  public shockwaves: ShockwaveEffect[] = [];

  public readonly projectiles: ObjectPool<ProjectileEntity>;
  public readonly particles: ObjectPool<ParticleEntity>;
  public readonly floatingTexts: ObjectPool<FloatingTextEntity>;
  public readonly enemyGrid: SpatialHashGrid<EnemyEntity>;
  public readonly bus: EventBus<GameEvents>;

  public score = 0;
  public bestScore = readBestScore();
  public shards = 0;
  public combo = 1.0;
  public comboDecayTimer = 0;
  public shotsFired = 0;
  public shotsHit = 0;
  public reflexCrits = 0;
  public reactionSamples: number[] = [];
  public appliedUpgrades: string[] = [];
  public upgradeChoices: UpgradeOption[] = [];
  public activeAttackTokens = 0;
  public roomElapsedTime = 0;
  public roomClearAnnounced = false;
  public defeatBeatTimer = 0;
  public defeatReason = '';

  private nextEntityId = 1;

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
      color: '#22d3ee',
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

    this.room = generateRoomLayout(this.seed, 1);
    this.player = createPlayer(this.room.playerSpawn);
    this.spawnRoomHazards();
    this.spawnRoomEnemies(1, true);
  }

  public allocId(): number {
    const id = this.nextEntityId;
    this.nextEntityId += 1;
    return id;
  }

  public resetRun(newSeed?: string, ambientOnly = false, startingRoom = 1): void {
    if (newSeed && newSeed.trim().length > 0) {
      this.seed = newSeed.trim().toUpperCase().slice(0, 12);
    }
    this.rng = new SeededRng(this.seed);
    this.score = 0;
    this.shards = 0;
    this.combo = 1.0;
    this.comboDecayTimer = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.reflexCrits = 0;
    this.reactionSamples = [];
    this.appliedUpgrades = [];
    this.upgradeChoices = [];
    this.activeAttackTokens = 0;
    this.defeatBeatTimer = 0;
    this.defeatReason = '';

    this.projectiles.clear();
    this.particles.clear();
    this.floatingTexts.clear();
    this.pickups = [];
    this.statusZones = [];
    this.mortarTelegraphs = [];
    this.beamFlashes = [];
    this.shockwaves = [];

    const safeRoom = Math.max(1, Math.floor(startingRoom));
    this.room = generateRoomLayout(this.seed, safeRoom);
    this.player = createPlayer(this.room.playerSpawn);
    this.spawnRoomHazards();
    this.spawnRoomEnemies(safeRoom, ambientOnly);
  }

  public loadNextRoom(): void {
    const nextRoomNumber = this.room.roomNumber + 1;
    this.projectiles.clear();
    this.pickups = [];
    this.statusZones = [];
    this.mortarTelegraphs = [];
    this.beamFlashes = [];
    this.shockwaves = [];
    this.activeAttackTokens = 0;
    this.roomClearAnnounced = false;
    this.roomElapsedTime = 0;

    this.room = generateRoomLayout(this.seed, nextRoomNumber);
    this.player.x = this.room.playerSpawn.x;
    this.player.y = this.room.playerSpawn.y;
    this.player.prevX = this.player.x;
    this.player.prevY = this.player.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.invulnTimer = 0.9;
    this.player.freezeTimer = 0;
    this.player.poisonTimer = 0;
    this.player.poisonExposure = 0;
    this.player.trackingActive = false;
    this.player.trackingLockedEnemyId = null;

    this.spawnRoomHazards();
    this.spawnRoomEnemies(nextRoomNumber, false);
  }

  public spawnRoomHazards(): void {
    this.hazards = this.room.hazardSpawns.map((h) => ({
      id: this.allocId(),
      kind: h.kind,
      x: h.x,
      y: h.y,
      radius: 19,
      hp: 18,
      maxHp: 18,
      hitFlashTimer: 0,
      detonated: false,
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

    // Boss Fight every 5th room (Stage climax)
    if (this.room.isBossRoom) {
      const palette = BIOME_PALETTES[this.room.biomeIndex % BIOME_PALETTES.length];
      const bossPos = this.room.enemySpawns[0] ?? { x: this.room.width * 0.5, y: 230 };
      this.enemies.push(
        createEnemy(this.allocId(), 'boss', bossPos, roomNumber, spawnRng, {
          bossName: palette.bossName,
          hasShield: true,
        }),
      );
      // Higher stage bosses bring flanking escorts
      if (this.room.floorNumber >= 2) {
        const escort1 = this.room.enemySpawns[1] ?? { x: 340, y: 170 };
        const escort2 = this.room.enemySpawns[2] ?? { x: this.room.width - 340, y: 170 };
        this.enemies.push(createEnemy(this.allocId(), 'zigzag', escort1, roomNumber, spawnRng, { hasShield: true }));
        this.enemies.push(createEnemy(this.allocId(), 'sniper', escort2, roomNumber, spawnRng, { hasShield: true }));
      }
      return;
    }

    const desiredCount = Math.min(this.room.enemySpawns.length, 3 + Math.floor(roomNumber * 1.1));
    const pool: EnemyArchetype[] =
      roomNumber === 1
        ? ['feinter', 'zigzag', 'swarmer', 'sniper']
        : roomNumber === 2
          ? ['feinter', 'zigzag', 'sniper', 'swarmer', 'blinker']
          : ['feinter', 'zigzag', 'sniper', 'blinker', 'mortar', 'bulwark', 'swarmer'];

    // Shield chance grows steadily as levels advance (starting from Room 2)
    const shieldChance = roomNumber <= 1 ? 0 : Math.min(0.68, 0.2 + (roomNumber - 2) * 0.07);

    for (let i = 0; i < desiredCount; i++) {
      // Every 3rd room guarantees a buffed Elite commander at index 0
      const isElite = this.room.isEliteRoom && i === 0;
      const archetype: EnemyArchetype = isElite
        ? spawnRng.pick(['feinter', 'zigzag', 'sniper', 'blinker', 'bulwark', 'mortar'])
        : i === 0
          ? 'feinter'
          : i === 1 && roomNumber === 1
            ? 'zigzag'
            : spawnRng.pick(pool);

      const hasShield = isElite
        ? spawnRng.chance(0.75)
        : shieldChance > 0 && spawnRng.chance(shieldChance);

      const pos = this.room.enemySpawns[i % this.room.enemySpawns.length];
      this.enemies.push(
        createEnemy(this.allocId(), archetype, pos, roomNumber, spawnRng, {
          isElite,
          hasShield,
        }),
      );
    }
  }

  public switchWeapon(weapon: WeaponId): boolean {
    if (this.player.activeWeapon === weapon) return false;
    this.player.activeWeapon = weapon;
    return true;
  }

  public cycleWeapon(delta: 1 | -1): WeaponId {
    const idx = WEAPON_LIST.findIndex((w) => w.id === this.player.activeWeapon);
    const nextIdx = (idx + delta + WEAPON_LIST.length) % WEAPON_LIST.length;
    this.player.activeWeapon = WEAPON_LIST[nextIdx].id;
    return this.player.activeWeapon;
  }

  public rollUpgradeChoices(): UpgradeOption[] {
    const draftRng = new SeededRng(`${this.seed}:draft:${this.room.roomNumber}`);
    const pool = [...UPGRADE_POOL];
    draftRng.shuffle(pool);
    this.upgradeChoices = pool.slice(0, 3);
    return this.upgradeChoices;
  }

  public applyUpgradeById(upgradeId: string): boolean {
    const found = this.upgradeChoices.find((u) => u.id === upgradeId);
    if (!found) return false;
    found.apply(this.player);
    this.appliedUpgrades.push(found.title);
    this.upgradeChoices = [];
    return true;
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
    splashRadius?: number;
    selfDamage?: number;
    maxLife: number;
    pierceLeft: number;
    color: string;
  }): ProjectileEntity {
    const slot = this.projectiles.acquire();
    return initProjectile(slot, {
      ...params,
      id: this.allocId(),
    });
  }

  public spawnBeamFlash(x1: number, y1: number, x2: number, y2: number, color: string, width = 5, maxLife = 0.16): void {
    this.beamFlashes.push({ x1, y1, x2, y2, life: maxLife, maxLife, color, width });
  }

  public spawnShockwave(x: number, y: number, maxRadius: number, color: string, maxLife = 0.34): void {
    this.shockwaves.push({ x, y, radius: 10, maxRadius, life: maxLife, maxLife, color });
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
      pt.maxLife = 0.25 + Math.random() * 0.35;
      pt.life = pt.maxLife;
      pt.size = sizeRange[0] + Math.random() * (sizeRange[1] - sizeRange[0]);
      pt.color = color;
      pt.drag = 0.9;
    }
  }

  public spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    const ft = this.floatingTexts.acquire();
    ft.x = x;
    ft.y = y;
    ft.vy = -56;
    ft.text = text;
    ft.color = color;
    ft.maxLife = 0.78;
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

    if (hazard.kind === 'explosive') {
      this.detonateExplosion(hazard.x, hazard.y, 145, 86, 1, 'explosive', true);
      return;
    }

    if (hazard.kind === 'cryo') {
      this.bus.emit('explosion', { x: hazard.x, y: hazard.y, radius: 148, kind: 'cryo' });
      this.spawnShockwave(hazard.x, hazard.y, 150, '#38bdf8', 0.38);
      this.spawnParticles(hazard.x, hazard.y, '#7dd3fc', 26, 280, [2.5, 5.5]);
      this.spawnFloatingText(hazard.x, hazard.y - 16, 'CRYO NOVA', '#38bdf8', 1.08);

      // Freeze & chip enemies in blast
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dying) continue;
        if (Math.hypot(e.x - hazard.x, e.y - hazard.y) <= 150 + e.radius) {
          e.freezeTimer = Math.max(e.freezeTimer, 4.0);
          this.damageEnemy(e, 26, 0, 0, false);
        }
      }
      // Also chills player equally if standing inside the frost burst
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

    // Poison / Venom vat
    this.bus.emit('explosion', { x: hazard.x, y: hazard.y, radius: 140, kind: 'poison' });
    this.spawnShockwave(hazard.x, hazard.y, 142, '#84cc16', 0.38);
    this.spawnParticles(hazard.x, hazard.y, '#a3e635', 24, 240, [2.5, 5.2]);
    this.spawnFloatingText(hazard.x, hazard.y - 16, 'VENOM CLOUD', '#a3e635', 1.08);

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

    // Area damage to all living enemies
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dying) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius + e.radius) {
        const falloff = Math.max(0.6, 1 - (dist / (radius + e.radius)) * 0.4);
        const dmg = Math.round(enemyDamage * falloff);
        const nx = dist > 0.1 ? dx / dist : 0;
        const ny = dist > 0.1 ? dy / dist : -1;
        this.damageEnemy(e, dmg, nx * 240, ny * 240, false);
      }
    }

    // Self-damage to player if caught inside blast radius
    if (playerSelfDamage > 0 && this.player.hp > 0) {
      const pdx = this.player.x - x;
      const pdy = this.player.y - y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist <= radius + this.player.radius * 0.55) {
        const label = kind === 'rocket' ? 'own Rocket blast' : 'Explosive Core';
        if (this.damagePlayer(playerSelfDamage, label)) {
          const nx = pdist > 0.1 ? pdx / pdist : 0;
          const ny = pdist > 0.1 ? pdy / pdist : 1;
          this.player.vx += nx * 320;
          this.player.vy += ny * 320;
        }
      }
    }

    // Chain-detonate nearby hazard barrels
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

    if (allowReflexCrit && enemy.reflexWindowTimer > 0) {
      isReflexCrit = true;
      finalDamage = Math.round(rawDamage * this.player.stats.reflexCritMultiplier);
      enemy.reflexWindowTimer = 0;
      const elapsed = Math.round(performance.now() - enemy.feintTimestampMs);
      if (elapsed >= 70 && elapsed <= 1200) {
        reactionMs = elapsed;
        this.reactionSamples.push(elapsed);
        if (this.reactionSamples.length > 32) this.reactionSamples.shift();
      }
      this.reflexCrits += 1;
    }

    // Absorb into Energy Shield first if active
    let remainingToHp = finalDamage;
    if (enemy.shield > 0) {
      const absorbed = Math.min(enemy.shield, remainingToHp);
      enemy.shield -= absorbed;
      remainingToHp -= absorbed;
      enemy.shieldFlashTimer = 0.09;
      this.spawnParticles(enemy.x, enemy.y, '#38bdf8', 7, 200, [2, 3.8]);

      if (enemy.shield <= 0) {
        enemy.shield = 0;
        this.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 16, 'SHIELD BREAK', '#38bdf8', 1.12);
        this.spawnShockwave(enemy.x, enemy.y, enemy.radius + 38, '#38bdf8', 0.25);
        this.spawnParticles(enemy.x, enemy.y, '#7dd3fc', 16, 260, [2.2, 4.6]);
        this.bus.emit('shieldBroken', { enemyId: enemy.id, x: enemy.x, y: enemy.y });
      }
    }

    if (remainingToHp > 0) {
      enemy.hp -= remainingToHp;
      enemy.hitFlashTimer = 0.065;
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

    if (isReflexCrit) {
      const label = reactionMs ? `CRIT ${finalDamage} · ${reactionMs}ms` : `REFLEX ${finalDamage}`;
      this.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 8, label, '#f59e0b', 1.15);
      this.spawnParticles(enemy.x, enemy.y, '#f59e0b', 16, 260);
    } else if (finalDamage >= 8) {
      const dmgColor = enemy.shield > 0 ? '#7dd3fc' : '#e2e8f0';
      this.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 6, `${Math.round(finalDamage)}`, dmgColor, 0.92);
      this.spawnParticles(enemy.x, enemy.y, enemy.shield > 0 ? '#38bdf8' : '#22d3ee', 6, 170);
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

      this.spawnParticles(enemy.x, enemy.y, cfg.color, enemy.isBoss ? 48 : 20, enemy.isBoss ? 390 : 310, [2.5, 6.0]);
      if (enemy.isBoss) {
        this.spawnShockwave(enemy.x, enemy.y, 220, '#fde047', 0.55);
      }
      this.spawnFloatingText(
        enemy.x,
        enemy.y - enemy.radius - 16,
        enemy.isBoss ? `BOSS DOWN +${awarded}` : `+${awarded}`,
        enemy.isBoss ? '#fde047' : '#22d3ee',
        enemy.isBoss ? 1.35 : 1.08,
      );

      const dropAngle = this.rng.range(0, Math.PI * 2);
      const shardCount = enemy.isBoss ? 5 : enemy.isElite ? 3 : 1;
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
            12 + this.room.roomNumber * 2,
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
    this.player.hitFlashTimer = 0.14;
    this.combo = 1.0;
    this.comboDecayTimer = 0;

    this.spawnParticles(this.player.x, this.player.y, '#f43f5e', 18, 270);
    this.spawnFloatingText(this.player.x, this.player.y - 26, `-${amount}`, '#f43f5e', 1.15);

    if (this.player.hp <= 0) {
      this.defeatReason = `Defeated by ${sourceLabel} in Stage ${this.room.floorNumber} · Room ${this.room.roomInStage}`;
      this.defeatBeatTimer = 0.5;
    }

    this.bus.emit('playerDamaged', { amount, remainingHp: this.player.hp });
    return true;
  }

  public addScore(points: number): void {
    this.score += Math.round(points);
    if (this.score > this.bestScore) {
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

  public updateVisualPools(dt: number): void {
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

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const progress = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = 10 + (sw.maxRadius - 10) * Math.sqrt(progress);
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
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

  public buildHudSnapshot(phase: GamePhase, muted: boolean, tickCount: number): HudSnapshot {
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

    let weaponCooldownPct = 1;
    if (this.player.activeWeapon === 'flick') {
      weaponCooldownPct = Math.max(0, Math.min(1, 1 - this.player.flickCooldownTimer / this.player.stats.flickCooldown));
    } else if (this.player.activeWeapon === 'sniper') {
      weaponCooldownPct = Math.max(0, Math.min(1, 1 - this.player.sniperCooldownTimer / this.player.stats.sniperCooldown));
    } else {
      weaponCooldownPct = Math.max(0, Math.min(1, 1 - this.player.rocketCooldownTimer / this.player.stats.rocketCooldown));
    }

    const palette = BIOME_PALETTES[this.room.biomeIndex % BIOME_PALETTES.length];
    const livingBoss = this.getLivingBoss();
    const boss: BossHudInfo | null = livingBoss
      ? {
          name: livingBoss.bossName ?? palette.bossName,
          hp: Math.round(livingBoss.hp),
          maxHp: Math.round(livingBoss.maxHp),
          shield: Math.round(livingBoss.shield),
          maxShield: Math.round(livingBoss.maxShield),
          phase: livingBoss.bossPhase,
        }
      : null;

    return {
      phase,
      seed: this.seed,
      hp: Math.round(this.player.hp),
      maxHp: Math.round(this.player.maxHp),
      trailHp: this.player.trailHp,
      dashReadyPct,
      activeWeapon: this.player.activeWeapon,
      weaponCooldownPct,
      playerFrozen: this.player.freezeTimer > 0,
      playerPoisoned: this.player.poisonTimer > 0,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      shards: Math.round(this.shards),
      combo: this.combo,
      roomNumber: this.room.roomNumber,
      floorNumber: this.room.floorNumber,
      roomInStage: this.room.roomInStage,
      biomeId: this.room.biomeId,
      biomeName: palette.name,
      roomShape: this.room.shape,
      isBossRoom: this.room.isBossRoom,
      isEliteRoom: this.room.isEliteRoom,
      boss,
      enemiesRemaining: this.livingEnemyCount(),
      roomCleared: this.room.exitGate.unlocked,
      accuracyPct,
      avgReactionMs,
      reflexCrits: this.reflexCrits,
      trackingLocked: this.player.trackingLockedEnemyId !== null,
      muted,
      fixedHz: ENGINE_CONFIG.fixedHz,
      tickCount,
      appliedUpgrades: [...this.appliedUpgrades],
      upgradeChoices: [...this.upgradeChoices],
      defeatReason: this.defeatReason,
      minimap: {
        roomWidth: this.room.width,
        roomHeight: this.room.height,
        wallBlocks: this.room.wallBlocks,
        obstacles: this.room.obstacles,
        exitUnlocked: this.room.exitGate.unlocked,
        exitX: this.room.exitGate.x,
        exitWidth: this.room.exitGate.width,
        playerX: Math.round(this.player.x),
        playerY: Math.round(this.player.y),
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

  let hit = false;
  if (entity.x < minX) {
    entity.x = minX;
    hit = true;
  } else if (entity.x > maxX) {
    entity.x = maxX;
    hit = true;
  }

  const inDoorX =
    room.exitGate.unlocked &&
    entity.x > room.exitGate.x + entity.radius * 0.4 &&
    entity.x < room.exitGate.x + room.exitGate.width - entity.radius * 0.4;

  if (!inDoorX && entity.y < minY) {
    entity.y = minY;
    hit = true;
  } else if (entity.y > maxY) {
    entity.y = maxY;
    hit = true;
  }
  return hit;
}
