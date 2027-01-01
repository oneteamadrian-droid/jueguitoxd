/**
 * Reactive Event Resolution (8 non-repeating events per run) & Combat/Simulation
 * Modifiers for Sacrifice Pacts, Tactical Modulators, and Opt-In Risk Pacts.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { EnemyEntity, PlayerEntity, WeaponId } from '../core/types';
import { profileOf } from '../core/rpg/squadProfiles';
import type { World } from '../core/World';
import {
  RISK_PACT_MAP,
  SACRIFICE_PACT_MAP,
  TACTICAL_MODULATOR_MAP,
  type TacticalModulatorId,
} from '../data/decisionNodes';
import {
  evaluateReactiveEventUnlock,
  REACTIVE_EVENT_MAP,
  REACTIVE_EVENTS,
  resolveEventFactionTarget,
  type ReactiveEventChoiceKind,
  type ReactiveEventId,
} from '../data/reactiveEvents';
import { RELIC_CATALOG, type RelicId } from '../data/relics';
import { RPG_FACTION_IDS } from '../data/rpgCore';
import { resolveRelicFantasyTags, type RunFantasyId } from '../data/runFantasies';
import {
  ensureDecisionWorldState,
  listSpareRelicsForMelt,
  resolvePrimaryFantasyId,
} from './decisionNodeRuntime';
import { spawnDirectedEncounter } from './encounterDirector';
import { adjustCoreFactionReputation, ensureFactionWorldState } from './factionWorldState';
import { grantRelic, spawnStatusZoneCapped } from './RelicSystem';
import { evaluatePlayerSynergies } from './synergyEvaluator';
import {
  getCrucibleHeatBuildMultiplier,
  hasActiveCrucibleMutator,
  isCrucibleBloodEconomyActive,
  isCrucibleFactionWarfareActive,
} from './crucibleRuntime';

export function rollNextReactiveEvent(world: World): ReactiveEventId | null {
  const state = ensureDecisionWorldState(world);
  const remaining = REACTIVE_EVENTS.filter((e) => !state.resolvedEventIds.includes(e.id));
  if (remaining.length === 0) return null;
  return world.rngs.props.pick(remaining).id;
}

export function getActiveFactionRepMultiplier(world: World): number {
  const rp = world.runtime.decisions?.activeRiskPact;
  const base = rp ? RISK_PACT_MAP[rp.pactId].factionRepMultiplier : 1;
  return base * (isCrucibleFactionWarfareActive(world) ? 2 : 1);
}

function grantTargetedFantasyRelic(world: World, player: PlayerEntity, fantasyId?: RunFantasyId): RelicId {
  const target = fantasyId ?? resolvePrimaryFantasyId(world, player.slot);
  const matching = RELIC_CATALOG.filter((r) => resolveRelicFantasyTags(r.id, r.tags).includes(target));
  const picked = world.rngs.loot.pick(matching.length > 0 ? matching : RELIC_CATALOG);
  grantRelic(world, player, picked.id);
  return picked.id;
}

export function resolveReactiveEventChoice(
  world: World,
  eventId: ReactiveEventId,
  choiceKind: ReactiveEventChoiceKind,
): { ok: boolean; summary: string; reason?: string } {
  const state = ensureDecisionWorldState(world);
  if (state.resolvedEventIds.includes(eventId)) {
    return { ok: false, summary: '', reason: 'Evento ya resuelto en esta partida.' };
  }
  const def = REACTIVE_EVENT_MAP[eventId];
  const player = world.player;
  const syn = evaluatePlayerSynergies(world, player, { recordCodex: false });
  const repMult = getActiveFactionRepMultiplier(world);
  const fw = ensureFactionWorldState(world);
  const tb = state.temporaryBuffs;

  if (choiceKind === 'unlock') {
    const check = evaluateReactiveEventUnlock(def, profileOf(world, player).attributes, syn.tiers);
    if (!check.unlocked) {
      return { ok: false, summary: '', reason: `Requiere: ${check.requirementLabel}` };
    }
  }

  let summary = '';
  if (choiceKind === 'base') {
    if (eventId === 'caravana_varada') {
      if (world.shards < 45) return { ok: false, summary: '', reason: 'Faltan 45 oro.' };
      world.shards -= 45;
      const r = world.rngs.loot.pick(RELIC_CATALOG);
      grantRelic(world, player, r.id);
      summary = `Reliquia obtenida: ${r.name}.`;
    } else if (eventId === 'horno_desbordado') {
      if (player.hp <= 1) return { ok: false, summary: '', reason: 'Necesitas > 1 HP.' };
      player.hp -= 1;
      world.shards += 60;
      summary = '-1 HP → +2 esquirlas de forja (+60 AU).';
    } else if (eventId === 'obelisco_fracturado') {
      tb.nextRoomMpPenaltyPct = 0.3;
      const inv = (world.rpgProfile.runeInventory ??= {});
      inv.rune_sigil = (inv.rune_sigil ?? 0) + 1;
      summary = '-30% MP próxima sala → +1 mejora de Runa.';
    } else if (eventId === 'contrabandista_herido') {
      const spare = listSpareRelicsForMelt(world, player.slot);
      if (spare.length === 0) return { ok: false, summary: '', reason: 'Requiere 1 reliquia.' };
      const sacrificed = spare[0];
      const cur = player.relics[sacrificed] ?? 1;
      if (cur <= 1) {
        delete player.relics[sacrificed];
        const idx = player.relicOrder.indexOf(sacrificed);
        if (idx >= 0) player.relicOrder.splice(idx, 1);
      } else {
        player.relics[sacrificed] = cur - 1;
      }
      world.shards += 85;
      summary = 'Trueque completado: alijo de armas (+85 AU).';
    } else if (eventId === 'torreta_abandonada') {
      world.shards += 55;
      summary = 'Torreta desmantelada → +55 AU.';
    } else if (eventId === 'eco_de_duelista') {
      if (!isOrbOrRestHealingBlocked(world)) {
        player.hp = Math.min(player.maxHp, player.hp + 2);
        player.trailHp = Math.max(player.trailHp, player.hp);
        summary = 'Descanso breve → +2 HP.';
      } else {
        summary = 'Voto del Duelista bloqueó la curación por descanso.';
      }
    } else if (eventId === 'pozo_de_escoria') {
      if (player.hp <= 1) return { ok: false, summary: '', reason: 'Necesitas > 1 HP.' };
      player.hp -= 1;
      world.shards += 65;
      summary = '-1 HP → atajo de botín (+65 AU).';
    } else {
      tb.guaranteedExtraForgeOps += 1;
      summary = 'Neutralidad mantenida → +1 uso extra de Forja.';
    }
  } else if (choiceKind === 'unlock') {
    if (eventId === 'caravana_varada') {
      tb.shieldStagesLeft = Math.max(tb.shieldStagesLeft, 1);
      summary = 'Rescate gratuito → escudo de 1 etapa.';
    } else if (eventId === 'horno_desbordado') {
      const fs = state.forgeStateBySlot[player.slot] ?? {
        visitId: 'event_furnace', usesRemaining: 0, totalOpsUsed: 0, weaponTagOverride: {}, modulator: null, pendingMeltDraft: null,
      };
      const mod: TacticalModulatorId = fs.modulator === 'cool_compact' ? 'ricochet_heavy' : 'cool_compact';
      fs.modulator = mod;
      state.forgeStateBySlot[player.slot] = fs;
      summary = `Estabilizado gratis → Modulador ${TACTICAL_MODULATOR_MAP[mod].name}.`;
    } else if (eventId === 'obelisco_fracturado') {
      tb.extraMaxMpAmount += 15;
      tb.extraMaxMpStagesLeft = Math.max(tb.extraMaxMpStagesLeft, 1);
      player.stats.maxMana += 15;
      player.maxMana = player.stats.maxMana;
      player.mana = Math.min(player.maxMana, player.mana + 15);
      summary = 'Absorción gratuita → +15 MP máx. (1 etapa).';
    } else if (eventId === 'contrabandista_herido') {
      world.shards += 80;
      fw.rivalHunterForcedNextEncounter = true;
      summary = 'Alijo extorsionado (+80 AU) · ¡Alerta de Élite activa!';
    } else if (eventId === 'torreta_abandonada') {
      tb.alliedTurretStagesLeft = Math.max(tb.alliedTurretStagesLeft, 1);
      world.turrets.push({
        id: world.allocId(),
        ownerSlot: player.slot,
        weaponId: player.activeWeapon,
        aimAngle: player.aimAngle,
        x: player.x + 42,
        y: player.y,
        life: 60,
        maxLife: 60,
        fireCooldown: 0.25,
        fireInterval: 0.55,
        damage: 16,
        color: '#38bdf8',
      });
      summary = 'Torreta aliada reparada (1 etapa/sector).';
    } else if (eventId === 'eco_de_duelista') {
      player.weaponLevels[player.activeWeapon] = (player.weaponLevels[player.activeWeapon] ?? 0) + 1;
      spawnDirectedEncounter(world, Math.max(2, world.room.floorNumber), { extraElites: 1 });
      summary = 'Duelo de 1 Élite iniciado → +1 nivel de arma.';
    } else if (eventId === 'pozo_de_escoria') {
      grantTargetedFantasyRelic(world, player, 'status_conduit');
      summary = 'Travesía limpia → cofre elemental abierto.';
    } else {
      for (const fId of RPG_FACTION_IDS) adjustCoreFactionReputation(world, fId, 10, repMult);
      summary = 'Mediación exitosa → +10 reputación con las 3 facciones.';
    }
  } else {
    const target = resolveEventFactionTarget(def, world.rpgProfile.factions);
    adjustCoreFactionReputation(world, target.factionId, def.factionSpec.repGain, repMult);
    if (target.rivalFactionId && def.factionSpec.rivalRepPenalty) {
      adjustCoreFactionReputation(world, target.rivalFactionId, def.factionSpec.rivalRepPenalty, 1);
    }
    if (eventId === 'caravana_varada') {
      grantTargetedFantasyRelic(world, player);
      summary = `${target.factionName} (+${def.factionSpec.repGain * repMult}) → reliquia dirigida.`;
    } else if (eventId === 'horno_desbordado') {
      fw.forgeDiscountPct = Math.min(0.4, fw.forgeDiscountPct + 0.2);
      summary = `${target.factionName} → -20% coste en Forja.`;
    } else if (eventId === 'obelisco_fracturado') {
      player.mana = player.maxMana;
      world.shards += 40;
      summary = `${target.factionName} → bendición arcana (+MP lleno, +40 AU).`;
    } else if (eventId === 'contrabandista_herido') {
      world.shards += 55;
      summary = `${target.factionName} → contrato rápido (+55 AU).`;
    } else if (eventId === 'torreta_abandonada') {
      tb.ammoBuffStagesLeft = Math.max(tb.ammoBuffStagesLeft, 1);
      summary = `${target.factionName} → munición mejorada (1 etapa).`;
    } else if (eventId === 'eco_de_duelista') {
      fw.shrineCostDiscountPct = Math.min(0.35, fw.shrineCostDiscountPct + 0.15);
      summary = `${target.factionName} → -15% coste en Santuarios.`;
    } else if (eventId === 'pozo_de_escoria') {
      grantTargetedFantasyRelic(world, player, 'status_conduit');
      summary = `${target.factionName} → reliquia elemental.`;
    } else {
      fw.rivalHunterForcedNextEncounter = true;
      summary = `${target.factionName} respaldada → ¡Cazador Rival en camino!`;
    }
  }

  state.resolvedEventIds.push(eventId);
  world.spawnFloatingText(player.x, player.y - 40, `${def.glyph} ${def.title.toUpperCase()}`, def.accentColor, 'callout', 1.12);
  return { ok: true, summary };
}

/** Cáliz de Acero (+1 temporary Fantasy tier -> +2 tag count so Tier 2->4, 4->6 or Catalysts trigger). */
export function getPactBonusFantasyTagCount(world: World, fantasyId: RunFantasyId): number {
  const pacts = world.runtime.decisions?.activePacts;
  if (!pacts) return 0;
  for (let i = 0; i < pacts.length; i++) {
    const p = pacts[i];
    if (p.pactId === 'caliz_de_acero' && p.remainingStages > 0 && p.targetFantasyId === fantasyId) {
      return SACRIFICE_PACT_MAP.caliz_de_acero.bonusFantasyTier * 2;
    }
  }
  return 0;
}

