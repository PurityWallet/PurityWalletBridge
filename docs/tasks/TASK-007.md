# TASK-007 手工测试网页

状态：完成

- `examples/test-page/`：发现 Provider，申请权限，列出钱包和账户，显示余额、收款地址，签名一条消息，分步构造、签名、广播一笔交易（广播前页面确认，可释放预留的 UTXO），显示 `pwcevent`。不限制网络，可用于主网上的真实可用性测试。`npm run test-page` 在 `http://localhost:8080` 提供。

验收：`test/e2e/test-page.spec.ts` 通过。
