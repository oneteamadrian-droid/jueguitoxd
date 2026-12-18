#!/usr/bin/env node
// Informe de alcanzabilidad: código que existe pero el juego nunca ejecuta.
// Uso: node scripts/audit-reachability.mjs [--strict] [--constants]
//  - módulos que nadie importa
//  - módulos que solo importan los tests
//  - funciones/clases exportadas sin ningún llamador en código de producción
//  (--constants añade también constantes exportadas sin uso)
// Allowlist: scripts/reachability-allowlist.json  →  { "allow": ["src/main.tsx", "NombreDeExport"] }
import fs from 'node:fs';
import path from 'node:path';

const strict = process.argv.includes('--strict');
const withConsts = process.argv.includes('--constants');
const allowPath = 'scripts/reachability-allowlist.json';
const allow = new Set(fs.existsSync(allowPath) ? JSON.parse(fs.readFileSync(allowPath, 'utf8')).allow ?? [] : []);

const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) files.push(p.split(path.sep).join('/'));
  }
})('src');

const isTest = (f) => /\.test\.tsx?$/.test(f);
const text = Object.fromEntries(files.map((f) => [f, fs.readFileSync(f, 'utf8')]));
const prod = files.filter((f) => !isTest(f));

// 1) grafo de imports
const importers = Object.fromEntries(files.map((f) => [f, new Set()]));
const importRe = /from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;
for (const f of files) {
  let m;
  while ((m = importRe.exec(text[f]))) {
    const spec = m[1] || m[2] || m[3];
    if (!spec.startsWith('.') && !spec.startsWith('@/')) continue;
    const base = spec.startsWith('@/') ? path.posix.join('src', spec.slice(2)) : path.posix.join(path.posix.dirname(f), spec);
    for (const c of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base]) {
      if (importers[c]) { importers[c].add(f); break; }
    }
  }
}
const orphans = prod.filter((f) => importers[f].size === 0 && !allow.has(f));
const testOnly = prod.filter((f) => importers[f].size > 0 && [...importers[f]].every(isTest) && !allow.has(f));

// 2) exports sin llamadores
const prodAll = prod.map((f) => ({ f, t: text[f] }));
const dead = [];
for (const { f, t } of prodAll) {
  const re = /export\s+(?:async\s+)?(function|class|const)\s+([A-Za-z0-9_]+)/g;
  let m;
  while ((m = re.exec(t))) {
    const [, kind, name] = m;
    if (allow.has(name)) continue;
    if (kind === 'const' && !withConsts && /^[A-Z0-9_]+$/.test(name)) continue;
    const rx = new RegExp(`\\b${name}\\b`);
    const usedElsewhere = prodAll.some((o) => o.f !== f && rx.test(o.t));
    if (usedElsewhere) continue;
    const localUses = (t.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length;
    if (localUses > 1) continue; // se usa dentro de su propio archivo
    const inTests = files.some((x) => isTest(x) && rx.test(text[x]));
    dead.push({ f, name, inTests });
  }
}

const out = [];
out.push(`MÓDULOS SIN IMPORTADORES (${orphans.length}): ${orphans.join(', ') || '—'}`);
out.push(`MÓDULOS SOLO USADOS POR TESTS (${testOnly.length}):`);
testOnly.forEach((f) => out.push(`  ${f} (${text[f].split('\n').length} L)`));
out.push(`EXPORTS SIN LLAMADORES EN PRODUCCIÓN (${dead.length}):`);
const by = {};
dead.forEach((d) => (by[d.f] ??= []).push(d.name + (d.inTests ? ' [solo test]' : '')));
Object.entries(by).forEach(([f, ns]) => out.push(`  ${f}: ${ns.join(', ')}`));
console.log(out.join('\n'));
if (strict && (orphans.length || testOnly.length || dead.length)) process.exit(1);
