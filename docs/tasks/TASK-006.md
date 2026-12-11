# TASK-006 端到端测试

状态：完成

- `test/e2e/`：Playwright 在 Chromium 里加载 `dist/chrome`，对接演示钱包 `pwc-provider --approve auto --delegation --loopback-relay-port <端口>`。
- 覆盖 BROWSER §10 中能自动化的各项，状态见 `docs/manual-tests.md` 第 1 节。

验收：`npm run build:wallet && npm run test:e2e` 通过。
