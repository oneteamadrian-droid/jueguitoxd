/**
 * The voice of Kael that is not Kael (`data/deposito.ts`). Whoever did not listen to the third warning pays for it in the
 * crater, with the room already won: a soldier who walked ahead goes where the voice calls. Whoever listened keeps him, and
 * hears the same voice again in the Deposito (`depositoBattle.ts`). Silence is not listening. Pure headless TypeScript.
 */
import { crowdFor } from '../core/config';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { isStagedSceneOn } from '../core/narrative/sceneDirector';
import { ACT4_CENIZAS_ACT_ID } from '../core/worldRegion/act4CenizasLoader';
import { addRegionMark, hasRegionMark } from '../core/worldRegion/regionMarks';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { DEPOSITO_RULES, FALSE_VOICE as VOICE, FALSE_VOICE_MARK, FALSE_VOICE_ROOM, FALSE_VOICE_ZONE, type DepositoCell } from '../data/deposito';
import { createEnemy } from '../entities/Enemy';
import { ensureAct4StoryState } from './act4StorySystem';
import { addToLine, openLine } from './lineSoldiers';
import { getLine, type LineRunState } from './lineSoldierTypes';
import { isStoryTalking, queueStoryLines } from './story/storyLinePlayer';
import { findWalkableSectorPosition } from './worldRegionCollision';

interface Trap { phase: 'calm' | 'running' | 'sprung' | 'over'; clock: number }
const traps = new WeakMap<World, Trap & { readonly sectorId: string }>();

const say = (world: World, text: string, speaker = 'narrator'): void => queueStoryLines(world, [{ speaker, text }]);
const at = (sector: WorldSectorIR, [col, row]: DepositoCell): Vec2 => ({ x: col * sector.tileSize, y: row * sector.tileSize });

/** From the call until the last of them falls nobody gets out: the doors are theirs. */
export function isFalseVoiceOn(world: World): boolean {
  const t = traps.get(world);
  return Boolean(t && t.sectorId === world.runtime.worldRegion?.activeSectorId && (t.phase === 'running' || t.phase === 'sprung'));
}

function isTrapTime(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): boolean {
  if (sector.id !== FALSE_VOICE_ROOM || hasRegionMark(state, FALSE_VOICE_MARK) || !state.clearedZoneIds.includes(FALSE_VOICE_ZONE)) return false;
  const ctx = getWorldCampaignContext(world);
  return ctx.inCampaignExpedition && ctx.actId === ACT4_CENIZAS_ACT_ID && ensureAct4StoryState(world).warningDecisions.fake_kael_voice !== 'believe';
}

/** About to call, or calling: nobody starts anything else in that room. */
export const isFalseVoicePending = (world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): boolean =>
  isFalseVoiceOn(world) || isTrapTime(world, sector, state);

function call(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  addRegionMark(state, FALSE_VOICE_MARK);
  // Gone from here on, whatever happens next: that place in the line stays empty.
  ensureAct4StoryState(world).lostLineSoldier = true;
  const line = openLine(world, sector.id);
  addToLine(world, { sector, state }, line, 'reclamo', 'pacto', at(sector, VOICE.bend), { from: at(sector, VOICE.from), armed: true, hurries: true });
  say(world, VOICE.call, 'kael');
  say(world, VOICE.goes);
}

function spring(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, line: LineRunState): void {
  const lost = line.soldiers.find((s) => s.id === 'reclamo');
  const from = lost ?? at(sector, VOICE.bend);
  const count = crowdFor(DEPOSITO_RULES.portavoces, world.playerCount);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const p = findWalkableSectorPosition(sector, state, from.x + Math.cos(a) * 70, from.y + Math.sin(a) * 70);
    world.enemies.push(createEnemy(world.allocId(), 'resonante_portavoz', p, Math.max(2, sector.biomeIndex + 2), world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount }));
  }
  world.spawnParticles(from.x, from.y, '#7f1d1d', 18, 170, [2, 5]);
  line.soldiers = line.soldiers.filter((s) => s !== lost);
  say(world, VOICE.sprung);
}

export function tickFalseVoice(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  if (world.netRole === 'client' || dt <= 0) return;
  let t = traps.get(world);
  if (t && t.sectorId !== sector.id) {
    traps.delete(world);
    t = undefined;
  }
  if (!t) {
    if (!isTrapTime(world, sector, state)) return;
    traps.set(world, (t = { sectorId: sector.id, phase: 'calm', clock: 0 }));
  }
  // It waits for the others to finish: two scenes at once are none.
  if (isStagedSceneOn(world)) return;
  const living = world.enemies.some((e) => !e.dying && e.hp > 0);
  t.clock += dt;
  if (t.phase === 'calm') {
    if (living || state.activeEncounterZoneId !== null || isStoryTalking(world) || world.allPlayersDown()) t.clock = 0;
    if (t.clock < VOICE.calmSec) return;
    Object.assign(t, { phase: 'running', clock: 0 });
    call(world, sector, state);
    return;
  }
  const line = getLine(world);
  if (t.phase === 'running' && line) {
    const lost = line.soldiers.find((s) => s.id === 'reclamo');
    const isThere = !lost || Math.hypot(lost.post.x - lost.x, lost.post.y - lost.y) < 24;
    if (!isThere && t.clock < VOICE.arriveSec) return;
    Object.assign(t, { phase: 'sprung', clock: 0 });
    spring(world, sector, state, line);
  } else if (t.phase === 'sprung' && !living) {
    t.phase = 'over';
    say(world, VOICE.over);
  }
}
