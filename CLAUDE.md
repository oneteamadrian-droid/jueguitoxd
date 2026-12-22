# CLAUDE.md

[AGENTS.md](AGENTS.md) and [ARCHITECTURE.md](ARCHITECTURE.md) are the single source of truth. Read AGENTS.md before changing code, and only the ARCHITECTURE.md sections the task touches. If this file disagrees with them, they win.

- Follow every `npm run check:guards` rule: files in `src/` <= 500 lines, zero TypeScript silencers, zero `Math.random()` in simulation.
- Register new features in `scripts/feature-manifest.json`.
- Never touch the public/ root. Change package.json only for dependencies listed in the task spec. Do not open browsers or run GPU smoke tests unless the spec orders it.
- Run `npm run verify` before pushing.
- Work on a dedicated branch and never merge to `main`; the maintainer does.
