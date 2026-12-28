import fs from 'node:fs';
import path from 'node:path';
import { findSimUiBoundaryViolations } from './simUiBoundaryGuard.mjs';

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
const simUiBoundaryViolations = [];
const prodFileContents = new Map();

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
    prodFileContents.set(relPath, content);
    if (lineCount > MAX_PROD_LINES) {
      lineLimitViolations.push({ file: relPath, lines: lineCount });
    } else if (lineCount >= RED_ZONE_LINES) {
      redZoneFiles.push({ file: relPath, lines: lineCount });
    }
  }

  const isDeterministicDir = DETERMINISTIC_PREFIXES.some((prefix) => relPath.startsWith(prefix));
  const checkTsSilencers = TS_EXTS.has(ext);
  simUiBoundaryViolations.push(...findSimUiBoundaryViolations(relPath, content));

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

const manifestPath = path.join(rootDir, 'scripts', 'feature-manifest.json');
const manifestViolations = [];
let manifestCount = 0;

if (!fs.existsSync(manifestPath)) {
  manifestViolations.push('Missing scripts/feature-manifest.json');
} else {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const entries = Array.isArray(manifest.features) ? manifest.features : [];
  manifestCount = entries.length;
  for (const entry of entries) {
    const { feature, file, symbol } = entry ?? {};
    if (!file || !symbol) {
      manifestViolations.push(`Invalid manifest entry: ${JSON.stringify(entry)}`);
      continue;
    }
    const content = prodFileContents.get(file);
    if (content === undefined) {
      manifestViolations.push(`${feature} (${file}:${symbol}): file not found in src/ production files`);
      continue;
    }
    const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exportDeclRe = new RegExp(`export\\s+(?:async\\s+)?(?:function|class|const|let|var)\\s+${escaped}\\b`);
    const exportListRe = new RegExp(`export\\s*\\{[^}]*\\b${escaped}\\b[^}]*\\}`);
    if (!exportDeclRe.test(content) && !exportListRe.test(content)) {
      manifestViolations.push(`${feature} (${file}:${symbol}): exported symbol missing`);
      continue;
    }
    const wordRe = new RegExp(`\\b${escaped}\\b`, 'g');
    let hasProdCaller = false;
    for (const [otherPath, otherContent] of prodFileContents.entries()) {
      if (otherPath !== file && new RegExp(`\\b${escaped}\\b`).test(otherContent)) {
        hasProdCaller = true;
        break;
      }
    }
    if (!hasProdCaller) {
      const localHits = (content.match(wordRe) ?? []).length;
      if (localHits > 1) hasProdCaller = true;
    }
    if (!hasProdCaller) {
      manifestViolations.push(`${feature} (${file}:${symbol}): zero production callers`);
    }
  }
}

const hasErrors =
  lineLimitViolations.length > 0 ||
  tsSilencerViolations.length > 0 ||
  mathRandomViolations.length > 0 ||
  simUiBoundaryViolations.length > 0 ||
  manifestViolations.length > 0;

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

if (simUiBoundaryViolations.length > 0) {
  console.error('\n[check-guards] Forbidden client-only HUD/UI state imports in src/systems/ simulation modules:');
  for (const v of simUiBoundaryViolations) {
    console.error(`  - ${v}`);
  }
}

if (manifestViolations.length > 0) {
  console.error('\n[check-guards] Feature manifest violations (missing export or zero production callers):');
  for (const v of manifestViolations) {
    console.error(`  - ${v}`);
  }
}

if (hasErrors) {
  console.error('\n[check-guards] FAILED.');
  process.exit(1);
}

console.log(
  `[check-guards] OK (${scannedCount} source files scanned in src/: 0 files > ${MAX_PROD_LINES}L, 0 TS silencers, 0 Math.random violations, 0 sim-UI boundary violations, ${manifestCount}/${manifestCount} manifest features live).`,
);
if (redZoneFiles.length > 0) {
  console.log(
    `[check-guards] Red-zone watch (>= ${RED_ZONE_LINES}L, keep net <= 0): ${redZoneFiles
      .map((f) => `${f.file} (${f.lines}L)`)
      .join(', ')}`,
  );
}
