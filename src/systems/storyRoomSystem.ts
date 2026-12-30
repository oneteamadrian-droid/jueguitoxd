/**
 * Act 1 playable story rooms runtime (`teo_rehearsal`, `barred_post`, `wounded_sahri`):
 * entry triggers, `[E]` diegetic interactions, silent conduct facts, and Room C direct-hit handling.
 * Solo only. Headless-safe (zero DOM, zero Math.random).
 */
import { recordStoryFact } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import type { FloatingTextEntity, WeaponId } from '../core/types';
import type { World } from '../core/World';
import {
  ACT1_STORY_FACT_IDS,
  ACT1_STORY_PROMPTS,
  ACT1_STORY_RULES,
  ACT1_STORY_TEXTS,
} from '../data/act1StoryRooms';
import { getWeaponCalibre } from '../data/ammoTable';
import { FIGURE_HEX, getPalette } from '../data/visualPalette';
import { getWeaponImpact } from '../data/weaponImpactTable';
import { addReserveAmmo } from './ammo';
import {
  createStoryRoomsRunState,
  sanitizeStoryRoomsRunState,
  serializeStoryRoomsRunState,
  type StoryRoomBounds,
  type StoryRoomInstanceState,
  type StoryRoomsRunState,
} from './storyRoomPersistence';
import {
  buildFreshStoryRoomInstance,
  ensureStoryRoomsState,
  getActiveStoryRoomInstance,
  getStoryRoomKey,
  isInActiveStoryRoom,
  isSoloAct1StoryContext,
  isSquadAllyOccupiedByStoryRoom,
  reserveStoryRoom,
  resolveBarredDoorAnchor,
  type BarredDoorAnchor,
} from './storyRoomPlacement';
import { normalizeAngleDiff } from './weapons/weaponBallistics';
import { beginWoundedCare, getWoundedPrompt, tryHitWounded, updateWoundedSystem } from './woundedSystem';

export {
  createStoryRoomsRunState,
  getActiveStoryRoomInstance,
  getStoryRoomKey,
  isInActiveStoryRoom,
  isSquadAllyOccupiedByStoryRoom,
  reserveStoryRoom,
  resolveBarredDoorAnchor,
  sanitizeStoryRoomsRunState,
  serializeStoryRoomsRunState,
  type BarredDoorAnchor,
  type StoryRoomBounds,
  type StoryRoomInstanceState,
  type StoryRoomsRunState,
};

const TIMER_EPSILON = 1e-6;

function speakInRoom(world: World, x: number, y: number, text: string): void {
  const priorVoices: FloatingTextEntity[] = [];
  world.floatingTexts.forEachActive((ft) => {
    if (ft.category === 'voice') priorVoices.push(ft);
  });
  for (const ft of priorVoices) world.floatingTexts.release(ft);
  world.spawnFloatingText(
    x,
    y - 44,
    text,
    getPalette(world.room.biomeId).ui,
    'voice',
    1.0,
    0,
    ACT1_STORY_RULES.voiceVisibleSec,
  );
}

/** Called from `enterStageNode` whenever the player enters a `historia` node (idempotent on revisits). */
export function onStoryRoomEntered(world: World, storage?: RunSaveStorageLike | null): StoryRoomInstanceState | null {
  if (!isSoloAct1StoryContext(world)) return null;
  const graph = world.runtime.stageGraph!;
  const node = graph.nodes[graph.currentNodeId];
  const roomId = node?.storyRoomId;
  const key = getStoryRoomKey(world);
  if (!roomId || !key) return null;

  const st = ensureStoryRoomsState(world);
  if (!st.seenRoomIds.includes(roomId)) st.seenRoomIds.push(roomId);

  let inst = st.rooms[key];
  if (!inst) {
    inst = buildFreshStoryRoomInstance(world, roomId, storage);
    st.rooms[key] = inst;
  }

  if (inst.roomId === 'teo_rehearsal' && inst.teoPresent && !inst.entrySpoken) {
    inst.entrySpoken = true;
    speakInRoom(world, inst.x, inst.y, ACT1_STORY_TEXTS.teoRehearsalEntry);
  }
  return inst;
}

