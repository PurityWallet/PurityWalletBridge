# TASK-004 service worker

状态：完成

- `src/background/index.ts`：延迟 `resume(storage)`，只采用 `delegator: true` 的配对，按文档转发请求与事件，文档结束时关闭委托会话，钱包不应答时在图标和扩展页面提示。

验收：端到端 B-05 – B-07、B-11、B-12、B-14、B-15、B-20、B-21，以及 service worker 被停止后的恢复。
