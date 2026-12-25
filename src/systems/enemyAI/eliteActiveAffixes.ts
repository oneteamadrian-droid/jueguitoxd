/**
 * Live Active Elite Affixes (4 Tactical Behaviors Active While Alive) + Stage 3+ Dual Pairing.
 * - suppressor: 3.2s periodic pulse sweeping slow player projectiles, forcing flanks/melee/skills.
 * - tether: 240px visible link aura granting +25% fire cadence & periodic light shield to nearby allies.
 * - hunter: telegraphed aggressive flank-blink behind players firing sustained from >260px for >1.1s.
 * - overcharge_aura: 2.5s cycling frontal reflective shield cone (vulnerable to flanks, melee, or [Q]/[C]).
 * Pure headless simulation (SeededRng only, zero DOM).
 */
import type {
  ActiveAffixRuntimeState,
  ActiveEliteAffixId,
  EliteAffixId,
  EnemyArchetype,
  EnemyEntity,
  PlayerEntity,
  ProjectileEntity,
} from '../../core/types';
import type { World } from '../../core/World';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import { ELITE_AFFIX_CATALOG } from '../../data/encounters';
import { normalizeAngleDiff } from '../weapons/weaponBallistics';

export interface ActiveEliteAffixDef {
  readonly id: ActiveEliteAffixId;
  readonly name: string;
  readonly shortTag: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly description: string;
  readonly incompatibleWithClassic: readonly EliteAffixId[];
}

export const ACTIVE_ELITE_AFFIX_CATALOG: readonly ActiveEliteAffixDef[] = [
  {
    id: 'suppressor',
    name: 'Supresor',
    shortTag: 'SUPR',
    glyph: '◎',
    accentColor: '#38bdf8',
    description: 'Pulso cada 3.2s que barre proyectiles lentos y exige flanquear o cuerpo a cuerpo.',
    incompatibleWithClassic: ['bastion'],
  },
  {
    id: 'tether',
    name: 'Vínculo',
    shortTag: 'VÍNC',
    glyph: '⛓',
    accentColor: '#fbbf24',
    description: 'Aura de 240px que otorga +25% cadencia y escudo ligero a aliados vinculados.',
    incompatibleWithClassic: ['splitter'],
  },
  {
    id: 'hunter',
    name: 'Cazador',
    shortTag: 'CAZA',
    glyph: '✦',
    accentColor: '#f43f5e',
    description: 'Salta a tu espalda si disparas sostenido desde >260px durante >1.1s.',
    incompatibleWithClassic: ['berserker'],
  },
  {
    id: 'overcharge_aura',
    name: 'Égida Reflejo',
    shortTag: 'ÉGID',
    glyph: '◈',
    accentColor: '#a855f7',
    description: 'Ventanas de 2.5s de escudo frontal reflectante; vulnerable por flanco, melee o [Q]/[C].',
    incompatibleWithClassic: ['bastion'],
  },
];

export const ACTIVE_ELITE_AFFIX_MAP: Readonly<Record<ActiveEliteAffixId, ActiveEliteAffixDef>> = {
  suppressor: ACTIVE_ELITE_AFFIX_CATALOG[0],
  tether: ACTIVE_ELITE_AFFIX_CATALOG[1],
  hunter: ACTIVE_ELITE_AFFIX_CATALOG[2],
  overcharge_aura: ACTIVE_ELITE_AFFIX_CATALOG[3],
};

export const ACTIVE_AFFIX_CONSTANTS = {
  suppressorIntervalSec: 3.2,
  suppressorWindupSec: 0.45,
  suppressorRadiusPx: 195,
  suppressorSlowSpeedThreshold: 940,
  tetherRangePx: 240,
  tetherCadenceMult: 0.8,
  tetherShieldIntervalSec: 3.4,
  tetherMaxLinks: 3,
  hunterRangeThresholdPx: 260,
  hunterSustainedFireSec: 1.0,
  hunterWindupSec: 0.48,
  hunterContactGraceSec: 0.24,
  hunterCooldownSec: 4.4,
  overchargeWindupSec: 0.44,
  overchargeActiveSec: 2.5,
  overchargeVulnerableSec: 2.5,
  overchargeConeHalfRad: 1.05,
  overchargeReflectMinIntervalSec: 0.05,
} as const;

export interface ActiveAffixRngLike {
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
}

