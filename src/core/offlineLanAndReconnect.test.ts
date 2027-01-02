import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type os from 'node:os';
import { WebSocket } from 'ws';
import { createAppServer, getLocalLanAddresses, type AppServerInstance } from '../../server.ts';
import { isLocalLoopbackRequest, isPrivateLanIpv4, validateRequestOrigin } from '../../serverSecurity.ts';
import { MultiplayerClient, type WebSocketLike } from '../engine/MultiplayerClient';
import { computeReconnectDelayMs, parseWireMessage } from '../engine/net/netReconnect';
import type { CharacterAppearance } from './types';

const TEST_APPEARANCE: CharacterAppearance = {
  helmet: 'spartan', backGear: 'jetpack', shoulderStyle: 'heavy', armorColor: '#475569', visorColor: '#38bdf8',
};

async function withServer(
  options: Parameters<typeof createAppServer>[0],
  fn: (ctx: { server: AppServerInstance; port: number; baseUrl: string; wsUrl: string }) => Promise<void>,
): Promise<void> {
  const server = await createAppServer({ port: 0, skipVite: true, ...options });
  const port = await server.listen();
  try {
    await fn({ server, port, baseUrl: `http://127.0.0.1:${port}`, wsUrl: `ws://127.0.0.1:${port}/api/multiplayer` });
  } finally {
    await server.close();
  }
}

function connectWs(
  url: string,
  headers: Record<string, string> = {},
): Promise<{ ok: true; ws: WebSocket } | { ok: false; statusCode: number | null }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url, { headers });
    let statusCode: number | null = null;
    let done = false;
    const fail = () => {
      if (!done) { done = true; resolve({ ok: false, statusCode }); }
    };
    ws.once('unexpected-response', (_req, res) => { statusCode = res.statusCode ?? null; res.resume(); ws.terminate(); });
    ws.once('open', () => { if (!done) { done = true; resolve({ ok: true, ws }); } });
    ws.once('error', fail);
    ws.once('close', fail);
  });
}

function waitJson(ws: WebSocket, predicate: (msg: Record<string, unknown>) => boolean, timeoutMs = 3000): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ws.off('message', onMsg); reject(new Error('Timed out waiting for WS message')); }, timeoutMs);
    const onMsg = (raw: WebSocket.RawData) => {
      const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (predicate(parsed)) { clearTimeout(timer); ws.off('message', onMsg); resolve(parsed); }
    };
    ws.on('message', onMsg);
  });
}

function rawHttpGet(port: number, path: string, headers: Record<string, string>): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method: 'GET', headers }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

function createWsAdapter(url: string, headers: Record<string, string> = {}): WebSocketLike & { raw: WebSocket } {
  const raw = new WebSocket(url, { headers });
  const adapter: WebSocketLike & { raw: WebSocket } = {
    raw,
    get readyState() { return raw.readyState; },
    onopen: null, onmessage: null, onerror: null, onclose: null,
    send(data: string) { raw.send(data); },
    close(code?: number, reason?: string) { raw.close(code, reason); },
  };
  raw.on('open', () => adapter.onopen?.({}));
  raw.on('message', (data) => adapter.onmessage?.({ data: data.toString() }));
  raw.on('error', (err) => adapter.onerror?.(err));
  raw.on('close', () => adapter.onclose?.({}));
  return adapter;
}

function iface(address: string, internal = false, family: 'IPv4' | 'IPv6' = 'IPv4'): os.NetworkInterfaceInfo {
  return family === 'IPv4'
    ? { address, netmask: '255.255.255.0', family: 'IPv4', mac: '', internal, cidr: `${address}/24` }
    : { address, netmask: 'ffff::', family: 'IPv6', mac: '', internal, cidr: `${address}/64`, scopeid: 1 };
}

