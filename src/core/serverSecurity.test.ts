import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import type { IncomingMessage } from 'node:http';
import { WebSocket } from 'ws';
import { createAppServer, type AppServerInstance } from '../../server.ts';
import {
  FixedWindowRateLimiter,
  formatUnhandledError,
  getClientIp,
  isPlainJsonObject,
  parseJsonObject,
  registerGlobalCrashHandlers,
} from '../../serverSecurity.ts';

async function withTestServer(
  options: Parameters<typeof createAppServer>[0],
  fn: (ctx: { server: AppServerInstance; baseUrl: string; wsBaseUrl: string }) => Promise<void>,
): Promise<void> {
  const server = await createAppServer({
    host: '127.0.0.1',
    port: 0,
    skipVite: true,
    ...options,
  });
  const port = await server.listen();
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsBaseUrl = `ws://127.0.0.1:${port}`;
  try {
    await fn({ server, baseUrl, wsBaseUrl });
  } finally {
    await server.close();
  }
}

function connectWsWithResult(
  url: string,
  headers: Record<string, string> = {},
): Promise<{ ok: true; ws: WebSocket } | { ok: false; statusCode: number | null; error?: Error }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url, { headers });
    let statusCode: number | null = null;
    let settled = false;
    const finishFail = (error?: Error) => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, statusCode, error });
    };
    ws.once('unexpected-response', (_req, res) => {
      statusCode = res.statusCode ?? null;
      res.resume();
      ws.terminate();
    });
    ws.once('open', () => {
      if (settled) return;
      settled = true;
      resolve({ ok: true, ws });
    });
    ws.once('error', (err) => finishFail(err));
    ws.once('close', () => finishFail());
  });
}

function nextMessage(ws: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const onMsg = (raw: WebSocket.RawData) => {
      ws.off('error', onErr);
      resolve(JSON.parse(raw.toString()) as Record<string, unknown>);
    };
    const onErr = (err: Error) => {
      ws.off('message', onMsg);
      reject(err);
    };
    ws.once('message', onMsg);
    ws.once('error', onErr);
  });
}

function collectMessages(ws: WebSocket, durationMs: number): Promise<Record<string, unknown>[]> {
  return new Promise((resolve) => {
    const items: Record<string, unknown>[] = [];
    const onMsg = (raw: WebSocket.RawData) => {
      try {
        items.push(JSON.parse(raw.toString()) as Record<string, unknown>);
      } catch {
        // ignore
      }
    };
    ws.on('message', onMsg);
    setTimeout(() => {
      ws.off('message', onMsg);
      resolve(items);
    }, durationMs);
  });
}

test('JSON object helpers reject null, arrays, primitives, and malformed JSON', () => {
  assert.equal(isPlainJsonObject({ ok: true }), true);
  assert.equal(isPlainJsonObject(null), false);
  assert.equal(isPlainJsonObject([1, 2]), false);
  assert.equal(isPlainJsonObject('text'), false);
  assert.equal(isPlainJsonObject(42), false);

  assert.deepEqual(parseJsonObject('{"a":1}'), { a: 1 });
  assert.equal(parseJsonObject('null'), null);
  assert.equal(parseJsonObject('[1,2,3]'), null);
  assert.equal(parseJsonObject('"str"'), null);
  assert.equal(parseJsonObject('123'), null);
  assert.equal(parseJsonObject('{invalid'), null);
});

test('getClientIp ignores X-Forwarded-For unless TRUST_PROXY=true', () => {
  const fakeReq = {
    headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' },
    socket: { remoteAddress: '::ffff:192.168.1.50' },
  } as unknown as IncomingMessage;

  assert.equal(getClientIp(fakeReq, false), '192.168.1.50');
  assert.equal(getClientIp(fakeReq, true), '203.0.113.9');
});

