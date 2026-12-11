# TASK-003 页面接口与内容脚本

状态：完成

- `src/inpage/index.ts`：`pwc:requestProvider` / `pwc:announceProvider`、冻结的 `detail`、`request()`、`pwcevent`；不定义全局变量。
- `src/content/index.ts`：只接受本文档的消息，每个文档每个钱包一个 `uuid`，读取用户激活，持有本文档的 Port，断开后重连。

验收：端到端 B-01 – B-04、B-08、B-09、B-13、B-17、B-18。
