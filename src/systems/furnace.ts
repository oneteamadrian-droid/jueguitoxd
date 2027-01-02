/** Reads what was decided about the furnace of Act 2, and does what it costs later. Pure headless TypeScript. */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity } from '../core/types';
import type { World } from '../core/World';
import { addRegionMark } from '../core/worldRegion/regionMarks';
import { ACT2_FIRE_DECISION_OPTIONS } from '../data/act2Scenes';
import { FORGE_WHISPER, FORGE_WORDS, FURNACE_AFTER as RULES, FURNACE_NAMES, FURNACE_RULES, UNBURNT_MARK, type FurnaceFate } from '../data/furnace';
import { getReduceMotionPreference } from './atmosphereAndCamera';
import { voiceActOf } from './radioVoices';
import { queueStoryLines } from './story/storyLinePlayer';

const FATES = Object.values(ACT2_FIRE_DECISION_OPTIONS);

/** How it went in this campaign, or null while nobody has decided. */
export function getFurnaceFate(memory: Pick<NarrativeMemory, 'facts'> = getNarrativeMemory()): FurnaceFate | null {
  return FATES.find((o) => memory.facts.includes(o.factId))?.id ?? null;
}

/** Only in the campaign: a run outside it carries nobody's decision. */
const fateHere = (world: World): FurnaceFate | null => (getWorldCampaignContext(world).inCampaignExpedition ? getFurnaceFate() : null);

export function getFurnaceWeaponMult(world: World): number {
  const fate = fateHere(world);
  return fate ? FURNACE_RULES[fate].weaponMult : 1;
}

export function getForgeCostMult(): number {
  const fate = getFurnaceFate();
  return fate ? FURNACE_RULES[fate].forgeCostMult : 1;
}

const isLate = (world: World): boolean => (voiceActOf(world) ?? 0) >= RULES.fromAct;

/** Nobody burns them any more: the outing carries it, so that everybody in it sees the same rooms. */
export function markUnburntOuting(world: World): void {
  if (world.netRole !== 'client' && isLate(world) && fateHere(world) === 'doused') addRegionMark(world.runtime.worldRegion, UNBURNT_MARK);
}

// ---------------------------------------------------------------- the name in the weapon

interface Metal { quietSec: number; said: number }
const metals = new WeakMap<World, Metal>();

export function tickFurnace(world: World, dt: number): void {
  if (dt <= 0) return;
  markUnburntOuting(world);
  const metal = metals.get(world);
  if (metal && metal.quietSec > 0) metal.quietSec -= dt;
}

/** Sometimes, when it kills, the weapon says who it is made of. Whoever was busy repeating himself hears it too. */
export function onFurnaceKill(world: World, killed: EnemyEntity): void {
  if (world.netRole === 'client' || !isLate(world) || killed.isBoss || fateHere(world) !== 'burning') return;
  let metal = metals.get(world);
  if (!metal) metals.set(world, metal = { quietSec: 0, said: world.rngs.ai.int(0, FURNACE_NAMES.length - 1) });
  if (metal.quietSec > 0 || !world.rngs.ai.chance(RULES.nameChance)) return;
  metal.quietSec = RULES.nameEverySec;
  metal.said = (metal.said + 1) % FURNACE_NAMES.length;
  const { x, y } = world.player;
  queueStoryLines(world, [{ speaker: 'weapon', text: `${FURNACE_NAMES[metal.said]}.` }]);
  world.bus.emit('weaponName', { x });
  for (const e of world.enemies) {
    if (!e.dying && e.levantadoLoop && !e.levantadoLoop.interrupted && Math.hypot(e.x - x, e.y - y) <= RULES.nameHeardPx) e.levantadoLoop.interrupted = true;
  }
}

// ---------------------------------------------------------------- the fire of Amarra

export interface ForgeWhisper {
  readonly word: string;
  /** 0 to 1 and back. */
  readonly strength: number;
  /** Which one it is, to place each in another spot of the smoke. */
  readonly index: number;
}
interface Ear { still: number; clock: number; x: number; y: number }
const ears = new WeakMap<World, Ear>();

export interface FurnaceAudioTarget { playForgeWhisper?(worldX: number): void }

/** Stand still beside the fire and there are words in it. It belongs to whoever is listening and changes nothing. */
export function stepForgeWhisper(world: World, audio: FurnaceAudioTarget, dt: number, isPlaying: boolean): void {
  const forge = world.runtime.cityHub?.stations.find((s) => s.id === 'blacksmith_forge');
  if (!forge || !isPlaying || dt <= 0) return;
  const me = world.getLocalPlayer();
  let ear = ears.get(world);
  if (!ear) ears.set(world, ear = { still: 0, clock: 0, x: me.x, y: me.y });
  const moved = Math.hypot(me.x - ear.x, me.y - ear.y) > 0.6;
  ear.x = me.x;
  ear.y = me.y;
  if (moved || Math.hypot(me.x - forge.x, me.y - forge.y) > FORGE_WHISPER.nearPx || getFurnaceFate() !== 'burning') {
    ear.still = 0;
    ear.clock = 0;
    return;
  }
  ear.still += dt;
  if (ear.still < FORGE_WHISPER.stillSec) return;
  const before = ear.clock;
  ear.clock += dt;
  if (before === 0 || Math.floor(before / FORGE_WHISPER.everySec) !== Math.floor(ear.clock / FORGE_WHISPER.everySec)) audio.playForgeWhisper?.(forge.x);
}

export function getForgeWhisper(world: World): ForgeWhisper | null {
  const clock = ears.get(world)?.clock ?? 0;
  if (clock <= 0) return null;
  const index = Math.floor(clock / FORGE_WHISPER.everySec);
  const t = (clock % FORGE_WHISPER.everySec) / FORGE_WHISPER.wordSec;
  if (t >= 1) return null;
  return { word: FORGE_WORDS[(index * 3 + 1) % FORGE_WORDS.length], strength: getReduceMotionPreference() ? 0.8 : Math.sin(Math.PI * t), index };
}
