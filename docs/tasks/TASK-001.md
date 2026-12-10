# TASK-001 工程骨架与协议库的锁定

状态：完成

- `vendor/pwc-spec` 子模块，锁定在 `015a81eae7f5eceaa33ff14b133d5ce16f65d5b2`；`pwc-client-js` 以 `file:` 依赖引用，不改动。
- `package.json`、`tsconfig.json`、`scripts/build.mjs`（esbuild，输出 `dist/chrome`）、`platform/chrome/manifest.json`（MV3，不申请任何权限）。

验收：`npm ci && npm run build && npm run typecheck` 通过。