/** Applies Mid-Run Camp Forge `Templar Identidad` 2nd Fantasy tag override. */
export function getEffectiveWeaponFantasyTags(
  world: World,
  slot: number,
  weaponId: WeaponId,
  baseTags: readonly RunFantasyId[],
): readonly RunFantasyId[] {
  const override = world.runtime.decisions?.forgeStateBySlot[slot]?.weaponTagOverride[weaponId];
  if (!override || baseTags.length === 0) return baseTags;
  if (baseTags.length === 1) return [baseTags[0], override];
  return [baseTags[0], override];
}

/** True while `Voto del Duelista` or Crucible `blood_economy` is active (blocks passive/rest healing). */
export function isOrbOrRestHealingBlocked(world: World): boolean {
  if (isCrucibleBloodEconomyActive(world)) return true;
  const pacts = world.runtime.decisions?.activePacts;
  if (!pacts) return false;
  return pacts.some((p) => p.pactId === 'voto_del_duelista' && p.remainingStages > 0);
}

/** `Voto del Duelista`: Perfect Parry heals +1 HP & +15 MP. */
export function onDecisionParrySuccess(world: World, player: PlayerEntity): void {
  const pacts = world.runtime.decisions?.activePacts;
  if (!pacts?.some((p) => p.pactId === 'voto_del_duelista' && p.remainingStages > 0)) return;
  const def = SACRIFICE_PACT_MAP.voto_del_duelista;
  player.hp = Math.min(player.maxHp, player.hp + def.parryHealHp);
  player.trailHp = Math.max(player.trailHp, player.hp);
  player.mana = Math.min(player.maxMana, player.mana + def.parryHealMp);
  world.spawnFloatingText(player.x, player.y - 38, '⚔ VOTO: +1 HP +15 MP', def.accentColor, 'reward', 1.06);
}

