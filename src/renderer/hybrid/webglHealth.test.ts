import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTEXT_RESTORE_GRACE_MS, WebGLHealth } from './webglHealth';

function fakeContext(linked: boolean, lost = false) {
  return {
    LINK_STATUS: 0x8b82,
    linkProgram: (_p: WebGLProgram): void => undefined,
    getProgramParameter: () => linked,
    getProgramInfoLog: () => 'Precisions differ',
    isContextLost: () => lost,
  } as Parameters<WebGLHealth['watch']>[0];
}

test('a program that does not link is a failure with the driver log', () => {
  const health = new WebGLHealth();
  const good = fakeContext(true);
  health.watch(good);
  good.linkProgram({});
  assert.equal(health.failure(0), null);
  const bad = fakeContext(false);
  health.watch(bad);
  bad.linkProgram({});
  assert.deepEqual(health.failure(0), { reason: 'shader_link_failed', detail: 'Precisions differ' });
});

test('a link on a lost context is not blamed on the shader', () => {
  const health = new WebGLHealth();
  const gl = fakeContext(false, true);
  health.watch(gl);
  gl.linkProgram({});
  assert.equal(health.failure(0), null);
});

test('a lost context is final only when it does not come back in time', () => {
  const health = new WebGLHealth();
  health.contextLost(100);
  assert.equal(health.failure(100 + CONTEXT_RESTORE_GRACE_MS - 1), null);
  assert.equal(health.failure(100 + CONTEXT_RESTORE_GRACE_MS)?.reason, 'webgl_context_lost');
  health.contextRestored();
  assert.equal(health.isContextLost, false);
  assert.equal(health.failure(1e9), null);
});

test('a render that throws is a failure', () => {
  const health = new WebGLHealth();
  health.renderThrew(new Error('boom'));
  assert.equal(health.failure(0)?.reason, 'webgl_render_failed');
});
