# TASK-010 Firefox 打包

状态：已实现，自动化测试通过，待手工验收（M-11）

- `platform/firefox/manifest.json`，输出 `dist/firefox`；`src/` 共用。
- 后台用 `background.scripts`（模块）作为 event page；最低版本 153（`MessageSender.documentId`）；固定扩展 ID `pwc-bridge@puritywallet`。
- 扩展页面 CSP 显式为 `script-src 'self'`：Firefox MV3 默认带 `upgrade-insecure-requests`，会把本机中继的 `ws://127.0.0.1` 升级为 `wss://`，配对停在 “Connecting”。
- 测试：`test/firefox/firefox.spec.ts`，Puppeteer 经 WebDriver BiDi 驱动 Firefox ESR 153（`npm run install:firefox` 下载到 `.cache/browsers`）。
- 未做：Mozilla 签名（正式版 Firefox 只能临时载入未签名的扩展）。是否通过 AMO 做“非公开”签名待定。