/** Deterministically assigns a live tactical active affix to an elite. */
export function rollActiveEliteAffix(
  rng: ActiveAffixRngLike,
  archetype: EnemyArchetype,
  classicAffix?: EliteAffixId,
): ActiveEliteAffixId {
  const compatible = ACTIVE_ELITE_AFFIX_CATALOG.filter(
    (def) => !classicAffix || !def.incompatibleWithClassic.includes(classicAffix),
  );
  // Bias toward role-synergistic active affixes when available
  const preferred: ActiveEliteAffixId[] =
    archetype === 'bulwark' || archetype === 'aegis_warden'
      ? ['overcharge_aura', 'suppressor', 'tether']
      : archetype === 'censor' || archetype === 'mortar' || archetype === 'rift_weaver'
        ? ['tether', 'suppressor']
        : ['hunter', 'overcharge_aura', 'suppressor'];
  const pool = compatible.filter((d) => preferred.includes(d.id));
  if (pool.length > 0 && rng.chance(0.72)) {
    return rng.pick(pool).id;
  }
  return rng.pick(compatible.length > 0 ? compatible : ACTIVE_ELITE_AFFIX_CATALOG).id;
}

/** From Stage 3+, rolls a compatible secondary classic pressure affix to pair with an active affix. */
export function rollStage3PairedClassicAffix(
  rng: ActiveAffixRngLike,
  stageNumber: number,
  activeAffix: ActiveEliteAffixId,
  existingClassic?: EliteAffixId,
): EliteAffixId | undefined {
  if (existingClassic) {
    const activeDef = ACTIVE_ELITE_AFFIX_MAP[activeAffix];
    if (!activeDef.incompatibleWithClassic.includes(existingClassic)) return existingClassic;
  }
  if (stageNumber < 3) return existingClassic;
  const activeDef = ACTIVE_ELITE_AFFIX_MAP[activeAffix];
  const valid = ELITE_AFFIX_CATALOG.filter((c) => !activeDef.incompatibleWithClassic.includes(c.id));
  return valid.length > 0 ? rng.pick(valid).id : undefined;
}

export function createInitialActiveAffixState(facingAngle = 0): ActiveAffixRuntimeState {
  return {
    timer: 0,
    activeWindow: 0,
    windupTimer: 0,
    facingAngle,
    cooldown: 0.9,
    linkedIds: [],
    lastReflectTime: -10,
  };
}

export function assignActiveEliteAffix(
  enemy: EnemyEntity,
  activeAffix: ActiveEliteAffixId,
): void {
  if (enemy.isBoss) return;
  enemy.activeAffix = activeAffix;
  enemy.activeAffixState = createInitialActiveAffixState(enemy.angle);
  if (activeAffix === 'overcharge_aura') {
    // Always enters a readable 0.55s windup before activating frontal reflection
    enemy.activeAffixState.activeWindow = 0;
    enemy.activeAffixState.windupTimer = ACTIVE_AFFIX_CONSTANTS.overchargeWindupSec;
    enemy.activeAffixState.cooldown = 0;
  } else if (activeAffix === 'suppressor') {
    enemy.activeAffixState.cooldown = ACTIVE_AFFIX_CONSTANTS.suppressorIntervalSec * 0.55;
  } else if (activeAffix === 'tether') {
    enemy.activeAffixState.cooldown = 1.2;
  }
}

