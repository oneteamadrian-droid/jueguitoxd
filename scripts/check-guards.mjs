import fs from 'node:fs';
import path from 'node:path';
import { findSimUiBoundaryViolations } from './simUiBoundaryGuard.mjs';

const rootDir = path.resolve(import.meta.dirname, '..');
const srcDir = path.join(rootDir, 'src');

// Cohesion + context/quota balance:
// - Soft warning at 500L encourages cohesive modules without forcing micro-file splits.
// - Hard ceiling at 750L (1000L for pure static catalogs in src/data/) keeps every file
//   readable in a single agent read window (~800L) without blowing up context or quota.
const SOFT_WARN_LINES = 500;
const MAX_PROD_LINES = 750;
const MAX_DATA_LINES = 1000;
const SOFT_WARN_DOC_BYTES = 20_000; // Warn before Antigravity's 24,000-byte truncation ceiling

const CONTEXT_DOCS_TO_WATCH = [
  'AGENTS.md',
  'CLAUDE.md',
  'ARCHITECTURE.md',
  '.agents/rules/frozen-zones.md',
  '.agents/skills/atem-echoes/SKILL.md',
  '.agents/skills/audit-pr/SKILL.md',
];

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
const DATA_RUNTIME_IMPORT_RE =
  /^\s*import\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?['"](?:(?:\.\.\/)+|@\/|src\/)(?:systems|renderer|ui)\//;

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

function maxLinesFor(relPath) {
  return relPath.startsWith('src/data/') ? MAX_DATA_LINES : MAX_PROD_LINES;
}

const files = walkFiles(srcDir).sort((a, b) => a.localeCompare(b));
const lineLimitViolations = [];
const softWarnFiles = [];
const tsSilencerViolations = [];
const mathRandomViolations = [];
const simUiBoundaryViolations = [];
const dataBoundaryViolations = [];

let scannedCount = 0;

for (const fullPath of files) {
  const ext = path.extname(fullPath);
  if (!SOURCE_EXTS.has(ext)) continue;
  scannedCount += 1;

  const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
  const content = fs.readFileSync(fullPath, 'utf8');
  const lineCount = countLines(content);
  const lines = content.split(/\r?\n/);
  const testFile = isTestFile(relPath);

  if (!testFile) {
    const maxLines = maxLinesFor(relPath);
    if (lineCount > maxLines) {
      lineLimitViolations.push({ file: relPath, lines: lineCount, limit: maxLines });
    } else if (lineCount > SOFT_WARN_LINES) {
      softWarnFiles.push({ file: relPath, lines: lineCount });
    }
  }

  const isDeterministicDir = DETERMINISTIC_PREFIXES.some((prefix) => relPath.startsWith(prefix));
  const isDataDir = relPath.startsWith('src/data/');
  const checkTsSilencers = !testFile && TS_EXTS.has(ext);
  simUiBoundaryViolations.push(...findSimUiBoundaryViolations(relPath, content));

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (checkTsSilencers && TS_SILENCER_RE.test(line)) {
      tsSilencerViolations.push(`${relPath}:${i + 1}: ${line.trim()}`);
    }
    if (!testFile && isDeterministicDir && MATH_RANDOM_RE.test(line)) {
      mathRandomViolations.push(`${relPath}:${i + 1}: ${line.trim()}`);
    }
    if (!testFile && isDataDir && DATA_RUNTIME_IMPORT_RE.test(line)) {
      dataBoundaryViolations.push(`${relPath}:${i + 1}: ${line.trim()}`);
    }
  }
}

const hasErrors =
  lineLimitViolations.length > 0 ||
  tsSilencerViolations.length > 0 ||
  mathRandomViolations.length > 0 ||
  simUiBoundaryViolations.length > 0 ||
  dataBoundaryViolations.length > 0;

if (lineLimitViolations.length > 0) {
  console.error('\n[check-guards] Production files exceeding line ceiling:');
  for (const v of lineLimitViolations) {
    console.error(`  - ${v.file} (${v.lines}L > ${v.limit}L)`);
  }
}

if (tsSilencerViolations.length > 0) {
  console.error('\n[check-guards] Forbidden TypeScript silencers in production src/ (as any / @ts-ignore / @ts-expect-error):');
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

if (dataBoundaryViolations.length > 0) {
  console.error('\n[check-guards] Forbidden runtime imports from systems/renderer/ui inside src/data/:');
  for (const v of dataBoundaryViolations) {
    console.error(`  - ${v}`);
  }
}

if (hasErrors) {
  console.error('\n[check-guards] FAILED.');
  process.exit(1);
}

const oversizedContextDocs = [];
for (const docRelPath of CONTEXT_DOCS_TO_WATCH) {
  const fullDocPath = path.join(rootDir, docRelPath);
  if (!fs.existsSync(fullDocPath)) continue;
  const bytes = fs.statSync(fullDocPath).size;
  if (bytes > SOFT_WARN_DOC_BYTES) {
    oversizedContextDocs.push({ file: docRelPath, bytes });
  }
}

console.log(
  `[check-guards] OK (${scannedCount} source files scanned in src/: 0 ceiling violations [750L / 1000L data], 0 prod TS silencers, 0 Math.random violations, 0 sim-UI boundary violations, 0 data-layer runtime violations).`,
);
if (softWarnFiles.length > 0) {
  console.log(
    `[check-guards] Cohesion watch (> ${SOFT_WARN_LINES}L, review responsibility): ${softWarnFiles
      .map((f) => `${f.file} (${f.lines}L)`)
      .join(', ')}`,
  );
}
if (oversizedContextDocs.length > 0) {
  console.log(
    `[check-guards] Context budget watch (> ${SOFT_WARN_DOC_BYTES}B, Antigravity truncates at 24KB): ${oversizedContextDocs
      .map((d) => `${d.file} (${d.bytes}B)`)
      .join(', ')}`,
  );
}
