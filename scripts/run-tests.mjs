import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const srcDir = path.join(rootDir, 'src');

function discoverTestFiles(dir, acc = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      discoverTestFiles(fullPath, acc);
    } else if (entry.isFile() && entry.name.endsWith('.test.ts')) {
      acc.push(path.relative(rootDir, fullPath).split(path.sep).join('/'));
    }
  }
  return acc;
}

const testFiles = discoverTestFiles(srcDir).sort((a, b) => a.localeCompare(b));
if (testFiles.length === 0) {
  console.error('[run-tests] No *.test.ts files found under src/.');
  process.exit(1);
}

const tsxCli = path.join(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
if (!fs.existsSync(tsxCli)) {
  console.error(`[run-tests] Missing tsx CLI at ${tsxCli}. Run npm ci first.`);
  process.exit(1);
}

const extraArgs = process.argv.slice(2);
const result = spawnSync(process.execPath, [tsxCli, '--test', ...extraArgs, ...testFiles], {
  cwd: rootDir,
  stdio: 'inherit',
});

if (result.error) {
  console.error('[run-tests] Failed to launch tsx:', result.error);
  process.exit(1);
}

process.exit(result.status ?? 1);