test('HTTP POST non-object payloads (null, array, primitive, bad JSON) return 400 on /api/multiplayer', async () => {
  await withTestServer({ isProd: false }, async ({ baseUrl }) => {
    for (const rawBody of ['null', '[1,2,3]', '123', '"hello"', '{broken']) {
      const res = await fetch(`${baseUrl}/api/multiplayer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawBody,
      });
      assert.equal(res.status, 400, `expected 400 for body ${rawBody}`);
      const json = (await res.json()) as { error?: string };
      assert.ok(typeof json.error === 'string' && json.error.length > 0);
    }

    const okObjRes = await fetch(`${baseUrl}/api/multiplayer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"ok":true}',
    });
    assert.equal(okObjRes.status, 404);
  });
});

test('Origin & CORS validation: removes wildcard *, allows Electron/same-origin without Origin, blocks bad origins', async () => {
  await withTestServer(
    { isProd: true, embedded: false, allowedOrigins: 'https://game.example.com' },
    async ({ baseUrl, wsBaseUrl }) => {
      // Same-origin / Electron / curl without Origin works and does NOT return Access-Control-Allow-Origin: *
      const noOriginRes = await fetch(`${baseUrl}/api/rooms`);
      assert.equal(noOriginRes.status, 200);
      assert.equal(noOriginRes.headers.get('access-control-allow-origin'), null);

      // Allowed Origin gets reflected CORS header
      const allowedRes = await fetch(`${baseUrl}/api/rooms`, {
        headers: { Origin: 'https://game.example.com' },
      });
      assert.equal(allowedRes.status, 200);
      assert.equal(allowedRes.headers.get('access-control-allow-origin'), 'https://game.example.com');

      // Disallowed Origin is blocked on /api/rooms
      const blockedRes = await fetch(`${baseUrl}/api/rooms`, {
        headers: { Origin: 'https://evil.example.com' },
      });
      assert.equal(blockedRes.status, 403);
      assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);

      // Removed /api/live endpoint returns 404 on both HTTP and WS
      const liveHttpRes = await fetch(`${baseUrl}/api/live`, {
        headers: { Origin: 'https://game.example.com' },
      });
      assert.equal(liveHttpRes.status, 404);
      const liveWsRes = await connectWsWithResult(`${wsBaseUrl}/api/live`, {
        Origin: 'https://game.example.com',
      });
      assert.equal(liveWsRes.ok, false);
      if (!liveWsRes.ok) assert.equal(liveWsRes.statusCode, 404);

      // /api/multiplayer blocks disallowed cross-origin WS -> 403
      const mpBadOrigin = await connectWsWithResult(`${wsBaseUrl}/api/multiplayer`, {
        Origin: 'https://evil.example.com',
      });
      assert.equal(mpBadOrigin.ok, false);
      if (!mpBadOrigin.ok) assert.equal(mpBadOrigin.statusCode, 403);

      // /api/multiplayer allows configured ALLOWED_ORIGINS
      const mpGoodOrigin = await connectWsWithResult(`${wsBaseUrl}/api/multiplayer`, {
        Origin: 'https://game.example.com',
      });
      assert.equal(mpGoodOrigin.ok, true);
      if (mpGoodOrigin.ok) mpGoodOrigin.ws.close();
    },
  );

  // Development fallback allows localhost/127.0.0.1 when ALLOWED_ORIGINS is unset
  await withTestServer({ isProd: false, allowedOrigins: '' }, async ({ baseUrl, wsBaseUrl }) => {
    const devRes = await fetch(`${baseUrl}/api/rooms`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(devRes.status, 200);
    assert.equal(devRes.headers.get('access-control-allow-origin'), 'http://localhost:5173');

    const evilDevRes = await fetch(`${baseUrl}/api/rooms`, {
      headers: { Origin: 'https://attacker.test' },
    });
    assert.equal(evilDevRes.status, 403);

    const mpDev = await connectWsWithResult(`${wsBaseUrl}/api/multiplayer`, {
      Origin: 'http://127.0.0.1:5173',
    });
    assert.equal(mpDev.ok, true);
    if (mpDev.ok) mpDev.ws.close();
  });
});