test('RFC1918 LAN IP filtering excludes public, link-local, CGNAT, loopback, and IPv6 addresses', () => {
  for (const ok of ['192.168.1.20', '10.0.0.5', '172.16.0.1', '172.31.255.254']) {
    assert.equal(isPrivateLanIpv4(ok), true, `expected ${ok} to be RFC1918`);
  }
  for (const bad of ['172.15.0.1', '172.32.0.1', '127.0.0.1', '169.254.12.34', '100.64.0.1', '8.8.8.8', '010.0.0.1']) {
    assert.equal(isPrivateLanIpv4(bad), false, `expected ${bad} to be rejected`);
  }

  const mockIfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = {
    lo: [iface('127.0.0.1', true)],
    eth0: [iface('10.0.0.5'), iface('203.0.113.10'), iface('169.254.5.6'), iface('fe80::1', false, 'IPv6')],
    wifi: [iface('192.168.1.42'), iface('172.20.10.2'), iface('100.64.1.9')],
  };
  assert.deepEqual(getLocalLanAddresses(mockIfaces), ['192.168.1.42', '10.0.0.5', '172.20.10.2']);
});

test('getLocalLanAddresses prioritizes physical Wi-Fi/Ethernet ahead of Windows virtual adapters while keeping fallback', () => {
  const mixedIfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = {
    'vEthernet (WSL (Hyper-V firewall))': [iface('192.168.56.1'), iface('172.24.16.1')],
    'VMware Network Adapter VMnet8': [iface('192.168.144.1')],
    DockerNAT: [iface('10.0.75.1')],
    'Wi-Fi': [iface('10.0.0.25')],
    Ethernet: [iface('192.168.1.42')],
  };
  assert.deepEqual(getLocalLanAddresses(mixedIfaces), [
    '192.168.1.42',
    '10.0.0.25',
    '192.168.144.1',
    '192.168.56.1',
    '10.0.75.1',
    '172.24.16.1',
  ]);

  const virtualOnlyIfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = {
    Tailscale: [iface('10.100.0.2')],
    'vEthernet (Default Switch)': [iface('192.168.200.1')],
  };
  assert.deepEqual(getLocalLanAddresses(virtualOnlyIfaces), ['192.168.200.1', '10.100.0.2']);
});

test('toggling embedded LAN mode on and off preserves the exact bound port', async () => {
  await withServer(
    { isProd: true, embedded: true, allowLanToggle: true },
    async ({ server, port }) => {
      assert.equal(server.getBindHost(), '127.0.0.1');
      assert.equal(server.getLanHostStatus().port, port);

      const enabledStatus = await server.setLanHostEnabled(true);
      assert.equal(enabledStatus.lanEnabled, true);
      assert.equal(enabledStatus.bindHost, '0.0.0.0');
      assert.equal(enabledStatus.port, port);

      const disabledStatus = await server.setLanHostEnabled(false);
      assert.equal(disabledStatus.lanEnabled, false);
      assert.equal(disabledStatus.bindHost, '127.0.0.1');
      assert.equal(disabledStatus.port, port);
    },
  );
});

