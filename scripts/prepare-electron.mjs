// Copies the compiled web game next to the Electron app so electron-builder can pack it.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const from = path.join(root, 'dist');
const to = path.join(root, 'electron', 'dist');
if (!fs.existsSync(path.join(from, 'index.html'))) {
  console.error('Falta la carpeta dist/. Ejecuta primero: npm run build');
  process.exit(1);
}
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true });
console.log('Juego copiado a electron/dist');
