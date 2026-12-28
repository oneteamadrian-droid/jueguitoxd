/**
 * Sound of the bodies that beat and of those already standing, for solo, host and guest alike: it only reads the
 * replicated state. One pair of knocks at a time, from whoever is nearest, so six bodies never turn into a drum.
 */
import type { World } from '../World';
import { CORPSE_RULES } from '../../data/levantados';
import { RIFT_BEAT_PEAK_PHASE } from '../../systems/activeReload';
import { isLevantado } from '../../systems/corpseRising';

const MIN_KNOCK_GAP_SEC = 0.22;
const LEVANTADO_KNOCK_SEC = 1.6;

export interface CorpseAudioTarget {
  playCorpseKnock(worldX: number): void;
  playLevantadoKnock(worldX: number): void;
}

interface KnockRuntime {
  /** Last beat already counted of each body. */
  beats: Map<number, number>;
  sinceKnock: number;
  sinceLevantado: number;
}

const runtimeByWorld = new WeakMap<World, KnockRuntime>();

function nearestToHero<T extends { x: number; y: number }>(world: World, list: readonly T[]): T | null {
  const me = world.getLocalPlayer();
  let best: T | null = null;
  let bestDist = Infinity;
  for (const it of list) {
    const dist = Math.hypot(it.x - me.x, it.y - me.y);
    if (dist < bestDist) {
      best = it;
      bestDist = dist;
    }
  }
  return best;
}

export function syncCorpseAudioFrame(world: World, audio: CorpseAudioTarget, dt: number, isPlaying: boolean): void {
  let rt = runtimeByWorld.get(world);
  if (!rt) {
    rt = { beats: new Map(), sinceKnock: MIN_KNOCK_GAP_SEC, sinceLevantado: 0 };
    runtimeByWorld.set(world, rt);
  }
  if (!isPlaying) return;
  const beats = rt.beats;
  rt.sinceKnock += dt;
  rt.sinceLevantado += dt;

  const corpses = world.runtime.risingCorpses;
  for (const id of beats.keys()) if (!corpses.some((c) => c.id === id)) beats.delete(id);
  const knocking = corpses.filter((c) => {
    const beat = Math.floor(c.elapsed / CORPSE_RULES.beatSec + 1 - RIFT_BEAT_PEAK_PHASE);
    const isNew = beat > (beats.get(c.id) ?? 0);
    beats.set(c.id, beat);
    return isNew;
  });
  const body = nearestToHero(world, knocking);
  if (body && rt.sinceKnock >= MIN_KNOCK_GAP_SEC) {
    rt.sinceKnock = 0;
    audio.playCorpseKnock(body.x);
  }

  if (rt.sinceLevantado < LEVANTADO_KNOCK_SEC) return;
  const standing = nearestToHero(world, world.enemies.filter((e) => isLevantado(e) && !e.dying));
  if (!standing) return;
  rt.sinceLevantado = 0;
  audio.playLevantadoKnock(standing.x);
}
