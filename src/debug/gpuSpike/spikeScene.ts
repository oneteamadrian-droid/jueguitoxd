/**
 * The fight that every path of the GPU spike draws: a real Act 1 room, real entities and a clock that only depends on
 * the frame number, so frame 40 is the same picture on every path. The simulation does not run.
 */
import { PLAYER_SLOT_PRESETS } from '../../core/config';
import type { EnemyArchetype, GameEvents, ProjectileEntity } from '../../core/types';
import { World } from '../../core/World';
import { FEEL } from '../../data/feel';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import type { PointerState } from '../../engine/InputManager';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';

export interface SceneLoad {
  readonly id: 'normal' | 'cargada';
  readonly label: string;
  readonly enemies: number;
  readonly projectiles: number;
  readonly particles: number;
  /** Marks that stay on the floor. The loaded fight has more than the game keeps today: later deliveries leave remains. */
  readonly decals: number;
}

export const SCENE_LOADS: readonly SceneLoad[] = [
  { id: 'normal', label: 'Combate normal', enemies: 10, projectiles: 30, particles: 90, decals: 12 },
  { id: 'cargada', label: 'Combate cargado', enemies: 35, projectiles: 110, particles: 280, decals: 80 },
];

/** The room that costs the most in the notes of `docs/PROGRESS.md`. */
export const MEASURE_ROOM = { seed: '404', number: 4 } as const;
const DECAL_KINDS = ['splatter', 'scorch', 'slash', 'crack'] as const;
export const FRAME_SEC = 1 / 60;
const TAU = Math.PI * 2;
/** Only bodies with a painted figure: they are the ones that already live in the atlas. */
const CAST: readonly EnemyArchetype[] = ['feinter', 'sniper', 'lancer', 'bulwark', 'swarmer', 'zigzag', 'aegis_lancer', 'volatile_husk'];
const PARTICLE_COLORS = ['#fb923c', '#fde047', '#e5dfd2', '#7dd3fc'];

interface Orbit { readonly x: number; readonly y: number; readonly reach: number; readonly speed: number; readonly phase: number }

export interface SpikeScene {
  readonly world: World;
  readonly camera: Camera;
  readonly pointer: PointerState;
  /** Places everybody for this frame. Same number, same picture. */
  pose(frame: number): void;
}