/** Solo simulation tick for transient story room animations and Teo's delayed joke offer. */
export function updateStoryRoomSystem(world: World, dt: number): void {
  updateWoundedSystem(world, dt);
  if (dt <= 0 || !isSoloAct1StoryContext(world)) return;
  const inst = getActiveStoryRoomInstance(world);
  if (!inst) return;
  if (inst.startleTimer > 0) inst.startleTimer = Math.max(0, inst.startleTimer - dt);
  if (inst.kneelTimer > 0) inst.kneelTimer = Math.max(0, inst.kneelTimer - dt);
  if (inst.bowTimer > 0) inst.bowTimer = Math.max(0, inst.bowTimer - dt);
  if (
    inst.roomId === 'teo_rehearsal' &&
    inst.teoPresent &&
    inst.primaryDone &&
    !inst.secondDone &&
    !inst.secondOffered
  ) {
    if (inst.secondOfferTimer > 0) {
      inst.secondOfferTimer = Math.max(0, inst.secondOfferTimer - dt);
    }
    if (inst.secondOfferTimer <= TIMER_EPSILON) {
      inst.secondOfferTimer = 0;
      inst.secondOffered = true;
      speakInRoom(world, inst.x, inst.y, ACT1_STORY_TEXTS.teoRehearsalOffer);
    }
  }
}

type StoryInteractTarget =
  | { readonly kind: 'teo_knock'; readonly x: number; readonly y: number; readonly label: string }
  | { readonly kind: 'teo_joke'; readonly x: number; readonly y: number; readonly label: string }
  | { readonly kind: 'teo_note'; readonly x: number; readonly y: number; readonly label: string }
  | { readonly kind: 'barred_body'; readonly x: number; readonly y: number; readonly label: string }
  | { readonly kind: 'barred_radio'; readonly x: number; readonly y: number; readonly label: string }
  | { readonly kind: 'barred_door'; readonly x: number; readonly y: number; readonly label: string }
  | { readonly kind: 'sahri_water'; readonly x: number; readonly y: number; readonly label: string }
  | { readonly kind: 'sahri_listen'; readonly x: number; readonly y: number; readonly label: string };

