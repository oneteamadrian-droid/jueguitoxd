// Bundles server.ts (+ express, ws, ...) into ONE CommonJS file so the Windows app can host LAN games
// without needing Node.js or node_modules installed on the player's PC.
import { build } from 'esbuild';

await build({
  entryPoints: ['server.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  outfile: 'electron/server.cjs',
  // Vite is only used by `npm run dev`; it is never needed in the packaged app.
  external: ['vite', 'fsevents', 'bufferutil', 'utf-8-validate'],
  // server.ts is an ES module that reads import.meta.url: give it the equivalent in CommonJS.
  define: { 'import.meta.url': '__importMetaUrl' },
  banner: { js: "const __importMetaUrl = require('url').pathToFileURL(__filename).href;" },
  logLevel: 'info',
});
