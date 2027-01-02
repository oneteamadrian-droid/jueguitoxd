import assert from 'node:assert/strict';
import test from 'node:test';
import type { AudioBusContext } from './audioUtils';
import { HOME_THEMES, homeThemeFor, playHomeStep, SONG_STEPS, TITLE_THEME, type HomeTheme } from './homeTheme';

/** Just enough of an AudioContext to count what starts. */
function listen(theme: HomeTheme, steps = SONG_STEPS): number {
  let started = 0;
  const param = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const node = { connect() {}, gain: param, frequency: param, detune: param, type: '' };
  const ctx = {
    state: 'running', currentTime: 0, createGain: () => node, createBiquadFilter: () => node,
    createOscillator: () => ({ ...node, start: () => { started++; }, stop() {} }),
  };
  const bus = { ctx, musicGain: node, delaySend: null, sfxGain: null, noiseBuffer: null, muted: false, musicMuted: false } as unknown as AudioBusContext;
  for (let i = 0; i < steps; i++) playHomeStep(bus, theme, i);
  return started;
}

test('the song thins out act after act and comes back whole at the end', () => {
  const heard = HOME_THEMES.map((theme) => listen(theme));
  assert.ok(heard[0] > heard[2] && heard[2] > heard[3], heard.join());
  assert.ok(heard[4] > heard[3], heard.join());
  assert.ok(listen(TITLE_THEME) < heard[0]);
  for (const theme of [...HOME_THEMES, TITLE_THEME]) assert.equal(listen(theme, SONG_STEPS * 2), listen(theme) * 2, 'it starts again by itself');
});

test('any number of acts has its theme', () => {
  assert.equal(homeThemeFor(-1), HOME_THEMES[0]);
  assert.equal(homeThemeFor(Number.NaN), HOME_THEMES[0]);
  assert.equal(homeThemeFor(12), HOME_THEMES[4]);
});
