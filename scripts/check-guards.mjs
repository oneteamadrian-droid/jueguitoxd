import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const srcDir = path.join(rootDir, 'src');

const MAX_PROD_LINES = 500;
const RED_ZONE_LINES = 470;
const SOURCE_EXTS = new Set(['.ts', '.tsx', '.js', '.mjs']);
const TS_EXTS = new Set(['.ts', '.tsx']);
const DETERMINISTIC_PREFIXES = [
  'src/core/',
  'src/systems/',
  'src/entities/',
  'src/engine/',
];

const TS_SILENCER_RE = /\bas\s+any\b|@ts-ignore|@ts-expect-error/;
const MATH_RANDOM_RE = /Math\.random\s*\(/;

function walkFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, acc);
    } else if (entry.isFile()) {
      acc.push(fullPath);
    }
  }
  return acc;
}

function countLines(content) {
  if (content.length === 0) return 0;
  const trimmed = content.endsWith('\n') ? content.slice(0, -1) : content;
  return trimmed.split(/\r?\n/).length;
}

function isTestFile(relPath) {
  return /\.test\.[cm]?[jt]sx?$/.test(relPath);
}

const files = walkFiles(srcDir).sort((a, b) => a.localeCompare(b));
const lineLimitViolations = [];
const redZoneFiles = [];
const tsSilencerViolations = [];
const mathRandomViolations = [];

let scannedCount = 0;

for (const fullPath of files) {
  const ext = path.extname(fullPath);
  if (!SOURCE_EXTS.has(ext)) continue;
  scannedCount += 1;

  const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
  const content = fs.readFileSync(fullPath, 'utf8');
  const lineCount = countLines(content);
  const lines = content.split(/\r?\n/);

  if (!isTestFile(relPath)) {
    if (lineCount > MAX_PROD_LINES) {
      lineLimitViolations.push({ file: relPath, lines: lineCount });
    } else if (lineCount >= RED_ZONE_LINES) {
      redZoneFiles.push({ file: relPath, lines: lineCount });
    }
  }

  const isDeterministicDir = DETERMINISTIC_PREFIXES.some((prefix) => relPath.startsWith(prefix));
  const checkTsSilencers = TS_EXTS.has(ext);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (checkTsSilencers && TS_SILENCER_RE.test(line)) {
      tsSilencerViolations.push(`${relPath}:${i + 1}: ${line.trim()}`);
    }
    if (isDeterministicDir && MATH_RANDOM_RE.test(line)) {
      mathRandomViolations.push(`${relPath}:${i + 1}: ${line.trim()}`);
    }
  }
}

const hasErrors =
  lineLimitViolations.length > 0 ||
  tsSilencerViolations.length > 0 ||
  mathRandomViolations.length > 0;

if (lineLimitViolations.length > 0) {
  console.error(`\n[check-guards] Production files exceeding ${MAX_PROD_LINES} lines:`);
  for (const v of lineLimitViolations) {
    console.error(`  - ${v.file} (${v.lines} lines)`);
  }
}

if (tsSilencerViolations.length > 0) {
  console.error('\n[check-guards] Forbidden TypeScript silencers (as any / @ts-ignore / @ts-expect-error):');
  for (const v of tsSilencerViolations) {
    console.error(`  - ${v}`);
  }
}

if (mathRandomViolations.length > 0) {
  console.error('\n[check-guards] Forbidden Math.random() in deterministic directories:');
  for (const v of mathRandomViolations) {
    console.error(`  - ${v}`);
  }
}

if (hasErrors) {
  console.error('\n[check-guards] FAILED.');
  process.exit(1);
}

console.log(
  `[check-guards] OK (${scannedCount} source files scanned in src/: 0 files > ${MAX_PROD_LINES}L, 0 TS silencers, 0 Math.random violations).`,
);
if (redZoneFiles.length > 0) {
  console.log(
    `[check-guards] Red-zone watch (>= ${RED_ZONE_LINES}L, keep net <= 0): ${redZoneFiles
      .map((f) => `${f.file} (${f.lines}L)`)
      .join(', ')}`,
  );
}