test('LAN host/client origin validation blocks DNS rebinding (Origin == Host) and restricts /api/network-info to loopback', async () => {
  const mockIfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = {
    wifi: [iface('192.168.1.50'), iface('198.51.100.7')],
  };

  await withServer(
    {
      isProd: true, embedded: true, allowLanToggle: true, trustProxy: true,
      allowedOrigins: 'https://online.example.com',
      networkInterfacesProvider: () => mockIfaces,
    },
    async ({ server, port, baseUrl, wsUrl }) => {
      assert.equal(server.getBindHost(), '127.0.0.1');
      assert.equal(server.getLanHostStatus().lanEnabled, false);

      const localNet = await rawHttpGet(port, '/api/network-info', { Host: `127.0.0.1:${port}` });
      assert.equal(localNet.status, 200);
      const netJson = JSON.parse(localNet.body) as { lanAddresses: string[]; lanEnabled: boolean; canToggleLan: boolean };
      assert.deepEqual(netJson.lanAddresses, ['192.168.1.50']);
      assert.equal(netJson.lanEnabled, false);
      assert.equal(netJson.canToggleLan, true);

      // External proxied or LAN-origin requests to /api/network-info are blocked with 403.
      const proxiedExternal = await rawHttpGet(port, '/api/network-info', {
        Host: `127.0.0.1:${port}`, 'X-Forwarded-For': '203.0.113.88',
      });
      assert.equal(proxiedExternal.status, 403);
      const lanHostNetInfo = await rawHttpGet(port, '/api/network-info', {
        Host: `192.168.1.50:${port}`, Origin: `http://192.168.1.50:${port}`,
      });
      assert.equal(lanHostNetInfo.status, 403);

      // DNS rebinding attempt (Origin == Host on attacker domain) MUST be rejected with 403 on HTTP and WS.
      const rebindHttp = await rawHttpGet(port, '/api/rooms', {
        Host: `evil.rebind.test:${port}`, Origin: `http://evil.rebind.test:${port}`,
      });
      assert.equal(rebindHttp.status, 403);
      const rebindWs = await connectWs(wsUrl, {
        Host: `evil.rebind.test:${port}`, Origin: `http://evil.rebind.test:${port}`,
      });
      assert.equal(rebindWs.ok, false);
      if (!rebindWs.ok) assert.equal(rebindWs.statusCode, 403);

      // Non-RFC1918 IP origins (link-local) are rejected with 403.
      const linkLocalWs = await connectWs(wsUrl, { Origin: `http://169.254.1.10:${port}` });
      assert.equal(linkLocalWs.ok, false);
      if (!linkLocalWs.ok) assert.equal(linkLocalWs.statusCode, 403);

      // Explicit toggle switches embedded server bind from 127.0.0.1 -> 0.0.0.0.
      const toggleRes = await fetch(`${baseUrl}/api/lan-mode`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true }),
      });
      assert.equal(toggleRes.status, 200);
      for (let i = 0; i < 30 && server.getBindHost() !== '0.0.0.0'; i++) {
        await new Promise((r) => setTimeout(r, 20));
      }
      assert.equal(server.getBindHost(), '0.0.0.0');
      assert.equal(server.getLanHostStatus().lanEnabled, true);

      // Host (Electron loopback) + Guest (LAN RFC1918) create and join LAN room cleanly.
      const hostConn = await connectWs(wsUrl, { Host: `127.0.0.1:${port}`, Origin: `http://127.0.0.1:${port}` });
      const guestConn = await connectWs(wsUrl, { Host: `192.168.1.50:${port}`, Origin: `http://192.168.1.50:${port}` });
      assert.equal(hostConn.ok, true);
      assert.equal(guestConn.ok, true);
      if (!hostConn.ok || !guestConn.ok) return;

      try {
        hostConn.ws.send(JSON.stringify({ type: 'create_room', protocol: '1.19', mode: 'lan', playerName: 'HostPC' }));
        const hostState = await waitJson(hostConn.ws, (m) => m.type === 'room_state');
        const roomCode = String(hostState.roomCode);
        guestConn.ws.send(JSON.stringify({ type: 'join_room', protocol: '1.19', roomCode, playerName: 'GuestLAN' }));
        const guestState = await waitJson(guestConn.ws, (m) => m.type === 'room_state');
        assert.equal(guestState.roomCode, roomCode);
        assert.equal((guestState.players as unknown[]).length, 2);
      } finally {
        hostConn.ws.close();
        guestConn.ws.close();
      }
    },
  );

  const externalReq = {
    headers: { host: '192.168.1.50:3000', origin: 'http://192.168.1.50:3000' },
    socket: { remoteAddress: '::ffff:192.168.1.99' },
  } as unknown as http.IncomingMessage;
  assert.equal(isLocalLoopbackRequest(externalReq, false), false);
  assert.equal(validateRequestOrigin(externalReq, { allowedOrigins: new Set(), isProd: true, embedded: true }).allowed, true);
});

