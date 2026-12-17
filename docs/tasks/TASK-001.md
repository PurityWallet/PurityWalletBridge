# TASK-001 Project skeleton and pinning the protocol library

Status: done

- `vendor/pwc-spec` submodule, pinned at `015a81eae7f5eceaa33ff14b133d5ce16f65d5b2`; `pwc-client-js` is referenced as a `file:` dependency, unmodified.
- `package.json`, `tsconfig.json`, `scripts/build.mjs` (esbuild, output `dist/chrome`), `platform/chrome/manifest.json` (MV3, requests no permissions).

Acceptance: `npm ci && npm run build && npm run typecheck` pass.