function waitForWsCloseCode(url: string, headers: Record<string, string>): Promise<number> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    ws.once('close', (code) => resolve(code));
    ws.once('error', (err) => reject(err));
  });
}

test('Per-IP connection limit on /api/multiplayer ignores spoofed X-Forwarded-For when TRUST_PROXY is false', async () => {
  await withTestServer(
    {
      isProd: false,
      trustProxy: false,
      maxConnectionsPerIp: 2,
    },
    async ({ wsBaseUrl }) => {
      // Attacker tries to spoof X-Forwarded-For on each connection to bypass per-IP limit
      const c1 = await connectWsWithResult(`${wsBaseUrl}/api/multiplayer`, {
        Origin: 'http://localhost:3000',
        'X-Forwarded-For': '10.0.0.1',
      });
      assert.equal(c1.ok, true);
      const c2 = await connectWsWithResult(`${wsBaseUrl}/api/multiplayer`, {
        Origin: 'http://localhost:3000',
        'X-Forwarded-For': '10.0.0.2',
      });
      assert.equal(c2.ok, true);

      const blockedCode = await waitForWsCloseCode(`${wsBaseUrl}/api/multiplayer`, {
        Origin: 'http://localhost:3000',
        'X-Forwarded-For': '10.0.0.3',
      });
      assert.equal(blockedCode, 1013);

      if (c1.ok) c1.ws.close();
      if (c2.ok) c2.ws.close();
    },
  );

  // When TRUST_PROXY=true, distinct X-Forwarded-For IPs get independent buckets
  await withTestServer(
    {
      isProd: false,
      trustProxy: true,
      maxConnectionsPerIp: 1,
    },
    async ({ wsBaseUrl }) => {
      const a1 = await connectWsWithResult(`${wsBaseUrl}/api/multiplayer`, {
        Origin: 'http://localhost:3000',
        'X-Forwarded-For': '198.51.100.10',
      });
      assert.equal(a1.ok, true);

      const a2BlockedCode = await waitForWsCloseCode(`${wsBaseUrl}/api/multiplayer`, {
        Origin: 'http://localhost:3000',
        'X-Forwarded-For': '198.51.100.10',
      });
      assert.equal(a2BlockedCode, 1013);

      const b1 = await connectWsWithResult(`${wsBaseUrl}/api/multiplayer`, {
        Origin: 'http://localhost:3000',
        'X-Forwarded-For': '198.51.100.11',
      });
      assert.equal(b1.ok, true);
      if (b1.ok) {
        // Confirm b1 stays open and functional (can create a room)
        b1.ws.send(JSON.stringify({ type: 'create_room', protocol: '1.17', mode: 'online', playerName: 'ProxyOk' }));
        const state = await nextMessage(b1.ws);
        assert.equal(state.type, 'room_state');
        b1.ws.close();
      }
      if (a1.ok) a1.ws.close();
    },
  );
});