test('mid-match guest disconnect reserves slot, allows sessionToken reconnect within window, and rejects invalid/expired tokens', async () => {
  await withServer({ host: '127.0.0.1', isProd: false, reconnectGraceMs: 220 }, async ({ wsUrl }) => {
    const hostConn = await connectWs(wsUrl, { Origin: 'http://127.0.0.1:3000' });
    const guestConn = await connectWs(wsUrl, { Origin: 'http://192.168.1.33:3000' });
    assert.equal(hostConn.ok && guestConn.ok, true);
    if (!hostConn.ok || !guestConn.ok) return;

    let reconnWs: WebSocket | null = null;
    let badTokenWs: WebSocket | null = null;
    let expiredWs: WebSocket | null = null;

    try {
      hostConn.ws.send(JSON.stringify({ type: 'create_room', protocol: '1.19', mode: 'lan', playerName: 'Host' }));
      const created = await waitJson(hostConn.ws, (m) => m.type === 'room_state');
      const roomCode = String(created.roomCode);
      assert.ok(typeof created.sessionToken === 'string' && created.sessionToken.length >= 16);

      guestConn.ws.send(JSON.stringify({ type: 'join_room', protocol: '1.19', roomCode, playerName: 'Guest1' }));
      const joined = await waitJson(guestConn.ws, (m) => m.type === 'room_state');
      const guestToken = String(joined.sessionToken);
      assert.ok(guestToken.length >= 16);
      for (const p of joined.players as Array<Record<string, unknown>>) {
        assert.equal('sessionToken' in p, false);
      }

      const guestStartedP = waitJson(guestConn.ws, (m) => m.type === 'game_started');
      hostConn.ws.send(JSON.stringify({ type: 'start_game' }));
      await Promise.all([waitJson(hostConn.ws, (m) => m.type === 'game_started'), guestStartedP]);

      // Mid-match drop reserves slot (player_disconnected, not player_left).
      const hostDropP = waitJson(hostConn.ws, (m) => m.type === 'player_disconnected');
      guestConn.ws.terminate();
      assert.equal((await hostDropP).slot, 1);

      // Invalid token rejected cleanly.
      const badConn = await connectWs(wsUrl, { Origin: 'http://192.168.1.33:3000' });
      assert.equal(badConn.ok, true);
      if (!badConn.ok) return;
      badTokenWs = badConn.ws;
      badTokenWs.send(JSON.stringify({ type: 'reconnect_room', protocol: '1.19', roomCode, sessionToken: 'INVALID_TOKEN_1234567890' }));
      assert.equal((await waitJson(badTokenWs, (m) => m.type === 'reconnect_rejected')).reason, 'invalid_token');

      // Valid (roomCode, sessionToken) within grace window restores slot 1 mid-match + receives host resync.
      const goodConn = await connectWs(wsUrl, { Origin: 'http://192.168.1.33:3000' });
      assert.equal(goodConn.ok, true);
      if (!goodConn.ok) return;
      reconnWs = goodConn.ws;

      const hostReconnP = waitJson(hostConn.ws, (m) => m.type === 'player_reconnected');
      reconnWs.send(JSON.stringify({ type: 'reconnect_room', protocol: '1.19', roomCode, sessionToken: guestToken }));
      const [reconnMsg, hostNotice] = await Promise.all([waitJson(reconnWs, (m) => m.type === 'reconnected'), hostReconnP]);
      assert.equal(reconnMsg.slot, 1);
      assert.equal(reconnMsg.inProgress, true);
      assert.equal(hostNotice.slot, 1);

      const roomSyncP = waitJson(reconnWs, (m) => m.type === 'direct' && (m.payload as { kind?: string }).kind === 'room_sync');
      const snapSyncP = waitJson(reconnWs, (m) => m.type === 'direct' && (m.payload as { kind?: string }).kind === 'full_snapshot');
      const privSyncP = waitJson(reconnWs, (m) => m.type === 'direct' && (m.payload as { kind?: string }).kind === 'private');
      hostConn.ws.send(JSON.stringify({ type: 'direct', slot: 1, payload: { kind: 'room_sync', serial: 3, layout: { width: 900 } } }));
      hostConn.ws.send(JSON.stringify({ type: 'direct', slot: 1, payload: { kind: 'full_snapshot', snapshot: { tick: 42 } } }));
      hostConn.ws.send(JSON.stringify({ type: 'direct', slot: 1, payload: { kind: 'private', state: { rerollCost: 15 } } }));
      const [rs, ss, ps] = await Promise.all([roomSyncP, snapSyncP, privSyncP]);
      assert.equal((rs.payload as { serial: number }).serial, 3);
      assert.equal((ss.payload as { snapshot: { tick: number } }).snapshot.tick, 42);
      assert.equal((ps.payload as { state: { rerollCost: number } }).state.rerollCost, 15);

      // Drop again and let grace window expire -> host gets player_left and late reconnect is rejected.
      const hostLeftP = waitJson(hostConn.ws, (m) => m.type === 'player_left');
      reconnWs.terminate();
      assert.equal((await hostLeftP).slot, 1);

      const lateConn = await connectWs(wsUrl, { Origin: 'http://192.168.1.33:3000' });
      assert.equal(lateConn.ok, true);
      if (!lateConn.ok) return;
      expiredWs = lateConn.ws;
      expiredWs.send(JSON.stringify({ type: 'reconnect_room', protocol: '1.19', roomCode, sessionToken: guestToken }));
      assert.equal((await waitJson(expiredWs, (m) => m.type === 'reconnect_rejected')).reason, 'invalid_token');
    } finally {
      hostConn.ws.close();
      guestConn.ws.close();
      reconnWs?.close();
      badTokenWs?.close();
      expiredWs?.close();
    }
  });
});

