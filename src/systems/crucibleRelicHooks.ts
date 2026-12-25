/**
 * Runtime Hooks for the 6 Crucible Relics (rule-changing trophies unlocked via Corrupted Sector purification):
 * 1. Prisma Astillado: first wall bounce splits into 2 `derived` shards (max 1 split).
 * 2. Válvula de Crisol: once per 15s, hitting 100% heat auto-vents 160px Fracture wave, heat -> 40%.
 * 3. Sello de Vanguardia: first Elite damaged per sector is Marked; killing it refunds [Q]/[C] CD + 1 reroll.
 * 4. Cáliz Hambriento: Perfect Parry or T3 interrupt heals +1 HP (8s CD); at full HP -> +20 MP.
 * 5. Espejo Roto: parrying a Death Echo fires 5 `derived` projectiles at nearest foes.
 * 6. Estandarte Saqueado: while a Rival Hunter is alive in the sector, faction-aligned Fantasy counts +1 tier.
 * Pure headless TypeScript (SeededRng only, zero DOM, zero Math.random).
 */
import { HEAL_HEX } from '../data/visualPalette';
import type { CrucibleRuntimeState } from '../core/crucibleEndgameTypes';
import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import type { RunFantasyId } from '../data/runFantasies';
import { computeFactionWorldSummary } from './factionWorldState';
import { getRelicCount } from './relics/relicPrimitives';
import { FACTION_FANTASY_FAMILIES } from './systemicInterconnect';

export const CRUCIBLE_VALVE_COOLDOWN_SEC = 15 as const;
export const CRUCIBLE_VALVE_RADIUS_PX = 160 as const;
export const CRUCIBLE_CHALICE_COOLDOWN_SEC = 8 as const;

/** Crucible Relic 1 — *Prisma Astillado*: first wall bounce splits into 2 `derived` shards (max 1 split). */
export function onCruciblePrismaAstilladoBounce(world: World, player: PlayerEntity, proj: ProjectileEntity): boolean {
  if (proj.owner !== 'player' || proj.isSplitChild || proj.derived || proj.relicGen > 0) return false;
  if (getRelicCount(player, 'crucible_prisma_astillado') <= 0) return false;
  const baseAng = Math.atan2(proj.vy, proj.vx);
  const speed = Math.max(420, Math.hypot(proj.vx, proj.vy));
  const shardDmg = Math.max(8, Math.round(proj.damage * 0.55));
  world.withPlayer(player, () => {
    for (const offset of [-0.24, 0.24]) {
      const a = baseAng + offset;
      world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: proj.x + Math.cos(a) * 8,
        y: proj.y + Math.sin(a) * 8,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: Math.max(3.8, proj.radius * 0.78),
        damage: shardDmg,
        manaRefund: 0,
        maxLife: 0.55,
        pierceLeft: 0,
        bouncesLeft: 0,
        isSplitChild: true,
        derived: true,
        relicGen: 1,
        relicTint: '#38bdf8',
        color: '#38bdf8',
      });
    }
  });
  proj.isSplitChild = true;
  return true;
}

/** Crucible Relic 2 — *Válvula de Crisol*: once per 15s, hitting 100% heat auto-vents 160px Fracture wave, heat -> 40%. */
export function tryTriggerCrucibleValvulaCrisol(
  world: World,
  player: PlayerEntity,
  crucible: CrucibleRuntimeState,
): boolean {
  if (getRelicCount(player, 'crucible_valvula_crisol') <= 0) return false;
  if ((player.triggerHeat ?? 0) < 0.995) return false;
  if ((crucible.valveCooldownBySlot[player.slot] ?? 0) > 0) return false;
  crucible.valveCooldownBySlot[player.slot] = CRUCIBLE_VALVE_COOLDOWN_SEC;
  player.triggerHeat = 0.4;
  world.spawnShockwave(player.x, player.y, CRUCIBLE_VALVE_RADIUS_PX, '#f97316', 0.34);
  world.spawnParticles(player.x, player.y, '#fb923c', 18, 240, [2.2, 4.8]);
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0) continue;
    if (Math.hypot(e.x - player.x, e.y - player.y) <= CRUCIBLE_VALVE_RADIUS_PX + e.radius) {
      e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.0);
    }
  }
  world.spawnFloatingText(player.x, player.y - 42, '♨ VÁLVULA DE CRISOL · FRACTURA', '#f97316', 'callout', 1.12);
  return true;
}

/** Crucible Relic 3 — *Sello de Vanguardia*: marks the first Elite damaged per sector. */
export function markFirstEliteForSelloVanguardia(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  crucible: CrucibleRuntimeState,
): void {
  if (!enemy.isElite || enemy.isBoss || getRelicCount(player, 'crucible_sello_vanguardia') <= 0) return;
  const sectorKey = world.runtime.worldRegion?.activeSectorId ?? `room_${world.room.floorNumber}_${world.room.roomNumber}`;
  if (crucible.markedEliteIdBySector[sectorKey] !== undefined) return;
  crucible.markedEliteIdBySector[sectorKey] = enemy.id;
  enemy.markTimer = Math.max(enemy.markTimer ?? 0, 8.0);
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 20, '♛ SELLO DE VANGUARDIA', '#c084fc', 'callout', 1.0);
}