export function createSpikeScene(load: SceneLoad, viewportWidth: number, viewportHeight: number): SpikeScene {
  const world = new World(new EventBus<GameEvents>(), MEASURE_ROOM.seed);
  world.resetRun(MEASURE_ROOM.seed, false, MEASURE_ROOM.number);
  const rng = new SeededRng('MEDIR:SCENE');
  const { room } = world;
  const cx = room.width * 0.5;
  const cy = room.height * 0.55;
  const preset = PLAYER_SLOT_PRESETS[0];
  world.appearance = {
    helmet: preset.helmet, backGear: preset.backGear, shoulderStyle: preset.shoulderStyle,
    armorColor: preset.armorColor, visorColor: preset.visorColor,
  };
  world.pet = null;
  world.enemies.length = 0;
  world.projectiles.clear();
  world.particles.clear();

  const camera = new Camera();
  camera.setZoom(camera.computeTargetZoom(viewportWidth, viewportHeight));
  // Everything stays on screen, so all paths have the same amount of visible work.
  const halfW = Math.min(room.width * 0.5 - 90, (viewportWidth / camera.zoom) * 0.46);
  const halfH = Math.min(room.height * 0.45 - 90, (viewportHeight / camera.zoom) * 0.44);
  const spot = (min: number): { x: number; y: number } => {
    const angle = rng.next() * TAU;
    const reach = min + rng.next() * (1 - min);
    return { x: cx + Math.cos(angle) * halfW * reach, y: cy + Math.sin(angle) * halfH * reach };
  };

  const orbits: Orbit[] = [];
  for (let i = 0; i < load.enemies; i++) {
    const at = spot(0.35);
    const enemy = createEnemy(world.allocId(), CAST[i % CAST.length], at, 1, rng);
    if (i % 2 === 0) enemy.hp = enemy.maxHp * 0.6;
    enemy.isElite = false;
    enemy.shield = 0;
    world.enemies.push(enemy);
    orbits.push({ ...at, reach: 14 + rng.next() * 26, speed: 0.8 + rng.next() * 1.4, phase: rng.next() * TAU });
  }

  world.floorDecals.length = 0;
  for (let i = 0; i < load.decals; i++) {
    const kind = DECAL_KINDS[i % DECAL_KINDS.length];
    world.floorDecals.push({ ...spot(0.05), kind, radius: 14 + rng.next() * 14, rotation: rng.next() * TAU, color: '#7f1d1d', alpha: 0.42 });
  }

  const shots: { readonly shot: ProjectileEntity; readonly x: number; readonly y: number; readonly angle: number; readonly offset: number }[] = [];
  for (let i = 0; i < load.projectiles; i++) {
    const shot = world.projectiles.acquire();
    if (!shot) break;
    const hostile = i % 3 !== 0;
    const at = spot(0.1);
    const angle = rng.next() * TAU;
    Object.assign(shot, {
      active: true, id: world.allocId(), owner: hostile ? 'enemy' : 'player', ownerSlot: 0, kind: 'bolt', radius: 6,
      damageAmount: 1, isHeavyTelegraph: hostile && i % 7 === 0, overcharged: false, relicTint: null,
      color: hostile ? '#fb7185' : '#7dd3fc', vx: Math.cos(angle) * 520, vy: Math.sin(angle) * 520, life: 2, maxLife: 2,
    });
    shots.push({ shot, ...at, angle, offset: rng.next() });
  }

  const sparks: { readonly x: number; readonly y: number; readonly angle: number; readonly offset: number }[] = [];
  for (let i = 0; i < load.particles; i++) {
    const spark = world.particles.acquire();
    if (!spark) break;
    Object.assign(spark, { active: true, size: 2.5 + rng.next() * 4, color: PARTICLE_COLORS[i % PARTICLE_COLORS.length], maxLife: 1, life: 1 });
    sparks.push({ ...spot(0.05), angle: rng.next() * TAU, offset: rng.next() });
  }

  const pose = (frame: number): void => {
    const t = frame * FRAME_SEC;
    const hero = world.getLocalPlayer();
    hero.x = cx + Math.sin(t * 0.9) * 30;
    hero.y = cy + Math.cos(t * 0.7) * 18;
    hero.prevX = hero.x;
    hero.prevY = hero.y;
    hero.vx = Math.cos(t * 0.9) * 120;
    hero.walkDistance = t * 120;
    hero.aimAngle = Math.sin(t * 0.8) * 1.2;
    hero.invulnTimer = 0;
    camera.x = hero.x;
    camera.y = hero.y;
    world.enemies.forEach((enemy, i) => {
      const { x, y, reach, speed, phase } = orbits[i];
      const a = phase + t * speed;
      enemy.x = x + Math.cos(a) * reach;
      enemy.y = y + Math.sin(a) * reach;
      enemy.prevX = enemy.x;
      enemy.prevY = enemy.y;
      enemy.vx = -Math.sin(a) * reach * speed;
      enemy.vy = Math.cos(a) * reach * speed;
      enemy.angle = Math.atan2(hero.y - enemy.y, hero.x - enemy.x);
      enemy.hitFlashTimer = (frame + i * 17) % 90 < 4 ? FEEL.hitFlash.enemySec : 0;
    });
    for (const { shot, x, y, angle, offset } of shots) {
      const along = (((t * 0.9 + offset) % 1) - 0.5) * 260;
      shot.x = x + Math.cos(angle) * along;
      shot.y = y + Math.sin(angle) * along;
      shot.prevX = shot.x;
      shot.prevY = shot.y;
    }
    let index = 0;
    world.particles.forEachActive((spark) => {
      const { x, y, angle, offset } = sparks[index++];
      const age = (t * 1.6 + offset) % 1;
      spark.life = 1 - age;
      spark.x = x + Math.cos(angle) * age * 70;
      spark.y = y + Math.sin(angle) * age * 70;
    });
  };
  pose(0);
  return { world, camera, pose, pointer: { screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false } };
}