test('MultiplayerClient auto-reconnects with bounded exponential backoff and restores session without triggering onDisconnected', async () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => computeReconnectDelayMs(i)), [500, 1000, 2000, 4000, 4000]);

  await withServer({ host: '127.0.0.1', isProd: false, reconnectGraceMs: 5000 }, async ({ baseUrl, wsUrl }) => {
    const guestSockets: Array<WebSocketLike & { raw: WebSocket }> = [];
    const reconnectAttempts: number[] = [];
    let disconnectedCalls = 0;
    let reconnectedSlot = -1;
    let resolveReconnected!: () => void;
    const reconnectedPromise = new Promise<void>((resolve) => { resolveReconnected = resolve; });

    const hostClient = new MultiplayerClient({}, {
      webSocketFactory: (url) => createWsAdapter(url, { Origin: 'http://127.0.0.1:3000' }),
    });
    const guestClient = new MultiplayerClient(
      {
        onReconnecting: ({ attempt }) => reconnectAttempts.push(attempt),
        onReconnected: (p) => { reconnectedSlot = p.slot; resolveReconnected(); },
        onDisconnected: () => { disconnectedCalls += 1; },
      },
      {
        reconnectBackoffMs: [30, 60, 120],
        reconnectWindowMs: 3000,
        webSocketFactory: (url) => {
          const s = createWsAdapter(url, { Origin: 'http://192.168.1.40:3000' });
          guestSockets.push(s);
          return s;
        },
      },
    );

    hostClient.setServer({ http: baseUrl, ws: wsUrl, display: baseUrl });
    guestClient.setServer({ http: baseUrl, ws: wsUrl, display: baseUrl });

    try {
      await hostClient.createRoom({ mode: 'lan', playerName: 'Host', seed: 'LAN123', appearance: TEST_APPEARANCE });
      await new Promise((r) => setTimeout(r, 40));
      const roomCode = hostClient.getState().roomCode!;
      await guestClient.joinRoom({ roomCode, playerName: 'Guest', appearance: TEST_APPEARANCE });
      await new Promise((r) => setTimeout(r, 40));
      assert.ok(guestClient.getSessionToken());

      hostClient.startGame();
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(guestClient.getState().inProgress, true);

      guestSockets[0].raw.terminate();
      await reconnectedPromise;

      assert.equal(reconnectedSlot, 1);
      assert.equal(disconnectedCalls, 0);
      assert.ok(reconnectAttempts.length >= 1);
      assert.equal(guestClient.getState().status, 'connected');
      assert.equal(guestClient.getState().mySlot, 1);
    } finally {
      guestClient.disconnect();
      hostClient.disconnect();
    }
  });
});

