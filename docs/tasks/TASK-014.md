# TASK-014 处理完钱包弹窗后回到浏览器

状态：完成

- `src/background/index.ts`：文档的请求在钱包里等待用户（`awaiting_*`）之后，该文档得知 Operation 到了终态时，把它的标签页和窗口切到前台（`chrome.tabs.update`、`chrome.windows.update`）。

验收：`test/e2e/requests.spec.ts` 中 “the tab that asked comes back to the front” 通过；手工测试 M-10（2026-12-11 在 macOS 上用 PurityWallet 验证）。
