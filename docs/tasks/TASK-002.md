# TASK-002 核心逻辑

状态：完成

先写单元测试（`test/unit/`），再实现：

- `src/shared/origin.ts`：文档资格与主体判定，只用 `MessageSender`。
- `src/shared/json.ts`：`params` 的严格 JSON 转换。
- `src/shared/errors.ts`：`PwcError` 的形状，库错误到 Core 错误码的对应。
- `src/background/store.ts`：IndexedDB 上的 `Storage`。
- `src/background/documents.ts`：文档与委托会话的对应、重开并重试一次、关闭、清理。
- `src/background/requests.ts`：扩展一侧的检查顺序。
- `src/background/offers.ts`：重名钱包的标注。

验收：`npm test` 通过。