test('MultiplayerClient isolates JSON.parse errors from gameplay callback errors in onmessage (zero silent swallowing)', async () => {
  assert.equal(parseWireMessage('{bad').ok, false);
  assert.equal(parseWireMessage('{"type":"ping"}').ok, true);

  let fakeSocket: WebSocketLike | null = null;
  const loggedErrors: unknown[][] = [];
  const handlerErrors: Array<{ type: string; message: string }> = [];
  const receivedEvents: Record<string, unknown>[] = [];

  const client = new MultiplayerClient(
    {
      onRoomEvent: (ev) => {
        if (ev.kind === 'boom') throw new Error('simulated gameplay callback crash');
        receivedEvents.push(ev);
      },
      onHandlerError: (msgType, err) => {
        handlerErrors.push({ type: msgType, message: err instanceof Error ? err.message : String(err) });
      },
    },
    {
      logger: { error: (...args: unknown[]) => loggedErrors.push(args), warn: () => undefined },
      webSocketFactory: () => {
        const sock: WebSocketLike = {
          readyState: 1, onopen: null, onmessage: null, onerror: null, onclose: null,
          send: () => undefined, close: () => undefined,
        };
        fakeSocket = sock;
        queueMicrotask(() => sock.onopen?.({}));
        return sock;
      },
    },
  );
  client.setServer({ http: 'http://127.0.0.1:3000', ws: 'ws://127.0.0.1:3000/api/multiplayer', display: '127.0.0.1:3000' });

  try {
    await client.createRoom({ mode: 'lan', playerName: 'Tester', seed: 'ERR01', appearance: TEST_APPEARANCE });
    assert.ok(fakeSocket);
    const sock = fakeSocket as WebSocketLike;

    sock.onmessage?.({ data: '{not valid json' });
    assert.equal(client.getDiagnostics().parseErrors, 1);
    assert.equal(client.getDiagnostics().handlerErrors, 0);
    assert.equal(handlerErrors.length, 0);
    assert.equal(loggedErrors.length, 0);

    sock.onmessage?.({ data: JSON.stringify({ type: 'room_event', event: { kind: 'boom' } }) });
    const diag = client.getDiagnostics();
    assert.equal(diag.parseErrors, 1);
    assert.equal(diag.handlerErrors, 1);
    assert.equal(diag.lastHandlerError?.type, 'room_event');
    assert.equal(diag.lastHandlerError?.message, 'simulated gameplay callback crash');
    assert.deepEqual(handlerErrors, [{ type: 'room_event', message: 'simulated gameplay callback crash' }]);
    assert.equal(loggedErrors.length, 1);
    assert.match(String(loggedErrors[0][0]), /room_event/);

    sock.onmessage?.({ data: JSON.stringify({ type: 'room_event', event: { kind: 'ok_after' } }) });
    assert.deepEqual(receivedEvents, [{ kind: 'ok_after' }]);
  } finally {
    client.disconnect();
  }
});