/** `Carga Volátil` or Crucible `thermal_pressure`: Thermal vents apply Fracture (+35% radius with Carga Volátil). */
export function getThermalVentDecisionModifiers(world: World): { radiusMult: number; applyFracture: boolean } {
  const pacts = world.runtime.decisions?.activePacts;
  const pactActive = pacts?.some((p) => p.pactId === 'carga_volatil' && p.remainingStages > 0) ?? false;
  const thermalCrucible = hasActiveCrucibleMutator(world, 'thermal_pressure');
  const def = SACRIFICE_PACT_MAP.carga_volatil;
  return {
    radiusMult: pactActive ? def.thermalVentRadiusMult : 1,
    applyFracture: (pactActive && def.thermalVentFracture) || thermalCrucible,
  };
}

/** Combined heat buildup multiplier (`Carga Volátil` +20%, `Disipador Compacto` -15%, `thermal_pressure` +20%). */
export function getDecisionHeatBuildMult(world: World, slot: number): number {
  let mult = getCrucibleHeatBuildMultiplier(world);
  const pacts = world.runtime.decisions?.activePacts;
  if (pacts?.some((p) => p.pactId === 'carga_volatil' && p.remainingStages > 0)) {
    mult *= SACRIFICE_PACT_MAP.carga_volatil.heatBuildMult;
  }
  const modId = world.runtime.decisions?.forgeStateBySlot[slot]?.modulator;
  if (modId) mult *= TACTICAL_MODULATOR_MAP[modId].heatBuildMult;
  return +mult.toFixed(4);
}