/** Crucible Relic 3 kill payoff: killing Marked Elite refunds [Q]/[C] CD and grants +1 draft reroll. */
export function resolveSelloVanguardiaKill(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  crucible: CrucibleRuntimeState,
): void {
  if (!enemy.isElite || getRelicCount(player, 'crucible_sello_vanguardia') <= 0) return;
  const sectorKey = world.runtime.worldRegion?.activeSectorId ?? `room_${world.room.floorNumber}_${world.room.roomNumber}`;
  if (crucible.markedEliteIdBySector[sectorKey] !== enemy.id) return;
  player.abilityCooldownTimer = 0;
  player.classSkillCooldownTimer = 0;
  crucible.extraRerollsBySlot[player.slot] = (crucible.extraRerollsBySlot[player.slot] ?? 0) + 1;
  world.spawnFloatingText(player.x, player.y - 50, '♛ SELLO: [Q]/[C] LISTO +1 REROLL', '#c084fc', 'callout', 1.15);
}

/** Crucible Relic 4 — *Cáliz Hambriento*: Perfect Parry or T3 interrupt heals +1 HP (8s CD); full HP -> +20 MP. */
export function triggerCalizHambrientoSustain(
  world: World,
  player: PlayerEntity,
  crucible: CrucibleRuntimeState,
): boolean {
  if (getRelicCount(player, 'crucible_caliz_hambriento') <= 0) return false;
  if ((crucible.chaliceCooldownBySlot[player.slot] ?? 0) > 0) return false;
  crucible.chaliceCooldownBySlot[player.slot] = CRUCIBLE_CHALICE_COOLDOWN_SEC;
  if (player.hp < player.maxHp) {
    player.hp = Math.min(player.maxHp, player.hp + 1);
    player.trailHp = Math.max(player.trailHp, player.hp);
    world.spawnFloatingText(player.x, player.y - 46, '🏆 CÁLIZ HAMBRIENTO +1 HP', HEAL_HEX, 'reward', 1.08);
  } else {
    player.mana = Math.min(player.maxMana, player.mana + 20);
    world.spawnFloatingText(player.x, player.y - 46, '🏆 CÁLIZ HAMBRIENTO +20 MP', '#38bdf8', 'reward', 1.08);
  }
  return true;
}

/** Crucible Relic 5 — *Espejo Roto*: parrying a Death Echo fires 5 `derived` projectiles at nearest foes. */
export function triggerEspejoRotoVolley(world: World, player: PlayerEntity, echoX: number, echoY: number): boolean {
  if (getRelicCount(player, 'crucible_espejo_roto') <= 0) return false;
  const targets = world.enemies
    .filter((e) => !e.dying && e.hp > 0)
    .sort((a, b) => Math.hypot(a.x - echoX, a.y - echoY) - Math.hypot(b.x - echoX, b.y - echoY));
  world.withPlayer(player, () => {
    for (let i = 0; i < 5; i++) {
      const t = targets[i % Math.max(1, targets.length)];
      const ang = t
        ? Math.atan2(t.y - player.y, t.x - player.x) + (i >= targets.length ? (i - 2) * 0.14 : 0)
        : player.aimAngle + (i - 2) * 0.18;
      world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: player.x + Math.cos(ang) * 16,
        y: player.y + Math.sin(ang) * 16,
        vx: Math.cos(ang) * 880,
        vy: Math.sin(ang) * 880,
        radius: 5,
        damage: 26,
        manaRefund: 0,
        maxLife: 0.72,
        pierceLeft: 0,
        bouncesLeft: 0,
        isSplitChild: true,
        derived: true,
        relicGen: 1,
        relicTint: '#e879f9',
        color: '#e879f9',
      });
    }
  });
  world.spawnFloatingText(player.x, player.y - 58, '◈ ESPEJO ROTO ×5', '#e879f9', 'callout', 1.12);
  return true;
}

/** Crucible Relic 6 — *Estandarte Saqueado*: while Rival Hunter is alive, faction-aligned Fantasy counts +1 tier (+2 tags). */
export function getCrucibleEstandarteFantasyBonus(world: World, player: PlayerEntity, fantasyId: RunFantasyId): number {
  if (getRelicCount(player, 'crucible_estandarte_saqueado') <= 0) return 0;
  const hasLivingHunter = world.enemies.some((e) => !e.dying && e.hp > 0 && Boolean(e.rivalFactionId));
  if (!hasLivingHunter) return 0;
  const dom = computeFactionWorldSummary(world.rpgProfile, world.runtime.factionWorld).dominantFactionId ?? 'iron_forge';
  return FACTION_FANTASY_FAMILIES[dom].includes(fantasyId) ? 2 : 0;
}
