import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDoorListenRuntimeState,
  DOOR_LISTEN_RULES,
  evaluateDoorListen,
  getDoorListenCue,
  playDoorListenCue,
  stepDoorListenSystem,
  type DoorListenAudioLike,
  type DoorListenSource,
} from './doorListenSystem';

function makeAudioSpy(): { audio: DoorListenAudioLike; calls: string[] } {
  const calls: string[] = [];
  const audio: DoorListenAudioLike = {
    atWorldX(worldX, fn) {
      calls.push(`pan:${Math.round(worldX)}`);
      fn();
    },
    playBreathCue(kind) {
      calls.push(`breath:${kind}`);
      return true;
    },
    playReversedRainPulse(intensity = 0.7) {
      calls.push(`rain:${intensity.toFixed(2)}`);
      return true;
    },
    playStalkStep(worldX) {
      calls.push(`boot:${Math.round(worldX)}`);
    },
    playDoorAmbienceCue(kind) {
      calls.push(`door:${kind}`);
      return true;
    },
  };
  return { audio, calls };
}

test('1) getDoorListenCue maps all 5 diegetic cues purely with zero text or icon fields', () => {
  const cases: Array<[DoorListenSource, string]> = [
    [{ encounterKind: 'escuadra', owner: 'marea' }, 'sahri_unison_breath'],
    [{ sectorKind: 'grieta', encounterKind: 'grieta' }, 'reversed_rain_lamp_double'],
    [{ encounterKind: 'acecho' }, 'dry_dead_air'],
    [{ sectorKind: 'refuge' }, 'warm_hum'],
    [{ sectorKind: 'historia' }, 'warm_hum'],
    [{ encounterKind: 'duelo' }, 'single_heavy_boot'],
    // Owner fallbacks for generic combat sectors
    [{ sectorKind: 'combat', owner: 'marea' }, 'sahri_unison_breath'],
    [{ sectorKind: 'combat', owner: 'grieta' }, 'reversed_rain_lamp_double'],
    [{ sectorKind: 'combat', owner: 'levantado' }, 'reversed_rain_lamp_double'],
    [{ sectorKind: 'combat', owner: 'pacto' }, 'warm_hum'],
    // Unsealed transitions stay silent
    [{ encounterKind: 'escuadra', sealed: false }, 'none'],
  ];

  for (const [source, expected] of cases) {
    const res = getDoorListenCue(source);
    assert.equal(res.cueId, expected);
    assert.equal(res.audible, expected !== 'none');
    // Strictly diegetic contract: no text, label, icon, or enemyCount keys
    const keys = Object.keys(res);
    assert.deepEqual(keys.sort(), ['audible', 'cameraLean', 'cueId', 'repeatIntervalSec']);
  }
});

test('2) Radius proximity and subtle camera lean point toward the nearest sealed bulkhead', () => {
  const eastDoor: DoorListenSource = {
    id: 'bulkhead_east',
    encounterKind: 'escuadra',
    x: 500,
    y: 300,
    sealed: true,
  };
  const northDoor: DoorListenSource = {
    id: 'bulkhead_north',
    encounterKind: 'grieta',
    x: 420,
    y: 230,
    sealed: true,
  };

  // Outside listening radius -> silent & zero lean
  const far = getDoorListenCue(eastDoor, { x: 500 - DOOR_LISTEN_RULES.radiusPx - 10, y: 300 });
  assert.equal(far.cueId, 'none');
  assert.equal(far.audible, false);
  assert.deepEqual(far.cameraLean, { x: 0, y: 0 });

  // Inside radius -> audible & camera leans right (+x) without exceeding maxCameraLeanPx
  const near = getDoorListenCue(eastDoor, { x: 460, y: 300 });
  assert.equal(near.cueId, 'sahri_unison_breath');
  assert.equal(near.audible, true);
  assert.ok(near.cameraLean.x > 0 && near.cameraLean.x <= DOOR_LISTEN_RULES.maxCameraLeanPx);
  assert.equal(near.cameraLean.y, 0);

  // Closest sealed door wins when multiple bulkheads exist
  const chosen = evaluateDoorListen({ x: 425, y: 265 }, [eastDoor, northDoor]);
  assert.equal(chosen?.doorId, 'bulkhead_north');
  assert.equal(chosen?.cueId, 'reversed_rain_lamp_double');
  assert.ok((chosen?.cameraLean.y ?? 0) < 0, 'Camera leans upward toward northern bulkhead');
});

test('3) playDoorListenCue and stepDoorListenSystem invoke PR 2 AudioEngine cues, throttle repeats, and decay camera lean', () => {
  const { audio, calls } = makeAudioSpy();

  assert.equal(playDoorListenCue(audio, 'sahri_unison_breath', 420), true);
  assert.deepEqual(calls.splice(0), ['pan:420', 'breath:sahri_double']);

  assert.equal(playDoorListenCue(audio, 'reversed_rain_lamp_double', 610), true);
  assert.deepEqual(calls.splice(0), ['pan:610', 'rain:0.62', 'door:lamp_double_beat']);

  assert.equal(playDoorListenCue(audio, 'dry_dead_air', 200), true);
  assert.deepEqual(calls.splice(0), ['pan:200', 'door:dry_dead_air']);

  assert.equal(playDoorListenCue(audio, 'warm_hum', 150), true);
  assert.deepEqual(calls.splice(0), ['pan:150', 'door:warm_hum']);

  assert.equal(playDoorListenCue(audio, 'single_heavy_boot', 880), true);
  assert.deepEqual(calls.splice(0), ['boot:880']);

  assert.equal(playDoorListenCue(audio, 'none', 100), false);
  assert.deepEqual(calls, []);

  // Runtime stepping: fires immediately on arrival, throttles until repeatIntervalSec, eases lean back when leaving
  const door: DoorListenSource = { id: 'd1', encounterKind: 'duelo', x: 300, y: 200, sealed: true };
  const rt = createDoorListenRuntimeState();

  const first = stepDoorListenSystem(rt, { x: 260, y: 200 }, [door], 0.1, audio);
  assert.equal(first?.cueId, 'single_heavy_boot');
  assert.deepEqual(calls.splice(0), ['boot:300']);
  assert.ok(rt.cameraLean.x > 0, 'Camera begins leaning toward bulkhead');

  // Within cooldown: no duplicate sound
  stepDoorListenSystem(rt, { x: 260, y: 200 }, [door], 1.0, audio);
  assert.deepEqual(calls, []);

  // After cooldown elapses: repeats once
  stepDoorListenSystem(rt, { x: 260, y: 200 }, [door], DOOR_LISTEN_RULES.repeatSec.single_heavy_boot, audio);
  assert.deepEqual(calls.splice(0), ['boot:300']);

  // Walking away clears active door and eases cameraLean back to 0
  const away = stepDoorListenSystem(rt, { x: 50, y: 50 }, [door], 0.5, audio);
  assert.equal(away, null);
  assert.equal(rt.activeDoorId, null);
  stepDoorListenSystem(rt, { x: 50, y: 50 }, [door], 2.0, audio);
  assert.equal(rt.cameraLean.x, 0);
  assert.equal(rt.cameraLean.y, 0);
});
