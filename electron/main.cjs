const { app, BrowserWindow, globalShortcut, ipcMain } = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function resolveDistDir() {
  const packagedDist = path.join(__dirname, 'dist');
  if (fs.existsSync(path.join(packagedDist, 'index.html'))) {
    return packagedDist;
  }
  return path.resolve(__dirname, '..', 'dist');
}

function startLocalServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname);
      if (relPath === '/') relPath = '/index.html';

      const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(distDir, safePath);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

let embeddedServerMod = null;

/**
 * Starts the bundled game server (static files + multiplayer rooms) inside the app.
 * Defaults to loopback (127.0.0.1) for safety and switches to 0.0.0.0 on demand when
 * the player enables LAN hosting or creates a LAN room.
 * Returns the port, or null if it could not start (the app then falls back to the offline static server).
 */
async function startGameServer(distDir) {
  const serverFile = path.join(__dirname, 'server.cjs');
  if (!fs.existsSync(serverFile)) return null;
  try {
    process.env.EMBEDDED_SERVER = '1';
    process.env.NODE_ENV = 'production';
    process.env.GAME_DIST_DIR = distDir;
    process.env.PORT = process.env.PORT || '3000';
    const mod = require(serverFile);
    embeddedServerMod = mod;
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 150));
      const port = typeof mod.getServerPort === 'function' ? mod.getServerPort() : Number(process.env.PORT);
      const ok = await new Promise((resolve) => {
        const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 800 }, (res) => {
          res.resume();
          resolve(res.statusCode === 200);
        });
        req.on('error', () => resolve(false));
        req.on('timeout', () => {
          req.destroy();
          resolve(false);
        });
      });
      if (ok) return port;
    }
  } catch (err) {
    console.error('[app] No se pudo iniciar el servidor integrado:', err);
  }
  embeddedServerMod = null;
  return null;
}

function getFallbackLanStatus(port) {
  return {
    embedded: false,
    bindHost: '127.0.0.1',
    lanEnabled: false,
    canToggleLan: false,
    port: port || 0,
    lanAddresses: [],
  };
}

let activePort = 0;

function registerLanIpcHandlers() {
  ipcMain.removeHandler('lan:status');
  ipcMain.removeHandler('lan:set-enabled');

  ipcMain.handle('lan:status', () => {
    if (embeddedServerMod && typeof embeddedServerMod.getLanHostStatus === 'function') {
      return embeddedServerMod.getLanHostStatus();
    }
    return getFallbackLanStatus(activePort);
  });

  ipcMain.handle('lan:set-enabled', async (_event, enabled) => {
    if (!embeddedServerMod || typeof embeddedServerMod.setLanHostEnabled !== 'function') {
      return getFallbackLanStatus(activePort);
    }
    const status = await embeddedServerMod.setLanHostEnabled(Boolean(enabled));
    activePort = status.port;
    return status;
  });
}

let mainWindow = null;
let localServer = null;

async function createWindow() {
  const distDir = resolveDistDir();
  let port = await startGameServer(distDir);
  if (port === null) {
    // Fallback: play offline (solo) from a minimal static server; multiplayer can still JOIN other hosts.
    const started = await startLocalServer(distDir);
    localServer = started.server;
    port = started.port;
  }
  activePort = port;
  registerLanIpcHandlers();

  const iconPath = path.join(distDir, 'pwa-512x512.png');

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 840,
    minWidth: 960,
    minHeight: 620,
    title: 'Solo un Roguelike Normal — oneteamadrian',
    backgroundColor: '#120e16',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  await mainWindow.loadURL(`http://127.0.0.1:${port}/?touch=0`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  globalShortcut.register('F11', () => {
    if (mainWindow) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  globalShortcut.unregisterAll();
  if (localServer) {
    localServer.close();
    localServer = null;
  }
  if (embeddedServerMod && typeof embeddedServerMod.shutdownEmbeddedServer === 'function') {
    void embeddedServerMod.shutdownEmbeddedServer();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