/** Cooling rate multiplier (`Marea de Calor` -20% slower cooling). */
export function getDecisionHeatCoolMult(world: World): number {
  const rp = world.runtime.decisions?.activeRiskPact;
  if (rp?.pactId === 'marea_de_calor') return RISK_PACT_MAP.marea_de_calor.heatCoolMult;
  return 1.0;
}

/** Modulador Táctico projectile & cadence trade-offs. */
export function getDecisionWeaponModulatorStats(
  world: World,
  slot: number,
): { rangeMult: number; extraBounce: number; fireCooldownMult: number } {
  const modId = world.runtime.decisions?.forgeStateBySlot[slot]?.modulator;
  if (!modId) return { rangeMult: 1, extraBounce: 0, fireCooldownMult: 1 };
  const def = TACTICAL_MODULATOR_MAP[modId];
  return { rangeMult: def.rangeMult, extraBounce: def.extraBounce, fireCooldownMult: def.fireCooldownMult };
}

/** `Suelo Inestable`: slain foes leave 2.0s active embers. */
export function onDecisionEnemyKilled(world: World, enemy: EnemyEntity): void {
  const rp = world.runtime.decisions?.activeRiskPact;
  if (rp?.pactId !== 'suelo_inestable') return;
  const dur = RISK_PACT_MAP.suelo_inestable.emberDurationSec;
  spawnStatusZoneCapped(world, {
    kind: 'fire',
    x: enemy.x,
    y: enemy.y,
    radius: 44,
    life: dur,
    maxLife: dur,
    dps: 14,
    tickAccum: 0,
    ownerSlot: -1,
  });
}

/** `Escolta de Élite`: +1 extra Elite affix/encounter. */
export function getRiskPactExtraElites(world: World): number {
  const rp = world.runtime.decisions?.activeRiskPact;
  return rp ? RISK_PACT_MAP[rp.pactId].extraElitesPerEncounter : 0;
}

/** Applies pending room-entry penalties (e.g. Obelisco Fracturado -30% start MP). */
export function applyDecisionRoomEntryEffects(world: World): void {
  const tb = world.runtime.decisions?.temporaryBuffs;
  if (!tb) return;
  if (tb.nextRoomMpPenaltyPct > 0) {
    for (const p of world.livingPlayers()) {
      p.mana = Math.max(0, Math.round(p.mana * (1 - tb.nextRoomMpPenaltyPct)));
    }
    tb.nextRoomMpPenaltyPct = 0;
  }
}