export function findNearbyStoryInteractTarget(world: World): StoryInteractTarget | null {
  const inst = getActiveStoryRoomInstance(world);
  if (!inst) return null;
  const p = world.player;
  if (!p || p.hp <= 0) return null;
  const reach = ACT1_STORY_RULES.interactReachPx;
  const candidates: StoryInteractTarget[] = [];

  if (inst.roomId === 'teo_rehearsal') {
    if (!inst.primaryDone) {
      if (inst.teoPresent) {
        candidates.push({ kind: 'teo_knock', x: inst.x, y: inst.y, label: ACT1_STORY_PROMPTS.knockTeo });
      } else {
        candidates.push({ kind: 'teo_note', x: inst.decorX, y: inst.decorY, label: ACT1_STORY_PROMPTS.takeTeoNote });
      }
    } else if (inst.teoPresent && inst.secondOffered && !inst.secondDone) {
      candidates.push({ kind: 'teo_joke', x: inst.x, y: inst.y, label: ACT1_STORY_PROMPTS.knockTeo });
    }
  } else if (inst.roomId === 'barred_post') {
    if (!inst.bodyDone) {
      candidates.push({ kind: 'barred_body', x: inst.x, y: inst.y, label: ACT1_STORY_PROMPTS.closeEyes });
    }
    if (inst.radioState === 'static') {
      candidates.push({ kind: 'barred_radio', x: inst.secondaryX, y: inst.secondaryY, label: ACT1_STORY_PROMPTS.playBarredRadio });
    } else if (inst.radioState === 'playing') {
      candidates.push({ kind: 'barred_radio', x: inst.secondaryX, y: inst.secondaryY, label: ACT1_STORY_PROMPTS.stopBarredRadio });
    } else if (!inst.secondDone) {
      const door = resolveBarredDoorAnchor(world.room);
      candidates.push({ kind: 'barred_door', x: door.x, y: door.y, label: ACT1_STORY_PROMPTS.liftBar });
    }
  } else if (inst.roomId === 'wounded_sahri') {
    if (inst.sahriOutcome === 'alive') {
      candidates.push({ kind: 'sahri_water', x: inst.x, y: inst.y, label: ACT1_STORY_PROMPTS.shareWater });
    } else if (inst.sahriOutcome === 'shared_water' && !inst.secondDone) {
      candidates.push({ kind: 'sahri_listen', x: inst.x, y: inst.y, label: ACT1_STORY_PROMPTS.listenSahri });
    }
  }

  let best: StoryInteractTarget | null = null;
  let bestDist: number = reach;
  for (const c of candidates) {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d <= bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

export function getStoryRoomInteractPrompt(world: World): string | null {
  return findNearbyStoryInteractTarget(world)?.label ?? getWoundedPrompt(world);
}

export function isNearStoryRoomInteractable(world: World): boolean {
  return findNearbyStoryInteractTarget(world) !== null || getWoundedPrompt(world) !== null;
}

function grantLightBallisticMagazine(world: World): boolean {
  const player = world.player;
  const carried: WeaponId[] = [player.activeWeapon, ...player.unlockedWeapons];
  for (const weaponId of carried) {
    const calibre = getWeaponCalibre(weaponId);
    if (!calibre) continue;
    addReserveAmmo(world, player, calibre, getWeaponImpact(weaponId).magSize);
    return true;
  }
  return false;
}

/** Handles `[E]` interaction inside an Act 1 story room (host/solo only). Returns true when an interaction ran. */
export function interactWithStoryRoom(world: World, storage?: RunSaveStorageLike | null): boolean {
  if (world.netRole === 'client') return false;
  const inst = getActiveStoryRoomInstance(world);
  const target = findNearbyStoryInteractTarget(world);
  if (!inst || !target) return beginWoundedCare(world);

  if (target.kind === 'teo_knock') {
    inst.primaryDone = true;
    inst.startleTimer = ACT1_STORY_RULES.startleSec;
    inst.secondOfferTimer = ACT1_STORY_RULES.teoOfferDelaySec;
    inst.knockSeq += 1;
    inst.facing = Math.atan2(world.player.y - inst.y, world.player.x - inst.x);
    speakInRoom(world, inst.x, inst.y, ACT1_STORY_TEXTS.teoRehearsalStartled);
    grantLightBallisticMagazine(world);
    recordStoryFact(world, ACT1_STORY_FACT_IDS.teoJokeHeard, storage);
    return true;
  }

  if (target.kind === 'teo_joke') {
    inst.secondDone = true;
    inst.knockSeq += 1;
    inst.facing = Math.atan2(world.player.y - inst.y, world.player.x - inst.x);
    speakInRoom(world, inst.x, inst.y, ACT1_STORY_TEXTS.teoRehearsalJoke);
    return true;
  }

  if (target.kind === 'teo_note') {
    inst.primaryDone = true;
    recordStoryFact(world, ACT1_STORY_FACT_IDS.teoNoteKept, storage);
    world.bus.emit('act1RoomCue', { cue: 'act1_story_teo_note' });
    return true;
  }

  if (target.kind === 'barred_body') {
    inst.bodyDone = true;
    inst.kneelTimer = ACT1_STORY_RULES.kneelSec;
    recordStoryFact(world, ACT1_STORY_FACT_IDS.closedEyes, storage);
    return true;
  }

  if (target.kind === 'barred_radio') {
    if (inst.radioState === 'static') {
      inst.radioState = 'playing';
      world.bus.emit('act1RoomCue', { cue: 'act1_story_barred_radio' });
      return true;
    }
    if (inst.radioState === 'playing') {
      inst.radioState = 'off';
      world.bus.emit('act1RoomCue', { cue: 'act1_story_radio_off' });
      return true;
    }
    return false;
  }

  if (target.kind === 'barred_door') {
    inst.secondDone = true;
    inst.knockSeq += 1;
    world.bus.emit('act1RoomCue', { cue: 'act1_story_barred_door' });
    return true;
  }

  if (target.kind === 'sahri_water') {
    inst.sahriOutcome = 'shared_water';
    inst.bowTimer = ACT1_STORY_RULES.bowSec;
    inst.knockSeq += 1;
    recordStoryFact(world, ACT1_STORY_FACT_IDS.sharedWater, storage);
    world.bus.emit('act1RoomCue', { cue: 'act1_story_shared_water' });
    return true;
  }

  if (target.kind === 'sahri_listen') {
    inst.secondDone = true;
    speakInRoom(world, inst.x, inst.y, ACT1_STORY_TEXTS.sahriListenLine);
    return true;
  }

  return false;
}

function segmentHitsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  radius: number,
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    const ox = cx - x1;
    const oy = cy - y1;
    return ox * ox + oy * oy <= radius * radius;
  }
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  const ox = cx - (x1 + t * dx);
  const oy = cy - (y1 + t * dy);
  return ox * ox + oy * oy <= radius * radius;
}

