/**
 * Shared presentation of reinforcement, breach decision, squad ally, Fallen Echo, Resonante & Echo Name cues.
 * The host plays a cue and announces it on the bus; `netFxPipeline.ts` forwards it and guests replay it
 * through the same `playCombatPresentationFx`, so both sides always show the same thing.
 * Presentation only: never touches gameplay state (zero DOM, zero Math.random).
 */
import { ECHO_NAMES, isEchoNameId } from '../../data/echoNames';
import { notifyEchoNamePresentationCue, pushEchoNameVisualCue } from '../narrative/echoNamesCues';
import { isSquadAllyId, SQUAD_ALLY_MAP } from '../../data/squadAllies';
import { PORTAVOZ_REVEAL_TEXT, RESONANTE_PARAMS, RESONANTE_PHRASES } from '../../data/resonanteEntities';
import { ACT1_LAMP_AMBER_HEX, ELEMENTAL_LIGHT_HEX, FIGURE_HEX, FRIENDLY_WARM_HEX, HEAL_HEX, PICKUP_ROLE_HEX, PLAYER_THREAT_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import type { CombatPresentationFx } from '../types';
import type { World } from '../World';

const ILSA_COLOR = SQUAD_ALLY_MAP.ilsa.accentColor;
const TEO_COLOR = SQUAD_ALLY_MAP.teo.accentColor;
const ECHO_COLOR = ELEMENTAL_LIGHT_HEX.void;

export function playCombatPresentationFx(world: World, fx: CombatPresentationFx): void {
  const { x, y } = fx;
  const radius = fx.radius ?? 72;
  switch (fx.type) {
    case 'reinforcement': {
      const wave = fx.value ?? 2;
      const total = fx.amount ?? wave;
      // A guest gets this warning as every other one (`HOW_A_GUEST_HEARS`).
      if (world.netRole !== 'client') world.bus.emit('enemyTelegraph', {
        enemyId: -wave,
        archetype: fx.archetype ?? 'feinter',
        x,
        y,
        isHeavy: Boolean(fx.isElite) || wave >= 3,
        tier: 'T2',
        lockIn: false,
      });
      world.spawnLocalFloatingText(
        world.room.width * 0.5,
        world.room.height * 0.22,
        fx.kind === 'burst' ? `⚔ REFUERZOS · OLEADA ${wave}/${total}` : `⚔ OLEADA ${wave}/${total} EN CAMINO`,
        fx.isElite ? '#fb923c' : '#fbbf24',
        'warning',
        1.16,
      );
      break;
    }
    case 'reinforcement_spawn':
      world.spawnShockwave(x, y, fx.isElite ? 74 : 56, fx.isElite ? '#f43f5e' : '#fbbf24', 0.32);
      world.spawnParticles(x, y, fx.isElite ? '#f43f5e' : '#38bdf8', 10, 190, [2, 4]);
      break;
    case 'breach_preserved': {
      if (!isSquadAllyId(fx.kind)) break;
      const ally = SQUAD_ALLY_MAP[fx.kind];
      world.spawnLocalFloatingText(x, y - 42, `✦ ${ally.callsign} RESISTE · -30% CD`, ally.accentColor, 'callout', 1.15);
      break;
    }
    case 'breach_sacrificed':
      world.spawnShockwave(x, y, 110, FRIENDLY_WARM_HEX, 0.34);
      world.spawnLocalFloatingText(x, y - 44, '▲ COMPUERTA CERRADA · CURA TOTAL +25% DAÑO', FRIENDLY_WARM_HEX, 'callout', 1.18);
      break;
    case 'ally_shield':
      world.spawnShockwave(x, y, radius, ILSA_COLOR, 0.28);
      world.spawnLocalFloatingText(x, y - 22, 'ESCUDO', ILSA_COLOR, 'callout', 0.88);
      break;
    case 'ally_shield_block':
      world.spawnParticles(x, y, ILSA_COLOR, 4, 130, [1.6, 3.0]);
      break;
    case 'ally_charge':
      world.spawnParticles(x, y, TEO_COLOR, 6, 120, [1.8, 3.2]);
      world.spawnLocalFloatingText(x, y - 22, 'CARGA', TEO_COLOR, 'callout', 0.88);
      break;
    case 'ally_blast':
      world.spawnShockwave(x, y, radius, TEO_COLOR, 0.3);
      world.spawnParticles(x, y, TEO_COLOR, 14, 220, [2.0, 4.4]);
      world.addFloorDecal(x, y, 'scorch', '#09090b', 28, 0.42);
      break;
    // Hurt, on its knees, up again and gone. No number and no word: the body and the radio already say it.
    case 'ally_hit':
      world.spawnParticles(x, y, FIGURE_HEX.bloodOld, 7, 150, [1.6, 3.2]);
      break;
    case 'ally_wounded':
      world.spawnParticles(x, y, FIGURE_HEX.bloodOld, 14, 120, [1.8, 3.8]);
      world.addFloorDecal(x, y + radius * 0.8, 'splatter', FIGURE_HEX.bloodOld, radius * 1.1, 0.4);
      break;
    case 'ally_revived':
      world.spawnShockwave(x, y, radius + 24, HEAL_HEX, 0.3);
      break;
    case 'ally_retired':
      world.spawnParticles(x, y, FIGURE_HEX.bandage, 10, 60, [1.4, 2.8]);
      break;
    // Echo casts carry the caster's body radius in `value` to place the label above its nameplate.
    case 'echo_shield':
      world.spawnShockwave(x, y, radius, ECHO_COLOR, 0.28);
      world.spawnLocalFloatingText(x, y - (fx.value ?? 0) - 22, 'ECO ESCUDO', ELEMENTAL_LIGHT_HEX.frost, 'callout', 0.92);
      break;
    case 'echo_shield_block':
      world.spawnParticles(x, y, ECHO_COLOR, 4, 140, [1.6, 3.2]);
      break;
    case 'echo_charge':
      world.spawnParticles(x, y, TEO_COLOR, 6, 130, [1.8, 3.2]);
      world.spawnLocalFloatingText(x, y - (fx.value ?? 0) - 22, 'ECO CARGA', TEO_COLOR, 'warning', 0.92);
      break;
    case 'echo_blast':
      world.spawnShockwave(x, y, radius, TEO_COLOR, 0.32);
      world.spawnParticles(x, y, ECHO_COLOR, 12, 220, [2.0, 4.4]);
      world.addFloorDecal(x, y, 'scorch', '#09090b', 28, 0.42);
      break;
    // Nadir's first shot: a line that passes beside you. `value` is where it points and `radius` how far it gets.
    case 'echo_warning': {
      const angle = fx.value ?? 0;
      world.spawnBeamFlash(x, y, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, FIGURE_HEX.nameRim, 3, 0.34);
      world.spawnMuzzleFlash(x + Math.cos(angle) * 30, y + Math.sin(angle) * 30, angle, FIGURE_HEX.nameRim, 20, 0.1);
      world.spawnParticles(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, FIGURE_HEX.nameRim, 7, 150, [1.6, 3.2]);
      notifyEchoNamePresentationCue(world, fx);
      break;
    }
    // A light of Anhel's list closes: it does not burn the floor, it goes out.
    case 'echo_light':
      world.spawnShockwave(x, y, radius, ACT1_LAMP_AMBER_HEX, 0.3);
      world.spawnParticles(x, y, FIGURE_HEX.nameRim, 9, 120, [1.6, 3.4]);
      notifyEchoNamePresentationCue(world, fx);
      break;
    // Resonante phrases carry their index in `value`.
    case 'repetidor_phrase': {
      const phrase = RESONANTE_PHRASES.resonante_repetidor[fx.value ?? 0];
      if (phrase) world.spawnLocalFloatingText(x, y - 40, phrase, ECHO_COLOR, 'voice', 0.96);
      break;
    }
    case 'repetidor_blast':
      world.spawnShockwave(x, y, RESONANTE_PARAMS.repetidor.blastRadiusPx, PLAYER_THREAT_HEX, 0.36);
      world.spawnParticles(x, y, PLAYER_THREAT_HEX, 16, 240, [2.0, 4.6]);
      break;
    case 'portavoz_phrase': {
      const phrase = RESONANTE_PHRASES.resonante_portavoz[fx.value ?? 0];
      if (phrase) world.spawnLocalFloatingText(x, y - 40, phrase, ELEMENTAL_LIGHT_HEX.frost, 'voice', 0.96);
      break;
    }
    case 'portavoz_reveal':
      world.spawnParticles(x, y, PLAYER_THREAT_HEX, 12, 200, [2.0, 4.0]);
      world.spawnLocalFloatingText(x, y - 40, PORTAVOZ_REVEAL_TEXT, PLAYER_THREAT_HEX, 'voice', 1.15);
      if (world.netRole !== 'client') world.bus.emit('enemyFeint', { enemyId: -1, archetype: 'resonante_portavoz', x, y });
      break;
    // Echo Names: `radius` is the echo's body radius, `value` the HP recovered, and `kind` the EchoNameId.
    case 'echo_waver':
      world.spawnShockwave(x, y, radius + 34, UI_ROLE_HEX, 0.36);
      notifyEchoNamePresentationCue(world, fx);
      break;
    case 'echo_revive':
      world.spawnShockwave(x, y, radius + 42, PLAYER_THREAT_HEX, 0.24);
      pushEchoNameVisualCue(world, { kind: 'revive_snap', x, y, radius, elapsed: 0, duration: 0.24 });
      notifyEchoNamePresentationCue(world, fx);
      break;
    case 'echo_rested':
      // Zero explosion, zero blood, zero shake: slow pale wisps and the name lingering briefly.
      world.spawnParticles(x, y, UI_ROLE_HEX, 6, 28, [1.1, 2.0]);
      if (isEchoNameId(fx.kind)) {
        pushEchoNameVisualCue(world, {
          kind: 'rested_name',
          name: ECHO_NAMES[fx.kind].name,
          x,
          y: y - radius - 14,
          elapsed: 0,
          duration: 2.25,
        });
      }
      if ((fx.value ?? 0) > 0) world.spawnLocalFloatingText(x, y + radius + 12, `+${fx.value} VIDA`, HEAL_HEX, 'reward', 0.92);
      notifyEchoNamePresentationCue(world, fx);
      break;
    case 'name_plate':
      if (!isEchoNameId(fx.kind)) break;
      world.spawnParticles(x, y, PICKUP_ROLE_HEX, 5, 85, [1.2, 2.2]);
      pushEchoNameVisualCue(world, {
        kind: 'plate_flash',
        name: ECHO_NAMES[fx.kind].name,
        x,
        y: y - 22,
        elapsed: 0,
        duration: 1.15,
      });
      notifyEchoNamePresentationCue(world, fx);
      break;
    // Bodies: `radius` is that of the body. No number and no word: what happened is on the floor.
    case 'corpse_cut':
      world.spawnParticles(x, y, FIGURE_HEX.noiseBone, 8, 150, [1.4, 3.0]);
      notifyEchoNamePresentationCue(world, fx);
      break;
    case 'levantado_rise':
      world.spawnShockwave(x, y, radius + 26, ECHO_COLOR, 0.3);
      world.spawnParticles(x, y, FIGURE_HEX.noiseRim, 8, 90, [1.4, 2.8]);
      notifyEchoNamePresentationCue(world, fx);
      break;
    // Something comes off: chips, no word and no number. The piece itself is thrown by the remains layer.
    case 'boss_piece':
      world.spawnParticles(x, y, FIGURE_HEX.noiseSteel, 18, 240, [2.2, 5]);
      world.spawnShockwave(x, y, 70, FIGURE_HEX.noiseRim, 0.22);
      notifyEchoNamePresentationCue(world, fx);
      break;
    case 'body_wound':
      world.spawnParticles(x, y, FIGURE_HEX.noiseBone, 6, 170, [1.4, 3.2]);
      notifyEchoNamePresentationCue(world, fx);
      break;
    // One of the five has done its own thing (`ODD_CUE`): mostly heard.
    case 'odd_cue':
      world.spawnParticles(x, y, FIGURE_HEX.noiseRim, 6, 90, [1.2, 2.6]);
      notifyEchoNamePresentationCue(world, fx);
      break;
    // The tower of the Deposito: a leg of it, and then all of it. And a lantern nobody holds any more.
    case 'tower_hit':
      world.spawnParticles(x, y, FIGURE_HEX.noiseRust, 14, 210, [2, 4.6]);
      world.spawnShockwave(x, y, radius, PLAYER_THREAT_HEX, 0.4);
      notifyEchoNamePresentationCue(world, fx);
      break;
    case 'tower_falls':
      world.spawnShockwave(x, y, radius, FIGURE_HEX.noiseRim, 0.34);
      world.spawnParticles(x, y, FIGURE_HEX.noiseRust, 30, 300, [2.4, 6]);
      world.spawnParticles(x, y, FIGURE_HEX.noiseSteel, 16, 220, [2, 5]);
      world.addFloorDecal(x, y, 'scorch', FIGURE_HEX.ink, radius * 0.6, 0.5);
      notifyEchoNamePresentationCue(world, fx);
      break;
    case 'lantern_out':
      world.spawnParticles(x, y - 18, ACT1_LAMP_AMBER_HEX, 7, 46, [1.2, 2.4]);
      notifyEchoNamePresentationCue(world, fx);
      break;
    case 'levantado_fall':
      world.spawnParticles(x, y, FIGURE_HEX.noiseRim, 12, 190, [1.8, 3.8]);
      world.addFloorDecal(x, y, 'splatter', FIGURE_HEX.noiseSteelDark, radius * 1.18, 0.38);
      notifyEchoNamePresentationCue(world, fx);
      break;
  }
}

/** Host/solo entry point: shows the cue locally and announces it for the co-op FX collector. */
export function emitCombatPresentationFx(world: World, fx: CombatPresentationFx): void {
  playCombatPresentationFx(world, fx);
  world.bus.emit('combatPresentation', fx);
}
