# CLAUDE.md

[AGENTS.md](AGENTS.md) and [ARCHITECTURE.md](ARCHITECTURE.md) are the single source of truth. Read both before changing code; if this file disagrees with them, they win.

- Follow every `npm run check:guards` rule: files in `src/` <= 500 lines, zero TypeScript silencers, zero `Math.random()` in simulation.
- Register new features in `scripts/feature-manifest.json`.
- Never touch the `public/` root or `package.json` without explicit approval.
- Run `npm run verify` before pushing.
- Work on a dedicated branch and never merge to `main`; the maintainer does.