/** Per-tick live behavior for all 4 active elite affixes while the elite is alive. */
export function updateActiveEliteAffixTick(
  world: World,
  enemy: EnemyEntity,
  targetPlayer: PlayerEntity,
  dt: number,
): void {
  // Decay tether buff & post-blink contact grace on all enemies cleanly
  if ((enemy.tetherBuffTimer ?? 0) > 0) {
    enemy.tetherBuffTimer = Math.max(0, (enemy.tetherBuffTimer ?? 0) - dt);
  }
  if ((enemy.contactDamageGraceTimer ?? 0) > 0) {
    enemy.contactDamageGraceTimer = Math.max(0, (enemy.contactDamageGraceTimer ?? 0) - dt);
  }

  if (!enemy.activeAffix || enemy.dying || enemy.hp <= 0 || enemy.isBoss) return;
  const st = (enemy.activeAffixState ??= createInitialActiveAffixState(enemy.angle));
  const angleToPlayer = Math.atan2(targetPlayer.y - enemy.y, targetPlayer.x - enemy.x);

  // Stun suppresses active affix progression briefly as counterplay reward
  if ((enemy.stunTimer ?? 0) > 0) {
    st.linkedIds.length = 0;
    return;
  }

  // 1. SUPPRESSOR: 3.2s periodic pulse sweeping slow player projectiles
  if (enemy.activeAffix === 'suppressor') {
    st.cooldown = Math.max(0, st.cooldown - dt);
    if (st.activeWindow > 0) {
      st.activeWindow = Math.max(0, st.activeWindow - dt);
      if (st.activeWindow <= 0) {
        const radSq = ACTIVE_AFFIX_CONSTANTS.suppressorRadiusPx * ACTIVE_AFFIX_CONSTANTS.suppressorRadiusPx;
        let swept = 0;
        world.projectiles.forEachActive((proj) => {
          if (proj.owner !== 'player') return;
          if (proj.kind === 'slash_wave') return;
          const dx = proj.x - enemy.x;
          const dy = proj.y - enemy.y;
          if (dx * dx + dy * dy > radSq) return;
          const spd = Math.hypot(proj.vx, proj.vy);
          if (spd < ACTIVE_AFFIX_CONSTANTS.suppressorSlowSpeedThreshold) {
            swept += 1;
            world.spawnParticles(proj.x, proj.y, '#38bdf8', 4, 140, [1.8, 3.2]);
            world.projectiles.release(proj);
          }
        });
        world.spawnShockwave(enemy.x, enemy.y, ACTIVE_AFFIX_CONSTANTS.suppressorRadiusPx, '#38bdf8', 0.34);
        if (swept > 0) {
          world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 20, `◎ SUPRESIÓN (${swept})`, '#38bdf8', 'damage', 0.92);
        }
        st.cooldown = ACTIVE_AFFIX_CONSTANTS.suppressorIntervalSec;
      }
    } else if (st.cooldown <= 0) {
      st.activeWindow = ACTIVE_AFFIX_CONSTANTS.suppressorWindupSec;
      world.spawnParticles(enemy.x, enemy.y, '#7dd3fc', 8, 120, [2, 3.8]);
    }
    return;
  }

  // 2. TETHER: 240px link aura boosting ally cadence (+25%) & periodic light shields
  if (enemy.activeAffix === 'tether') {
    st.linkedIds.length = 0;
    st.cooldown = Math.max(0, st.cooldown - dt);
    const grantShieldNow = st.cooldown <= 0;
    if (grantShieldNow) st.cooldown = ACTIVE_AFFIX_CONSTANTS.tetherShieldIntervalSec;

    const rSq = ACTIVE_AFFIX_CONSTANTS.tetherRangePx * ACTIVE_AFFIX_CONSTANTS.tetherRangePx;
    for (let i = 0; i < world.enemies.length && st.linkedIds.length < ACTIVE_AFFIX_CONSTANTS.tetherMaxLinks; i++) {
      const ally = world.enemies[i];
      if (ally.dying || ally.id === enemy.id || ally.isBoss) continue;
      const dx = ally.x - enemy.x;
      const dy = ally.y - enemy.y;
      if (dx * dx + dy * dy <= rSq) {
        st.linkedIds.push(ally.id);
        ally.tetherBuffTimer = Math.max(ally.tetherBuffTimer ?? 0, 0.35);
        ally.tetherSourceId = enemy.id;
        if (grantShieldNow && ally.shield < Math.round(ally.maxHp * 0.22)) {
          const lightShield = Math.max(8, Math.round(ally.maxHp * 0.14));
          ally.maxShield = Math.max(ally.maxShield, lightShield);
          ally.shield = Math.min(ally.maxShield, ally.shield + lightShield);
          ally.shieldFlashTimer = 0.2;
        }
      }
    }
    return;
  }

  // 3. HUNTER: aggressive flank-blink behind player who fires sustained from >260px for >1.1s
  if (enemy.activeAffix === 'hunter') {
    st.cooldown = Math.max(0, st.cooldown - dt);
    if (st.activeWindow > 0) {
      st.activeWindow = Math.max(0, st.activeWindow - dt);
      if (st.activeWindow <= 0 && st.blinkTargetX !== undefined && st.blinkTargetY !== undefined) {
        world.spawnParticles(enemy.x, enemy.y, '#f43f5e', 10, 175, [2, 4]);
        enemy.x = st.blinkTargetX;
        enemy.y = st.blinkTargetY;
        enemy.prevX = enemy.x;
        enemy.prevY = enemy.y;
        enemy.contactDamageGraceTimer = ACTIVE_AFFIX_CONSTANTS.hunterContactGraceSec;
        enemy.reflexWindowTimer = Math.max(enemy.reflexWindowTimer, 0.58);
        enemy.feintTimestampMs = world.roomElapsedTime * 1000;
        const aim = Math.atan2(targetPlayer.y - enemy.y, targetPlayer.x - enemy.x);
        for (const off of [-0.14, 0.14]) {
          world.spawnProjectile({
            owner: 'enemy',
            kind: 'enemy',
            x: enemy.x + Math.cos(aim + off) * (enemy.radius + 6),
            y: enemy.y + Math.sin(aim + off) * (enemy.radius + 6),
            vx: Math.cos(aim + off) * 390,
            vy: Math.sin(aim + off) * 390,
            radius: 5.8,
            damage: 1,
            damageAmount: 1,
            maxLife: 1.8,
            pierceLeft: 0,
            color: '#f43f5e',
          });
        }
        world.spawnShockwave(enemy.x, enemy.y, 72, '#f43f5e', 0.28);
        world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, '✦ EMBOSCADA', '#f43f5e', 'warning', 0.96);
        st.cooldown = ACTIVE_AFFIX_CONSTANTS.hunterCooldownSec;
        st.blinkTargetX = undefined;
        st.blinkTargetY = undefined;
      }
      return;
    }

    const dist = Math.hypot(targetPlayer.x - enemy.x, targetPlayer.y - enemy.y);
    const sustained = targetPlayer.sustainedFireSec ?? 0;
    if (
      st.cooldown <= 0 &&
      dist > ACTIVE_AFFIX_CONSTANTS.hunterRangeThresholdPx &&
      sustained > ACTIVE_AFFIX_CONSTANTS.hunterSustainedFireSec
    ) {
      // Blink behind the player's current aim direction
      const behindAng = targetPlayer.aimAngle + Math.PI + world.rngs.ai.range(-0.35, 0.35);
      const dest = findSafeArenaPosition(
        world.room,
        targetPlayer.x + Math.cos(behindAng) * 142,
        targetPlayer.y + Math.sin(behindAng) * 142,
        enemy.radius + 8,
        { x: enemy.x, y: enemy.y },
      );
      st.blinkTargetX = dest.x;
      st.blinkTargetY = dest.y;
      st.activeWindow = ACTIVE_AFFIX_CONSTANTS.hunterWindupSec;
      world.bus.emit('enemyTelegraph', { enemyId: enemy.id, archetype: enemy.archetype, x: enemy.x, y: enemy.y });
    }
    return;
  }

  // 4. OVERCHARGE_AURA: 0.55s telegraphed windup -> 2.5s frontal reflective shield cone -> 2.5s vulnerable
  if (enemy.activeAffix === 'overcharge_aura') {
    // Slowly track player angle so player can actively flank around the shield cone
    const diff = normalizeAngleDiff(angleToPlayer, st.facingAngle);
    const turnRate = st.activeWindow > 0 ? 1.55 : 3.2;
    st.facingAngle += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));

    if (st.activeWindow > 0) {
      st.activeWindow = Math.max(0, st.activeWindow - dt);
      if (st.activeWindow <= 0) {
        st.cooldown = ACTIVE_AFFIX_CONSTANTS.overchargeVulnerableSec;
      }
    } else if ((st.windupTimer ?? 0) > 0) {
      st.windupTimer = Math.max(0, (st.windupTimer ?? 0) - dt);
      if (st.windupTimer <= 0) {
        st.activeWindow = ACTIVE_AFFIX_CONSTANTS.overchargeActiveSec;
        world.spawnShockwave(enemy.x, enemy.y, enemy.radius + 36, '#a855f7', 0.25);
      }
    } else {
      st.cooldown = Math.max(0, st.cooldown - dt);
      if (st.cooldown <= 0) {
        st.windupTimer = ACTIVE_AFFIX_CONSTANTS.overchargeWindupSec;
        world.spawnParticles(enemy.x, enemy.y, '#c084fc', 8, 130, [2, 3.8]);
        world.bus.emit('enemyTelegraph', { enemyId: enemy.id, archetype: enemy.archetype, x: enemy.x, y: enemy.y });
      }
    }
  }
}