function killWoundedSahriQuietly(
  world: World,
  inst: StoryRoomInstanceState,
  storage?: RunSaveStorageLike | null,
): boolean {
  inst.sahriOutcome = 'shot';
  inst.bowTimer = 0;
  world.addFloorDecal(inst.x, inst.y, 'splatter', FIGURE_HEX.bloodOld, 14, 0.3);
  recordStoryFact(world, ACT1_STORY_FACT_IDS.shotWoundedSahri, storage);
  return true;
}

/** Direct intentional player projectile or beam segment hitting the wounded sahri in Room C. */
export function tryHitStoryRoomTargetWithSegment(
  world: World,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radius: number,
  storage?: RunSaveStorageLike | null,
): boolean {
  if (tryHitWounded(world, (x, y, r) => segmentHitsCircle(x1, y1, x2, y2, x, y, r + radius))) return true;
  const inst = getActiveStoryRoomInstance(world);
  if (!inst || inst.roomId !== 'wounded_sahri' || inst.sahriOutcome === 'shot') return false;
  if (!segmentHitsCircle(x1, y1, x2, y2, inst.x, inst.y, ACT1_STORY_RULES.sahriHitRadiusPx + radius)) {
    return false;
  }
  return killWoundedSahriQuietly(world, inst, storage);
}

/** Direct intentional player melee arc hitting the wounded sahri in Room C. */
export function tryHitStoryRoomTargetWithArc(
  world: World,
  originX: number,
  originY: number,
  aimAngle: number,
  range: number,
  arcHalf: number,
  storage?: RunSaveStorageLike | null,
): boolean {
  const reaches = (x: number, y: number, hitR: number): boolean => {
    const dist = Math.hypot(x - originX, y - originY);
    if (dist > range + hitR) return false;
    const closeEnough = dist <= world.player.radius + hitR + 12;
    return closeEnough || Math.abs(normalizeAngleDiff(Math.atan2(y - originY, x - originX), aimAngle)) <= arcHalf;
  };
  if (tryHitWounded(world, reaches)) return true;
  const inst = getActiveStoryRoomInstance(world);
  if (!inst || inst.roomId !== 'wounded_sahri' || inst.sahriOutcome === 'shot') return false;
  if (!reaches(inst.x, inst.y, ACT1_STORY_RULES.sahriHitRadiusPx)) return false;
  return killWoundedSahriQuietly(world, inst, storage);
}