test('/api/multiplayer handles non-object WS frames cleanly and rate-limits client_action floods', async () => {
  await withTestServer({ isProd: false, maxClientActionsPerSec: 10 }, async ({ wsBaseUrl }) => {
    const hostConn = await connectWsWithResult(`${wsBaseUrl}/api/multiplayer`, {
      Origin: 'http://localhost:3000',
    });
    assert.equal(hostConn.ok, true);
    if (!hostConn.ok) return;
    const hostWs = hostConn.ws;

    // Send null / non-object frames to /api/multiplayer -> controlled error, no crash
    hostWs.send('null');
    const err1 = await nextMessage(hostWs);
    assert.equal(err1.type, 'error');

    hostWs.send('[1,2]');
    const err2 = await nextMessage(hostWs);
    assert.equal(err2.type, 'error');

    // Create room as host
    hostWs.send(JSON.stringify({ type: 'create_room', protocol: '1.17', mode: 'online', playerName: 'Host' }));
    const createdState = await nextMessage(hostWs);
    assert.equal(createdState.type, 'room_state');
    const roomCode = String(createdState.roomCode);

    // Join as client
    const clientConn = await connectWsWithResult(`${wsBaseUrl}/api/multiplayer`, {
      Origin: 'http://localhost:3000',
    });
    assert.equal(clientConn.ok, true);
    if (!clientConn.ok) return;
    const clientWs = clientConn.ws;

    const hostRoomUpdate = nextMessage(hostWs);
    clientWs.send(JSON.stringify({ type: 'join_room', protocol: '1.17', roomCode, playerName: 'Ally' }));
    await nextMessage(clientWs);
    await hostRoomUpdate;

    // Start game
    const clientStarted = nextMessage(clientWs);
    hostWs.send(JSON.stringify({ type: 'start_game' }));
    await nextMessage(hostWs);
    await clientStarted;

    // Flood 20 client_action messages (> limit 10/sec)
    const hostCollector = collectMessages(hostWs, 120);
    const clientCollector = collectMessages(clientWs, 120);
    for (let i = 0; i < 20; i++) {
      clientWs.send(JSON.stringify({ type: 'client_action', action: { type: 'interact' } }));
    }

    const [hostMsgs, clientMsgs] = await Promise.all([hostCollector, clientCollector]);
    const forwardedActions = hostMsgs.filter((m) => m.type === 'remote_action');
    const rateLimitErrors = clientMsgs.filter((m) => m.type === 'error');

    assert.equal(forwardedActions.length, 10, 'only up to maxClientActionsPerSec actions forwarded');
    assert.equal(rateLimitErrors.length, 10, 'excess client_action messages return controlled error');

    clientWs.close();
    hostWs.close();
  });
});

test('Unknown WebSocket route returns HTTP 404 and immediately destroys socket', async () => {
  await withTestServer({ isProd: true }, async ({ server }) => {
    const port = server.getPort();
    const result = await new Promise<{ head: string; closed: boolean }>((resolve, reject) => {
      const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
        sock.write(
          `GET /api/unknown-ws HTTP/1.1\r\n` +
            `Host: 127.0.0.1:${port}\r\n` +
            `Upgrade: websocket\r\n` +
            `Connection: Upgrade\r\n` +
            `Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n` +
            `Sec-WebSocket-Version: 13\r\n\r\n`,
        );
      });
      let data = '';
      sock.on('data', (chunk) => {
        data += chunk.toString('utf8');
      });
      sock.on('close', () => {
        resolve({ head: data, closed: true });
      });
      sock.on('error', reject);
    });

    assert.equal(result.closed, true);
    assert.match(result.head, /^HTTP\/1\.1 404 Not Found/);
  });
});

test('Global crash handler registration is idempotent and cleanly removable without breaking test runner', () => {
  const beforeUncaught = process.listenerCount('uncaughtException');
  const beforeRejected = process.listenerCount('unhandledRejection');
  const errors: unknown[][] = [];
  const cleanup1 = registerGlobalCrashHandlers({
    error: (...args: unknown[]) => {
      errors.push(args);
    },
  });
  const cleanup2 = registerGlobalCrashHandlers();

  assert.equal(cleanup1, cleanup2);
  assert.equal(process.listenerCount('uncaughtException'), beforeUncaught + 1);
  assert.equal(process.listenerCount('unhandledRejection'), beforeRejected + 1);
  assert.match(formatUnhandledError(new Error('boom')), /boom/);

  cleanup1();
  assert.equal(process.listenerCount('uncaughtException'), beforeUncaught);
  assert.equal(process.listenerCount('unhandledRejection'), beforeRejected);

  const limiter = new FixedWindowRateLimiter(2, 1000);
  assert.equal(limiter.consume('ip1', 100).allowed, true);
  assert.equal(limiter.consume('ip1', 200).allowed, true);
  assert.equal(limiter.consume('ip1', 300).allowed, false);
  assert.equal(limiter.consume('ip1', 1200).allowed, true);
});