/** Returns true when an elite's `overcharge_aura` frontal reflective shield is currently up. */
export function isOverchargeFrontalShieldActive(enemy: EnemyEntity): boolean {
  return enemy.activeAffix === 'overcharge_aura' && (enemy.activeAffixState?.activeWindow ?? 0) > 0;
}

/**
 * Checks whether a player projectile hits the active frontal reflective cone of an `overcharge_aura` elite
 * (or the directional frontal barrier of `aegis_warden`).
 * Returns true if blocked/reflected (caller should consume the player projectile without damaging the enemy).
 */
export function checkFrontalShieldReflection(
  world: World,
  enemy: EnemyEntity,
  proj: ProjectileEntity,
): boolean {
  if (proj.owner !== 'player' || proj.kind === 'slash_wave') return false;
  const isOvercharge = isOverchargeFrontalShieldActive(enemy);
  const isAegisBarrier = enemy.archetype === 'aegis_warden' && enemy.attackState === 'idle';
  if (!isOvercharge && !isAegisBarrier) return false;

  const shieldFacing = isOvercharge ? (enemy.activeAffixState?.facingAngle ?? enemy.angle) : enemy.angle;
  const coneHalf = isOvercharge ? ACTIVE_AFFIX_CONSTANTS.overchargeConeHalfRad : 0.92;
  const impactFromAng = Math.atan2(proj.prevY - enemy.y, proj.prevX - enemy.x);
  if (Math.abs(normalizeAngleDiff(impactFromAng, shieldFacing)) > coneHalf) {
    return false;
  }

  world.spawnParticles(proj.x, proj.y, isOvercharge ? '#c084fc' : '#38bdf8', 6, 190, [2, 3.8]);
  if (isOvercharge) {
    const st = enemy.activeAffixState;
    const elapsedSinceLast = Math.abs(world.roomElapsedTime - (st?.lastReflectTime ?? -10));
    // Anti-multi-hit guard: block all overlapping pellets in the same frame, emit at most 1 reflected 1-HP bolt
    if (elapsedSinceLast >= ACTIVE_AFFIX_CONSTANTS.overchargeReflectMinIntervalSec) {
      if (st) st.lastReflectTime = world.roomElapsedTime;
      const reflectAng = impactFromAng + world.rngs.ai.range(-0.08, 0.08);
      world.spawnProjectile({
        owner: 'enemy',
        kind: 'enemy',
        x: proj.x + Math.cos(reflectAng) * 8,
        y: proj.y + Math.sin(reflectAng) * 8,
        vx: Math.cos(reflectAng) * 420,
        vy: Math.sin(reflectAng) * 420,
        radius: 5.5,
        damage: 1,
        damageAmount: 1,
        isHeavyTelegraph: false,
        maxLife: 1.6,
        pierceLeft: 0,
        color: '#c084fc',
      });
      world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 14, '◈ REFLEJO', '#c084fc', 'damage', 0.86);
    }
  } else {
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 14, 'BLOQUEADO · FLANQUEA', '#38bdf8', 'damage', 0.82);
  }
  return true;
}

/** Counterplay: melee or [Q]/[C] shatters active `overcharge_aura` shield and opens a reflex window. */
export function breakOverchargeShieldOnCounter(world: World, enemy: EnemyEntity): boolean {
  if (!isOverchargeFrontalShieldActive(enemy) || !enemy.activeAffixState) return false;
  enemy.activeAffixState.activeWindow = 0;
  enemy.activeAffixState.windupTimer = 0;
  enemy.activeAffixState.cooldown = 3.4;
  enemy.reflexWindowTimer = Math.max(enemy.reflexWindowTimer, 0.9);
  enemy.feintTimestampMs = world.roomElapsedTime * 1000;
  world.spawnShockwave(enemy.x, enemy.y, enemy.radius + 54, '#fde047', 0.3);
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 20, '¡ÉGIDA ROTA!', '#fde047', 'damage', 1.08);
  return true;
}

/** Returns cadence multiplier for enemies currently buffed by an active `tether` elite. */
export function getTetherCadenceMultiplier(enemy: EnemyEntity): number {
  return (enemy.tetherBuffTimer ?? 0) > 0 ? ACTIVE_AFFIX_CONSTANTS.tetherCadenceMult : 1.0;
}
