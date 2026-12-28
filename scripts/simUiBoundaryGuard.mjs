const SCREEN_CLARITY_IMPORT_RE =
  /(?:from|import\s*\()\s*['"](?:[^'"]*\/)?screenClarity(?:\.[cm]?[jt]sx?)?['"]/;
const UI_MODULE_IMPORT_RE =
  /(?:from|import\s*\()\s*['"](?:(?:\.\.\/)+ui\/|@\/ui\/|src\/ui\/)/;
const CLIENT_HUD_STATE_SYMBOL_RE =
  /\b(?:getScreenTextOwner|claimScreenText|getHudMode|setHudMode|areDamageNumbersVisible|getDamageNumbersPreference|setDamageNumbersPreference|getReducedViolencePreference|setReducedViolencePreference|subscribeScreenClarity|requestGlance|getGlanceCount)\b/;

function isTestPath(relPath) {
  return /\.test\.[cm]?[jt]sx?$/.test(relPath);
}

/** Strips block and line comments while keeping 1-based line numbers intact. */
function stripCommentsPreservingLines(content) {
  const withoutBlock = content.replace(/\/\*[\s\S]*?\*\//g, (match) =>
    match.replace(/[^\r\n]/g, ' '),
  );
  return withoutBlock.replace(/\/\/[^\r\n]*/g, '');
}

/**
 * Checks whether a production simulation module under `src/systems/` imports
 * `getScreenTextOwner` or client-only HUD/UI state (`screenClarity` or `src/ui/`).
 * Excludes `src/systems/screenClarity.ts` itself and `*.test.*` files.
 *
 * @param {string} relPath - Repo-relative POSIX path.
 * @param {string} content - UTF-8 source text of the file.
 * @returns {string[]} Violation messages (`path:line: excerpt`).
 */
export function findSimUiBoundaryViolations(relPath, content) {
  const normalized = relPath.replace(/\\/g, '/');
  if (!normalized.startsWith('src/systems/')) return [];
  if (normalized === 'src/systems/screenClarity.ts') return [];
  if (isTestPath(normalized)) return [];

  const violations = [];
  const rawLines = content.split(/\r?\n/);
  const codeLines = stripCommentsPreservingLines(content).split(/\r?\n/);

  for (let i = 0; i < codeLines.length; i += 1) {
    const code = codeLines[i];
    if (
      SCREEN_CLARITY_IMPORT_RE.test(code) ||
      UI_MODULE_IMPORT_RE.test(code) ||
      CLIENT_HUD_STATE_SYMBOL_RE.test(code)
    ) {
      violations.push(`${normalized}:${i + 1}: ${rawLines[i].trim()}`);
    }
  }
  return violations;
}
